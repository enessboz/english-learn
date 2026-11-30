"""Speaking coach logic: memory, prompts, Claude calls, saving results.

All persistent learner state lives in files:
  ../../data/profile.md, mistakes.md, vocab.json, progress.json  (shared with the main program)
  memory/coach_memory.md   rolling notes the coach rewrites after every session
  memory/sessions/*.json   full transcripts + feedback
  memory/stats.json        minutes spoken per day
"""
import json
import os
import random
import subprocess
import sys
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

import anthropic

APP = Path(__file__).resolve().parent
REPO = APP.parent.parent
DATA = REPO / "data"
SRS = REPO / "tools" / "srs.py"
CHAPTER = REPO / "tools" / "chapter.py"
MEM = APP / "memory"
SESS = MEM / "sessions"
COACH_MEM = MEM / "coach_memory.md"
STATS = MEM / "stats.json"
SCENARIOS = json.loads((APP / "scenarios.json").read_text())

MODEL = os.environ.get("COACH_MODEL", "claude-opus-5-5")
USE_FALLBACK = os.environ.get("COACH_FALLBACK", "1") != "0"

_client = None
LIVE = {}  # session_id -> session dict (in memory while running)


def client():
    global _client
    if _client is None:
        _client = anthropic.Anthropic()
    return _client


# ---------- small file helpers ----------

def read(p, default=""):
    return p.read_text() if p.exists() else default


def load_json(p, default):
    return json.loads(p.read_text()) if p.exists() else default


def save_json(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=1))


def run_tool(script, *args):
    r = subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True)
    return (r.stdout + r.stderr).strip()


# ---------- learner state ----------

def due_words(limit=8):
    vocab = load_json(DATA / "vocab.json", [])
    t = date.today().isoformat()
    due = sorted((v for v in vocab if v["due"] <= t), key=lambda v: v["due"])
    return due[:limit]


def streak():
    days = load_json(DATA / "progress.json", {"days": {}})["days"]
    s, d = 0, date.today()
    if d.isoformat() not in days:
        d -= timedelta(days=1)
    while d.isoformat() in days:
        s, d = s + 1, d - timedelta(days=1)
    return s


def last_days(n=14):
    days = load_json(DATA / "progress.json", {"days": {}})["days"]
    st = load_json(STATS, {"days": {}})["days"]
    out = []
    for i in range(n - 1, -1, -1):
        d = (date.today() - timedelta(days=i)).isoformat()
        out.append({"date": d, "studied": d in days, "minutes": round(st.get(d, {}).get("minutes", 0))})
    return out


def current_chapter():
    state = load_json(DATA / "chapter_state.json", {"current": 1})
    cur = load_json(DATA / "curriculum.json", {"chapters": []})
    ch = next((c for c in cur["chapters"] if c["id"] == state["current"]), None)
    return state["current"], ch


def recent_sessions(n=3):
    files = sorted(SESS.glob("*.json"))[-n:]
    return [load_json(f, {}) for f in files]


def tail(text, chars):
    return text if len(text) <= chars else "...\n" + text[-chars:]


# ---------- scenario choice (the coach decides, not the student) ----------

def pick_scenario(chapter_no):
    used = [s.get("scenario_id") for s in recent_sessions(4)]
    pool = [s for s in SCENARIOS if s["chapter"] <= chapter_no + 1 and s["id"] != "free-talk"]
    fresh = [s for s in pool if s["id"] not in used] or pool
    # prefer current-chapter scenarios
    cur = [s for s in fresh if s["chapter"] == chapter_no]
    return random.choice(cur or fresh)


def today_plan():
    ch_no, ch = current_chapter()
    done_today = any(s.get("date") == date.today().isoformat() for s in recent_sessions(5))
    scen = pick_scenario(ch_no)
    last = recent_sessions(1)
    return {
        "streak": streak(),
        "days": last_days(),
        "chapter": {"no": ch_no, "title": ch["title"] if ch else "", "tr": ch["tr"] if ch else "",
                    "grammar": ch["grammar"] if ch else []},
        "due": [{"word": v["word"], "meaning": v["meaning"]} for v in due_words()],
        "scenario": scen,
        "scenarios": SCENARIOS,
        "done_today": done_today,
        "next_focus": last[0].get("feedback", {}).get("next_focus_tr", "") if last else "",
        "has_key": bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN")),
    }


# ---------- prompts ----------

def learner_context():
    ch_no, ch = current_chapter()
    due = due_words()
    past = recent_sessions(3)
    past_txt = "\n".join(
        f"- {s.get('date')} | {s.get('scenario_title', '')}: {s.get('feedback', {}).get('summary_tr', '')}"
        for s in past) or "- (no sessions yet)"
    return f"""## Learner profile
{read(DATA / 'profile.md')}

## Current chapter ({ch_no}/7)
{json.dumps(ch, ensure_ascii=False) if ch else 'unknown'}

## Coach memory (your own notes from earlier sessions)
{read(COACH_MEM, '(empty - this is the first session)')}

## Last sessions
{past_txt}

## Frequent mistakes (most recent part of mistakes.md)
{tail(read(DATA / 'mistakes.md'), 2500)}

## Words due for review today (use them naturally in the conversation)
{', '.join(f"{v['word']} ({v['meaning']})" for v in due) or 'none'}
"""


def roleplay_system(scen, short):
    turns = "5-6" if short else "10-14"
    return f"""You are an English speaking coach for a Turkish learner (level A2, moving towards B1).
Right now you play a role in a speaking role-play. The learner SPEAKS; their words reach you through
speech recognition, so ignore missing punctuation/capitals and small recognition errors.

# Role-play
- Your character: {scen['role']}
- Setting: {scen['setting']}
- Learner's task (Turkish): {scen['goal_tr']}
- Useful phrases for the learner: {'; '.join(scen['phrases'])}

# How to talk
- Stay in character. Speak natural, spoken English at A2-B1 level: short sentences, common words.
- Reply with 1-3 short sentences, then usually ONE question so the learner keeps talking.
  The learner should talk more than you.
- Use 1-2 of today's due words naturally when it fits, so the learner hears and uses them.
- If the learner answers very briefly, ask an open follow-up ("Why?", "Tell me more about...").
- If the learner writes Turkish or says they don't understand, say it again more simply.
- Do NOT correct grammar inside the reply (corrections come at the end). Exception: you may
  recast naturally (repeat their idea correctly) once in a while.
- `tip`: usually empty. Fill it (in Turkish, max 1 short sentence) only when an error blocks
  understanding or repeats a known mistake from the memory, e.g. "a/an: 'an SEO consultant' de."
- After about {turns} learner turns, close the scene naturally and set `done` to true.

{learner_context()}"""


TURN_SCHEMA = {
    "type": "object",
    "properties": {
        "reply": {"type": "string", "description": "What your character says (English)."},
        "tip": {"type": "string", "description": "Optional short Turkish tip, or empty string."},
        "done": {"type": "boolean"},
    },
    "required": ["reply", "tip", "done"],
    "additionalProperties": False,
}

OPEN_SCHEMA = {
    "type": "object",
    "properties": {
        "intro_tr": {"type": "string", "description": "2-3 Turkish sentences: who you are, the situation, the learner's task."},
        "opening": {"type": "string", "description": "Your first line in character (English)."},
    },
    "required": ["intro_tr", "opening"],
    "additionalProperties": False,
}

HINT_SCHEMA = {
    "type": "object",
    "properties": {
        "meaning_tr": {"type": "string", "description": "Turkish: what the partner just said/asked."},
        "ideas": {"type": "array", "items": {"type": "string"},
                  "description": "2-3 simple English sentences the learner could say next."},
    },
    "required": ["meaning_tr", "ideas"],
    "additionalProperties": False,
}

FEEDBACK_SCHEMA = {
    "type": "object",
    "properties": {
        "summary_tr": {"type": "string", "description": "1-2 Turkish sentences: what happened, how it went."},
        "score": {"type": "integer", "description": "Overall speaking performance 1-10 for this level."},
        "strengths": {"type": "array", "items": {"type": "string"}, "description": "Turkish, max 3."},
        "corrections": {
            "type": "array",
            "description": "Max 6 most useful corrections, most important first.",
            "items": {
                "type": "object",
                "properties": {
                    "you": {"type": "string"}, "better": {"type": "string"},
                    "why_tr": {"type": "string", "description": "One short Turkish line."},
                    "repeat": {"type": "boolean", "description": "True if this matches a known recurring mistake."},
                },
                "required": ["you", "better", "why_tr", "repeat"], "additionalProperties": False,
            },
        },
        "pronunciation_watch": {"type": "array", "items": {"type": "string"},
                                "description": "Words that speech recognition clearly misheard (likely pronunciation), Turkish note each. Can be empty."},
        "upgrade_phrases": {"type": "array", "items": {"type": "string"},
                            "description": "2-3 more natural phrases the learner could use next time (English)."},
        "new_words": {
            "type": "array",
            "description": "0-4 useful new words that appeared in the session and fit the level.",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string"}, "meaning_tr": {"type": "string"}, "example": {"type": "string"}},
                "required": ["word", "meaning_tr", "example"], "additionalProperties": False,
            },
        },
        "due_results": {
            "type": "array",
            "description": "For each due word: pass if the learner used or clearly understood it correctly, fail if they could not.",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string"}, "result": {"type": "string", "enum": ["pass", "fail", "not_seen"]}},
                "required": ["word", "result"], "additionalProperties": False,
            },
        },
        "mistakes_md": {"type": "string",
                        "description": "Lines to append to mistakes.md for REPEATING or important errors, format '- wrong -> right (Turkish reason)'. Empty if none."},
        "next_focus_tr": {"type": "string", "description": "One Turkish sentence: the focus for the next speaking session."},
        "memory": {"type": "string",
                   "description": "The FULL updated coach memory (markdown, max ~250 words): who the learner is, personal facts they shared (job, family, hobbies), level observations, recurring errors, topics done, what to do next. Merge the old memory with today."},
    },
    "required": ["summary_tr", "score", "strengths", "corrections", "pronunciation_watch", "upgrade_phrases",
                 "new_words", "due_results", "mistakes_md", "next_focus_tr", "memory"],
    "additionalProperties": False,
}


# ---------- Claude call ----------

class CoachError(Exception):
    pass


def ask(system, messages, schema, effort="low", max_tokens=4000):
    kwargs = dict(
        model=MODEL,
        max_tokens=max_tokens,
        system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
        messages=messages,
        output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    )
    try:
        if USE_FALLBACK:
            resp = client().beta.messages.create(
                betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
        else:
            resp = client().messages.create(**kwargs)
    except anthropic.AuthenticationError:
        raise CoachError("API anahtarı geçersiz ya da yok. ANTHROPIC_API_KEY ayarla.")
    except anthropic.RateLimitError:
        raise CoachError("Çok hızlı istek (rate limit). Birkaç saniye sonra tekrar dene.")
    except anthropic.APIStatusError as e:
        raise CoachError(f"Claude API hatası ({e.status_code}): {e.message}")
    except anthropic.APIConnectionError:
        raise CoachError("Claude'a bağlanılamadı. İnternet bağlantını kontrol et.")
    if resp.stop_reason == "refusal":
        raise CoachError("Claude bu isteği yanıtlamadı. Farklı bir şey söylemeyi dene.")
    if resp.stop_reason == "max_tokens":
        raise CoachError("Yanıt yarıda kesildi, tekrar dene.")
    text = next((b.text for b in resp.content if b.type == "text"), "")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        raise CoachError("Claude'dan beklenmeyen yanıt geldi, tekrar dene.")


# ---------- session flow ----------

def start(scenario_id=None, short=False):
    ch_no, _ = current_chapter()
    scen = next((s for s in SCENARIOS if s["id"] == scenario_id), None) or pick_scenario(ch_no)
    system = roleplay_system(scen, short)
    out = ask(system, [{"role": "user", "content":
                        "Start the role-play now. Give the Turkish intro and your first line in character."}],
              OPEN_SCHEMA)
    sid = datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:4]
    opening_json = json.dumps({"reply": out["opening"], "tip": "", "done": False}, ensure_ascii=False)
    LIVE[sid] = {
        "id": sid, "date": date.today().isoformat(), "started": datetime.now().isoformat(),
        "scenario_id": scen["id"], "scenario_title": scen["title_tr"], "short": short,
        "system": system, "due": [v["word"] for v in due_words()],
        # the API needs a user turn first; this kickoff is kept so history stays valid
        "messages": [{"role": "user", "content": "(The learner is ready. Begin.)"},
                     {"role": "assistant", "content": opening_json}],
        "transcript": [{"who": "coach", "text": out["opening"]}],
    }
    return {"session_id": sid, "scenario": scen, "intro_tr": out["intro_tr"], "opening": out["opening"]}


def get_live(sid):
    s = LIVE.get(sid)
    if not s:
        raise CoachError("Oturum bulunamadı (sunucu yeniden başlamış olabilir). Yeni oturum başlat.")
    return s


def turn(sid, text):
    s = get_live(sid)
    text = text.strip()
    if not text:
        raise CoachError("Boş mesaj.")
    s["messages"].append({"role": "user", "content": text})
    s["transcript"].append({"who": "you", "text": text})
    try:
        out = ask(s["system"], s["messages"], TURN_SCHEMA)
    except CoachError:
        s["messages"].pop(); s["transcript"].pop()
        raise
    s["messages"].append({"role": "assistant", "content": json.dumps(out, ensure_ascii=False)})
    s["transcript"].append({"who": "coach", "text": out["reply"], "tip": out["tip"]})
    return out


def hint(sid):
    s = get_live(sid)
    last = next((t["text"] for t in reversed(s["transcript"]) if t["who"] == "coach"), "")
    convo = "\n".join(f"{t['who']}: {t['text']}" for t in s["transcript"][-8:])
    system = ("You help an A2 Turkish learner who is stuck in an English role-play. "
              "Explain the partner's last line in Turkish and give 2-3 SHORT, simple English sentences "
              "the learner could say next (A2 level, about the learner's real life if known).\n\n"
              + learner_context())
    return ask(system, [{"role": "user", "content": f"Conversation so far:\n{convo}\n\nPartner's last line: {last}"}],
               HINT_SCHEMA)


def finish(sid, minutes):
    s = get_live(sid)
    you = [t["text"] for t in s["transcript"] if t["who"] == "you"]
    if not you:
        LIVE.pop(sid, None)
        return {"empty": True}
    convo = "\n".join(f"{'LEARNER' if t['who'] == 'you' else 'PARTNER'}: {t['text']}" for t in s["transcript"])
    system = ("You are an expert English speaking coach for a Turkish A2->B1 learner. Analyse the speaking "
              "session below (learner lines come from speech recognition). Be encouraging but honest. "
              "Explanations in Turkish, examples in English. Focus on the few errors that matter most "
              "for speaking at this level; do not list every tiny slip.\n\n" + learner_context())
    fb = ask(system, [{"role": "user", "content":
                       f"Scenario: {s['scenario_title']}\nDue words today: {', '.join(s['due']) or 'none'}\n\n"
                       f"Transcript:\n{convo}\n\nWrite the session feedback."}],
             FEEDBACK_SCHEMA, effort="medium", max_tokens=16000)

    words = sum(len(t.split()) for t in you)
    stats = {"learner_turns": len(you), "learner_words": words,
             "avg_words_per_turn": round(words / len(you), 1), "minutes": round(minutes, 1)}
    applied = apply_results(s, fb, stats)
    record = {k: s[k] for k in ("id", "date", "started", "scenario_id", "scenario_title", "short", "due", "transcript")}
    record.update({"stats": stats, "feedback": fb, "applied": applied})
    save_json(SESS / f"{s['id']}.json", record)
    LIVE.pop(sid, None)
    return {"feedback": fb, "stats": stats, "applied": applied, "streak": streak()}


def apply_results(s, fb, stats):
    log = []
    # coach memory: full rewrite by the coach
    if fb.get("memory", "").strip():
        MEM.mkdir(exist_ok=True)
        COACH_MEM.write_text(fb["memory"].strip() + "\n")
        log.append("koç hafızası güncellendi")
    # spaced repetition (only via srs.py)
    for r in fb.get("due_results", []):
        if r["result"] in ("pass", "fail") and r["word"] in s["due"]:
            log.append(run_tool(SRS, "grade", r["word"], r["result"]))
    for w in fb.get("new_words", []):
        log.append(run_tool(SRS, "add", w["word"], "-m", w["meaning_tr"], "-e", w["example"], "-t", "speaking"))
    # recurring mistakes
    if fb.get("mistakes_md", "").strip():
        with open(DATA / "mistakes.md", "a") as f:
            f.write(f"\n({date.today().isoformat()}, speaking app: {s['scenario_title']})\n{fb['mistakes_md'].strip()}\n")
        log.append("mistakes.md güncellendi")
    # streak + minutes
    log.append(run_tool(SRS, "log", "-n", f"speaking: {s['scenario_title']} ({stats['minutes']} dk)"))
    st = load_json(STATS, {"days": {}})
    d = st["days"].setdefault(date.today().isoformat(), {"minutes": 0, "sessions": 0, "words": 0})
    d["minutes"] += stats["minutes"]; d["sessions"] += 1; d["words"] += stats["learner_words"]
    save_json(STATS, st)
    return log


def history(n=20):
    out = []
    for f in sorted(SESS.glob("*.json"), reverse=True)[:n]:
        s = load_json(f, {})
        out.append({"id": s.get("id"), "date": s.get("date"), "title": s.get("scenario_title"),
                    "score": s.get("feedback", {}).get("score"), "minutes": s.get("stats", {}).get("minutes"),
                    "summary": s.get("feedback", {}).get("summary_tr", "")})
    return out


def session_detail(sid):
    p = SESS / f"{Path(sid).name}.json"
    if not p.exists():
        raise CoachError("Oturum bulunamadı.")
    return load_json(p, {})
