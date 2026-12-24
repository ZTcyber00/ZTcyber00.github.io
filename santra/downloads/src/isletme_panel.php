<?php
session_start();
include 'db.php';

// Güvenlik: Sadece 'isletme' rolü
if (!isset($_SESSION['user_id']) || $_SESSION['rol'] != 'isletme') {
    header("Location: index.php"); exit;
}

$user_id = $_SESSION['user_id'];
$mesaj = "";
$aktif_tab = isset($_GET['tab']) ? $_GET['tab'] : 'dashboard'; 
$profil_resmi = !empty($_SESSION['profil_resmi']) ? "uploads/".$_SESSION['profil_resmi'] : "uploads/varsayilan.png";

// Mesajı GET parametresinden al (İptal işleminden dönünce)
if(isset($_GET['msg']) && $_GET['msg']=='iptal_edildi') {
    $mesaj = "Rezervasyon başarıyla iptal edildi ve müşteriye mail gönderildi.";
}

try { $iller = $conn->query("SELECT * FROM Iller ORDER BY il_adi ASC")->fetchAll(PDO::FETCH_ASSOC); } catch(Exception $e) { $iller=[]; }

// --- İSTATİSTİK VERİLERİ ---
$istatistik = [ 'toplam_kazanc' => 0, 'bu_ay_kazanc' => 0, 'toplam_mac' => 0, 'gelecek_mac' => 0 ];
$son_rezervasyonlar = [];
$grafik_gunler = [];
$grafik_veriler = [];
$aktif_rezervasyonlar = []; // Yeni: Rezervasyon Listesi

$tesis_kontrol = $conn->query("SELECT tesis_id FROM Tesisler WHERE kullanici_id = $user_id")->fetch(PDO::FETCH_ASSOC);

if ($tesis_kontrol) {
    $tid = $tesis_kontrol['tesis_id'];
    
    $istatistik['toplam_kazanc'] = $conn->query("SELECT SUM(O.tutar) FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE S.tesis_id = $tid AND O.basarili_mi = 1")->fetchColumn() ?: 0;
    
    $bu_ay = date('Y-m');
    $istatistik['bu_ay_kazanc'] = $conn->query("SELECT SUM(O.tutar) FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE S.tesis_id = $tid AND O.basarili_mi = 1 AND R.tarih LIKE '$bu_ay%'")->fetchColumn() ?: 0;
    
    $istatistik['toplam_mac'] = $conn->query("SELECT COUNT(*) FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id = S.saha_id WHERE S.tesis_id = $tid")->fetchColumn();
    
    $bugun = date('Y-m-d');
    $istatistik['gelecek_mac'] = $conn->query("SELECT COUNT(*) FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id = S.saha_id WHERE S.tesis_id = $tid AND R.tarih >= '$bugun'")->fetchColumn();

    // Grafik
    for ($i = 6; $i >= 0; $i--) {
        $tarih = date('Y-m-d', strtotime("-$i days"));
        $grafik_gunler[] = date('d.m', strtotime($tarih));
        $val = $conn->query("SELECT SUM(O.tutar) FROM Odemeler O JOIN Rezervasyonlar R ON O.rezervasyon_id = R.rezervasyon_id JOIN Sahalar S ON R.saha_id = S.saha_id WHERE S.tesis_id = $tid AND O.basarili_mi = 1 AND R.tarih = '$tarih'")->fetchColumn() ?: 0;
        $grafik_veriler[] = $val;
    }

    // Son Rezervasyonlar (Dashboard için)
    // SQL Server için TOP, MySQL için LIMIT
    try {
        $son_rezervasyonlar = $conn->query("SELECT TOP 5 R.tarih, R.baslangic_saati, S.saha_adi, K.ad, K.soyad, O.tutar FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id = S.saha_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id LEFT JOIN Odemeler O ON R.rezervasyon_id = O.rezervasyon_id WHERE S.tesis_id = $tid ORDER BY R.rezervasyon_id DESC")->fetchAll(PDO::FETCH_ASSOC);
    } catch(Exception $e) {
        $son_rezervasyonlar = $conn->query("SELECT R.tarih, R.baslangic_saati, S.saha_adi, K.ad, K.soyad, O.tutar FROM Rezervasyonlar R JOIN Sahalar S ON R.saha_id = S.saha_id JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id LEFT JOIN Odemeler O ON R.rezervasyon_id = O.rezervasyon_id WHERE S.tesis_id = $tid ORDER BY R.rezervasyon_id DESC LIMIT 5")->fetchAll(PDO::FETCH_ASSOC);
    }

    // YENİ: AKTİF REZERVASYONLAR (İptal edilmemiş ve gelecekteki maçlar)
    $aktif_rezervasyonlar = $conn->query("SELECT R.*, S.saha_adi, K.ad, K.soyad, K.eposta 
                                          FROM Rezervasyonlar R 
                                          JOIN Sahalar S ON R.saha_id = S.saha_id 
                                          JOIN Kullanicilar K ON R.kullanici_id = K.kullanici_id 
                                          WHERE S.tesis_id = $tid AND R.durum != 'Iptal Edildi' 
                                          ORDER BY R.tarih DESC, R.baslangic_saati ASC")->fetchAll(PDO::FETCH_ASSOC);
}

// --- İŞLEMLER ---
if(isset($_POST['tesis_kaydet'])) {
    $il = $_POST['il']; $ilce = $_POST['ilce']; 
    $ad = $_POST['tesis_adi']; $adres = $_POST['adres']; $tel = $_POST['iletisim_no'];
    $kontrol = $conn->query("SELECT tesis_id FROM Tesisler WHERE kullanici_id = $user_id")->fetchColumn();
    if($kontrol) {
        $conn->prepare("UPDATE Tesisler SET il_id=?, ilce_id=?, tesis_adi=?, adres=?, iletisim_no=? WHERE kullanici_id=?")->execute([$il, $ilce, $ad, $adres, $tel, $user_id]);
        $mesaj = "İşletme bilgileri güncellendi.";
    } else {
        $conn->prepare("INSERT INTO Tesisler (il_id, ilce_id, tesis_adi, adres, iletisim_no, kullanici_id) VALUES (?, ?, ?, ?, ?, ?)")->execute([$il, $ilce, $ad, $adres, $tel, $user_id]);
        $mesaj = "Tesis kaydı oluşturuldu.";
    }
    $aktif_tab = 'settings';
}

if(isset($_POST['saha_ekle'])) {
    $tesis_id = $conn->query("SELECT tesis_id FROM Tesisler WHERE kullanici_id = $user_id")->fetchColumn();
    if($tesis_id) {
        $aydinlatma = isset($_POST['aydinlatma']) ? 1 : 0;
        $saha_resim_adi = NULL;
        if(isset($_FILES['saha_resmi']) && $_FILES['saha_resmi']['error'] == 0) {
            $uzanti = pathinfo($_FILES['saha_resmi']['name'], PATHINFO_EXTENSION);
            $saha_resim_adi = "saha_" . time() . "_" . rand(100,999) . "." . $uzanti;
            move_uploaded_file($_FILES['saha_resmi']['tmp_name'], "uploads/" . $saha_resim_adi);
        }
        $conn->prepare("INSERT INTO Sahalar (tesis_id, saha_adi, saatlik_ucret, kapasite, aydinlatma_varmi, resim, adres, telefon) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
             ->execute([$tesis_id, $_POST['saha_adi'], $_POST['ucret'], $_POST['kapasite'], $aydinlatma, $saha_resim_adi, $_POST['adres'], $_POST['telefon']]);
        $mesaj = "Yeni saha eklendi.";
    } else { $mesaj = "Hata: Önce tesis kaydı oluşturun."; }
    $aktif_tab = 'fields';
}

if(isset($_POST['saha_guncelle'])) {
    $saha_id = $_POST['saha_id'];
    $aydinlatma = isset($_POST['aydinlatma']) ? 1 : 0;
    $saha_resim_adi = $_POST['eski_resim'];
    if(isset($_FILES['saha_resmi']) && $_FILES['saha_resmi']['error'] == 0) {
        $uzanti = pathinfo($_FILES['saha_resmi']['name'], PATHINFO_EXTENSION);
        $yeni_resim = "saha_" . time() . "_" . rand(100,999) . "." . $uzanti;
        move_uploaded_file($_FILES['saha_resmi']['tmp_name'], "uploads/" . $yeni_resim);
        if($saha_resim_adi && file_exists("uploads/" . $saha_resim_adi)) { unlink("uploads/" . $saha_resim_adi); }
        $saha_resim_adi = $yeni_resim;
    }
    $conn->prepare("UPDATE Sahalar SET saha_adi=?, saatlik_ucret=?, kapasite=?, aydinlatma_varmi=?, resim=?, adres=?, telefon=? WHERE saha_id=?")
         ->execute([$_POST['saha_adi'], $_POST['ucret'], $_POST['kapasite'], $aydinlatma, $saha_resim_adi, $_POST['adres'], $_POST['telefon'], $saha_id]);
    $mesaj = "Saha güncellendi.";
    $aktif_tab = 'fields';
}

if(isset($_POST['saha_sil'])) {
    $resim_bul = $conn->prepare("SELECT resim FROM Sahalar WHERE saha_id = ?");
    $resim_bul->execute([$_POST['sil_id']]);
    $eski_resim = $resim_bul->fetchColumn();
    if($eski_resim && file_exists("uploads/" . $eski_resim)) { unlink("uploads/" . $eski_resim); }
    $conn->prepare("DELETE FROM Sahalar WHERE saha_id = ?")->execute([$_POST['sil_id']]);
    $mesaj = "Saha silindi.";
    $aktif_tab = 'fields';
}

$tesis = $conn->query("SELECT * FROM Tesisler WHERE kullanici_id = $user_id")->fetch(PDO::FETCH_ASSOC);
$tesis_var = $tesis ? true : false;
$sahalar = [];
if($tesis_var) {
    $sahalar = $conn->query("SELECT * FROM Sahalar WHERE tesis_id = " . $tesis['tesis_id'])->fetchAll(PDO::FETCH_ASSOC);
}
?>

<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SANTRA - İşletme Paneli</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="isletme_panel.css"> <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>

    <div class="mobile-overlay" id="mobileOverlay" onclick="toggleSidebarMenu()"></div>

    <div class="sidebar" id="sidebar">
        <div class="sidebar-brand">
            <img src="uploads/halısaha.png" alt="Logo" style="height: 60px; width: auto; object-fit: contain;">
            <span>SANTRA</span>
        </div>
        <div class="sidebar-menu">
            <a id="link-dashboard" onclick="switchTab('dashboard')" class="active"><i class="fas fa-chart-pie me-3"></i> Genel Bakış</a>
            <a id="link-reservations" onclick="switchTab('reservations')"><i class="fas fa-calendar-check me-3"></i> Rezervasyonlar</a>
            <a id="link-fields" onclick="switchTab('fields')"><i class="fas fa-futbol me-3"></i> Saha Yönetimi</a>
            <a id="link-settings" onclick="switchTab('settings')"><i class="fas fa-cogs me-3"></i> İşletme Bilgileri</a>
            <hr class="border-secondary my-2">
            <a href="index.php"><i class="fas fa-home me-3"></i> Siteye Dön</a>
            <a href="cikis.php" class="text-danger"><i class="fas fa-sign-out-alt me-3"></i> Çıkış Yap</a>
        </div>
    </div>

    <div class="top-navbar" id="topNavbar">
        <div class="d-flex align-items-center">
            <button id="menu-toggle" onclick="toggleSidebarMenu()"><i class="fas fa-bars"></i></button>
            <span class="text-light ms-3 d-none d-md-block">İşletme Yönetim Paneli</span>
        </div>
        <div class="dropdown">
            <a href="#" class="d-flex align-items-center text-decoration-none dropdown-toggle text-white" data-bs-toggle="dropdown">
                <img src="<?php echo $profil_resmi; ?>" class="rounded-circle border border-success me-2" width="35" height="35" style="object-fit:cover;">
                <span><?php echo $_SESSION['ad']; ?></span>
            </a>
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
        <?php if($mesaj): ?>
            <div class="alert alert-success alert-dismissible fade show mb-4" id="msgAlert">
                <i class="fas fa-check-circle me-2"></i> <?php echo $mesaj; ?>
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        <?php endif; ?>

        <div id="dashboard" class="tab-section">
            <h4 class="text-white mb-4">İşletme İstatistikleri</h4>
            <?php if(!$tesis_var): ?>
                <div class="alert alert-warning text-center">İstatistikleri görmek için önce <b>İşletme Bilgileri</b> menüsünden tesis kaydınızı oluşturun.</div>
            <?php else: ?>
                <div class="row g-4 mb-5">
                    <div class="col-md-3"><div class="stat-card card-green"><div class="stat-value"><?php echo number_format($istatistik['toplam_kazanc'], 0); ?> ₺</div><div class="stat-label">Toplam Kazanç</div><i class="fas fa-wallet stat-icon"></i></div></div>
                    <div class="col-md-3"><div class="stat-card card-blue"><div class="stat-value"><?php echo number_format($istatistik['bu_ay_kazanc'], 0); ?> ₺</div><div class="stat-label">Bu Ay</div><i class="fas fa-calendar-alt stat-icon"></i></div></div>
                    <div class="col-md-3"><div class="stat-card card-orange"><div class="stat-value"><?php echo $istatistik['toplam_mac']; ?></div><div class="stat-label">Toplam Maç</div><i class="fas fa-futbol stat-icon"></i></div></div>
                    <div class="col-md-3"><div class="stat-card card-purple"><div class="stat-value"><?php echo $istatistik['gelecek_mac']; ?></div><div class="stat-label">Gelecek Maçlar</div><i class="fas fa-clock stat-icon"></i></div></div>
                </div>
                <div class="row g-4">
                    <div class="col-lg-8"><div class="card bg-dark border-secondary"><div class="card-header bg-dark border-secondary"><h5 class="text-white mb-0">Haftalık Kazanç Grafiği</h5></div><div class="card-body"><canvas id="kazancChart" style="max-height: 300px;"></canvas></div></div></div>
                    <div class="col-lg-4"><div class="card bg-dark border-secondary h-100"><div class="card-header bg-dark border-secondary"><h5 class="text-white mb-0">Son İşlemler</h5></div><div class="card-body p-0"><div class="list-group list-group-flush"><?php foreach($son_rezervasyonlar as $sr): ?><div class="list-group-item bg-dark text-white border-secondary d-flex justify-content-between align-items-center"><div><small class="text-muted d-block"><?php echo date('d.m H:i', strtotime($sr['tarih'].' '.$sr['baslangic_saati'])); ?></small><span class="fw-bold"><?php echo $sr['ad'].' '.substr($sr['soyad'],0,1).'.'; ?></span><br><small class="text-success"><?php echo $sr['saha_adi']; ?></small></div><span class="badge bg-success">+<?php echo $sr['tutar']; ?> ₺</span></div><?php endforeach; ?><?php if(empty($son_rezervasyonlar)): ?><div class="p-3 text-center text-muted">Henüz işlem yok.</div><?php endif; ?></div></div></div></div>
                </div>
            <?php endif; ?>
        </div>

        <div id="reservations" class="tab-section" style="display:none;">
            <h4 class="text-white mb-4">Rezervasyon Yönetimi</h4>
            <div class="card bg-dark border border-secondary p-3">
                <div class="custom-table-container">
                    <table class="table table-dark table-hover align-middle mb-0">
                        <thead>
                            <tr>
                                <th>Tarih</th>
                                <th>Saat</th>
                                <th>Saha</th>
                                <th>Müşteri</th>
                                <th>Durum</th>
                                <th class="text-end">İşlem</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach($aktif_rezervasyonlar as $rez): ?>
                            <tr>
                                <td><?php echo date('d.m.Y', strtotime($rez['tarih'])); ?></td>
                                <td class="fw-bold text-info"><?php echo substr($rez['baslangic_saati'], 0, 5); ?></td>
                                <td><?php echo htmlspecialchars($rez['saha_adi']); ?></td>
                                <td>
                                    <?php echo htmlspecialchars($rez['ad'] . ' ' . $rez['soyad']); ?><br>
                                    <small class="text-muted"><?php echo htmlspecialchars($rez['eposta']); ?></small>
                                </td>
                                <td><span class="badge bg-success"><?php echo htmlspecialchars($rez['durum']); ?></span></td>
                                <td class="text-end">
                                    <form action="rezervasyon_iptal.php" method="POST" onsubmit="return confirm('Bu rezervasyonu iptal etmek istediğinize emin misiniz? Kullanıcıya bilgilendirme maili gönderilecektir.');">
                                        <input type="hidden" name="iptal_id" value="<?php echo $rez['rezervasyon_id']; ?>">
                                        <button type="submit" class="btn btn-sm btn-outline-danger">
                                            <i class="fas fa-times-circle me-1"></i> İptal Et
                                        </button>
                                    </form>
                                </td>
                            </tr>
                            <?php endforeach; ?>
                            <?php if(empty($aktif_rezervasyonlar)): ?>
                                <tr><td colspan="6" class="text-center text-muted py-4">Aktif rezervasyon bulunmuyor.</td></tr>
                            <?php endif; ?>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <div id="fields" class="tab-section" style="display:none;">
            <h4 class="text-white mb-4">Saha Yönetimi</h4>
            <?php if(!$tesis_var): ?>
                <div class="alert alert-warning text-center">Saha ekleyebilmek için önce <b>"İşletme Bilgileri"</b> menüsünden tesisinizi kaydetmelisiniz.</div>
            <?php else: ?>
                <div class="card p-4 bg-dark border border-secondary mb-5">
                    <h5 class="text-success mb-3 fw-bold"><i class="fas fa-plus-circle"></i> Yeni Saha Ekle</h5>
                    <form method="POST" enctype="multipart/form-data" class="row g-3">
                        <div class="col-md-6"><label class="form-label-custom">Saha Adı</label><input type="text" name="saha_adi" class="form-control-custom" placeholder="Örn: Kuzey Sahası" required></div>
                        <div class="col-md-3"><label class="form-label-custom">Ücret (TL)</label><input type="number" name="ucret" class="form-control-custom" placeholder="0" required></div>
                        <div class="col-md-3"><label class="form-label-custom">Kapasite</label><input type="number" name="kapasite" class="form-control-custom" value="14" required></div>
                        
                        <div class="col-md-6"><label class="form-label-custom">Saha Adresi</label><input type="text" name="adres" class="form-control-custom" placeholder="Sahanın tam adresi" required></div>
                        <div class="col-md-6"><label class="form-label-custom">Saha Telefonu</label><input type="text" name="telefon" class="form-control-custom" placeholder="0555..." required></div>

                        <div class="col-12"><label class="form-label-custom">Saha Fotoğrafı</label><input type="file" name="saha_resmi" class="form-control-custom" accept="image/*"></div>
                        <div class="col-12 d-flex justify-content-between align-items-center mt-4">
                            <div class="form-check form-switch"><input class="form-check-input" type="checkbox" name="aydinlatma" checked><label class="form-check-label text-white ms-2">Aydınlatma Var</label></div>
                            <button type="submit" name="saha_ekle" class="btn btn-success px-5 fw-bold">YAYINLA</button>
                        </div>
                    </form>
                </div>

                <h5 class="text-white mb-3">Yayındaki Sahalarım</h5>
                <div class="custom-table-container">
                    <table class="table table-dark table-hover align-middle">
                        <thead><tr><th>Resim</th><th>Saha Adı</th><th>Adres</th><th>Telefon</th><th>Fiyat</th><th>İşlem</th></tr></thead>
                        <tbody>
                            <?php foreach($sahalar as $s): ?>
                            <tr class="clickable-row" onclick='openEditModal(<?php echo json_encode($s); ?>)'>
                                <td><?php if(!empty($s['resim'])): ?><img src="uploads/<?php echo $s['resim']; ?>" style="width: 60px; height: 40px; object-fit: cover; border-radius: 4px;"><?php else: ?><span class="text-muted small">Yok</span><?php endif; ?></td>
                                <td class="fw-bold text-success"><?php echo $s['saha_adi']; ?></td>
                                <td class="small"><?php echo $s['adres'] ? substr($s['adres'],0,20).'...' : '-'; ?></td>
                                <td class="small"><?php echo $s['telefon']; ?></td>
                                <td><?php echo $s['saatlik_ucret']; ?> ₺</td>
                                <td class="text-end" onclick="event.stopPropagation();">
                                    <form method="POST" onsubmit="return confirm('Silinsin mi?');" style="display:inline;"><input type="hidden" name="sil_id" value="<?php echo $s['saha_id']; ?>"><button type="submit" name="saha_sil" class="btn btn-sm btn-outline-danger"><i class="fas fa-trash"></i></button></form>
                                    <button class="btn btn-sm btn-outline-info ms-2" onclick='openEditModal(<?php echo json_encode($s); ?>)'><i class="fas fa-edit"></i></button>
                                </td>
                            </tr>
                            <?php endforeach; ?>
                            <?php if(empty($sahalar)): ?><tr><td colspan="6" class="text-center text-muted py-4">Henüz saha eklemediniz.</td></tr><?php endif; ?>
                        </tbody>
                    </table>
                </div>
            <?php endif; ?>
        </div>

        <div id="settings" class="tab-section" style="display:none;">
            <div class="row justify-content-center">
                <div class="col-md-8">
                    <div class="card p-4 bg-dark border border-secondary">
                        <h4 class="text-white mb-4 fw-bold">İşletme Ayarları</h4>
                        <form method="POST">
                            <div class="mb-3"><label class="form-label-custom">İşletme Adı</label><input type="text" name="tesis_adi" value="<?php echo $tesis_var ? $tesis['tesis_adi'] : ''; ?>" class="form-control-custom" required></div>
                            <div class="row g-3 mb-3">
                                <div class="col-md-6"><label class="form-label-custom">Şehir</label><select name="il" id="il_secimi" class="form-select-custom" required><option value="">Seçiniz</option><?php foreach($iller as $il): ?><option value="<?php echo $il['il_id']; ?>" <?php echo ($tesis_var && $tesis['il_id'] == $il['il_id']) ? 'selected' : ''; ?>><?php echo $il['il_adi']; ?></option><?php endforeach; ?></select></div>
                                <div class="col-md-6"><label class="form-label-custom">İlçe</label><select name="ilce" id="ilce_secimi" class="form-select-custom" required><option value="">Önce İl Seçiniz</option></select></div>
                            </div>
                            <div class="mb-3"><label class="form-label-custom">Merkez Adres</label><textarea name="adres" class="form-control-custom" rows="2" required><?php echo $tesis_var ? $tesis['adres'] : ''; ?></textarea></div>
                            <div class="mb-4"><label class="form-label-custom">Merkez İletişim</label><input type="text" name="iletisim_no" value="<?php echo $tesis_var ? $tesis['iletisim_no'] : ''; ?>" class="form-control-custom" required></div>
                            <button type="submit" name="tesis_kaydet" class="btn btn-success w-100 fw-bold">BİLGİLERİ GÜNCELLE</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <div class="modal fade" id="editSahaModal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header border-secondary"><h5 class="modal-title text-info fw-bold">Sahayı Düzenle</h5><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div>
                <div class="modal-body">
                    <form method="POST" enctype="multipart/form-data">
                        <input type="hidden" name="saha_guncelle" value="1"><input type="hidden" name="saha_id" id="edit_saha_id"><input type="hidden" name="eski_resim" id="edit_eski_resim">
                        <div class="mb-3"><label class="form-label-custom">Saha Adı</label><input type="text" name="saha_adi" id="edit_saha_adi" class="form-control-custom" required></div>
                        <div class="row g-2 mb-3"><div class="col"><label class="form-label-custom">Ücret (TL)</label><input type="number" name="ucret" id="edit_ucret" class="form-control-custom" required></div><div class="col"><label class="form-label-custom">Kapasite</label><input type="number" name="kapasite" id="edit_kapasite" class="form-control-custom" required></div></div>
                        
                        <div class="mb-3"><label class="form-label-custom">Saha Adresi</label><input type="text" name="adres" id="edit_adres" class="form-control-custom" required></div>
                        <div class="mb-3"><label class="form-label-custom">Saha Telefonu</label><input type="text" name="telefon" id="edit_telefon" class="form-control-custom" required></div>

                        <div class="mb-3"><label class="form-label-custom">Yeni Fotoğraf</label><input type="file" name="saha_resmi" class="form-control-custom" accept="image/*"></div>
                        <div class="form-check form-switch mb-4"><input class="form-check-input" type="checkbox" name="aydinlatma" id="edit_aydinlatma"><label class="form-check-label text-white">Aydınlatma Var</label></div>
                        <button type="submit" class="btn btn-info w-100 fw-bold">GÜNCELLE</button>
                    </form>
                </div>
            </div>
        </div>
    </div>

    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    
    <script>
        window.config = {
            aktifTab: "<?php echo $aktif_tab; ?>",
            il: "<?php echo $tesis_var ? $tesis['il_id'] : ''; ?>",
            ilce: "<?php echo $tesis_var ? $tesis['ilce_id'] : ''; ?>",
            grafikGunler: <?php echo json_encode($grafik_gunler); ?>,
            grafikVeriler: <?php echo json_encode($grafik_veriler); ?>
        };
    </script>
    
    <script src="isletme_panel.js"></script> 
</body>
</html>