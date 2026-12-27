# ZeroTrace-Voice

Taha Yasin Aksin (**ZeroTrace**) için **Gemini Live 1 (`gemini-live-1`, Live Interactions API `v1beta` + WebRTC)** tabanlı, Türkçe gerçek zamanlı sesli Antigravity & `Projelerim` kontrol merkezi.

## Özellikler
- **Gerçek Zamanlı Çift Yönlü Ses (WebRTC):** Tarayıcı içi doğal yankı engelleme (`echoCancellation`), gürültü azaltma (`noiseSuppression`) ve düşük gecikmeli konuşma.
- **Güvenli Kısa Ömürlü Token (`auth_tokens`):** `GEMINI_API_KEY` yalnızca yerel Node.js sunucusunda kalır; tarayıcıya sadece oturuma özel geçici token gönderilir.
- **Metin Barge-In (`mode: "immediate"`):** Konuşurken aynı zamanda metin yazarak asistanın sözünü anında kesip yeni komut verebilirsin.
- **Antigravity & Projelerim Araç Köprüsü (Function Calling):**
  - `list_projects` — `~/Desktop/Projelerim` klasöründeki tüm projeleri tarar.
  - `inspect_project` — Seçilen projenin klasör ağacını ve README özetini çıkarır.
  - `read_project_file` — Proje içindeki kaynak dosyaları güvenli (salt-okunur) biçimde okur.
  - `list_project_reports` — 9 Antigravity proje sohbetinin durumunu kontrol eder.
  - `get_conversation_report` — Proje sohbetlerindeki son analiz raporlarını okuyup sesli özetler.
  - `create_project_conversation` — Antigravity canlı API ortam değişkenleri bağlıysa yeni proje sohbeti başlatır.
  - `google_search` — Güncel web aramaları.

## Kurulum ve Çalıştırma
1. `.env.example` dosyasını `.env` olarak kopyala ve [Google AI Studio](https://aistudio.google.com/apikey) üzerinden ücretsiz alacağın `GEMINI_API_KEY` anahtarını ekle:
   ```bash
   cp .env.example .env
   nano .env
   ```
2. Uygulamayı başlat:
   ```bash
   ./baslat.sh
   ```
3. Tarayıcıda **`http://127.0.0.1:5173`** adresini aç, **"Sesli Bağlantıyı Başlat"** butonuna tıkla ve Türkçe konuş!

### Örnek Sesli Komutlar
- *"Projelerim klasöründe hangi projeler var?"*
- *"wifiway projesinin analiz raporunu kısaca özetle."*
- *"SANTRA projesinde hangi hatalar veya güvenlik bulguları çıkmış?"*
- *"FileConverter projesinin klasör yapısına bak."*
