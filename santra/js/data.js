window.SANTRA_DATA = {
  repoUrl: "https://github.com/ZTcyber00/santra",
  portfolioUrl: "https://ztcyber00.github.io",
  zipUrl: "downloads/zips/santra-source-preview.zip",
  email: "tahaaksin@gmail.com",

  ui: {
    tr: {
      nav: {
        home: "Anasayfa",
        pitches: "Sahalar & Demo",
        modules: "Modüller & Kod",
        setup: "Kurulum & Hakkında",
      },
      home: {
        badge: "SANTRA · Halı Saha Rezervasyon & Tesis Yönetim Sistemi",
        title: "SANTRA'ya Hoş Geldiniz",
        lead:
          "İl ve ilçe bazlı anlık halı saha arama, müsait saat seçimi, ödeme akışı, oyuncu profili, işletme ve yönetici panellerini tek çatıda toplayan uçtan uca PHP + MySQL rezervasyon platformu.",
        ctaDemo: "Sahaları & Demoyu Dene →",
        ctaCode: "Kaynak Kodları İncele",
        ctaZip: "Kaynak Önizleme (.zip)",
        bookingTitle: "Hızlı Rezervasyon Simülatörü",
        bookingCity: "Şehir / Bölge",
        bookingPitch: "Halı Saha",
        bookingSlot: "Müsait Saat Dilimleri",
        bookingBtn: "Demo Rezervasyon Oluştur",
        bookingPickSlot: "Lütfen önce müsait bir saat seç.",
        bookingOk: "Demo rezervasyon oluşturuldu! Gerçek sistemde ödeme (odeme.php) ve e-posta onayına yönlendirilir.",
        stats: [
          { value: "3 Panel", label: "Müşteri · İşletme · Admin" },
          { value: "40+", label: "PHP & AJAX Modülü" },
          { value: "AJAX", label: "Anlık İl/İlçe & Saat" },
          { value: "SMTP", label: "PHPMailer Doğrulama" },
        ],
        featuredTitle: "Öne Çıkan Sahalar",
        featuredAll: "Tüm Sahalar →",
      },
      pitches: {
        title: "Sahalar & İnteraktif Demo",
        subtitle:
          "Santra'daki gerçek tesis görselleriyle saha vitrini. Bir sahanın saatine tıklayıp anlık rezervasyon deneyimini test edebilirsin.",
        bookBtn: "Saat Seç & Dene",
        perHour: "₺ / saat",
      },
      modules: {
        title: "Modüller, Paneller & Kaynak Kod",
        subtitle:
          "Santra 3 farklı kullanıcı rolüyle çalışır. Aşağıda sistem mimarisini ve gerçek PHP/JS kaynak kodlarını satır numaralı olarak inceleyebilirsin.",
        rolesTitle: "Sistem Panelleri",
        filesTitle: "Gerçek Kaynak Dosyaları (Güvenli Önizleme)",
        filesHint: "Veritabanı/SMTP kimlik bilgileri içeren dosyalar güvenlik gereği hariç tutulmuştur. Bir dosyaya tıklayarak kodunu incele.",
        copyBtn: "Kopyala",
        copiedBtn: "Kopyalandı",
        downloadFile: "İndir",
        downloadZip: "Tüm Önizleme Dosyaları (.zip)",
        roles: [
          {
            badge: "OYUNCU / MÜŞTERİ",
            title: "Müşteri Deneyimi",
            items: [
              "İl → İlçe → Saha → Saat AJAX akışı (sahalar.php)",
              "Ödeme ekranı ve rezervasyon iptali (odeme.php, rezervasyon_iptal.php)",
              "Favori sahalar, geçmiş maçlar, kart ve profil yönetimi",
              "PHPMailer ile e-posta doğrulama ve şifre sıfırlama",
            ],
          },
          {
            badge: "İŞLETME SAHİBİ",
            title: "İşletme Paneli",
            items: [
              "Tesis ve halı saha ekleme / düzenleme (isletme_panel.php)",
              "Gelen rezervasyonları anlık takip etme",
              "Saha görseli yükleme ve fiyat/saat yönetimi",
              "Özel işletme kayıt akışı (kayit_isletme.php)",
            ],
          },
          {
            badge: "YÖNETİCİ (ADMIN)",
            title: "Yönetici Kontrol Merkezi",
            items: [
              "Tüm tesis, saha, kullanıcı ve rezervasyon denetimi (admin.php)",
              "Ekipman & tesis özellik yönetimi (admin_ekipmanlar.php)",
              "Genel istatistik özeti (saha, kullanıcı, şehir, rezervasyon)",
              "Veritabanı tablo bakım araçları",
            ],
          },
        ],
      },
      setup: {
        title: "Kurulum & Hakkında",
        subtitle: "Santra bir PHP + MySQL uygulamasıdır. Yerel bilgisayarda (XAMPP / Laragon) 3 adımda çalıştırılabilir.",
        devTitle: "Geliştirici",
        devText:
          "Santra, Fırat Üniversitesi Dijital Adli Bilişim Mühendisliği öğrencisi Taha Yasin Aksin (ZeroTrace) tarafından geliştirilmiş tam kapsamlı halı saha rezervasyon projesidir.",
        portfolioBtn: "ZeroTrace Portfolyosuna Git ↗",
        githubBtn: "GitHub Deposu ↗",
        stepsTitle: "Yerel Kurulum Adımları (XAMPP / PHP + MySQL)",
        steps: [
          {
            title: "1. Proje dosyalarını htdocs içine kopyala",
            cmd: "# XAMPP kuruluysa proje klasörünü şuraya taşı:\nC:\\xampp\\htdocs\\santra\\",
          },
          {
            title: "2. MySQL veritabanını oluştur ve db.php ayarını yap",
            cmd: "# phpMyAdmin üzerinden veritabanını oluştur\n# db.php içindeki host, dbname, username, password bilgilerini gir",
          },
          {
            title: "3. Apache & MySQL'i başlat ve tarayıcıdan aç",
            cmd: "http://localhost/santra/index.php",
          },
        ],
      },
    },

    en: {
      nav: {
        home: "Home",
        pitches: "Pitches & Demo",
        modules: "Modules & Code",
        setup: "Setup & About",
      },
      home: {
        badge: "SANTRA · Pitch Booking & Facility Management System",
        title: "Welcome to SANTRA",
        lead:
          "An end-to-end PHP + MySQL turf pitch booking platform featuring city/district AJAX filtering, live time-slot selection, checkout flow, player profiles, facility owner dashboards, and admin control.",
        ctaDemo: "Try Pitches & Demo →",
        ctaCode: "Inspect Source Code",
        ctaZip: "Source Preview (.zip)",
        bookingTitle: "Quick Booking Simulator",
        bookingCity: "City / Region",
        bookingPitch: "Football Pitch",
        bookingSlot: "Available Time Slots",
        bookingBtn: "Create Demo Booking",
        bookingPickSlot: "Please select an available time slot first.",
        bookingOk: "Demo booking confirmed! In the live PHP app this proceeds to checkout (odeme.php) and email confirmation.",
        stats: [
          { value: "3 Panels", label: "Player · Owner · Admin" },
          { value: "40+", label: "PHP & AJAX Modules" },
          { value: "AJAX", label: "Live Slot Filtering" },
          { value: "SMTP", label: "PHPMailer Verification" },
        ],
        featuredTitle: "Featured Pitches",
        featuredAll: "All Pitches →",
      },
      pitches: {
        title: "Pitches & Interactive Demo",
        subtitle:
          "Showcase using real Santra pitch images. Pick a time slot on any pitch to test the booking workflow.",
        bookBtn: "Pick Slot & Try",
        perHour: "₺ / hr",
      },
      modules: {
        title: "Modules, Dashboards & Source Code",
        subtitle:
          "Santra supports 3 user roles. Explore the architecture and inspect real PHP/JS source files with line numbers below.",
        rolesTitle: "System Dashboards",
        filesTitle: "Real Source Files (Safe Preview)",
        filesHint: "Files containing DB/SMTP credentials are excluded for security. Click any file to inspect its code.",
        copyBtn: "Copy",
        copiedBtn: "Copied",
        downloadFile: "Download",
        downloadZip: "All Preview Files (.zip)",
        roles: [
          {
            badge: "PLAYER / CUSTOMER",
            title: "Customer Experience",
            items: [
              "City → District → Pitch → Slot AJAX flow (sahalar.php)",
              "Checkout & reservation cancellation (odeme.php, rezervasyon_iptal.php)",
              "Favorites, match history, saved cards & profile management",
              "PHPMailer email verification and password reset",
            ],
          },
          {
            badge: "FACILITY OWNER",
            title: "Business Dashboard",
            items: [
              "Add and manage facilities & pitches (isletme_panel.php)",
              "Track incoming bookings in real time",
              "Upload pitch imagery and manage pricing/slots",
              "Dedicated business registration flow (kayit_isletme.php)",
            ],
          },
          {
            badge: "ADMINISTRATOR",
            title: "Admin Control Center",
            items: [
              "Full oversight of facilities, pitches, users & bookings (admin.php)",
              "Equipment & amenity management (admin_ekipmanlar.php)",
              "Live platform counters (pitches, users, cities, bookings)",
              "Database schema maintenance helpers",
            ],
          },
        ],
      },
      setup: {
        title: "Setup & About",
        subtitle: "Santra is a PHP + MySQL web application that runs locally on XAMPP / Laragon in 3 steps.",
        devTitle: "Developer",
        devText:
          "Santra is a full-stack football pitch reservation system built by Taha Yasin Aksin (ZeroTrace), Digital Forensics Engineering student at Fırat University.",
        portfolioBtn: "Visit ZeroTrace Portfolio ↗",
        githubBtn: "GitHub Repository ↗",
        stepsTitle: "Local Setup Steps (XAMPP / PHP + MySQL)",
        steps: [
          {
            title: "1. Copy project folder into htdocs",
            cmd: "# Move the project directory into XAMPP htdocs:\nC:\\xampp\\htdocs\\santra\\",
          },
          {
            title: "2. Create MySQL database & configure db.php",
            cmd: "# Create the schema in phpMyAdmin\n# Update host, dbname, username, password in db.php",
          },
          {
            title: "3. Start Apache & MySQL and open in browser",
            cmd: "http://localhost/santra/index.php",
          },
        ],
      },
    },
  },

  pitches: [
    {
      id: "arena-merkez",
      name: "Santra Arena Merkez",
      city: "Elazığ · Merkez",
      price: 1400,
      img: "assets/pitches/saha-1.jpg",
      tags: ["Kapalı Saha", "Otopark", "Duş & Soyunma", "Kafeterya"],
      slots: [
        { time: "18:00", booked: true },
        { time: "19:00", booked: false },
        { time: "20:00", booked: false },
        { time: "21:00", booked: true },
        { time: "22:00", booked: false },
        { time: "23:00", booked: false },
      ],
    },
    {
      id: "yildiz-park",
      name: "Yıldız Park Halı Saha",
      city: "Bingöl · Merkez",
      price: 1200,
      img: "assets/pitches/saha-2.jpg",
      tags: ["LED Aydınlatma", "FIFA Çim", "Krampon Kiralama"],
      slots: [
        { time: "18:00", booked: false },
        { time: "19:00", booked: true },
        { time: "20:00", booked: false },
        { time: "21:00", booked: false },
        { time: "22:00", booked: true },
        { time: "23:00", booked: false },
      ],
    },
    {
      id: "yesil-vadi",
      name: "Yeşil Vadi Spor Tesisleri",
      city: "Elazığ · Ataşehir",
      price: 1350,
      img: "assets/pitches/saha-3.jpg",
      tags: ["7v7 Saha", "Tribün", "Canlı Skor", "Kafeterya"],
      slots: [
        { time: "18:00", booked: false },
        { time: "19:00", booked: false },
        { time: "20:00", booked: true },
        { time: "21:00", booked: false },
        { time: "22:00", booked: false },
        { time: "23:00", booked: true },
      ],
    },
    {
      id: "santra-complex",
      name: "Santra Pro Complex",
      city: "Elazığ · Üniversite",
      price: 1500,
      img: "assets/pitches/halisaha.png",
      tags: ["8v8 Geniş Saha", "Video Kayıt", "Otopark", "Wi-Fi"],
      slots: [
        { time: "18:00", booked: true },
        { time: "19:00", booked: false },
        { time: "20:00", booked: false },
        { time: "21:00", booked: false },
        { time: "22:00", booked: true },
        { time: "23:00", booked: false },
      ],
    },
  ],

  sourceFiles: [
    { name: "index.php", path: "downloads/src/index.php", size: "27.8 KB" },
    { name: "sahalar.php", path: "downloads/src/sahalar.php", size: "28.5 KB" },
    { name: "odeme.php", path: "downloads/src/odeme.php", size: "19.6 KB" },
    { name: "isletme_panel.php", path: "downloads/src/isletme_panel.php", size: "27.3 KB" },
    { name: "admin.php", path: "downloads/src/admin.php", size: "48.6 KB" },
    { name: "ajax_saat_getir.php", path: "downloads/src/ajax_saat_getir.php", size: "1.3 KB" },
    { name: "sahalar.js", path: "downloads/src/sahalar.js", size: "3.3 KB" },
    { name: "index-script.js", path: "downloads/src/index-script.js", size: "8.2 KB" },
  ],
};
