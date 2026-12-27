# Zero v3.0 — Kurulum ve Kullanım Rehberi

**Zero**, bilgisayarınızı (Linux, Windows veya macOS) gerçek zamanlı Türkçe sesli komutlarla yönetebilen, ekranınızı görebilen, YouTube/tarayıcı/uygulama/ses/dosya/komut/not/zamanlayıcı/siber güvenlik araçlarını çalıştırabilen bağımsız masaüstü yapay zeka asistanıdır.

---

## Gereksinimler
- **Node.js 18 veya üzeri** ([nodejs.org](https://nodejs.org))
- **Python 3** *(ekran kaydırma, tıklama ve klavye kontrolü için; Windows/macOS'ta opsiyonel olarak `pip install pyautogui`)*
- Ücretsiz **Google Gemini API Anahtarı** ([aistudio.google.com/apikey](https://aistudio.google.com/apikey))

---

## Hızlı Kurulum (Herhangi Bir Bilgisayarda)

### Linux / macOS
1. Klasörde terminal açın ve kurulum dosyasını çalıştırın:
   ```bash
   chmod +x kurulum.sh
   ./kurulum.sh
   ```
2. Kurulum sırasında sizden **`GEMINI_API_KEY`** anahtarınız ve **adınız** (`USER_NAME`) istenecektir. (İsterseniz sonradan `.env` dosyasını düzenleyerek de ekleyebilirsiniz.)
3. Kurulum bitince:
   - Arka plan sunucusu (`zerotrace-voice.service`) otomatik kurulup başlar.
   - Bilgisayar her açıldığında Zero'nun otomatik başlayıp **"Hoş geldin!"** demesi için `~/.config/autostart/zero.desktop` eklenir.
   - Masaüstündeki **`Zero`** ikonuna çift tıklayarak (veya `./ac.sh` ile) hemen açabilirsiniz.

### Windows (10 / 11)
1. **`kurulum.bat`** dosyasına çift tıklayın.
2. Açılan **`.env`** dosyasına `GEMINI_API_KEY=` satırına API anahtarınızı ve `USER_NAME=` satırına adınızı yazıp kaydedin.
3. Kurulum otomatik olarak Masaüstüne ve Windows Başlangıç (Startup) klasörüne **Zero** kısayolunu ekler ve uygulamayı başlatır.

---

## `.env` Dosyası Ayarları
Proje klasöründeki `.env.example` dosyasını `.env` olarak kopyalayıp şu alanları dilediğiniz gibi özelleştirebilirsiniz:

| Değişken | Açıklama |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio'dan alınan ücretsiz API anahtarı *(zorunlu)* |
| `USER_NAME` | Zero'nun açılışta size hitap edeceği isim (ör. `Taha`) |
| `WELCOME_GREETING` | `true` ise PC/uygulama açılınca sesli *"Hoş geldin..."* der |
| `AUTO_START_VOICE` | `true` ise uygulama açılır açılmaz mikrofon otomatik dinlemeye geçer |
| `DEFAULT_ENGINE` | `local` (yüksek kotalı Gemini 2.5 Flash + Doğal Türkçe Ses) veya `live` (`gemini-live-1` WebRTC) |
| `NEURAL_VOICE` | `emel` (Doğal Kadın Türkçe) veya `ahmet` (Doğal Erkek Türkçe) |
| `PROJECTS_DIR` | Projelerinizin bulunduğu klasör (boş bırakılırsa otomatik bulunur) |

---

## Örnek Sesli Komutlar
- **Tarayıcı & YouTube:** *"YouTube'da lofi müzik aç"*, *"Videoyu büyüt / tam ekran yap"*, *"Videoyu durdur"*, *"Devam ettir"*, *"Aşağı in"*, *"Yukarı çık"*, *"Google'da ... ara"*
- **Ekran Görme & Tıklama:** *"Ekranımı izle"*, *"Ekranıma bir bak"*, *"Ekran görüntüsü kaydet"*, *"Ekran izlemeyi kapat"*, *"Şuraya tıkla"*
- **Zero'nun Kendi Ayarları:** *"Sesini Ahmet yap"*, *"Hızlı komut moduna geç"*, *"Kod mentoru moduna geç"*, *"Yüzen küreyi gizle/göster"*, *"Yeni sohbet aç"*, *"Mikrofonumu kapat"*, *"Kendini kapat"*
- **Günlük Verimlilik:** *"Çalışma modunu aç"*, *"25 dakika Pomodoro kur"*, *"Not al: ..."*, *"Yapılacaklara ekle: ..."*, *"Bunu unutma: ..."*, *"Sohbeti dışa aktar"*
- **Sistem & Güvenlik:** *"Sesi yüzde 50 yap"*, *"RAM ve IP durumunu söyle"*, *"Açık portları tara"*, *"github.com domain SSL bilgisini kontrol et"*, *"Git taraması yap"*, *"Ekranı kilitle"*

## Kısayollar
- **`Alt + Space`** *(her uygulamadayken global)*: Mikrofonu aç/kapat veya Zero konuşurken sözünü kes.
- **Yüzen Küre:** Tek tık = Mikrofon Aç/Kapat · Çift tık = Ana pencereyi öne getir.
