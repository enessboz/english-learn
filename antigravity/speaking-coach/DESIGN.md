# Speaking Coach — Uygulama Tasarım ve Mimari Dokümanı

**Hedef Kullanıcı:** A2 (B1 eşiğinde — EF SET Speaking 40) seviyesinde Türkçe konuşan öğrenci  
**Ana Odak:** Hızlı ve ölçülebilir konuşma (speaking) gelişimi + düşük istikrarı çözen alışkanlık tasarımı  
**Platform:** MacBook üzerinde çalışan lokal web uygulaması (tek komutla/tıkla açılır, ileride PWA/mobil uyumlu)  
**Yapay Zeka:** Google Gemini API (Hibrit: Canlı RP için **Gemini Live API**, alıştırma ve analiz için **Gemini Flash**)

---

## 1. Ürün Vizyonu ve Temel İlkeler

1. **Önce Konuşma, Sıfır Sürtünme:** Uygulamayı açtığında menülerde kaybolmazsın. Karşına doğrudan **"Bugünün Görevi"** gelir ve 10 saniye içinde konuşmaya başlarsın.
2. **İstikrarı Koruyan Esnek Sistem:** Motivasyonun düşük olduğu günlerde bile kopmaman için 3 farklı enerji modu vardır.
3. **Gün Gün Hatırlayan Koç:** Her oturum sonunda sistem; nelerde zorlandığını, hangi kalıpları iyi kullandığını ve yarın nereden devam edilmesi gerektiğini özetleyip hafızaya kaydeder.
4. **Gerçekçi Roleplay (RP) + Görev Listesi:** "Serbest konuş" demek yerine her senaryoda tamamlaman gereken 3 somut mini görev bulunur.
5. **Büyüyebilir Mimari:** Önce Speaking ile başlar; aynı hafıza ve kullanıcı profili üzerine ileride Reading, Writing ve Listening modülleri eklenebilir.

---

## 2. İstikrar ve Alışkanlık Motoru (Consistency Engine)

İstikrarı yüksek tutmak için tasarlanan 4 mekanizma:

| Mekanizma | Nasıl Çalışır? | Neden İşe Yarar? |
|---|---|---|
| **3 Enerji Modu** | **5 dk Seri Kurtarma** / **10 dk Standart** / **20 dk Derin RP** | "Bugün vaktim/enerjim yok" bahanesini ortadan kaldırır. 5 dk bile günü kurtarır. |
| **Tek Tıkla Başla** | Ana ekranda günün otomatik seçilmiş RP senaryosu hazır bekler | Karar yorgunluğunu (ne çalışsam?) sıfırlar. |
| **Suçluluksuz Seri (Streak Freeze)** | Haftada 1 gün otomatik seri koruma + kaçırılan gün sonrası 3 dk'lık yumuşak dönüş | 1 gün kaçırınca tamamen bırakma ("ya hep ya hiç") döngüsünü kırar. |
| **Somut Gelişim Kartı** | Her oturum sonu: konuşulan süre, kurulan cümle, öğrenilen 2 yeni kalıp, düzeltilen 1 hata | Beyne her gün "bugün somut bir şey başardım" ödülü verir. |

---

## 3. Hibrit Sesli Konuşma Deneyimi

### Mod A: Canlı Roleplay (Gemini Live API)
- **Ne zaman kullanılır?** Günlük RP senaryolarında (kafe, otel, iş toplantısı, küçük sohbet vb.).
- **Nasıl çalışır?** Tarayıcı mikrofonundan gelen ses gerçek zamanlı olarak Gemini Live API'ye aktarılır; AI saniyeler içinde doğal sesle yanıt verir.
- **A2 → B1 Seviye Kilidi:**
  - AI net, doğal ama çok hızlı olmayan bir tempoda konuşur.
  - Her yanıtı en fazla **1–3 kısa cümle** ve sonunda seni konuşmaya teşvik eden bir soru içerir.
- **Tıkanma Kurtarıcı ("İpucu / Türkçe Destek" Butonu):**
  - Konuşurken aklına kelime gelmezse tek tuşa basarsın; sohbeti bozmadan ekranda o an kullanabileceğin **2 hazır İngilizce kalıp** ve Türkçe anlamı belirir.

### Mod B: Push-to-Talk + Anlık Düzeltme (Gemini Flash)
- **Ne zaman kullanılır?** Oturum başı ısınma (dünkü kalıpları tekrar), cümle kurma pratiği veya "daha kontrollü konuşmak istiyorum" modunda.
- **Nasıl çalışır?**
  1. Mikrofona basılı tutup (veya tıklayıp) cümleni söylersin.
  2. Sistem cümleni yazıya döker ve Gemini'ye gönderir.
  3. Ekranda iki şey görünür:
     - **Sohbet cevabı** (sesli + yazılı)
     - **Mikro Düzeltme Kartı** (en fazla 1 kritik hata, sade Türkçe açıklama):
       - *Senin söylediğin:* `Yesterday I go to a meeting with client.`
       - *Daha doğal (B1):* `Yesterday I went to a meeting with a client.`
       - *Neden:* Geçmiş zaman için `went` kullanılır; tekil `client` önüne `a` gelir.

---

## 4. Gün Gün Hatırlayan Kalıcı Hafıza Mimarisi

Her oturum bittiğinde arka planda bir **Oturum Analiz Ajanı (Gemini Flash)** çalışır ve lokal veri dosyalarını günceller. Bir sonraki gün oturum açıldığında bu özetler AI koçunun sistem talimatına (context) otomatik eklenir.

```text
antigravity/speaking-coach/data/
├── profile.json          # Seviye (A2->B1), hedefler, ilgi alanları, iş bağlamı, konuşma hızı
├── streak.json           # Günlük seri, dondurma hakları, haftalık hedef durumu
├── memory_log.json       # Gün gün oturum özetleri ("Dün otel RP'sinde past tense karıştı, bugün pekiştir")
├── mistakes.json         # Tekrarlayan hata kalıpları (sayacı + çözüm durumu)
├── chunks.json           # Aktif konuşma kalıpları (SRS tarihleriyle: 1, 3, 7, 14, 30 gün)
└── sessions/             # Her oturumun transkripti, süresi, görev tamamlama ve skoru
    └── 2026-11-30_01.json
```

### Hafıza Döngüsü (Örnek)
1. **1. Gün:** "Kafede sipariş" RP'sinde `I want...` yerine `Could I have...` kalıbını öğrenirsin. `I go yesterday` hatası kaydedilir.
2. **2. Gün:** Oturum açıldığında koç seni şöyle karşılar: *"Dün kafede çok iyiydin! Bugün `Could I have...` kalıbını bir kez daha kullanmaya çalışalım, bir de geçmiş zaman fiillerine dikkat edelim. Hazırsan bugünün 10 dakikalık iş toplantısı RP'sine geçelim."*
3. **7. Gün:** Haftalık mini rapor: *"Bu hafta 5 gün konuştun (toplam 52 dk). Geçmiş zaman hataların %40 azaldı. Artık B1 seviyesinde 12 yeni kalıbı aktif kullanıyorsun."*

---

## 5. Roleplay (RP) Senaryo Kütüphanesi (A2 → B1 Yolu)

Her senaryoda **3 somut mini görev (Mission Checklist)** bulunur:

### Kategori 1: Günlük Hayat (Özgüven & Akıcılık)
- Kafede özel sipariş verme ve yanlış gelen siparişi kibarca düzeltme
- Restoranda masa ayırtma ve menü hakkında soru sorma
- Mağazada ürün değiştirme / iade etme
- Arkadaşla hafta sonu planı yapma (öneri sunma, kabul/ret etme)

### Kategori 2: Seyahat & Gerçek Durumlar
- Havalimanı check-in ve koltuk tercihi
- Otelde oda sorunu bildirme (klima/gürültü) ve oda değişimi isteme
- Kayıp bagaj bildirimi

### Kategori 3: İş İngilizcesi (A2+ → B1)
- Kısa günlük güncelleme (Daily Standup: dün ne yaptım, bugün ne yapacağım, engel var mı?)
- Yabancı bir iş arkadaşıyla toplantı öncesi 2 dakikalık sohbet (Small Talk)
- Toplantıyı erteleme ve yeni saat önerme
- Bir sorunu veya gecikmeyi müşteriye kibarca açıklama

### Kategori 4: Özel Senaryo Oluşturucu
- "Yarın yabancı bir müşteriyle görüşmem var, bana bunun provasını yaptır" diyerek kendi RP senaryonu 10 saniyede oluşturabilirsin.

---

## 6. Teknik Mimari (MacBook Lokal Web App)

- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Ses & AI Entegrasyonu:**
  - `@google/genai` (resmi Google GenAI SDK)
  - **Canlı Ses (Live API):** Web Audio API (16kHz PCM kayıt + 24kHz ses çalma) + güvenli sunucu tarafı ephemeral token / proxy
  - **Push-to-Talk & Analiz:** Gemini 2.5 Flash (ses doğrudan işlenebilir — ayrı ücretli STT servisine gerek kalmadan telaffuz ve konuşma içeriği anlaşılır)
- **Veri Katmanı:** Lokal JSON deposu (ekstra Docker/veritabanı kurulumu yok, repo içinde veya lokalde yedeklenebilir)
- **Güvenlik:** `GEMINI_API_KEY` yalnızca `.env.local` içinde tutulur (`.gitignore` ile GitHub'a gönderilmez)
- **MacBook Kullanım Kolaylığı:** Klasör içine eklenecek `start.command` dosyasına çift tıklayarak (veya `npm run dev` ile) tarayıcıda otomatik açılır.

---

## 7. Ekran Akışı (UI Tasarımı)

1. **Ana Ekran (Dashboard):**
   - Üstte: Seri (Streak) göstergesi + A2 → B1 İlerleme Çubuğu
   - Ortada: **Bugünün Oturumu Kartı** (Enerji modu seçimi: `5 dk` / `10 dk` / `20 dk` + büyük **Başla** butonu)
   - Altta: Son oturumdan hatırlatmalar (bugün kullanılacak 2-3 kalıp + dikkat edilecek 1 hata)
2. **Oturum Ekranı (Speaking Room):**
   - Sol/Üst: RP Senaryosu + **3 Görevlik Checklist** (tamamlandıkça otomatik yeşil tik)
   - Orta: Canlı ses dalgası / Konuşma akışı + Mod geçişi (Canlı Ses / Push-to-Talk)
   - Sağ/Alt: **Anlık Düzeltme Kartı** + **Tıkanma İpucu (Türkçe Yardım)** butonu
3. **Oturum Sonu Özeti (Recap):**
   - 30 saniyelik özet: İyi yaptığın 2 şey, düzeltilecek 1 ana nokta, hafızaya eklenen yeni kalıplar + "Yarının Planı"
4. **Hafıza & Gelişim Ekranı:**
   - Öğrenilen konuşma kalıpları, tekrarlayan hata geçmişi ve geçmiş oturum kayıtları.

---

## 8. Geliştirme Yol Haritası (Aşamalı Kurulum)

- **Faz 1 (Çalışan MVP — Hemen Kullanılabilir):**
  - Next.js proje iskeleti + MacBook tek tıkla başlatma (`start.command`)
  - Gemini API bağlantısı (`.env.local` kurulum rehberi ile)
  - 3 Enerji Modlu Ana Ekran + Seri (Streak) takibi
  - Push-to-Talk + Sesli Yanıt + Anlık Düzeltme Kartı
  - 10+ hazır A2→B1 RP senaryosu + Özel Senaryo oluşturma
  - Oturum sonu otomatik hafıza güncelleme (ertesi gün hatırlama)
- **Faz 2 (Canlı Ses — Gemini Live API):**
  - Gerçek zamanlı çift yönlü sesli RP (telefon görüşmesi deneyimi)
  - Canlı konuşma sırasında tıkanma ipucu (Panic Button) + görev checklist otomatik takibi
- **Faz 3 (Genişleme — Reading / Writing / Listening):**
  - Speaking hafızasındaki kelimeler ve hatalarla beslenen kısa Reading ve Writing modülleri.
