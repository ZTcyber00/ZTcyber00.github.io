<?php
session_start();
include 'db.php';

// Hata yakalama ile illeri çek
try {
    $iller = $conn->query("SELECT * FROM Iller ORDER BY il_adi ASC")->fetchAll(PDO::FETCH_ASSOC);
} catch (PDOException $e) {
    $iller = [];
}

// Profil Resmi Ayarı
$profil_resmi = !empty($_SESSION['profil_resmi']) ? "uploads/".$_SESSION['profil_resmi'] : "uploads/varsayilan.png";

// HOŞGELDİNİZ EKRANI KONTROLÜ
$show_welcome = !isset($_SESSION['welcome_seen']);
if ($show_welcome) {
    $_SESSION['welcome_seen'] = true;
}

// --- İSTATİSTİKLER (Sadece Yönetici Görür) ---
$saha_sayisi = 0; $kullanici_sayisi = 0; $rezervasyon_sayisi = 0; $sehir_sayisi = 0;
if (isset($_SESSION['rol']) && $_SESSION['rol'] == 'yonetici') {
    try {
        $stmt = $conn->query("SELECT COUNT(*) FROM Sahalar"); $saha_sayisi = $stmt->fetchColumn(); 
        $stmt = $conn->query("SELECT COUNT(*) FROM Kullanicilar"); $kullanici_sayisi = $stmt->fetchColumn(); 
        $stmt = $conn->query("SELECT COUNT(*) FROM Rezervasyonlar"); $rezervasyon_sayisi = $stmt->fetchColumn(); 
        $stmt = $conn->query("SELECT COUNT(DISTINCT T.il_id) FROM Sahalar S JOIN Tesisler T ON S.tesis_id = T.tesis_id"); $sehir_sayisi = $stmt->fetchColumn(); 
    } catch (PDOException $e) {}
}

// --- YORUMLARI ÇEK ---
$vitrin_yorumlar = [];
try {
    // MySQL için LIMIT kullanımı
    $sqlYorum = "SELECT Y.yorum_metni, Y.puan, K.ad, K.soyad, I.il_adi 
                 FROM Yorumlar Y
                 JOIN Kullanicilar K ON Y.kullanici_id = K.kullanici_id
                 JOIN Sahalar S ON Y.saha_id = S.saha_id
                 JOIN Tesisler T ON S.tesis_id = T.tesis_id
                 JOIN Iller I ON T.il_id = I.il_id
                 WHERE Y.puan >= 4 
                 ORDER BY Y.tarih DESC
                 LIMIT 10";
    $vitrin_yorumlar = $conn->query($sqlYorum)->fetchAll(PDO::FETCH_ASSOC);
} catch (Exception $e) {
    $vitrin_yorumlar = [];
}
?>

<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SANTRA - Anasayfa</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="index-styles.css">
</head>
<body class="d-flex flex-column min-vh-100">

    <?php if($show_welcome): ?>
    <div id="welcome-screen"><h1 class="welcome-text">SANTRA'YA HOŞGELDİNİZ</h1></div>
    <?php endif; ?>

    <div id="mascot-container" title="Bana dokunma!">
        <div class="mascot-body">
            <div class="mascot-eye left"><div class="mascot-pupil"></div></div>
            <div class="mascot-eye right"><div class="mascot-pupil"></div></div>
            <div class="mascot-mouth"></div>
        </div>
    </div>

    <button id="scrollTopBtn" title="Yukarı Çık"><i class="fas fa-arrow-up"></i></button>

    <div class="side-navbar" id="sideNavbar">
        <div class="menu-divider-toggle" id="menuHandle"></div>
        <div class="side-nav-links-wrapper">
            <a href="index.php" class="side-nav-link active">Ana Sayfa</a>
            <?php if(!isset($_SESSION['user_id'])): ?>
                <a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#musteriKayitModal">Üye Ol</a>
                <a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#isletmeKayitModal">İşletme Ol</a>
            <?php endif; ?>
            <a href="sahalar.php" class="side-nav-link">Sahalar</a>
            <a href="hakkimizda.php" class="side-nav-link">Hakkımızda</a>
            <a href="iletisim.php" class="side-nav-link">İletişim</a>
        </div>
    </div>

    <nav class="navbar navbar-expand-lg navbar-dark bg-black sticky-top border-bottom border-secondary" style="z-index: 1200;">
        <div class="container">
            <a class="navbar-brand fw-bold" href="index.php">
                <img src="uploads/halısaha.png" alt="SANTRA Logo" class="navbar-brand-logo">
                <span style="color: #006400; position: relative; top: -2px; font-size: 1.8rem; letter-spacing: 1px;">SANTRA</span>
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"><span class="navbar-toggler-icon"></span></button>
            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav mx-auto d-lg-none">
                    <li class="nav-item"><a class="nav-link active" href="index.php">Ana Sayfa</a></li>
                    <?php if(!isset($_SESSION['user_id'])): ?>
                        <li class="nav-item"><a class="nav-link text-success fw-bold" href="#" data-bs-toggle="modal" data-bs-target="#musteriKayitModal"><i class="fas fa-user-plus"></i> Üye Ol</a></li>
                        <li class="nav-item"><a class="nav-link text-warning" href="#" data-bs-toggle="modal" data-bs-target="#isletmeKayitModal"><i class="fas fa-briefcase"></i> İşletme Ol</a></li>
                    <?php endif; ?>
                    <li class="nav-item"><a class="nav-link" href="sahalar.php">Sahalar</a></li>
                    <li class="nav-item"><a class="nav-link" href="hakkimizda.php">Hakkımızda</a></li>
                    <li class="nav-item"><a class="nav-link" href="iletisim.php">İletişim</a></li>
                </ul>
                <div class="ms-auto">
                <?php if(isset($_SESSION['user_id'])): ?>
                    <div class="dropdown">
                        <a href="#" class="d-flex align-items-center text-white text-decoration-none dropdown-toggle" data-bs-toggle="dropdown">
                            <img src="<?php echo htmlspecialchars($profil_resmi); ?>" class="rounded-circle me-2 border border-success" width="35" height="35" style="object-fit:cover;" alt="Profil">
                            <span><?php echo htmlspecialchars($_SESSION['ad']); ?></span>
                        </a>
                        
                        <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark shadow">
                          
                     <?php if(isset($_SESSION['rol']) && $_SESSION['rol'] == 'yonetici'): ?>
    <li><a class="dropdown-item text-warning" href="admin.php">Yönetici Paneli</a></li>
<?php endif; ?>
                            
                           <?php if(isset($_SESSION['rol']) && $_SESSION['rol'] == 'isletme'): ?><li><a class="dropdown-item text-info" href="isletme_panel.php">İşletme Paneli</a></li><?php endif; ?>
                            <li><a class="dropdown-item" href="profil.php">Profilim</a></li>
                            <li><a class="dropdown-item" href="profil_kart.php">Kart Bilgilerim</a></li>
                            <li><a class="dropdown-item" href="favorilerim.php">Favorilerim</a></li> 
                            <li><a class="dropdown-item" href="gecmis_maclarim.php">Maçlarım</a></li>
                            <li><a class="dropdown-item" href="profil_sifre.php">Şifre Değiştir</a></li>
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item text-danger" href="cikis.php">Çıkış Yap</a></li>
                        </ul>
                    </div>
                <?php else: ?>
                    <button type="button" class="btn btn-outline-light me-2" data-bs-toggle="modal" data-bs-target="#loginModal"><i class="fas fa-sign-in-alt"></i> Giriş Yap</button>
                <?php endif; ?>
                </div>
            </div>
        </div>
    </nav>

    <div class="particles-container">
        <div class="particle"></div><div class="particle"></div><div class="particle"></div><div class="particle"></div>
        <div class="particle"></div><div class="particle"></div><div class="particle"></div><div class="particle"></div>
    </div>

    <div class="hero-section">
        <div class="container">
            <?php if(isset($_GET['msg']) && $_GET['msg'] == 'kayit_basarili'): ?>
                <div class="alert alert-success text-center mb-4 fw-bold animate-slide-down">Kayıt başarılı! Lütfen giriş yapınız.</div>
                <script>window.onload = function() { new bootstrap.Modal(document.getElementById('loginModal')).show(); }</script>
            <?php endif; ?>
            
            <img src="uploads/halısaha.png" alt="SANTRA" class="hero-logo rounded-circle" id="mainLogo">
            <h1 class="hero-title">Sahaya Çıkmaya <span class="text-success">Hazır Mısın?</span></h1>
            <p class="hero-subtitle">Şehrindeki en iyi halısahaları saniyeler içinde rezervasyon yap</p>

            <form action="sahalar.php" method="GET" class="search-capsule">
                <div class="search-section">
                    <i class="fas fa-map-marker-alt search-icon"></i>
                    <select name="il" id="il_secimi" class="search-select"><option value="">İl Seçiniz</option><?php foreach($iller as $il): ?><option value="<?php echo htmlspecialchars($il['il_id']); ?>"><?php echo htmlspecialchars($il['il_adi']); ?></option><?php endforeach; ?></select>
                </div>
                <div class="search-section">
                    <i class="fas fa-city search-icon"></i>
                    <select name="ilce" id="ilce_secimi" class="search-select"><option value="">Önce İl Seçiniz</option></select>
                </div>
                <div class="search-section">
                    <i class="fas fa-futbol search-icon"></i>
                    <select name="q" id="saha_secimi" class="search-select"><option value="">Saha Tipi (Hepsi)</option></select>
                </div>
                <div class="search-btn-container">
                    <button type="submit" class="search-btn"><i class="fas fa-search"></i></button>
                </div>
            </form>
        </div>
    </div>

    <?php include 'modals.php'; // Giriş modalı vs. burada ?>

    <?php if(isset($_SESSION['rol']) && $_SESSION['rol'] == 'yonetici'): ?>
    <section class="stats-section py-5">
        <div class="container">
            <div class="row text-center">
                <div class="col-md-3 col-6 mb-4"><div class="stat-card"><div class="stat-icon"><i class="fas fa-futbol"></i></div><h3 class="stat-number" data-target="<?php echo $saha_sayisi; ?>">0</h3><p class="stat-label">Kayıtlı Saha</p></div></div>
                <div class="col-md-3 col-6 mb-4"><div class="stat-card"><div class="stat-icon"><i class="fas fa-users"></i></div><h3 class="stat-number" data-target="<?php echo $kullanici_sayisi; ?>">0</h3><p class="stat-label">Mutlu Kullanıcı</p></div></div>
                <div class="col-md-3 col-6 mb-4"><div class="stat-card"><div class="stat-icon"><i class="fas fa-calendar-check"></i></div><h3 class="stat-number" data-target="<?php echo $rezervasyon_sayisi; ?>">0</h3><p class="stat-label">Rezervasyon</p></div></div>
                <div class="col-md-3 col-6 mb-4"><div class="stat-card"><div class="stat-icon"><i class="fas fa-city"></i></div><h3 class="stat-number" data-target="<?php echo $sehir_sayisi; ?>">0</h3><p class="stat-label">Şehir</p></div></div>
            </div>
        </div>
    </section>
    <?php endif; ?>

    <div class="container py-5">
        <div class="row">
            <div class="col-md-4 mb-4"><div class="flip-card-container" onclick="this.classList.toggle('flipped')"><div class="flip-card-inner"><div class="flip-card-front"><i class="fas fa-calendar-check fa-3x text-success mb-3"></i><h4>Kolay Rezervasyon</h4><p class="text-muted">7/24 online olarak dilediğin saatte yerini ayırt.</p></div><div class="flip-card-back"><h4>Hızlı & Pratik</h4><p>Sitemiz üzerinden şehrinizdeki en iyi sahaları listeleyebilir, boş saatleri anlık olarak görüntüleyip tek tıkla rezervasyonunuzu tamamlayabilirsiniz.</p></div></div></div></div>
            <div class="col-md-4 mb-4"><div class="flip-card-container" onclick="this.classList.toggle('flipped')"><div class="flip-card-inner"><div class="flip-card-front"><i class="fas fa-credit-card fa-3x text-success mb-3"></i><h4>Güvenli Ödeme</h4><p class="text-muted">Kredi kartı ile hızlı ve güvenli ödeme imkanı.</p></div><div class="flip-card-back"><h4>%100 Güvenli</h4><p>Tüm banka ve kredi kartlarıyla uyumlu, 256-bit SSL sertifikalı ödeme altyapımız sayesinde işlemlerinizi endişe etmeden gerçekleştirebilirsiniz.</p></div></div></div></div>
            <div class="col-md-4 mb-4"><div class="flip-card-container" onclick="this.classList.toggle('flipped')"><div class="flip-card-inner"><div class="flip-card-front"><i class="fas fa-users fa-3x text-success mb-3"></i><h4>Takımını Kur</h4><p class="text-muted">Ekipman kiralama ve diğer özelliklerle maç keyfini katla.</p></div><div class="flip-card-back"><h4>Maça Hazır Ol</h4><p>Eksik oyuncu derdine son! Oyuncu havuzundan yetenekli oyuncular bulun veya eldiven, krampon gibi ekipman kiralama seçeneklerini kullanın.</p></div></div></div></div>
        </div>
    </div>

    <section class="how-it-works py-5">
        <div class="container">
            <h2 class="text-center mb-5 section-title">Nasıl Çalışır?</h2>
            <div class="row">
                <div class="col-md-3 text-center mb-4"><div class="step-card"><div class="step-number">1</div><i class="fas fa-search fa-3x mb-3"></i><h5>Saha Ara</h5><p>İstediğin şehir ve bölgede saha bul</p></div></div>
                <div class="col-md-3 text-center mb-4"><div class="step-card"><div class="step-number">2</div><i class="fas fa-clock fa-3x mb-3"></i><h5>Saat Seç</h5><p>Uygun saati seç ve rezerve et</p></div></div>
                <div class="col-md-3 text-center mb-4"><div class="step-card"><div class="step-number">3</div><i class="fas fa-credit-card fa-3x mb-3"></i><h5>Ödeme Yap</h5><p>Güvenli ödeme sistemiyle öde</p></div></div>
                <div class="col-md-3 text-center mb-4"><div class="step-card"><div class="step-number">4</div><i class="fas fa-check-circle fa-3x mb-3"></i><h5>Sahada Ol!</h5><p>Rezervasyonunu tamamla ve sahada buluş</p></div></div>
            </div>
        </div>
    </section>

    <section class="testimonials py-5">
        <div class="container">
            <h2 class="text-center mb-5 section-title">Kullanıcılarımız Ne Diyor?</h2>
            <div class="testimonial-slider">
                <div class="testimonial-track">
                    <?php if(!empty($vitrin_yorumlar)): ?>
                        <?php foreach($vitrin_yorumlar as $y): ?>
                        <div class="testimonial-card">
                            <div class="testimonial-stars"><?php for($i=0; $i<$y['puan']; $i++) echo '<i class="fas fa-star"></i>'; ?></div>
                            <p>"<?php echo htmlspecialchars($y['yorum_metni']); ?>"</p>
                            <div class="testimonial-author"><strong><?php echo htmlspecialchars($y['ad'] . ' ' . substr($y['soyad'], 0, 1) . '.'); ?></strong><span><?php echo htmlspecialchars($y['il_adi']); ?></span></div>
                        </div>
                        <?php endforeach; ?>
                    <?php else: ?>
                        <div class="testimonial-card"><div class="testimonial-stars"><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i></div><p>"Harika bir platform! Artık saha bulmak için saatlerce aramıyorum."</p><div class="testimonial-author"><strong>Ahmet Y.</strong><span>İstanbul</span></div></div>
                        <div class="testimonial-card"><div class="testimonial-stars"><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i></div><p>"Ödeme sistemi çok güvenli. Tavsiye ederim."</p><div class="testimonial-author"><strong>Mehmet K.</strong><span>Ankara</span></div></div>
                        <div class="testimonial-card"><div class="testimonial-stars"><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i></div><p>"Her hafta buradan rezervasyon yapıyorum."</p><div class="testimonial-author"><strong>Can D.</strong><span>İzmir</span></div></div>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </section>

    <?php include 'footer.php'; ?>

    <div class="modal fade" id="musteriKayitModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content bg-dark text-white border-secondary">
                <div class="modal-header border-secondary">
                    <h5 class="modal-title text-success">Müşteri Kaydı</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div id="msgMusteri"></div>
                    
                    <form id="formMusteriKayit">
                        <input type="hidden" name="islem" value="kayit_baslat">
                        <input type="hidden" name="rol" value="musteri">
                        <div class="row g-2 mb-2">
                            <div class="col"><input type="text" name="ad" class="form-control bg-secondary text-white border-0" placeholder="Ad" required></div>
                            <div class="col"><input type="text" name="soyad" class="form-control bg-secondary text-white border-0" placeholder="Soyad" required></div>
                        </div>
                        <input type="email" name="eposta" class="form-control bg-secondary text-white border-0 mb-2" placeholder="E-posta" required>
                        <input type="text" name="telefon" class="form-control bg-secondary text-white border-0 mb-2" placeholder="Telefon" required>
                        <input type="password" name="sifre" class="form-control bg-secondary text-white border-0 mb-3" placeholder="Şifre" required>
                        <button type="submit" class="btn btn-success w-100 fw-bold">KAYIT OL</button>
                    </form>

                    <form id="formMusteriKod" style="display:none;">
                        <input type="hidden" name="islem" value="kod_dogrula">
                        <input type="hidden" name="eposta" id="musteriDogrulamaEmail">
                        <div class="text-center">
                            <p class="text-muted small">Mailinize gelen kodu giriniz:</p>
                            <input type="text" name="kod" class="form-control text-center fs-3 fw-bold mb-3 letter-spacing-2" maxlength="6" placeholder="______" required>
                            <button type="submit" class="btn btn-success w-100">ONAYLA VE GİRİŞ YAP</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>

    <div class="modal fade" id="isletmeKayitModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content bg-dark text-white border-secondary">
                <div class="modal-header border-secondary">
                    <h5 class="modal-title text-info">İşletme Kaydı</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div id="msgIsletme"></div>
                    
                    <form id="formIsletmeKayit">
                        <input type="hidden" name="islem" value="kayit_baslat">
                        <input type="hidden" name="rol" value="isletme">
                        <div class="row g-2 mb-2">
                            <div class="col"><input type="text" name="ad" class="form-control bg-secondary text-white border-0" placeholder="Yetkili Adı" required></div>
                            <div class="col"><input type="text" name="soyad" class="form-control bg-secondary text-white border-0" placeholder="Soyad" required></div>
                        </div>
                        <input type="email" name="eposta" class="form-control bg-secondary text-white border-0 mb-2" placeholder="İşletme E-posta" required>
                        <input type="text" name="telefon" class="form-control bg-secondary text-white border-0 mb-2" placeholder="Telefon" required>
                        <input type="password" name="sifre" class="form-control bg-secondary text-white border-0 mb-3" placeholder="Şifre" required>
                        <button type="submit" class="btn btn-info w-100 fw-bold">KAYIT OL</button>
                    </form>

                    <form id="formIsletmeKod" style="display:none;">
                        <input type="hidden" name="islem" value="kod_dogrula">
                        <input type="hidden" name="eposta" id="isletmeDogrulamaEmail">
                        <div class="text-center">
                            <p class="text-muted small">İşletme mailine gelen kodu giriniz:</p>
                            <input type="text" name="kod" class="form-control text-center fs-3 fw-bold mb-3" maxlength="6" required>
                            <button type="submit" class="btn btn-info w-100">ONAYLA</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script src="index-script.js"></script> 
    
    <script>
        // GENEL KAYIT FONKSİYONU
        function kayitIslemi(formID, kodFormID, msgDivID, emailInputID) {
            $(formID).on('submit', function(e) {
                e.preventDefault(); 
                
                var btn = $(this).find('button');
                var orjText = btn.text();
                btn.text('İşleniyor...').prop('disabled', true);

                var formData = new FormData(this);

                fetch('kayit_ajax.php', { method: 'POST', body: formData })
                .then(response => response.json())
                .then(data => {
                    if (data.status === 'success') {
                        // Başarılı: Formu gizle, kod ekranını aç
                        $(formID).slideUp();
                        $(kodFormID).slideDown();
                        $(emailInputID).val(data.eposta); 
                        $(msgDivID).html('<div class="alert alert-success py-1">Kod gönderildi!</div>');
                    } else {
                        // Hata
                        $(msgDivID).html('<div class="alert alert-danger py-1">' + data.message + '</div>');
                        btn.text(orjText).prop('disabled', false);
                    }
                })
                .catch(error => {
                    console.error('Hata:', error);
                    $(msgDivID).html('<div class="alert alert-danger">Sunucu hatası!</div>');
                    btn.text(orjText).prop('disabled', false);
                });
            });
        }

        // GENEL KOD DOĞRULAMA FONKSİYONU
        function kodDogrulamaIslemi(formID, msgDivID) {
            $(formID).on('submit', function(e) {
                e.preventDefault();
                
                var btn = $(this).find('button');
                btn.text('Kontrol ediliyor...').prop('disabled', true);

                var formData = new FormData(this);

                fetch('kayit_ajax.php', { method: 'POST', body: formData })
                .then(response => response.json())
                .then(data => {
                    if (data.status === 'success') {
                        $(msgDivID).html('<div class="alert alert-success">Başarılı! Yönlendiriliyorsunuz...</div>');
                        setTimeout(function() {
                            window.location.href = data.redirect;
                        }, 1500);
                    } else {
                        $(msgDivID).html('<div class="alert alert-danger">' + data.message + '</div>');
                        btn.text('TEKRAR DENE').prop('disabled', false);
                    }
                })
                .catch(error => console.error('Hata:', error));
            });
        }

        // --- YENİ EKLENEN GİRİŞ YAP FONKSİYONU ---
        // modals.php içindeki formun ID'si 'formGiris' olmalı!
      function girisIslemi() {
    $('body').on('submit', '#formGiris', function(e) {
        e.preventDefault();
        
        var form = $(this);
        var btn = form.find('button[type="submit"]');
        var orjText = btn.text();
        
        // Modal içindeki .msg-login div'ini bul (form dışında)
        var msgDiv = $('#loginModal').find('.msg-login');
        
        // Eğer yoksa oluştur
        if(msgDiv.length === 0) {
            $('#loginModal .modal-body').prepend('<div class="msg-login mb-3"></div>');
            msgDiv = $('#loginModal').find('.msg-login');
        }
        
        msgDiv.empty(); // Önceki mesajları temizle
        btn.text('Giriş Yapılıyor...').prop('disabled', true);

        var formData = new FormData(this);

        fetch('giris_ajax.php', { method: 'POST', body: formData })
        .then(response => {
            console.log('Response status:', response.status); // Debug
            if (!response.ok) {
                throw new Error('HTTP Hatası: ' + response.status);
            }
            return response.json();
        })
        .then(data => {
            console.log('Gelen veri:', data); // Debug - tarayıcı konsolunda göreceksiniz
            
            if (data.status === 'success') {
                msgDiv.html('<div class="alert alert-success py-2">Giriş başarılı! Yönlendiriliyorsunuz...</div>');
                setTimeout(function() {
                    window.location.href = data.redirect;
                }, 1000);
            } else {
                // HATA MESAJI GÖSTER
                msgDiv.html('<div class="alert alert-danger py-2">' + data.message + '</div>');
                btn.text(orjText).prop('disabled', false);
            }
        })
        .catch(error => {
            console.error('Fetch Hatası:', error);
            msgDiv.html('<div class="alert alert-danger py-2">Bağlantı hatası! Lütfen tekrar deneyin.</div>');
            btn.text(orjText).prop('disabled', false);
        });
    });
}

    // Fonksiyonları Başlat
    $(document).ready(function() {
        // Müşteri Kayıt
        kayitIslemi('#formMusteriKayit', '#formMusteriKod', '#msgMusteri', '#musteriDogrulamaEmail');
        kodDogrulamaIslemi('#formMusteriKod', '#msgMusteri');

        // İşletme Kayıt
        kayitIslemi('#formIsletmeKayit', '#formIsletmeKod', '#msgIsletme', '#isletmeDogrulamaEmail');
        kodDogrulamaIslemi('#formIsletmeKod', '#msgIsletme');

        // Giriş İşlemi
        girisIslemi();
    });
</script>
</body>
</html> 