# OFP — Web & Masaüstü

OFP Android uygulamasının web ve masaüstü sürümünün iskeleti. Android kaynak
kodu ve gerçek Supabase erişimi bu oturumda paylaşılmadığı için (bkz. "Bilinen
eksikler" altında), mimari PRD'deki kararlara göre kuruldu ve **mock veri
modunda tamamen çalışır durumda**. Android kaynağı ve Supabase bilgileri
verildiğinde tek yapılması gereken `src/lib/db.ts` + `.env` dosyasını
gerçek şemaya göre güncellemek — bileşenlerin hiçbiri Supabase'e doğrudan
bağlı değil, hepsi `src/lib/dataSource.ts` üzerinden geçiyor.

## Kurulum

```bash
npm install
cp .env.example .env   # VITE_USE_MOCK_DATA=true ile mock veride çalışır
npm run dev
```

Gerçek Supabase'e bağlanmak için `.env` içine `VITE_SUPABASE_URL` /
`VITE_SUPABASE_ANON_KEY` girip `VITE_USE_MOCK_DATA=false` yapmak yeterli
(service_role anahtarı asla buraya girilmemeli).

### Masaüstü (Tauri)

```bash
npm run tauri dev
```

Bunun çalışması için sisteminizde Rust + Tauri ön koşulları kurulu olmalı
(https://tauri.app/start/prerequisites/). `src-tauri/` bu ortamda derlenip
test edilmedi — ilk çalıştırmada `cargo` hata verirse muhtemelen plugin
sürümleri/izin (capability) adları küçük düzeltme ister.

**Eksik:** `src-tauri/icons/` klasörü yok. Bundle almadan önce:
```bash
npx tauri icon path/to/logo.png
```

## Build

Build komutunu bilinçli olarak çalıştırmadım — kontrolü sizde
(`npm run build`, masaüstü için `npm run tauri build`).

## Mimari kararları

- **Vite + React + TypeScript**, Tailwind (koyu tema, tek accent renk).
- **Zustand**: `player`, `user`, `library`, `playlist`, `settings`, `ui`
  store'ları — bileşenler ince seçicilerle (selector) abone olur, player tık
  saniyede güncellense bile sadece ilgili bileşenler render olur.
- **Framer Motion**: onboarding/mod ekranı geçişleri, Now Playing kapak swipe,
  playlist sürükle-bırak sıralama (`Reorder.Group`).
- **react-window**: 40+ şarkılık listelerde sanallaştırma.
- **Tauri v2** masaüstü kabuğu: sistem tepsisi, medya tuşları (global
  shortcut → `media-key` event), bildirimler, klasör tarayarak yerel müzik
  ekleme. Web'de bunların hiçbiri yok, `src/lib/platform.ts` `isTauri()` ile
  ayrım yapıyor; web'de `src/lib/fsAccess.ts` File System Access API /
  `<input type=file>` fallback'ine düşüyor.
- **Mod motoru** (`src/lib/moodEngine.ts`): `Song.moodTags` ile seçilen modun
  `matchTags`'i kesişmiyorsa şarkı listeye asla girmiyor (rastgele doldurma
  yok). Yerel dosyalardan ID3 okunmadığı için (aşağıda) onlar şu an hiçbir
  moda eşleşmiyor.
- **Dinleme istatistiği spam koruması** (`src/lib/dataSource.ts`): minimum 20
  saniye dinleme + aynı şarkı için ardışık sayımlar arasında 60 saniye
  bekleme şartı.

## Bilinen eksikler / bir sonraki adımlar

1. **Android kaynak kodu paylaşılmadı** — davranış kararları (mod sistemi,
   kullanıcı adı akışı, playlist mantığı) PRD metninden türetildi. Kaynak
   gelince karşılaştırıp uyumsuzluk varsa düzeltilmeli.
2. **Gerçek Supabase şeması doğrulanmadı** — `src/lib/db.ts` içindeki tablo/
   kolon adları (`songs`, `playlists`, `playlist_songs`, `listening_events`,
   `song_statistics`) PRD'nin önerisi, "UNVERIFIED" olarak işaretli.
   `usernames` tablosuna sadece referans verildi, şema değişikliği
   önerilmedi/yapılmadı.
3. **ID3 etiketi okuma yok** — kullanıcının eklediği yerel dosyalarda
   sanatçı/tür "Bilinmeyen" gelir, bu yüzden mod eşleştirmesine girmezler.
4. **Online şarkılarda gerçek ses kaynağı yok** — mock katalogda
   `remoteUrl: null`; Supabase Storage bağlanınca `dataSource.ts` gerçek
   URL'leri döndürecek şekilde güncellenmeli, o zaman Now Playing otomatik
   çalmaya başlar (arayüz zaten hazır, "ses backend bağlanınca oynatılabilir"
   notu kaldırılabilir).
5. Rust tarafı (`src-tauri/`) bu ortamda derlenmedi; ilk `cargo` çalıştırmada
   küçük API/izin düzeltmeleri gerekebilir.
6. Yerel kütüphane (blob: URL'ler) sayfa yenilemesinde kalıcı değil — sadece
   favoriler/geçmiş/playlist id'leri kalıcı. Masaüstünde gerçek dosya yolu
   kullanıldığı için bu sınır sadece web'de var.

## Klasör yapısı

```
src/
  components/  layout, onboarding, player, settings, common bileşenler
  pages/       rotalara karşılık gelen sayfalar
  store/       zustand store'ları
  lib/         Supabase, mock veri, mod motoru, dosya erişimi, platform köprüsü
  hooks/       debounce, infinite scroll, song çözümleme
  types/       domain tipleri
src-tauri/     Tauri masaüstü kabuğu (Rust)
```
