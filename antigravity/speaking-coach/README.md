# Speaking Coach

MacBook'ta çalışan, Claude ile **sesli rol yapma** koçu. Sen konuşursun, Claude bir karakteri oynar (komşu, barista, müşteri, İK müdürü…), seni hatırlar ve her oturumun sonunda hatalarını, yeni kelimeleri ve bir sonraki odağı çıkarır.

## Kurulum (bir kere, ~2 dk)

1. API anahtarı al: https://console.anthropic.com → API Keys.
2. Terminalde:

```bash
cd english-learn/antigravity/speaking-coach
```

```bash
cp .env.example .env
```

3. `.env` dosyasını aç, `ANTHROPIC_API_KEY=` satırına anahtarını yapıştır.

## Her gün

```bash
./run.sh
```

Tarayıcı açılır (`http://localhost:8765`). **Chrome önerilir** (ses tanıma en iyi orada). İlk seferde mikrofon izni ver.

- **Konuşmaya başla**: Koç bugünün senaryosunu kendisi seçer. Sen seçmek zorunda değilsin.
- **⚡ Az vaktim var**: 5 dakikalık kısa tur. Kötü günde bile seriyi bozma.
- Konuşmak için 🎙️ butonuna bas (ya da **Space**'e basılı tut), bitince bırak; otomatik gönderilir.
- **💡 Takıldım**: Koç ne dediğini Türkçe açıklar, söyleyebileceğin 2-3 cümle verir.
- **🔁 / 🐢**: Son cümleyi tekrar / yavaş söyletir.
- **Bitir ve değerlendir**: Rapor gelir. Düzeltmelerdeki 🔊 ile doğru cümleyi dinle ve **sesli tekrar et**.

## Nasıl çalışır

```
Mikrofon -> tarayıcı ses tanıma (ücretsiz) -> metin -> server.py -> Claude API
Claude cevabı -> tarayıcı (macOS sesleri ile okunur)
```

- **Hafıza**: Her oturumda koç şunları okur: `data/profile.md`, `data/mistakes.md`, bugünün tekrar kelimeleri, mevcut chapter, son 3 oturumun özeti ve `memory/coach_memory.md` (koçun senin hakkındaki notları; her oturumdan sonra yeniden yazar).
- **Oturum sonunda otomatik**: vadesi gelen kelimeler `tools/srs.py grade` ile işlenir, yeni kelimeler `srs.py add` ile eklenir, tekrarlayan hatalar `data/mistakes.md`'ye eklenir, gün `srs.py log` ile seriye yazılır. Yani Claude Code'daki `/start-session` ile aynı veriyi paylaşır.
- **Kayıtlar**: `memory/sessions/*.json` (tam konuşma + rapor), `memory/stats.json` (günlük konuşma dakikası).
- **Senaryolar**: `scenarios.json` (chapter'a göre açılır). Yeni senaryo eklemek için aynı formatta bir satır ekle.

## Ayarlar (.env)

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `ANTHROPIC_API_KEY` | – | Zorunlu |
| `COACH_MODEL` | `claude-opus-5-5` | Daha ucuz/hızlı istersen `claude-sonnet-5-5` |
| `COACH_FALLBACK` | `1` | Claude bir isteği reddederse sunucu tarafında yedek modele geçer. Kapatmak için `0` |
| `COACH_PORT` | `8765` | |

Maliyet: sohbet turları düşük "effort" ile çalışır; 15 dakikalık bir oturum genelde birkaç sent'tir.

## Sınırlar

- Telaffuzu doğrudan dinlemez (Claude ses almaz). Ses tanımanın yanlış duyduğu kelimeler raporda "Telaffuza dikkat" olarak çıkar.
- Sunucuyu oturum ortasında kapatırsan o oturum kaybolur (bitmiş oturumlar kayıtlı kalır).
