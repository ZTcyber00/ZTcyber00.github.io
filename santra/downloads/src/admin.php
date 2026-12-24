<?php
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict']);
session_start();
include 'db.php';

// Güvenlik
if (!isset($_SESSION['user_id']) || $_SESSION['rol'] != 'yonetici') {
    die("<div class='container mt-5 text-white'>Yetkisiz erişim! <a href='index.php' class='text-success'>Anasayfa</a></div>");
}

if (empty($_SESSION['csrf_token'])) { $_SESSION['csrf_token'] = bin2hex(random_bytes(32)); }

function validateCSRF() {
    if (!isset($_POST['csrf_token']) || $_POST['csrf_token'] !== $_SESSION['csrf_token']) { die("Geçersiz istek!"); }
}

$mesaj = "";
$aktif_tab = isset($_POST['tab']) ? htmlspecialchars($_POST['tab']) : (isset($_GET['tab']) ? htmlspecialchars($_GET['tab']) : 'dashboard');

// --- 1. EKİPMAN İŞLEMLERİ ---
if(isset($_POST['islem']) && $_POST['islem'] == 'ekipman_kaydet') {
    validateCSRF();
    try {
        $id = intval($_POST['ekipman_id']);
        $ad = trim($_POST['ekipman_adi']);
        $ucret = floatval($_POST['ucret']);
        
        if(empty($id)) {
            $stmt = $conn->prepare("INSERT INTO Ekipmanlar (ekipman_adi, kiralama_ucreti) VALUES (?, ?)");
            $stmt->execute([$ad, $ucret]);
            $mesaj = "Ekipman eklendi.";
        } else {
            $stmt = $conn->prepare("UPDATE Ekipmanlar SET ekipman_adi = ?, kiralama_ucreti = ? WHERE ekipman_id = ?");
            $stmt->execute([$ad, $ucret, $id]);
            $mesaj = "Ekipman güncellendi.";
        }
    } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata oluştu."; }
}

if(isset($_POST['islem']) && $_POST['islem'] == 'ekipman_sil') {
    validateCSRF();
    if(!empty($_POST['ekipman_id'])) {
        try {
            $stmt = $conn->prepare("DELETE FROM Ekipmanlar WHERE ekipman_id = ?");
            $stmt->execute([intval($_POST['ekipman_id'])]);
            $mesaj = "Ekipman silindi.";
        } catch(PDOException $e) { 
            error_log($e->getMessage()); 
            $mesaj = "Hata: Silinemedi."; 
        }
    } else { $mesaj = "Hata: Silinecek ID bulunamadı."; }
}

// --- 2. KART SİLME ---
if(isset($_POST['islem']) && $_POST['islem'] == 'kart_sil') {
    validateCSRF();
    if(!empty($_POST['sil_id'])) {
        try {
            $stmt = $conn->prepare("DELETE FROM Kartlar WHERE kart_id = ?");
            $stmt->execute([intval($_POST['sil_id'])]);
            $mesaj = "Kart silindi.";
        } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata."; }
    }
}

// --- 3. MESAJ SİLME ---
if(isset($_POST['islem']) && $_POST['islem'] == 'mesaj_sil') {
    validateCSRF();
    if(!empty($_POST['sil_id'])) {
        try {
            $stmt = $conn->prepare("DELETE FROM Iletisim_Mesajlari WHERE id = ?");
            $stmt->execute([intval($_POST['sil_id'])]);
            $mesaj = "Mesaj silindi.";
        } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata."; }
    }
}

// --- 4. KULLANICI İŞLEMLERİ ---
if(isset($_POST['islem']) && $_POST['islem'] == 'uye_kaydet') {
    validateCSRF();
    try {
        $id = intval($_POST['kullanici_id']);
        $ad = trim($_POST['ad']);
        $soyad = trim($_POST['soyad']);
        $eposta = trim($_POST['eposta']);
        $telefon = trim($_POST['telefon']);
        $rol = $_POST['rol'];
        
        if (empty($id)) {
            $hash = password_hash($_POST['yeni_sifre'], PASSWORD_DEFAULT);
            $sql = "INSERT INTO Kullanicilar (ad, soyad, eposta, telefon, rol, sifre_hash, kayit_tarihi) VALUES (?, ?, ?, ?, ?, ?, GETDATE())";
            $stmt = $conn->prepare($sql);
            $stmt->execute([$ad, $soyad, $eposta, $telefon, $rol, $hash]);
            $mesaj = "Kullanıcı eklendi.";
        } else {
            if(!empty($_POST['yeni_sifre'])) {
                $hash = password_hash($_POST['yeni_sifre'], PASSWORD_DEFAULT);
                $stmt = $conn->prepare("UPDATE Kullanicilar SET ad=?, soyad=?, eposta=?, telefon=?, rol=?, sifre_hash=? WHERE kullanici_id=?");
                $stmt->execute([$ad, $soyad, $eposta, $telefon, $rol, $hash, $id]);
            } else {
                $stmt = $conn->prepare("UPDATE Kullanicilar SET ad=?, soyad=?, eposta=?, telefon=?, rol=? WHERE kullanici_id=?");
                $stmt->execute([$ad, $soyad, $eposta, $telefon, $rol, $id]);
            }
            $mesaj = "Kullanıcı güncellendi.";
        }
    } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata."; }
}

if(isset($_POST['islem']) && $_POST['islem'] == 'uye_sil') {
    validateCSRF();
    if(!empty($_POST['kullanici_id'])) {
        $silinecek_id = intval($_POST['kullanici_id']);
        try {
            $conn->beginTransaction();
            $conn->prepare("DELETE FROM Giris_Loglari WHERE kullanici_id = ?")->execute([$silinecek_id]);
            
            $stmt = $conn->prepare("SELECT rezervasyon_id FROM Rezervasyonlar WHERE kullanici_id = ?");
            $stmt->execute([$silinecek_id]);
            $rezervasyonlar = $stmt->fetchAll(PDO::FETCH_COLUMN);
            
            if(!empty($rezervasyonlar)) {
                $placeholders = str_repeat('?,', count($rezervasyonlar) - 1) . '?';
                $conn->prepare("DELETE FROM Odemeler WHERE rezervasyon_id IN ($placeholders)")->execute($rezervasyonlar);
                $conn->prepare("DELETE FROM Rezervasyon_Ekipmanlari WHERE rezervasyon_id IN ($placeholders)")->execute($rezervasyonlar);
            }
            $conn->prepare("DELETE FROM Rezervasyonlar WHERE kullanici_id = ?")->execute([$silinecek_id]);
            
            $stmt = $conn->prepare("SELECT tesis_id FROM Tesisler WHERE kullanici_id = ?");
            $stmt->execute([$silinecek_id]);
            $tesisler = $stmt->fetchAll(PDO::FETCH_COLUMN);
            if(!empty($tesisler)) {
                $placeholders = str_repeat('?,', count($tesisler) - 1) . '?';
                $conn->prepare("DELETE FROM Sahalar WHERE tesis_id IN ($placeholders)")->execute($tesisler);
            }
            $conn->prepare("DELETE FROM Tesisler WHERE kullanici_id = ?")->execute([$silinecek_id]);
            $conn->prepare("DELETE FROM Kullanicilar WHERE kullanici_id = ?")->execute([$silinecek_id]);
            $conn->commit();
            $mesaj = "Kullanıcı silindi.";
        } catch (Exception $e) { $conn->rollBack(); $mesaj = "Hata: " . $e->getMessage(); }
    }
}

// --- 5. TESİS İŞLEMLERİ ---
if(isset($_POST['islem']) && $_POST['islem'] == 'tesis_kaydet') {
    validateCSRF();
    try {
        $id = intval($_POST['tesis_id']);
        $ad = trim($_POST['tesis_adi']);
        $il = intval($_POST['il']);
        $ilce = intval($_POST['ilce']);
        $adres = trim($_POST['adres']);
        $tel = trim($_POST['iletisim_no']);
        $sahip = !empty($_POST['sahip_id']) ? intval($_POST['sahip_id']) : null;
        
        if(empty($id)) {
            $sql = "INSERT INTO Tesisler (il_id, ilce_id, tesis_adi, adres, iletisim_no, kullanici_id) VALUES (?, ?, ?, ?, ?, ?)";
            $stmt = $conn->prepare($sql);
            $stmt->execute([$il, $ilce, $ad, $adres, $tel, $sahip]);
            $mesaj = "Tesis oluşturuldu.";
        } else {
            $sql = "UPDATE Tesisler SET il_id=?, ilce_id=?, tesis_adi=?, adres=?, iletisim_no=?, kullanici_id=? WHERE tesis_id=?";
            $stmt = $conn->prepare($sql);
            $stmt->execute([$il, $ilce, $ad, $adres, $tel, $sahip, $id]);
            $mesaj = "Tesis güncellendi.";
        }
    } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata."; }
}

if(isset($_POST['islem']) && $_POST['islem'] == 'tesis_sil') {
    validateCSRF();
    try {
        $tesis_id = intval($_POST['tesis_id']);
        $conn->beginTransaction();
        $conn->prepare("DELETE FROM Sahalar WHERE tesis_id = ?")->execute([$tesis_id]);
        $conn->prepare("DELETE FROM Tesisler WHERE tesis_id = ?")->execute([$tesis_id]);
        $conn->commit();
        $mesaj = "Tesis silindi.";
    } catch(Exception $e) { $conn->rollBack(); $mesaj = "Hata."; }
}

// --- 6. SAHA İŞLEMLERİ ---
if(isset($_POST['islem']) && $_POST['islem'] == 'saha_kaydet') {
    validateCSRF();
    try {
        $id = intval($_POST['saha_id']);
        $tesis_id = intval($_POST['tesis_id']);
        $saha_adi = trim($_POST['saha_adi']);
        $ucret = floatval($_POST['ucret']);
        $kapasite = intval($_POST['kapasite']);
        $aydinlatma = isset($_POST['aydinlatma']) ? 1 : 0;
        
        $resim_adi = null;
        if(isset($_FILES['saha_resmi']) && $_FILES['saha_resmi']['error'] == 0) {
            $izinli_uzantilar = ['jpg', 'jpeg', 'png', 'webp'];
            $dosya_uzantisi = strtolower(pathinfo($_FILES['saha_resmi']['name'], PATHINFO_EXTENSION));
            if(in_array($dosya_uzantisi, $izinli_uzantilar) && $_FILES['saha_resmi']['size'] <= 5000000) {
                $resim_adi = 'saha_' . time() . '_' . uniqid() . '.' . $dosya_uzantisi;
                move_uploaded_file($_FILES['saha_resmi']['tmp_name'], 'uploads/' . $resim_adi);
            }
        }
        
        if (empty($id)) {
            $sql = "INSERT INTO Sahalar (tesis_id, saha_adi, saatlik_ucret, kapasite, aydinlatma_varmi" . ($resim_adi ? ", resim" : "") . ") VALUES (?, ?, ?, ?, ?" . ($resim_adi ? ", ?" : "") . ")";
            $params = [$tesis_id, $saha_adi, $ucret, $kapasite, $aydinlatma];
            if($resim_adi) $params[] = $resim_adi;
            $conn->prepare($sql)->execute($params);
            $mesaj = "Saha eklendi.";
        } else {
            if($resim_adi) {
                $sql = "UPDATE Sahalar SET tesis_id=?, saha_adi=?, saatlik_ucret=?, kapasite=?, aydinlatma_varmi=?, resim=? WHERE saha_id=?";
                $conn->prepare($sql)->execute([$tesis_id, $saha_adi, $ucret, $kapasite, $aydinlatma, $resim_adi, $id]);
            } else {
                $sql = "UPDATE Sahalar SET tesis_id=?, saha_adi=?, saatlik_ucret=?, kapasite=?, aydinlatma_varmi=? WHERE saha_id=?";
                $conn->prepare($sql)->execute([$tesis_id, $saha_adi, $ucret, $kapasite, $aydinlatma, $id]);
            }
            $mesaj = "Saha güncellendi.";
        }
    } catch(PDOException $e) { error_log($e->getMessage()); $mesaj = "Hata."; }
}

if(isset($_POST['islem']) && $_POST['islem'] == 'saha_sil') {
    validateCSRF();
    try {
        $sid = intval($_POST['saha_id']);
        $conn->beginTransaction();
        $stmt = $conn->prepare("SELECT rezervasyon_id FROM Rezervasyonlar WHERE saha_id = ?");
        $stmt->execute([$sid]);
        $rezervasyonlar = $stmt->fetchAll(PDO::FETCH_COLUMN);
        
        if(!empty($rezervasyonlar)) {
            $placeholders = str_repeat('?,', count($rezervasyonlar) - 1) . '?';
            $conn->prepare("DELETE FROM Odemeler WHERE rezervasyon_id IN ($placeholders)")->execute($rezervasyonlar);
            $conn->prepare("DELETE FROM Rezervasyon_Ekipmanlari WHERE rezervasyon_id IN ($placeholders)")->execute($rezervasyonlar);
        }
        $conn->prepare("DELETE FROM Rezervasyonlar WHERE saha_id = ?")->execute([$sid]);
        $conn->prepare("DELETE FROM Sahalar WHERE saha_id = ?")->execute([$sid]);
        $conn->commit();
        $mesaj = "Saha silindi.";
    } catch(Exception $e) { $conn->rollBack(); $mesaj = "Hata."; }
}

// --- 7. DİĞER ---
if(isset($_POST['islem']) && $_POST['islem'] == 'kazanc_sifirla') {
    validateCSRF();
    $conn->prepare("UPDATE Odemeler SET basarili_mi = 2 WHERE basarili_mi = 1")->execute();
    $mesaj = "Sayaç sıfırlandı.";
}

if(isset($_POST['islem']) && $_POST['islem'] == 'gecmis_mac_sil') {
    validateCSRF();
    $bugun = date('Y-m-d');
    $conn->prepare("DELETE FROM Rezervasyonlar WHERE tarih < ?")->execute([$bugun]);
    $mesaj = "Geçmiş maçlar temizlendi.";
}

// --- AJAX TAKVİM GÜNCELLEMESİ (DÜZELTİLEN KISIM: Form action eklendi) ---
if (isset($_POST['tarih_getir'])) {
    $secilen_tarih = $_POST['tarih_getir'];
    $sql = "SELECT R.*, K.ad, K.soyad, S.saha_adi, O.tutar FROM Rezervasyonlar R 
            JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id 
            JOIN Sahalar S ON R.saha_id = S.saha_id 
            LEFT JOIN Odemeler O ON R.rezervasyon_id = O.rezervasyon_id 
            WHERE R.tarih = ? ORDER BY R.baslangic_saati ASC";
    $stmt = $conn->prepare($sql);
    $stmt->execute([$secilen_tarih]);
    $sonuclar = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    if (empty($sonuclar)) {
        echo '<tr><td colspan="7" class="text-center text-muted py-4">Randevu yok.</td></tr>';
    } else {
        foreach ($sonuclar as $r) {
            $islem_zamani = isset($r['rezervasyon_tarihi']) ? date('d.m H:i', strtotime($r['rezervasyon_tarihi'])) : '-';

            echo '<tr>
                <td class="fw-bold text-dark">'.htmlspecialchars(substr($r['baslangic_saati'], 0, 5)).'</td>
                <td>'.htmlspecialchars($r['saha_adi']).'</td>
                <td>'.htmlspecialchars($r['ad'] . ' ' . $r['soyad']).'</td>
                <td class="text-muted small">'.$islem_zamani.'</td>
                <td class="text-success fw-bold">'.htmlspecialchars($r['tutar']).' ₺</td>
                <td><span class="badge bg-soft-success">'.htmlspecialchars($r['durum']).'</span></td>
                <td class="text-end">
                    <form action="rezervasyon_iptal.php" method="POST" onsubmit="return confirm(\'Silinsin ve mail gönderilsin mi?\');" style="display:inline;">
                        <input type="hidden" name="rez_sil_id" value="'.intval($r['rezervasyon_id']).'">
                        <button type="submit" class="btn btn-sm btn-outline-danger"><i class="fas fa-trash"></i></button>
                    </form>
                </td>
            </tr>';
        }
    }
    exit;
}

// VERİLER
$bugun = date('Y-m-d');
$mac_bugun_sayi = $conn->prepare("SELECT COUNT(*) FROM Rezervasyonlar WHERE tarih = ?");
$mac_bugun_sayi->execute([$bugun]);
$mac_bugun_sayi = $mac_bugun_sayi->fetchColumn();

$mac_gelecek_sayi = $conn->prepare("SELECT COUNT(*) FROM Rezervasyonlar WHERE tarih > ?");
$mac_gelecek_sayi->execute([$bugun]);
$mac_gelecek_sayi = $mac_gelecek_sayi->fetchColumn();

$toplam_uye_sayi = $conn->query("SELECT COUNT(*) FROM Kullanicilar")->fetchColumn();
$toplam_kazanc_sayi = $conn->query("SELECT SUM(tutar) FROM Odemeler WHERE basarili_mi = 1")->fetchColumn();
if(!$toplam_kazanc_sayi) $toplam_kazanc_sayi = 0;

$detay_bugun = $conn->query("SELECT R.*, S.*, K.ad, K.soyad FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id=S.saha_id JOIN Kullanicilar K ON R.kullanici_id=K.kullanici_id WHERE R.tarih = '$bugun' ORDER BY R.baslangic_saati ASC")->fetchAll(PDO::FETCH_ASSOC);

try {
    $detay_gelecek = $conn->query("SELECT TOP 20 R.*, S.*, K.ad, K.soyad FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id=S.saha_id JOIN Kullanicilar K ON R.kullanici_id=K.kullanici_id WHERE R.tarih > '$bugun' ORDER BY R.tarih ASC")->fetchAll(PDO::FETCH_ASSOC);
} catch(Exception $e) {
    $detay_gelecek = $conn->query("SELECT R.*, S.*, K.ad, K.soyad FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id=S.saha_id JOIN Kullanicilar K ON R.kullanici_id=K.kullanici_id WHERE R.tarih > '$bugun' ORDER BY R.tarih ASC LIMIT 20")->fetchAll(PDO::FETCH_ASSOC);
}

try { $uyeler = $conn->query("SELECT * FROM Kullanicilar ORDER BY kullanici_id DESC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e) { $uyeler=[]; }
try { $iller = $conn->query("SELECT * FROM Iller ORDER BY il_adi ASC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e){ $iller=[]; }
try { $tesisler = $conn->query("SELECT T.*, I.il_adi, IC.ilce_adi, K.ad as sahip_ad, K.soyad as sahip_soyad FROM Tesisler T LEFT JOIN Iller I ON T.il_id = I.il_id LEFT JOIN Ilceler IC ON T.ilce_id = IC.ilce_id LEFT JOIN Kullanicilar K ON T.kullanici_id = K.kullanici_id ORDER BY T.tesis_id DESC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e) { $tesisler=[]; }
try { $sahalar = $conn->query("SELECT S.*, T.tesis_adi, K.ad AS sahip_ad, K.soyad AS sahip_soyad FROM Sahalar S LEFT JOIN Tesisler T ON S.tesis_id = T.tesis_id LEFT JOIN Kullanicilar K ON T.kullanici_id = K.kullanici_id ORDER BY S.saha_id DESC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e) { $sahalar=[]; }

try {
    $ekipmanlar = $conn->query("SELECT * FROM Ekipmanlar ORDER BY ekipman_id DESC")->fetchAll(PDO::FETCH_ASSOC);
} catch(Exception $e) { $ekipmanlar = []; }

try {
    $logs = $conn->query("SELECT TOP 50 G.*, K.ad, K.soyad FROM Giris_Loglari G LEFT JOIN Kullanicilar K ON G.kullanici_id = K.kullanici_id ORDER BY G.giris_zamani DESC")->fetchAll(PDO::FETCH_ASSOC);
    $son_odemeler = $conn->query("SELECT TOP 50 O.tutar, O.islem_tarihi, K.ad, K.soyad, S.saha_adi, R.tarih as mac_tarihi FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE O.basarili_mi = 1 ORDER BY O.islem_tarihi DESC")->fetchAll(PDO::FETCH_ASSOC);
    $kayitli_kartlar = $conn->query("SELECT K.*, U.ad, U.soyad FROM Kartlar K JOIN Kullanicilar U ON K.kullanici_id = U.kullanici_id ORDER BY K.kart_id DESC")->fetchAll(PDO::FETCH_ASSOC);
    $detay_kazanc = $conn->query("SELECT TOP 20 O.*, K.ad, K.soyad, S.saha_adi FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE O.basarili_mi = 1 ORDER BY O.islem_tarihi DESC")->fetchAll(PDO::FETCH_ASSOC);
    $detay_uyeler = $conn->query("SELECT TOP 20 * FROM Kullanicilar ORDER BY kayit_tarihi DESC")->fetchAll(PDO::FETCH_ASSOC);
} catch(Exception $e) {
    // MySQL Fallback
    $logs = $conn->query("SELECT G.*, K.ad, K.soyad FROM Giris_Loglari G LEFT JOIN Kullanicilar K ON G.kullanici_id = K.kullanici_id ORDER BY G.giris_zamani DESC LIMIT 50")->fetchAll(PDO::FETCH_ASSOC);
    $son_odemeler = $conn->query("SELECT O.tutar, O.islem_tarihi, K.ad, K.soyad, S.saha_adi, R.tarih as mac_tarihi FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE O.basarili_mi = 1 ORDER BY O.islem_tarihi DESC LIMIT 50")->fetchAll(PDO::FETCH_ASSOC);
    try { $kayitli_kartlar = $conn->query("SELECT K.*, U.ad, U.soyad FROM Kartlar K JOIN Kullanicilar U ON K.kullanici_id = U.kullanici_id ORDER BY K.kart_id DESC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $ex) { $kayitli_kartlar = []; }
    $detay_kazanc = $conn->query("SELECT O.*, K.ad, K.soyad, S.saha_adi FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE O.basarili_mi = 1 ORDER BY O.islem_tarihi DESC LIMIT 20")->fetchAll(PDO::FETCH_ASSOC);
    $detay_uyeler = $conn->query("SELECT * FROM Kullanicilar ORDER BY kayit_tarihi DESC LIMIT 20")->fetchAll(PDO::FETCH_ASSOC);
}

try { $gelen_mesajlar = $conn->query("SELECT * FROM Iletisim_Mesajlari ORDER BY tarih DESC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e) { $gelen_mesajlar = []; }
$admin_resim = !empty($_SESSION['profil_resmi']) ? "uploads/".htmlspecialchars($_SESSION['profil_resmi']) : "uploads/varsayilan.png";
?>

<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Yönetici Paneli</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="admin.css">
    <script>
        var globalActiveTab = "<?php echo $aktif_tab; ?>";
    </script>
</head>
<body>

    <div class="mobile-overlay" id="mobileOverlay" onclick="toggleSidebarMenu()"></div>

    <div class="sidebar" id="sidebar">
        <div class="sidebar-brand"><img src="uploads/halısaha.png" alt="Logo" style="height: 60px; width: auto; object-fit: contain;"><span>SANTRA</span></div>
        <div class="menu-divider-toggle" id="menuHandle" onclick="toggleSidebarMenu()" title="Menüyü Gizle/Göster"></div>
        <div class="sidebar-menu-wrapper">
            <div class="sidebar-menu">
                <a id="link-dashboard" onclick="switchTab('dashboard')" class="active"><i class="fas fa-chart-line me-3"></i> Genel Bakış</a>
                <a id="link-messages" onclick="switchTab('messages')"><i class="fas fa-envelope me-3"></i> Gelen Kutusu</a>
                <a id="link-payments" onclick="switchTab('payments')"><i class="fas fa-credit-card me-3"></i> Ödemeler</a>
                <a id="link-tesisler" onclick="switchTab('tesisler')"><i class="fas fa-building me-3"></i> Tesis Yönetimi</a>
                <a id="link-fields" onclick="switchTab('fields')"><i class="fas fa-map-marked-alt me-3"></i> Saha Yönetimi</a>
                <a id="link-equipments" onclick="switchTab('equipments')"><i class="fas fa-tshirt me-3"></i> Ekipmanlar</a>
                <a id="link-users" onclick="switchTab('users')"><i class="fas fa-users me-3"></i> Kullanıcılar</a>
                <a id="link-calendar" onclick="switchTab('calendar')"><i class="fas fa-calendar-alt me-3"></i> Rezervasyon</a>
                <a id="link-logs" onclick="switchTab('logs')"><i class="fas fa-history me-3"></i> Loglar</a>
            </div>
        </div>
    </div>

    <div class="top-navbar" id="topNavbar">
        <div class="d-flex align-items-center"><button id="menu-toggle" onclick="toggleSidebarMenu()"><i class="fas fa-bars"></i></button><a href="index.php" class="btn btn-outline-light btn-sm rounded-pill px-3 ms-2">Siteye Dön</a></div>
        <div class="dropdown">
            <a href="#" class="d-flex align-items-center text-decoration-none dropdown-toggle text-white" data-bs-toggle="dropdown"><img src="<?php echo $admin_resim; ?>" class="rounded-circle border border-success me-2" width="35" height="35" style="object-fit:cover;"><span><?php echo htmlspecialchars($_SESSION['ad']); ?></span></a>
             <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark shadow">
                            <?php if($_SESSION['rol'] == 'yonetici'): ?><li><a class="dropdown-item text-warning" href="admin.php">Yönetici Paneli</a></li><?php endif; ?>
                            <?php if($_SESSION['rol'] == 'isletme'): ?><li><a class="dropdown-item text-info" href="isletme_panel.php">İşletme Paneli</a></li><?php endif; ?>
                            <li><a class="dropdown-item" href="profil.php">Profilim</a></li>
                            <li><a class="dropdown-item" href="profil_kart.php">Kart Bilgilerim</a></li>
                            <li><a class="dropdown-item" href="favorilerim.php">Favorilerim</a></li> <li><a class="dropdown-item" href="gecmis_maclarim.php">Maçlarım</a></li>
                            <li><a class="dropdown-item" href="profil_sifre.php">Şifre Değiştir</a></li>
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item text-danger" href="cikis.php">Çıkış Yap</a></li>
                        </ul>
        </div>
    </div>

    <div class="main-content" id="mainContent">
        <?php if($mesaj): ?><div class="alert alert-success alert-dismissible fade show alert-box" id="msgAlert"><i class="fas fa-check-circle me-2"></i> <?php echo htmlspecialchars($mesaj); ?><button type="button" class="btn-close" data-bs-dismiss="alert"></button></div><?php endif; ?>

        <div id="dashboard" class="tab-section">
            <div class="row g-4">
                <div class="col-12 col-md-6 col-lg-3" onclick="openModal('modalToday')"><div class="stat-card card-green"><div class="stat-value"><?php echo $mac_bugun_sayi; ?></div><div class="stat-label">Bugünkü Maçlar</div><i class="fas fa-futbol stat-icon"></i></div></div>
                <div class="col-12 col-md-6 col-lg-3" onclick="openModal('modalFuture')"><div class="stat-card card-blue"><div class="stat-value"><?php echo $mac_gelecek_sayi; ?></div><div class="stat-label">Planlanan</div><i class="fas fa-calendar-check stat-icon"></i></div></div>
                <div class="col-12 col-md-6 col-lg-3" onclick="openModal('modalUsersList')"><div class="stat-card card-orange"><div class="stat-value"><?php echo $toplam_uye_sayi; ?></div><div class="stat-label">Üye</div><i class="fas fa-users stat-icon"></i></div></div>
                <div class="col-12 col-md-6 col-lg-3" onclick="openModal('modalEarnings')"><div class="stat-card card-purple"><div class="stat-value"><?php echo number_format($toplam_kazanc_sayi, 0); ?> ₺</div><div class="stat-label">Kazanç (Detay)</div><i class="fas fa-wallet stat-icon"></i></div></div>
            </div>
        </div>

        <div id="equipments" class="tab-section" style="display:none;">
            <div class="d-flex justify-content-between align-items-center mb-4">
                <h4 class="text-white">Ekipman Fiyatları</h4>
                <button class="btn btn-success rounded-pill px-4" onclick="openEquipmentModal()"><i class="fas fa-plus me-2"></i> Yeni Ekle</button>
            </div>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Ekipman Adı</th><th>Kiralama Ücreti</th></tr></thead>
                    <tbody>
                        <?php foreach($ekipmanlar as $e): 
                            $e['id'] = $e['ekipman_id'];
                            $e['ucret'] = $e['kiralama_ucreti'];
                            $e_json = htmlspecialchars(json_encode($e), ENT_QUOTES, 'UTF-8'); 
                        ?>
                        <tr onclick="openEquipmentModal(this)" data-info="<?php echo $e_json; ?>">
                            <td><i class="fas fa-tshirt text-muted me-2"></i> <?php echo htmlspecialchars($e['ekipman_adi']); ?></td>
                            <td class="text-success fw-bold"><?php echo number_format($e['kiralama_ucreti'], 2); ?> ₺</td>
                        </tr>
                        <?php endforeach; ?>
                        <?php if(empty($ekipmanlar)): ?><tr><td colspan="2" class="text-center text-muted">Ekipman bulunamadı.</td></tr><?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="messages" class="tab-section" style="display:none;">
             <h4 class="text-white mb-4">Gelen Kutusu</h4>
             <div class="custom-table-container">
                 <table class="table table-dark table-hover mb-0">
                     <thead><tr><th>Tarih</th><th>Ad Soyad</th><th>Konu</th><th>Mesaj</th><th class="text-end">İşlem</th></tr></thead>
                     <tbody>
                         <?php foreach($gelen_mesajlar as $m): ?>
                         <tr>
                             <td class="text-muted small"><?php echo date('d.m H:i', strtotime($m['tarih'])); ?></td>
                             <td class="fw-bold"><?php echo htmlspecialchars($m['ad_soyad']); ?></td>
                             <td><?php echo htmlspecialchars($m['konu']); ?></td>
                             <td class="text-muted"><?php echo htmlspecialchars($m['mesaj']); ?></td>
                             <td class="text-end">
                                 <form method="POST" onsubmit="return confirm('Silinsin mi?');">
                                     <input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>">
                                     <input type="hidden" name="islem" value="mesaj_sil">
                                     <input type="hidden" name="sil_id" value="<?php echo intval($m['id']); ?>">
                                     <input type="hidden" name="tab" value="messages">
                                     <button class="btn btn-sm btn-outline-danger"><i class="fas fa-trash"></i></button>
                                 </form>
                             </td>
                         </tr>
                         <?php endforeach; ?>
                     </tbody>
                 </table>
             </div>
        </div>

        <div id="payments" class="tab-section" style="display:none;">
            <h4 class="text-white mb-4">Ödeme Geçmişi</h4>
            <div class="custom-table-container mb-5">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Tarih</th><th>Kullanıcı</th><th>Saha</th><th>Tutar</th></tr></thead>
                    <tbody>
                        <?php foreach($son_odemeler as $odeme): ?>
                        <tr>
                            <td><?php echo date('d.m H:i', strtotime($odeme['islem_tarihi'])); ?></td>
                            <td><?php echo htmlspecialchars($odeme['ad'] . ' ' . $odeme['soyad']); ?></td>
                            <td><?php echo htmlspecialchars($odeme['saha_adi']); ?></td>
                            <td class="text-success">+<?php echo htmlspecialchars($odeme['tutar']); ?> ₺</td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <h4 class="text-white mb-4">Kayıtlı Kartlar</h4>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Kart Sahibi</th><th>No</th><th>Kullanıcı</th><th class="text-end">İşlem</th></tr></thead>
                    <tbody>
                        <?php foreach($kayitli_kartlar as $kart): ?>
                        <tr>
                            <td><?php echo htmlspecialchars($kart['kart_sahibi']); ?></td>
                            <td><?php echo htmlspecialchars($kart['kart_numarasi']); ?></td>
                            <td><?php echo htmlspecialchars($kart['ad'].' '.$kart['soyad']); ?></td>
                            <td class="text-end">
                                <form method="POST" onsubmit="return confirm('Silinsin mi?');">
                                    <input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>">
                                    <input type="hidden" name="islem" value="kart_sil">
                                    <input type="hidden" name="sil_id" value="<?php echo intval($kart['kart_id']); ?>">
                                    <input type="hidden" name="tab" value="payments">
                                    <button class="btn btn-sm btn-outline-danger"><i class="fas fa-trash"></i></button>
                                </form>
                            </td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="tesisler" class="tab-section" style="display:none;">
             <div class="d-flex justify-content-between align-items-center mb-4">
                <h4 class="text-white">Tesis Yönetimi</h4>
                <button class="btn btn-success rounded-pill px-4" onclick="openTesisModal()"><i class="fas fa-plus me-2"></i> Yeni Ekle</button>
            </div>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Tesis Adı</th><th>Konum</th><th>Sahibi</th><th>Telefon</th></tr></thead>
                    <tbody>
                        <?php foreach($tesisler as $t): $t_json = htmlspecialchars(json_encode($t), ENT_QUOTES, 'UTF-8'); ?>
                        <tr onclick="openTesisModal(this)" data-info="<?php echo $t_json; ?>">
                            <td><?php echo htmlspecialchars($t['tesis_adi']); ?></td>
                            <td><?php echo htmlspecialchars($t['il_adi'].' / '.$t['ilce_adi']); ?></td>
                            <td><?php echo $t['sahip_ad'] ? htmlspecialchars($t['sahip_ad'].' '.$t['sahip_soyad']) : 'Sistem'; ?></td>
                            <td><?php echo htmlspecialchars($t['iletisim_no']); ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="fields" class="tab-section" style="display:none;">
            <div class="d-flex justify-content-between align-items-center mb-4">
                <h4 class="text-white">Saha Yönetimi</h4>
                <button class="btn btn-success rounded-pill px-4" onclick="openFieldModal()"><i class="fas fa-plus me-2"></i> Yeni Ekle</button>
            </div>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th style="width: 80px;">Resim</th><th>Saha Adı</th><th>Tesis</th><th>Ücret</th><th>Kap.</th></tr></thead>
                    <tbody>
                        <?php foreach($sahalar as $s): 
                            $s_json = htmlspecialchars(json_encode($s), ENT_QUOTES, 'UTF-8');
                            $resim_goster = !empty($s['resim']) ? "uploads/".htmlspecialchars($s['resim']) : "uploads/varsayilan_saha.jpg";
                        ?>
                        <tr onclick="openFieldModal(this)" data-info="<?php echo $s_json; ?>">
                            <td><img src="<?php echo $resim_goster; ?>" class="rounded border border-secondary" width="60" height="45" style="object-fit: cover;" onerror="this.src='uploads/varsayilan_saha.jpg'"></td>
                            <td><?php echo htmlspecialchars($s['saha_adi']); ?></td>
                            <td><?php echo htmlspecialchars($s['tesis_adi']); ?></td>
                            <td class="text-success fw-bold"><?php echo htmlspecialchars($s['saatlik_ucret']); ?> ₺</td>
                            <td><?php echo htmlspecialchars($s['kapasite']); ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="users" class="tab-section" style="display:none;">
             <div class="d-flex justify-content-between align-items-center mb-4">
                <h4 class="text-white">Kullanıcı Yönetimi</h4>
                <button class="btn btn-success rounded-pill px-4" onclick="openUserModal()"><i class="fas fa-plus me-2"></i> Yeni Ekle</button>
            </div>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th></tr></thead>
                    <tbody>
                        <?php foreach($uyeler as $u): $u_json = htmlspecialchars(json_encode($u), ENT_QUOTES, 'UTF-8'); ?>
                        <tr onclick="openUserModal(this)" data-info="<?php echo $u_json; ?>">
                            <td><?php echo htmlspecialchars($u['ad'] . ' ' . $u['soyad']); ?></td>
                            <td><?php echo htmlspecialchars($u['eposta']); ?></td>
                            <td><?php echo htmlspecialchars($u['rol']); ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="calendar" class="tab-section" style="display:none;">
            <h4 class="text-white mb-4">Rezervasyon Kontrol</h4>
            <div class="card p-3 mb-4" style="background-color: var(--card-bg); border: 1px solid rgba(255,255,255,0.1);">
                <div class="d-flex justify-content-between gap-2">
                    <?php for($i=0; $i<7; $i++) { 
                        $date = date('Y-m-d', strtotime("+$i days")); 
                        $dayName = date('d.m D', strtotime("+$i days")); 
                        echo '<div class="calendar-day flex-fill" onclick="loadReservations(\''.htmlspecialchars($date).'\', this)">'.htmlspecialchars($dayName).'</div>'; 
                    } ?>
                </div>
            </div>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0">
                    <thead><tr><th>Saat</th><th>Saha</th><th>Kullanıcı</th><th>İşlem Tarihi</th><th>Tutar</th><th>Durum</th><th class="text-end">İşlem</th></tr></thead>
                    <tbody id="rezervasyon-listesi">
                        <tr><td colspan="7" class="text-center text-muted py-5">Bir tarih seçiniz.</td></tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div id="logs" class="tab-section" style="display:none;">
            <h4 class="text-white mb-4">Sistem Logları</h4>
            <div class="custom-table-container">
                <table class="table table-dark table-hover mb-0 table-sm">
                    <thead><tr><th>Kullanıcı</th><th>Zaman</th><th>IP</th><th>Durum</th></tr></thead>
                    <tbody>
                        <?php foreach($logs as $l): ?>
                        <tr>
                            <td><?php echo $l['ad'] ? htmlspecialchars($l['ad'].' '.$l['soyad']) : 'Misafir'; ?></td>
                            <td><?php echo date('d.m H:i', strtotime($l['giris_zamani'])); ?></td>
                            <td><?php echo htmlspecialchars($l['ip_adresi']); ?></td>
                            <td><?php echo ($l['durum']=='Basarili') ? '<span class="text-success">Başarılı</span>' : '<span class="text-danger">Hata</span>'; ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <div class="modal fade" id="equipmentModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title fw-bold text-success">Ekipman Düzenle</h5><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><form method="POST"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="tab" value="equipments"><input type="hidden" name="islem" value="ekipman_kaydet"><input type="hidden" name="ekipman_id" id="e_id"><div class="mb-3"><label class="form-label small text-muted">Ekipman Adı</label><input type="text" name="ekipman_adi" id="e_adi" class="form-control" required placeholder="Örn: Krampon"></div><div class="mb-3"><label class="form-label small text-muted">Kiralama Ücreti (TL)</label><input type="number" step="0.01" name="ucret" id="e_ucret" class="form-control" required></div><div class="d-flex justify-content-between"><button type="submit" name="islem" value="ekipman_sil" id="btn-ekipman-sil" class="btn btn-outline-danger" onclick="return confirm('Silinsin mi?');">Sil</button><button type="submit" class="btn btn-success px-4">Kaydet</button></div></form></div></div></div></div>
    <div class="modal fade" id="userModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title text-success">Kullanıcı</h5><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><form method="POST"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="tab" value="users"><input type="hidden" name="islem" value="uye_kaydet"><input type="hidden" name="kullanici_id" id="u_id"><div class="row g-2 mb-3"><div class="col"><input type="text" name="ad" id="u_ad" class="form-control" required placeholder="Ad"></div><div class="col"><input type="text" name="soyad" id="u_soyad" class="form-control" required placeholder="Soyad"></div></div><div class="mb-3"><input type="email" name="eposta" id="u_eposta" class="form-control" required placeholder="E-posta"></div><div class="mb-3"><input type="text" name="telefon" id="u_telefon" class="form-control" placeholder="Telefon"></div><div class="mb-3"><select name="rol" id="u_rol" class="form-select"><option value="musteri">Müşteri</option><option value="isletme">İşletme</option><option value="yonetici">Yönetici</option></select></div><div class="p-3 rounded bg-dark border border-secondary mb-3"><input type="text" name="yeni_sifre" class="form-control form-control-sm" placeholder="Yeni Şifre (Değişmeyecekse boş bırak)"></div><div class="d-flex justify-content-between"><button type="submit" name="islem" value="uye_sil" id="btn-uye-sil" class="btn btn-outline-danger">Sil</button><button type="submit" class="btn btn-success px-4">Kaydet</button></div></form></div></div></div></div>
    <div class="modal fade" id="tesisModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title">Tesis</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><form method="POST"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="tab" value="tesisler"><input type="hidden" name="islem" value="tesis_kaydet"><input type="hidden" name="tesis_id" id="t_id"><div class="mb-2"><input type="text" name="tesis_adi" id="t_adi" class="form-control" required placeholder="Tesis Adı"></div><div class="row g-2 mb-2"><div class="col"><select name="il" id="t_il" class="form-select" required><option value="">İl Seç</option><?php foreach($iller as $il): ?><option value="<?php echo $il['il_id']; ?>"><?php echo htmlspecialchars($il['il_adi']); ?></option><?php endforeach; ?></select></div><div class="col"><select name="ilce" id="t_ilce" class="form-select" required><option value="">Önce İl</option></select></div></div><div class="mb-2"><textarea name="adres" id="t_adres" class="form-control" rows="2" placeholder="Adres"></textarea></div><div class="mb-2"><input type="text" name="iletisim_no" id="t_tel" class="form-control" placeholder="Tel"></div><div class="mb-3"><select name="sahip_id" id="t_sahip" class="form-select"><option value="">Sistem</option><?php foreach($uyeler as $u): ?><option value="<?php echo $u['kullanici_id']; ?>"><?php echo htmlspecialchars($u['ad'].' '.$u['soyad']); ?></option><?php endforeach; ?></select></div><div class="d-flex justify-content-between"><button type="submit" name="islem" value="tesis_sil" id="btn-tesis-sil" class="btn btn-outline-danger">Sil</button><button type="submit" class="btn btn-success px-4">Kaydet</button></div></form></div></div></div></div>
    <div class="modal fade" id="fieldModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title">Saha</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><form method="POST" enctype="multipart/form-data"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="tab" value="fields"><input type="hidden" name="islem" value="saha_kaydet"><input type="hidden" name="saha_id" id="s_id"><div class="mb-3"><select name="tesis_id" id="s_tesis_id" class="form-select" required><?php foreach($tesisler as $t): ?><option value="<?php echo $t['tesis_id']; ?>"><?php echo htmlspecialchars($t['tesis_adi']); ?></option><?php endforeach; ?></select></div><div class="mb-3"><input type="text" name="saha_adi" id="s_adi" class="form-control" required placeholder="Saha Adı"></div><div class="row g-2 mb-3"><div class="col"><input type="number" name="ucret" id="s_ucret" class="form-control" required placeholder="Ücret"></div><div class="col"><input type="number" name="kapasite" id="s_kapasite" class="form-control" placeholder="Kapasite"></div></div><div class="mb-3"><input type="file" name="saha_resmi" class="form-control"></div><div class="form-check form-switch mb-4"><input class="form-check-input" type="checkbox" name="aydinlatma" id="s_aydinlatma"><label class="form-check-label">Aydınlatma</label></div><div class="d-flex justify-content-between"><button type="submit" name="islem" value="saha_sil" id="btn-saha-sil" class="btn btn-outline-danger">Sil</button><button type="submit" class="btn btn-success px-4">Kaydet</button></div></form></div></div></div></div>

    <div class="modal fade" id="modalToday" tabindex="-1"><div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title text-success">Bugün</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body p-0"><table class="table table-dark table-hover mb-0"><tbody><?php foreach($detay_bugun as $m): ?><tr><td><?php echo substr($m['baslangic_saati'],0,5); ?></td><td><?php echo $m['saha_adi']; ?></td><td><?php echo $m['ad'].' '.$m['soyad']; ?></td></tr><?php endforeach; ?></tbody></table></div></div></div></div>
    <div class="modal fade" id="modalFuture" tabindex="-1"><div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title text-primary">Gelecek</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body p-0"><div class="text-end p-2"><form method="POST"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="islem" value="gecmis_mac_sil"><input type="hidden" name="tab" value="dashboard"><button class="btn btn-sm btn-outline-danger">Temizle</button></form></div><table class="table table-dark table-hover mb-0"><tbody><?php foreach($detay_gelecek as $m): ?><tr><td><?php echo date('d.m', strtotime($m['tarih'])); ?></td><td><?php echo substr($m['baslangic_saati'],0,5); ?></td><td><?php echo $m['saha_adi']; ?></td></tr><?php endforeach; ?></tbody></table></div></div></div></div>
    <div class="modal fade" id="modalUsersList" tabindex="-1"><div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title">Son Üyeler</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body p-0"><table class="table table-dark table-hover mb-0"><tbody><?php foreach($detay_uyeler as $u): ?><tr><td><?php echo $u['ad'].' '.$u['soyad']; ?></td><td><?php echo $u['eposta']; ?></td></tr><?php endforeach; ?></tbody></table></div></div></div></div>
    <div class="modal fade" id="modalEarnings" tabindex="-1"><div class="modal-dialog modal-lg modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title text-warning">Kazanç</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body p-0"><div class="p-3 d-flex justify-content-between"><span class="text-white"><?php echo $toplam_kazanc_sayi; ?> ₺</span><form method="POST"><input type="hidden" name="csrf_token" value="<?php echo $_SESSION['csrf_token']; ?>"><input type="hidden" name="islem" value="kazanc_sifirla"><input type="hidden" name="tab" value="dashboard"><button class="btn btn-sm btn-outline-warning">Sıfırla</button></form></div><table class="table table-dark table-hover mb-0"><tbody><?php foreach($detay_kazanc as $k): ?><tr><td><?php echo date('d.m', strtotime($k['islem_tarihi'])); ?></td><td><?php echo $k['ad'].' '.$k['soyad']; ?></td><td class="text-success"><?php echo $k['tutar']; ?></td></tr><?php endforeach; ?></tbody></table></div></div></div></div>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script src="admin.js"></script>
</body>
</html>