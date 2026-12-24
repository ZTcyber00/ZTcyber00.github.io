<?php
session_start();
include 'db.php';

if (!isset($_SESSION['user_id'])) { header("Location: giris.php"); exit; }
if (!isset($_POST['saha_id'])) { header("Location: sahalar.php"); exit; }

$user_id = $_SESSION['user_id'];
$saha_id = $_POST['saha_id'];
$tarih = $_POST['tarih'];
$saat = $_POST['saat'];
$saha_ucret = floatval($_POST['ucret']); // floatval ile sayıya çevirdik

$profil_resmi = !empty($_SESSION['profil_resmi']) ? "uploads/".$_SESSION['profil_resmi'] : "uploads/varsayilan.png";

// KULLANICININ KAYITLI KART BİLGİLERİNİ ÇEK
$kullanici = $conn->query("SELECT * FROM Kullanicilar WHERE kullanici_id = $user_id")->fetch(PDO::FETCH_ASSOC);

$stmt = $conn->prepare("SELECT S.saha_adi, T.tesis_adi, T.adres FROM Sahalar S JOIN Tesisler T ON S.tesis_id = T.tesis_id WHERE S.saha_id = ?");
$stmt->execute([$saha_id]);
$saha_bilgi = $stmt->fetch(PDO::FETCH_ASSOC);

// --- GÜNCELLENEN KISIM: EKİPMAN HESAPLAMA (ADETLİ) ---
$ekipman_toplam = 0;
$secilen_ekipmanlar_isimleri = [];
$ekipman_verileri = []; // ID ve Adet bilgisini tutacak dizi

if (isset($_POST['ekipman']) && is_array($_POST['ekipman'])) {
    foreach ($_POST['ekipman'] as $ekipman_id => $adet) {
        $adet = intval($adet);
        if ($adet > 0) { // Sadece adedi 0'dan büyük olanları işle
            $stmt_ekip = $conn->prepare("SELECT * FROM Ekipmanlar WHERE ekipman_id = ?");
            $stmt_ekip->execute([$ekipman_id]);
            $ekip = $stmt_ekip->fetch(PDO::FETCH_ASSOC);
            
            if ($ekip) {
                $birim_fiyat = $ekip['kiralama_ucreti'];
                $toplam_fiyat = $birim_fiyat * $adet;
                
                $ekipman_toplam += $toplam_fiyat;
                // Özet listesi için format: "Krampon (x2) - 100 ₺"
                $secilen_ekipmanlar_isimleri[] = $ekip['ekipman_adi'] . " (x" . $adet . ") - " . $toplam_fiyat . " ₺";
                
                // Form ile göndermek için ID ve Adet bilgisini sakla
                $ekipman_verileri[$ekipman_id] = $adet;
            }
        }
    }
}
$genel_toplam = $saha_ucret + $ekipman_toplam;
// -----------------------------------------------------
?>

<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SANTRA - Ödeme</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="style.css">
    <style>
        .navbar-brand { display: flex; align-items: center; gap: 6px; }
        .navbar-brand-logo { height: 45px; width: auto; object-fit: contain; }
        .payment-card { background-color: #1e1e1e; border: 1px solid #333; border-radius: 15px; padding: 30px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
        .summary-box { background-color: #121212; border: 1px solid #333; border-radius: 10px; padding: 20px; }
        .secure-badge { color: #28a745; font-size: 0.9rem; display: flex; align-items: center; }
        .credit-card-icon { font-size: 2rem; color: #fff; margin-right: 10px; }
        .total-price { font-size: 1.8rem; font-weight: bold; color: #28a745; }
        .sms-input { letter-spacing: 10px; font-size: 1.5rem; text-align: center; font-weight: bold; }
        
        #hataKutusu {
            position: fixed; top: 20px; left: 50%; transform: translateX(-50%); z-index: 9999;
            width: 90%; max-width: 500px; display: none; box-shadow: 0 5px 15px rgba(0,0,0,0.5);
        }
    </style>
</head>
<body class="d-flex flex-column min-vh-100">

    <div id="hataKutusu" class="alert alert-danger text-center fw-bold">
        <i class="fas fa-exclamation-circle me-2"></i> <span id="hataMetni"></span>
    </div>

    <nav class="navbar navbar-expand-lg navbar-dark bg-black sticky-top border-bottom border-secondary">
        <div class="container">
            <a class="navbar-brand fw-bold" href="index.php">
                <img src="uploads/halısaha.png" alt="SANTRA Logo" class="navbar-brand-logo">
                <span style="color: #006400;">SANTRA</span>
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"><span class="navbar-toggler-icon"></span></button>
            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav mx-auto">
                    <li class="nav-item"><a class="nav-link" href="index.php">Ana Sayfa</a></li>
                    <li class="nav-item"><a class="nav-link" href="sahalar.php">Sahalar</a></li>
                    <li class="nav-item"><a class="nav-link" href="hakkimizda.php">Hakkımızda</a></li>
                    <li class="nav-item"><a class="nav-link" href="iletisim.php">İletişim</a></li>
                </ul>
                <div class="dropdown">
                    <a href="#" class="d-flex align-items-center text-white text-decoration-none dropdown-toggle" data-bs-toggle="dropdown">
                        <img src="<?php echo $profil_resmi; ?>" class="rounded-circle me-2 border border-success" width="35" height="35" style="object-fit:cover;">
                        <span><?php echo $_SESSION['ad']; ?></span>
                    </a>
                    <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark shadow">
                        <?php if($_SESSION['rol'] == 'yonetici'): ?><li><a class="dropdown-item text-warning" href="admin.php">Yönetici Paneli</a></li><?php endif; ?>
                        <?php if($_SESSION['rol'] == 'isletme'): ?><li><a class="dropdown-item text-info" href="isletme_panel.php">İşletme Paneli</a></li><?php endif; ?>
                        <li><a class="dropdown-item" href="profil.php">Profilim</a></li>
                        <li><a class="dropdown-item" href="profil_kart.php">Kart Bilgilerim</a></li>
                        <li><a class="dropdown-item" href="favorilerim.php">Favorilerim</a></li> 
                        <li><a class="dropdown-item" href="gecmis_maclarim.php">Maçlarım</a></li>
                        <li><a class="dropdown-item" href="profil_sifre.php">Şifre Değiştir</a></li>
                        <li><hr class="dropdown-divider"></li>
                        <li><a class="dropdown-item text-danger" href="cikis.php">Çıkış Yap</a></li>
                    </ul>
                </div>
            </div>
        </div>
    </nav>

    <div class="container py-5 flex-grow-1">
        <div class="row g-4">
            
            <div class="col-lg-7">
                <div class="payment-card h-100">
                    <div class="d-flex justify-content-between align-items-center mb-4">
                        <h4 class="text-white mb-0">Kart Bilgileri</h4>
                        <div class="secure-badge"><i class="fas fa-lock me-2"></i> 256-bit SSL Güvenli</div>
                    </div>

                    <form id="paymentForm" onsubmit="return false;">
                        <input type="hidden" name="saha_id" value="<?php echo $saha_id; ?>">
                        <input type="hidden" name="tarih" value="<?php echo $tarih; ?>">
                        <input type="hidden" name="saat" value="<?php echo $saat; ?>">
                        
                        <?php foreach($ekipman_verileri as $eid => $eadet): ?>
                            <input type="hidden" name="ekipman[<?php echo $eid; ?>]" value="<?php echo $eadet; ?>">
                        <?php endforeach; ?>
                        
                        <div class="mb-3">
                            <label class="form-label text-white small">Kart Üzerindeki İsim</label>
                            <div class="input-group">
                                <span class="input-group-text bg-dark border-secondary text-white"><i class="fas fa-user"></i></span>
                                <input type="text" id="kart_isim" name="kart_isim" class="form-control bg-black text-white border-secondary" placeholder="Ad Soyad" value="<?php echo isset($kullanici['kart_isim']) ? $kullanici['kart_isim'] : ''; ?>" required>
                            </div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label text-white small">Kart Numarası</label>
                            <div class="input-group">
                                <span class="input-group-text bg-dark border-secondary text-white"><i class="fas fa-credit-card"></i></span>
                                <input type="text" id="kart_no" name="kart_no" class="form-control bg-black text-white border-secondary" placeholder="0000 0000 0000 0000" maxlength="19" value="<?php echo isset($kullanici['kart_no']) ? $kullanici['kart_no'] : ''; ?>" required>
                            </div>
                        </div>

                        <div class="row g-3 mb-4">
                            <div class="col-md-6">
                                <label class="form-label text-white small">Son Kullanma Tarihi</label>
                                <div class="d-flex gap-2">
                                    <select class="form-select bg-black text-white border-secondary" id="sk_ay" name="kart_ay">
                                        <option value="">Ay</option>
                                        <?php for($i=1;$i<=12;$i++) { $v=str_pad($i,2,"0",STR_PAD_LEFT); echo "<option ".((isset($kullanici['kart_ay']) && $kullanici['kart_ay']==$v)?'selected':'').">$v</option>"; } ?>
                                    </select>
                                    <select class="form-select bg-black text-white border-secondary" id="sk_yil" name="kart_yil">
                                        <option value="">Yıl</option>
                                        <?php for($i=date('Y');$i<=date('Y')+10;$i++) echo "<option ".((isset($kullanici['kart_yil']) && $kullanici['kart_yil']==$i)?'selected':'').">$i</option>"; ?>
                                    </select>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <label class="form-label text-white small">CVV</label>
                                <div class="input-group">
                                    <span class="input-group-text bg-dark border-secondary text-white"><i class="fas fa-lock"></i></span>
                                    <input type="text" id="cvv" name="kart_cvv" class="form-control bg-black text-white border-secondary" placeholder="123" maxlength="3" value="<?php echo isset($kullanici['kart_cvv']) ? $kullanici['kart_cvv'] : ''; ?>" required>
                                </div>
                            </div>
                        </div>

                        <button type="button" onclick="odemeBaslat()" class="btn btn-success w-100 py-3 fw-bold fs-5 shadow">
                            <i class="fas fa-check-circle me-2"></i> <?php echo number_format($genel_toplam, 2); ?> ₺ ÖDE VE TAMAMLA
                        </button>
                    </form>
                    
                    <div class="text-center mt-3 text-muted fs-4">
                        <i class="fab fa-cc-visa me-2"></i> <i class="fab fa-cc-mastercard me-2"></i> <i class="fab fa-cc-amex"></i>
                    </div>
                </div>
            </div>

            <div class="col-lg-5">
                <div class="payment-card h-100 bg-black border-success">
                    <h4 class="text-success mb-4">Sipariş Özeti</h4>
                    <div class="summary-box mb-3">
                        <h5 class="text-white mb-1"><?php echo $saha_bilgi['saha_adi']; ?></h5>
                        <p class="text-muted small mb-0"><i class="fas fa-map-marker-alt"></i> <?php echo $saha_bilgi['adres']; ?></p>
                    </div>
                    <div class="d-flex justify-content-between text-white border-bottom border-secondary pb-2 mb-2"><span>Tarih:</span><span class="fw-bold"><?php echo date("d.m.Y", strtotime($tarih)); ?></span></div>
                    <div class="d-flex justify-content-between text-white border-bottom border-secondary pb-2 mb-2"><span>Saat:</span><span class="fw-bold"><?php echo $saat; ?></span></div>
                    <div class="d-flex justify-content-between text-white mb-2"><span>Saha Ücreti:</span><span><?php echo $saha_ucret; ?> ₺</span></div>
                    
                    <?php if(!empty($secilen_ekipmanlar_isimleri)): ?>
                        <div class="text-warning small mb-1 fw-bold">Ekipmanlar:</div>
                        <?php foreach($secilen_ekipmanlar_isimleri as $ek_isim): ?>
                            <div class="d-flex justify-content-between text-muted small mb-1 ps-2"><span><?php echo $ek_isim; ?></span></div>
                        <?php endforeach; ?>
                    <?php endif; ?>
                    
                    <hr class="border-secondary my-4">
                    <div class="d-flex justify-content-between align-items-center"><span class="text-white fs-5">TOPLAM:</span><span class="total-price"><?php echo number_format($genel_toplam, 2); ?> ₺</span></div>
                </div>
            </div>
        </div>
    </div>

    <div class="modal fade" id="smsModal" tabindex="-1" data-bs-backdrop="static"><div class="modal-dialog modal-dialog-centered"><div class="modal-content bg-dark text-white border-secondary"><div class="modal-body text-center p-4"><div class="mb-3"><i class="fas fa-mobile-alt fa-3x text-white"></i></div><p class="mb-3">Bankanızdan gelen <strong>6 haneli</strong> kodu giriniz.</p><div class="mb-3"><input type="text" id="sms_code" class="form-control bg-black text-white border-secondary sms-input" maxlength="6" placeholder="______"></div><div class="d-flex justify-content-between align-items-center mb-3"><small class="text-muted">Kalan: <span id="timer" class="text-danger fw-bold">120</span> sn</small></div><button type="button" onclick="smsOnayla()" class="btn btn-success w-100 py-2 fw-bold">ONAYLA</button><button type="button" class="btn btn-outline-secondary w-100 mt-2 btn-sm" data-bs-dismiss="modal">İptal</button></div></div></div></div>

    <?php include 'footer.php'; ?>
   <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script>
        // Kart Numarası ve CVV Maskeleme
        document.getElementById('kart_no').addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, '').substring(0,16).replace(/(.{4})/g, '$1 ').trim(); });
        document.getElementById('cvv').addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, '').substring(0,3); });

        var smsModal;

        // Hata Gösterme Fonksiyonu
        function hataGoster(mesaj) {
            var kutu = document.getElementById('hataKutusu');
            var metin = document.getElementById('hataMetni');
            
            // Eğer hata kutusu HTML'de yoksa alert ile göster (Yedek)
            if (!kutu) {
                alert("HATA: " + mesaj);
                return;
            }

            metin.innerHTML = mesaj;
            kutu.style.display = 'block';
            window.scrollTo({ top: 0, behavior: 'smooth' }); // Sayfayı yukarı kaydır

            // 5 Saniye sonra kaybol
            setTimeout(function() {
                $(kutu).fadeOut('slow');
            }, 5000);
        }

        // Ödeme Başlatma (Modal Açma)
        function odemeBaslat() {
            var kartNo = document.getElementById('kart_no').value.replace(/\s/g, '');
            var cvv = document.getElementById('cvv').value;
            var isim = document.getElementById('kart_isim').value;
            var ay = document.getElementById('sk_ay').value;
            var yil = document.getElementById('sk_yil').value;

            if(isim.length < 3) { hataGoster("Lütfen kart üzerindeki ismi giriniz."); return; }
            if(kartNo.length !== 16) { hataGoster("Kart numarası 16 haneli olmalıdır."); return; }
            if(ay === "" || yil === "") { hataGoster("Son kullanma tarihini seçiniz."); return; }
            if(cvv.length !== 3) { hataGoster("CVV 3 haneli olmalıdır."); return; }

            smsModal = new bootstrap.Modal(document.getElementById('smsModal'));
            smsModal.show();
            startTimer();
        }

        // Geri Sayım
        function startTimer() { 
            var time=120; 
            var timer=document.getElementById('timer'); 
            var interval=setInterval(function(){ 
                time--; 
                if(timer) timer.innerText=time; 
                if(time<=0){ 
                    clearInterval(interval); 
                    location.reload(); 
                }
            }, 1000); 
        }
        
        // SMS Onaylama ve Sunucuya Gönderme (GÜNCELLENEN KISIM)
        function smsOnayla() { 
            var kodInput = document.getElementById('sms_code').value;
            
            if(kodInput.length === 6) { 
                var formData = new FormData(document.getElementById('paymentForm'));
                
                // Butonu devre dışı bırak (Çift çekimi önle)
                var btn = event.target; // Tıklanan buton
                var orjText = btn.innerHTML;
                btn.innerHTML = "İşleniyor...";
                btn.disabled = true;

                fetch('odeme_yap.php', { method: 'POST', body: formData })
                .then(response => response.text()) // JSON yerine TEXT olarak al (Hata yakalamak için)
                .then(text => {
                    try {
                        var data = JSON.parse(text); // Manuel JSON'a çevir
                        
                        if (data.status === 'success') {
                            window.location.href = data.redirect; // Başarılıysa yönlendir
                        } else {
                            smsModal.hide(); 
                            hataGoster(data.message); // PHP'den gelen hata mesajı
                            btn.innerHTML = orjText;
                            btn.disabled = false;
                        }
                    } catch (e) {
                        // Eğer JSON değilse (PHP hatası ekrana basılmışsa)
                        console.log("Sunucu Yanıtı:", text);
                        alert("SİSTEM HATASI OLUŞTU!\n\nDetay:\n" + text.substring(0, 400));
                        btn.innerHTML = orjText;
                        btn.disabled = false;
                    }
                })
                .catch(error => { 
                    console.error('Fetch Error:', error);
                    alert("Bağlantı hatası oluştu.");
                    btn.innerHTML = orjText;
                    btn.disabled = false;
                });
            } else { 
                alert("Lütfen 6 haneli kodu eksiksiz giriniz."); 
            } 
        }
    </script>
    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
</body>
</html>