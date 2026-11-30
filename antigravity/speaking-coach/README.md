# Speaking Coach (A2 → B1)

MacBook üzerinde çalışan, **Gemini API** destekli, gün gün hafızalı ve **Roleplay (RP)** odaklı İngilizce konuşma koçu.

## MacBook'ta Hızlı Başlatma (3 Adım)

### 1. Çalıştır
Finder üzerinden `antigravity/speaking-coach/start.command` dosyasına çift tıkla **veya** terminalden:

```bash
cd antigravity/speaking-coach
npm install
npm run dev
```

Tarayıcıda `http://localhost:3000` otomatik açılır.

### 2. Google Hesabınla Gemini API Anahtarını Bağla
1. [Google AI Studio](https://aistudio.google.com/apikey) sayfasına Google hesabınla gir ve **Create API key** butonuna tıkla.
2. Uygulama içindeki **Gemini Bağla** butonuna tıklayıp anahtarı yapıştır (yalnızca bilgisayarındaki `.env.local` dosyasına kaydedilir, GitHub'a gönderilmez).

### 3. Günlük Konuşmaya Başla
- **5 dk · Seri Kurtarma:** Yorulduğun günlerde seriyi kırmamak için.
- **10 dk · Standart:** Günlük ideal RP oturumu + 3 görev + anlık düzeltme.
- **20 dk · Derin RP:** Beklenmedik gelişmeli uzun senaryo.
- **Hibrit Ses Modu:**
  - *Push-to-Talk + Düzeltme:* Mikrofona basıp konuş, her cümlede 1 mikro düzeltme kartı gör.
  - *Canlı Ses (Gemini Live API — Faz 2):* Telefon görüşmesi gibi gerçek zamanlı sesli RP; söz kesme (barge-in), partner sesi seçimi (`Aoede/Puck/Kore/Charon`), canlı çift taraflı altyazı (gizlenebilir), konuşma sırasında otomatik görev tikleme, konuşmayı bölmeden ekrana düşen **Sessiz Koç İpucu** ve **Yavaşça Tekrar Et** butonu.

## Kalıcı Hafıza Nerede Tutulur?
Tüm oturum özetleri, seri bilgisi, tekrarlayan hatalar ve konuşma kalıpları `data/` klasöründe JSON olarak saklanır ve her yeni oturumda Gemini'ye otomatik olarak aktarılır.
