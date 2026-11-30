// Speaking Coach front-end: speech in (Web Speech API), speech out (speechSynthesis), Claude via local server.
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem("sc_" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("sc_" + k, JSON.stringify(v)); } catch {} },
};

let plan = null, sessionId = null, startedAt = 0, timerId = null, lastCoach = "", busy = false;

// ---------- API ----------
async function api(path, body) {
  const res = await fetch("/api/" + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : undefined);
  const data = await res.json().catch(() => ({ error: "Sunucudan yanıt alınamadı." }));
  if (!res.ok || data.error) throw new Error(data.error || "Hata");
  return data;
}
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); setTimeout(() => t.classList.add("hidden"), 6000); }
function loading(on, text = "Düşünüyor…") { busy = on; $("loadingText").textContent = text; $("loading").classList.toggle("hidden", !on); }
function show(view) { for (const v of ["home", "session", "report"]) $(v).classList.toggle("hidden", v !== view); window.scrollTo(0, 0); }
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- TTS ----------
let voices = [];
function loadVoices() {
  voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  const pref = ["Samantha", "Ava", "Allison", "Daniel", "Karen", "Google US English", "Google UK English Female"];
  const rank = (v) => { const i = pref.findIndex((p) => v.name.includes(p)); return i < 0 ? 99 : i; };
  voices.sort((a, b) => rank(a) - rank(b));
  const sel = $("voice"); const saved = store.get("voice", "");
  sel.innerHTML = voices.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${v.lang})</option>`).join("");
  if (saved && voices.some((v) => v.name === saved)) sel.value = saved;
}
if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text, rateMul = 1) {
  if (!("speechSynthesis" in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voices.find((x) => x.name === $("voice").value); if (v) u.voice = v;
  u.lang = v ? v.lang : "en-US";
  u.rate = parseFloat($("rate").value) * rateMul;
  speechSynthesis.speak(u);
}

// ---------- STT ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, finalText = "";
function setupRec() {
  if (!SR) { $("sttWarn").classList.remove("hidden"); $("micBtn").disabled = true; return; }
  rec = new SR(); rec.lang = "en-US"; rec.continuous = true; rec.interimResults = true;
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + " "; else interim += r[0].transcript;
    }
    $("interim").textContent = (finalText + interim).trim();
  };
  rec.onend = () => { if (listening) { try { rec.start(); } catch {} } }; // Chrome stops after silence: keep going
  rec.onerror = (e) => {
    if (e.error === "not-allowed") { toast("Mikrofon izni yok. Tarayıcı adres çubuğundan mikrofona izin ver."); stopListening(false); }
  };
}
function startListening() {
  if (!rec || listening || busy) return;
  speechSynthesis.cancel();
  finalText = ""; $("interim").textContent = ""; listening = true;
  $("micBtn").classList.add("live");
  try { rec.start(); } catch {}
}
function stopListening(send = true) {
  if (!listening) return;
  listening = false; $("micBtn").classList.remove("live");
  try { rec.stop(); } catch {}
  setTimeout(() => {   // give the last result a moment to arrive
    const text = ($("interim").textContent || finalText).trim();
    $("interim").textContent = "";
    if (!text) return;
    if (send && $("autoSend").checked) sendText(text); else { $("textInput").value = text; $("textInput").focus(); }
  }, 350);
}

// ---------- chat ----------
function addMsg(who, text) {
  const d = document.createElement("div");
  d.className = "msg " + who + (who === "coach" && $("hideText").checked ? " blur" : "");
  d.innerHTML = `<span class="txt">${esc(text)}</span>` + (who === "coach" ? `<button class="play" title="Tekrar dinle">🔊</button>` : "");
  if (who === "coach") {
    d.querySelector(".play").onclick = () => speak(text);
    d.querySelector(".txt").onclick = () => d.classList.remove("blur");
  }
  $("chat").appendChild(d); d.scrollIntoView({ behavior: "smooth", block: "end" });
}
function addNote(cls, html) {
  const d = document.createElement("div"); d.className = cls; d.innerHTML = html;
  $("chat").appendChild(d); d.scrollIntoView({ behavior: "smooth", block: "end" });
}
async function sendText(text) {
  text = text.trim(); if (!text || busy || !sessionId) return;
  $("textInput").value = ""; addMsg("you", text);
  loading(true);
  try {
    const r = await api("turn", { session_id: sessionId, text });
    lastCoach = r.reply; addMsg("coach", r.reply); speak(r.reply);
    if (r.tip) addNote("tip", "💡 " + esc(r.tip));
    if (r.done) addNote("hintbox", "Sahne tamamlandı 👏 Hazır olduğunda <b>Bitir ve değerlendir</b>'e bas (istersen biraz daha konuşabilirsin).");
  } catch (e) { toast(e.message); $("textInput").value = text; $("chat").lastChild.remove(); }
  loading(false);
}

// ---------- flow ----------
async function loadHome() {
  try { plan = await api("today"); } catch (e) { toast(e.message); return; }
  $("streakNo").textContent = plan.streak;
  $("chapterLine").textContent = `Chapter ${plan.chapter.no}/7 · ${plan.chapter.title} — ${plan.chapter.tr}`;
  const today = new Date().toISOString().slice(0, 10);
  $("days").innerHTML = plan.days.map((d) =>
    `<div class="${d.studied ? "on" : ""} ${d.date === today ? "today" : ""}" title="${d.date}${d.minutes ? " · " + d.minutes + " dk konuşma" : ""}"></div>`).join("");
  $("keyWarn").classList.toggle("hidden", plan.has_key);
  const s = plan.scenario;
  $("missionEyebrow").textContent = plan.done_today ? "Bugün konuştun ✔ — istersen bir tur daha" : "Bugünün görevi";
  $("missionTitle").textContent = s.title_tr;
  $("missionGoal").textContent = s.goal_tr;
  $("missionPhrases").textContent = "İşine yarayacak kalıplar: " + s.phrases.join(" · ");
  $("nextFocus").textContent = plan.next_focus ? "Geçen oturumdan odak: " + plan.next_focus : "";
  $("dueList").innerHTML = plan.due.length ? plan.due.map((w) => `<span class="chip" title="${esc(w.meaning)}">${esc(w.word)}</span>`).join("") : '<span class="muted small">Bugün vadesi gelen kelime yok.</span>';
  $("scenarioList").innerHTML = plan.scenarios.map((x) =>
    `<button data-id="${x.id}">${esc(x.title_tr)}<small>Chapter ${x.chapter} · ${x.category}</small></button>`).join("");
  $("scenarioList").querySelectorAll("button").forEach((b) => b.onclick = () => startSession(b.dataset.id, false));
  try {
    const h = await api("history");
    $("historyList").innerHTML = h.length ? h.slice(0, 6).map((x) =>
      `<li data-id="${x.id}"><b>${esc(x.date)}</b> · ${esc(x.title)} ${x.score ? "· " + x.score + "/10" : ""}</li>`).join("") : '<li class="muted">Henüz oturum yok. İlki bugün!</li>';
    $("historyList").querySelectorAll("li[data-id]").forEach((li) => li.onclick = async () => {
      const d = await api("session/" + li.dataset.id); renderReport({ feedback: d.feedback, stats: d.stats }, d.scenario_title, d.transcript);
    });
  } catch {}
}

async function startSession(scenarioId, short) {
  if (busy) return;
  loading(true, "Koç sahneyi hazırlıyor…");
  try {
    const r = await api("start", { scenario_id: scenarioId || plan?.scenario?.id, short });
    sessionId = r.session_id; lastCoach = r.opening;
    $("chat").innerHTML = "";
    $("sTitle").textContent = r.scenario.title_tr + (short ? " · kısa mod" : "");
    $("sIntro").textContent = r.intro_tr;
    addNote("hintbox", `<b>Görevin:</b> ${esc(r.scenario.goal_tr)}<br><span class="muted small">Kalıplar: ${esc(r.scenario.phrases.join(" · "))}</span>`);
    show("session");
    addMsg("coach", r.opening); speak(r.opening);
    startedAt = Date.now(); clearInterval(timerId);
    const target = short ? 5 : 15;
    timerId = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      $("timer").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      $("timer").style.color = s / 60 >= target ? "var(--accent)" : "";
    }, 1000);
  } catch (e) { toast(e.message); }
  loading(false);
}

async function endSession() {
  if (busy || !sessionId) return;
  stopListening(false); speechSynthesis.cancel(); clearInterval(timerId);
  const minutes = (Date.now() - startedAt) / 60000;
  loading(true, "Koç konuşmanı değerlendiriyor…");
  try {
    const r = await api("end", { session_id: sessionId, minutes });
    sessionId = null;
    if (r.empty) { toast("Hiç konuşmadın, oturum kaydedilmedi."); show("home"); loadHome(); }
    else renderReport(r, $("sTitle").textContent, null);
  } catch (e) { toast(e.message); }
  loading(false);
}

function renderReport(r, title, transcript) {
  const f = r.feedback || {};
  $("rTitle").textContent = title || "";
  $("rScore").textContent = f.score ?? "–";
  $("rSummary").textContent = f.summary_tr || "";
  const st = r.stats || {};
  $("rStats").textContent = st.learner_turns ? `${st.minutes} dk · ${st.learner_turns} konuşma sırası · ${st.learner_words} kelime · cümle başına ort. ${st.avg_words_per_turn} kelime` + (r.streak !== undefined ? ` · seri: ${r.streak} gün` : "") : "";
  $("rStrengths").innerHTML = (f.strengths || []).map((x) => `<li>${esc(x)}</li>`).join("");
  $("rCorrections").innerHTML = (f.corrections || []).map((c) => `
    <div class="corr"><div class="bad">${esc(c.you)}</div>
    <div class="good">${esc(c.better)} <button class="play ghost" data-say="${esc(c.better)}">🔊</button>${c.repeat ? '<span class="badge">tekrarlayan</span>' : ""}</div>
    <div class="muted small">${esc(c.why_tr)}</div></div>`).join("") || '<p class="muted">Önemli bir hata yok, harika!</p>';
  $("rUpgrade").innerHTML = (f.upgrade_phrases || []).map((x) => `<li>${esc(x)} <button class="play ghost" data-say="${esc(x)}">🔊</button></li>`).join("");
  $("rWords").innerHTML = (f.new_words || []).map((w) => `<li><b>${esc(w.word)}</b> — ${esc(w.meaning_tr)}<br><span class="muted small">${esc(w.example)}</span></li>`).join("") || '<li class="muted">—</li>';
  $("rPronCard").classList.toggle("hidden", !(f.pronunciation_watch || []).length);
  $("rPron").innerHTML = (f.pronunciation_watch || []).map((x) => `<li>${esc(x)}</li>`).join("");
  $("rNext").textContent = f.next_focus_tr || "";
  const tr = transcript || [...$("chat").querySelectorAll(".msg")].map((m) => ({ who: m.classList.contains("you") ? "you" : "coach", text: m.querySelector(".txt").textContent }));
  $("rTranscript").innerHTML = tr.map((t) => `<div class="msg ${t.who}"><span class="txt">${esc(t.text)}</span></div>`).join("");
  $("report").querySelectorAll("[data-say]").forEach((b) => b.onclick = () => speak(b.dataset.say, 0.95));
  show("report");
}

// ---------- wiring ----------
$("rate").value = store.get("rate", 0.9); $("rateVal").textContent = $("rate").value;
$("rate").oninput = () => { $("rateVal").textContent = $("rate").value; store.set("rate", $("rate").value); };
$("voice").onchange = () => store.set("voice", $("voice").value);
$("hideText").checked = store.get("hideText", false); $("hideText").onchange = () => store.set("hideText", $("hideText").checked);
$("autoSend").checked = store.get("autoSend", true); $("autoSend").onchange = () => store.set("autoSend", $("autoSend").checked);

$("startBtn").onclick = () => startSession(null, false);
$("shortBtn").onclick = () => startSession(null, true);
$("micBtn").onclick = () => listening ? stopListening(true) : startListening();
$("sendBtn").onclick = () => sendText($("textInput").value);
$("textInput").onkeydown = (e) => { if (e.key === "Enter") sendText($("textInput").value); };
$("repeatBtn").onclick = () => speak(lastCoach);
$("slowBtn").onclick = () => speak(lastCoach, 0.7);
$("endBtn").onclick = endSession;
$("homeBtn").onclick = () => { show("home"); loadHome(); };
$("hintBtn").onclick = async () => {
  if (busy || !sessionId) return;
  loading(true, "İpucu hazırlanıyor…");
  try {
    const h = await api("hint", { session_id: sessionId });
    addNote("hintbox", `<b>Ne dedi?</b> ${esc(h.meaning_tr)}<br><b>Şöyle diyebilirsin:</b><ul>${h.ideas.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`);
  } catch (e) { toast(e.message); }
  loading(false);
};
// hold Space to talk (when not typing)
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat && sessionId && document.activeElement !== $("textInput")) { e.preventDefault(); startListening(); }
});
document.addEventListener("keyup", (e) => {
  if (e.code === "Space" && sessionId && document.activeElement !== $("textInput")) { e.preventDefault(); stopListening(true); }
});
window.addEventListener("beforeunload", (e) => { if (sessionId) { e.preventDefault(); e.returnValue = ""; } });

setupRec();
loadHome();
