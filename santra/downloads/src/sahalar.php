<?php
session_start();
include 'db.php';

// --- YORUM VE FAVORİ İŞLEMLERİ ---
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['yorum_yap'])) {
    if (!isset($_SESSION['user_id'])) { echo "<script>alert('Giriş yapmalısınız!');</script>"; } 
    else {
        try {
            $conn->prepare("INSERT INTO Yorumlar (saha_id, kullanici_id, puan, yorum_metni) VALUES (?, ?, ?, ?)")
                 ->execute([$_POST['saha_id'], $_SESSION['user_id'], $_POST['puan'], $_POST['yorum_metni']]);
            header("Location: sahalar.php?msg=yorum_basarili"); exit;
        } catch (Exception $e) { echo "<script>alert('Hata!');</script>"; }
    }
}

if (isset($_POST['favori_islem'])) {
    if (!isset($_SESSION['user_id'])) { header("Location: sahalar.php?msg=giris_gerekli"); exit; }
    $s_id = $_POST['fav_saha_id']; $u_id = $_SESSION['user_id'];
    $kontrol = $conn->prepare("SELECT favori_id FROM Favoriler WHERE kullanici_id = ? AND saha_id = ?");
    $kontrol->execute([$u_id, $s_id]);
    if ($kontrol->fetch()) { $conn->prepare("DELETE FROM Favoriler WHERE kullanici_id = ? AND saha_id = ?")->execute([$u_id, $s_id]); } 
    else { $conn->prepare("INSERT INTO Favoriler (kullanici_id, saha_id) VALUES (?, ?)")->execute([$u_id, $s_id]); }
    header("Location: sahalar.php"); exit;
}

// FİLTRELEME & VERİ ÇEKME
$il_id = isset($_GET['il']) ? $_GET['il'] : '';
$ilce_id = isset($_GET['ilce']) ? $_GET['ilce'] : '';
$arama = isset($_GET['q']) ? $_GET['q'] : '';
$tarih = isset($_GET['tarih']) ? $_GET['tarih'] : date('Y-m-d');

try { $iller = $conn->query("SELECT * FROM Iller ORDER BY il_adi ASC")->fetchAll(PDO::FETCH_ASSOC); } catch (Exception $e) { $iller = []; }

$sql = "SELECT Sahalar.*, Sahalar.adres AS saha_adres, Sahalar.telefon AS saha_telefon, Tesisler.tesis_adi, Tesisler.adres AS tesis_adres, Iller.il_adi, Ilceler.ilce_adi,
        (SELECT AVG(CAST(puan AS FLOAT)) FROM Yorumlar WHERE saha_id = Sahalar.saha_id) as ortalama_puan,
        (SELECT COUNT(*) FROM Yorumlar WHERE saha_id = Sahalar.saha_id) as yorum_sayisi
        FROM Sahalar 
        JOIN Tesisler ON Sahalar.tesis_id = Tesisler.tesis_id
        LEFT JOIN Iller ON Tesisler.il_id = Iller.il_id
        LEFT JOIN Ilceler ON Tesisler.ilce_id = Ilceler.ilce_id
        WHERE 1=1";

$params = [];
if($il_id != '') { $sql .= " AND Tesisler.il_id = ?"; $params[] = $il_id; }
if($ilce_id != '') { $sql .= " AND Tesisler.ilce_id = ?"; $params[] = $ilce_id; }
if($arama != '') { $sql .= " AND (Sahalar.saha_adi LIKE ? OR Tesisler.tesis_adi LIKE ?)"; $params[] = "%$arama%"; $params[] = "%$arama%"; }

$stmt = $conn->prepare($sql);
$stmt->execute($params);
$sahalar = $stmt->fetchAll(PDO::FETCH_ASSOC);

$favori_ids = [];
if (isset($_SESSION['user_id'])) {
    $fav_stmt = $conn->prepare("SELECT saha_id FROM Favoriler WHERE kullanici_id = ?");
    $fav_stmt->execute([$_SESSION['user_id']]);
    $favori_ids = $fav_stmt->fetchAll(PDO::FETCH_COLUMN);
}

// Ekipmanları veritabanından çek (ERD'ye uygun: kiralama_ucreti ve ekipman_id)
$ekipmanlar = $conn->query("SELECT * FROM Ekipmanlar")->fetchAll(PDO::FETCH_ASSOC);

$stmt_rez = $conn->prepare("SELECT saha_id, baslangic_saati FROM Rezervasyonlar WHERE tarih = ?");
$stmt_rez->execute([$tarih]);
$rezervasyonlar = $stmt_rez->fetchAll(PDO::FETCH_ASSOC);
$doluListesi = [];
foreach($rezervasyonlar as $rez) { $doluListesi[$rez['saha_id']][] = substr($rez['baslangic_saati'], 0, 5); }
$saatler = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];
$profil_resmi = !empty($_SESSION['profil_resmi']) ? "uploads/".$_SESSION['profil_resmi'] : "uploads/varsayilan.png";
?>

<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SANTRA - Sahalar</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="sahalar.css">
</head>
<body class="d-flex flex-column min-vh-100">

    <div class="side-navbar" id="sideNavbar">
        <div class="menu-divider-toggle" id="menuHandle"></div>
        <div class="side-nav-links-wrapper">
            <a href="index.php" class="side-nav-link">Ana Sayfa</a>
            <?php if(!isset($_SESSION['user_id'])): ?>
                <a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#registerModal">Üye Ol</a>
                <a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#isletmeModal">İşletme Ol</a>
            <?php endif; ?>
            <a href="sahalar.php" class="side-nav-link active">Sahalar</a>
            <a href="hakkimizda.php" class="side-nav-link">Hakkımızda</a>
            <a href="iletisim.php" class="side-nav-link">İletişim</a>
        </div>
    </div>

    <nav class="navbar navbar-expand-lg navbar-dark bg-black sticky-top border-bottom border-secondary">
        <div class="container">
            <a class="navbar-brand fw-bold" href="index.php">
                <img src="uploads/halısaha.png" alt="Logo" class="navbar-brand-logo">
                <span style="color: #006400; position: relative; top: -2px;">SANTRA</span>
            </a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"><span class="navbar-toggler-icon"></span></button>
            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav mx-auto d-lg-none">
                    <li class="nav-item"><a class="nav-link" href="index.php">Ana Sayfa</a></li>
                    <?php if(!isset($_SESSION['user_id'])): ?>
                        <li class="nav-item"><a class="nav-link text-success fw-bold cursor-pointer" href="#" data-bs-toggle="modal" data-bs-target="#registerModal"><i class="fas fa-user-plus"></i> Üye Ol</a></li>
                        <li class="nav-item"><a class="nav-link text-warning cursor-pointer" href="#" data-bs-toggle="modal" data-bs-target="#isletmeModal"><i class="fas fa-briefcase"></i> İşletme Ol</a></li>
                    <?php endif; ?>
                    <li class="nav-item"><a class="nav-link active" href="sahalar.php">Sahalar</a></li>
                    <li class="nav-item"><a class="nav-link" href="hakkimizda.php">Hakkımızda</a></li>
                    <li class="nav-item"><a class="nav-link" href="iletisim.php">İletişim</a></li>
                </ul>
                <?php if(isset($_SESSION['user_id'])): ?>
                    <div class="dropdown ms-auto">
                        <a href="#" class="d-flex align-items-center text-white text-decoration-none dropdown-toggle" data-bs-toggle="dropdown">
                            <img src="<?php echo $profil_resmi; ?>" class="rounded-circle me-2 border border-success" width="35" height="35" style="object-fit:cover;"><span><?php echo $_SESSION['ad']; ?></span>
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
                <?php else: ?>
                    <div class="ms-auto d-lg-block d-none"><button type="button" class="btn btn-outline-light" data-bs-toggle="modal" data-bs-target="#loginModal"><i class="fas fa-sign-in-alt"></i> Giriş Yap</button></div>
                    <div class="d-lg-none mt-2"><button type="button" class="btn btn-outline-light w-100" data-bs-toggle="modal" data-bs-target="#loginModal"><i class="fas fa-sign-in-alt"></i> Giriş Yap</button></div>
                <?php endif; ?>
            </div>
        </div>
    </nav>

    <div class="container mt-4 mb-5 flex-grow-1">
        <?php 
        if(isset($_GET['msg'])) {
            if($_GET['msg']=='yorum_basarili') echo '<div class="alert alert-success alert-dismissible fade show">Yorumunuz kaydedildi!<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>';
            if($_GET['msg']=='giris_gerekli') echo '<div class="alert alert-warning alert-dismissible fade show">Favori eklemek için giriş yapmalısınız!<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>';
        }
        ?>

        <div class="filter-card">
            <form action="sahalar.php" method="GET">
                <div class="row g-3 align-items-end">
                    <div class="col-md-3"><label class="filter-label">Şehir</label><select name="il" id="il_secimi" class="form-select form-select-dark"><option value="">Tümü</option><?php foreach($iller as $il): ?><option value="<?php echo $il['il_id']; ?>" <?php echo ($il_id == $il['il_id']) ? 'selected' : ''; ?>><?php echo $il['il_adi']; ?></option><?php endforeach; ?></select></div>
                    <div class="col-md-3"><label class="filter-label">İlçe</label><select name="ilce" id="ilce_secimi" class="form-select form-select-dark"><option value="">Tümü</option></select></div>
                    <div class="col-md-3"><label class="filter-label">Arama</label><input type="text" name="q" class="form-control form-control-dark" placeholder="Saha adı..." value="<?php echo htmlspecialchars($arama); ?>"></div>
                    <div class="col-md-2"><label class="filter-label">Tarih</label><input type="date" name="tarih" class="form-control form-control-dark" value="<?php echo $tarih; ?>" min="<?php echo date('Y-m-d'); ?>"></div>
                    <div class="col-md-1"><button type="submit" class="btn btn-success w-100"><i class="fas fa-search"></i></button></div>
                </div>
            </form>
        </div>

        <div class="row">
            <?php if(empty($sahalar)): ?><div class="col-12"><div class="alert alert-dark text-center py-5 text-white">Aradığınız kriterlere uygun saha bulunamadı.</div></div><?php endif; ?>

            <?php foreach($sahalar as $saha): 
                $puan = $saha['ortalama_puan'] ? number_format($saha['ortalama_puan'], 1) : '0.0';
                $yorum_sayisi = $saha['yorum_sayisi'];
                $favori_mi = in_array($saha['saha_id'], $favori_ids);
                $resimYolu = !empty($saha['resim']) ? "uploads/".$saha['resim'] : "uploads/halısaha.png";
                $gosterilecek_adres = !empty($saha['saha_adres']) ? $saha['saha_adres'] : $saha['tesis_adres'];
                $gosterilecek_tel = !empty($saha['saha_telefon']) ? $saha['saha_telefon'] : 'Belirtilmemiş';
            ?>
            <div class="col-md-4 mb-4">
                <div class="card h-100 border-secondary bg-dark text-white">
                    <div class="card-img-top" data-bs-toggle="modal" data-bs-target="#modal<?php echo $saha['saha_id']; ?>">
                        <img src="<?php echo $resimYolu; ?>" style="width:100%; height:100%; object-fit:cover;">
                        <form method="POST" style="display:inline; position: absolute; top:10px; right:10px; z-index:20;">
                            <input type="hidden" name="favori_islem" value="1">
                            <input type="hidden" name="fav_saha_id" value="<?php echo $saha['saha_id']; ?>">
                            <button type="submit" class="fav-btn <?php echo $favori_mi ? 'active' : ''; ?>">
                                <i class="<?php echo $favori_mi ? 'fas' : 'far'; ?> fa-heart"></i>
                            </button>
                        </form>
                    </div>
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-start">
                            <h5 class="card-title fw-bold text-success"><?php echo htmlspecialchars($saha['saha_adi']); ?></h5>
                            <div class="text-warning small fw-bold"><i class="fas fa-star"></i> <?php echo $puan; ?> <span class="text-muted fw-normal">(<?php echo $yorum_sayisi; ?>)</span></div>
                        </div>
                        <p class="small text-muted mb-1"><i class="fas fa-map-marker-alt"></i> <?php echo $saha['ilce_adi'] . ' / ' . $saha['il_adi']; ?></p>
                        <p class="small text-muted"><?php echo $saha['tesis_adi']; ?></p>
                        <div class="mb-3"><span class="badge bg-secondary border border-secondary">👥 <?php echo $saha['kapasite']; ?> Kişilik</span> <?php if($saha['aydinlatma_varmi']): ?><span class="badge bg-black border border-warning text-warning">💡 Işık Var</span><?php endif; ?></div>
                        <div class="d-flex justify-content-between align-items-center">
                            <h4 class="text-white mb-0"><?php echo $saha['saatlik_ucret']; ?> ₺</h4>
                            <button class="btn btn-success" data-bs-toggle="modal" data-bs-target="#modal<?php echo $saha['saha_id']; ?>">İncele / Kirala</button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="modal fade" id="modal<?php echo $saha['saha_id']; ?>" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header border-secondary"><h5 class="modal-title fw-bold text-success"><?php echo htmlspecialchars($saha['saha_adi']); ?></h5><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div>
                        <div class="modal-body">
                            <ul class="nav nav-tabs mb-3">
                                <li class="nav-item"><button class="nav-link active" data-bs-toggle="tab" data-bs-target="#bilgi<?php echo $saha['saha_id']; ?>">ℹ️ Bilgiler</button></li>
                                
                                <?php if(isset($_SESSION['user_id'])): ?>
                                <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#rez<?php echo $saha['saha_id']; ?>">📅 Rezervasyon</button></li>
                                <?php endif; ?>
                                
                                <li class="nav-item"><button class="nav-link" data-bs-toggle="tab" data-bs-target="#yorum<?php echo $saha['saha_id']; ?>">💬 Yorumlar (<?php echo $yorum_sayisi; ?>)</button></li>
                            </ul>
                            
                            <div class="tab-content">
                                <div class="tab-pane fade show active" id="bilgi<?php echo $saha['saha_id']; ?>">
                                    <img src="<?php echo $resimYolu; ?>" class="modal-detay-resim" alt="Saha Resmi">
                                    <div class="row">
                                        <div class="col-md-7">
                                            <h6 class="text-success border-bottom border-secondary pb-2 mb-3">Konum & İletişim</h6>
                                            <ul class="ozellik-listesi">
                                                <li><i class="fas fa-building"></i> <strong>Tesis:</strong> <?php echo $saha['tesis_adi']; ?></li>
                                                <li><i class="fas fa-map-marker-alt"></i> <strong>Adres:</strong> <br> <span class="text-muted small"><?php echo $gosterilecek_adres; ?></span></li>
                                                <li><i class="fas fa-phone"></i> <strong>Telefon:</strong> <?php echo $gosterilecek_tel; ?></li>
                                            </ul>
                                        </div>
                                        <div class="col-md-5">
                                            <h6 class="text-success border-bottom border-secondary pb-2 mb-3">Saha Özellikleri</h6>
                                            <ul class="ozellik-listesi">
                                                <li><i class="fas fa-users"></i> Kapasite: <?php echo $saha['kapasite']; ?> Kişilik</li>
                                                <li><i class="fas fa-lightbulb"></i> Aydınlatma: <?php echo $saha['aydinlatma_varmi'] ? '<span class="text-success">Var</span>' : '<span class="text-danger">Yok</span>'; ?></li>
                                                <li><i class="fas fa-futbol"></i> Çim Türü: Suni Çim</li>
                                                <li><i class="fas fa-ruler-combined"></i> Boyut: Standart</li>
                                            </ul>
                                            <div class="alert alert-dark border border-success mt-3 text-center">
                                                <small class="text-success fw-bold">Saatlik Ücret</small><br>
                                                <span class="fs-4"><?php echo $saha['saatlik_ucret']; ?> ₺</span>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div class="text-end mt-3">
                                        <?php if(isset($_SESSION['user_id'])): ?>
                                            <button class="btn btn-success" onclick="$('#modal<?php echo $saha['saha_id']; ?> button[data-bs-target=\'#rez<?php echo $saha['saha_id']; ?>\']').tab('show')">Rezervasyon Yap ➡</button>
                                        <?php else: ?>
                                            <button class="btn btn-success" data-bs-toggle="modal" data-bs-target="#loginModal">Rezervasyon Yap ➡</button>
                                        <?php endif; ?>
                                    </div>
                                </div>

                                <?php if(isset($_SESSION['user_id'])): ?>
                                <div class="tab-pane fade" id="rez<?php echo $saha['saha_id']; ?>">
                                    <div id="adim-saat-<?php echo $saha['saha_id']; ?>">
                                        <div class="mb-4 text-center"><label class="text-muted mb-2">Tarih Seçiniz:</label><input type="date" class="form-control bg-dark text-white border-secondary mx-auto w-50 text-center" value="<?php echo $tarih; ?>" min="<?php echo date('Y-m-d'); ?>" onchange="saatleriGuncelle(<?php echo $saha['saha_id']; ?>, this.value)"></div>
                                        <div id="saat-listesi-<?php echo $saha['saha_id']; ?>"><div class="row"><?php foreach($saatler as $saat): $isDolu = isset($doluListesi[$saha['saha_id']]) && in_array($saat, $doluListesi[$saha['saha_id']]); ?><div class="col-4 col-md-3"><?php if($isDolu): ?><button class="btn btn-danger saat-btn" disabled><?php echo $saat; ?><br><small>DOLU</small></button><?php else: ?><button onclick="ekipmanAdiminaGec(<?php echo $saha['saha_id']; ?>, '<?php echo $saat; ?>')" class="btn btn-outline-success saat-btn"><?php echo $saat; ?><br><small>SEÇ</small></button><?php endif; ?></div><?php endforeach; ?></div></div>
                                    </div>
                                    
                                    <div id="adim-ekipman-<?php echo $saha['saha_id']; ?>" class="odeme-adimi">
                                        <button onclick="saatAdiminaDon(<?php echo $saha['saha_id']; ?>)" class="btn btn-sm btn-secondary mb-3">⬅ Geri</button>
                                        
                                        <form action="odeme.php" method="POST"> 
                                            <input type="hidden" name="saha_id" value="<?php echo $saha['saha_id']; ?>">
                                            <input type="hidden" name="tarih" id="form-tarih-<?php echo $saha['saha_id']; ?>" value="<?php echo $tarih; ?>">
                                            <input type="hidden" name="saat" id="input-saat-<?php echo $saha['saha_id']; ?>">
                                            <input type="hidden" name="ucret" value="<?php echo $saha['saatlik_ucret']; ?>">
                                            
                                            <div class="alert alert-dark border-success text-white">Seçilen Saat: <strong id="goster-saat-<?php echo $saha['saha_id']; ?>" class="text-success"></strong></div>
                                            
                                            <h6 class="text-success border-bottom border-secondary pb-2">Ekipman Kiralama (İsteğe Bağlı)</h6>
                                            <div class="bg-dark p-2 rounded mb-3">
                                                <?php if(empty($ekipmanlar)): ?>
                                                    <div class="text-muted small text-center">Kiralanacak ekipman bulunmuyor.</div>
                                                <?php else: ?>
                                                    <div class="row">
                                                    <?php foreach($ekipmanlar as $ekip): ?>
                                                        <div class="col-12 mb-2">
                                                            <div class="d-flex justify-content-between align-items-center p-2 border border-secondary rounded">
                                                                <div>
                                                                    <span class="text-white"><?php echo htmlspecialchars($ekip['ekipman_adi']); ?></span><br>
                                                                    <?php if($ekip['kiralama_ucreti'] > 0): ?>
                                                                        <small class="text-muted">+<?php echo number_format($ekip['kiralama_ucreti'], 2); ?> ₺ / adet</small>
                                                                    <?php else: ?>
                                                                        <small class="text-success">Ücretsiz</small>
                                                                    <?php endif; ?>
                                                                </div>
                                                                <div class="d-flex align-items-center">
                                                                    <label class="text-muted small me-2">Adet:</label>
                                                                    <input type="number" name="ekipman[<?php echo $ekip['ekipman_id']; ?>]" 
                                                                           class="form-control form-control-sm text-center bg-dark text-white border-secondary" 
                                                                           style="width: 60px;" 
                                                                           value="0" min="0" max="22">
                                                                </div>
                                                            </div>
                                                        </div>
                                                    <?php endforeach; ?>
                                                    </div>
                                                <?php endif; ?>
                                            </div>
                                            
                                            <button type="submit" class="btn btn-success w-100 mt-2 fw-bold">ÖDEMEYE GEÇ ➡</button>
                                        </form>
                                    </div>
                                </div>
                                <?php endif; ?>

                                <div class="tab-pane fade" id="yorum<?php echo $saha['saha_id']; ?>">
                                    <?php $stmt_y = $conn->prepare("SELECT Y.*, K.ad, K.soyad FROM Yorumlar Y JOIN Kullanicilar K ON Y.kullanici_id = K.kullanici_id WHERE Y.saha_id = ? ORDER BY Y.tarih DESC"); $stmt_y->execute([$saha['saha_id']]); $yorumlar = $stmt_y->fetchAll(PDO::FETCH_ASSOC); ?>
                                    <div class="mb-4" style="max-height: 300px; overflow-y: auto;">
                                        <?php if(empty($yorumlar)): ?><p class="text-center text-muted py-3">Henüz yorum yapılmamış.</p><?php else: foreach($yorumlar as $y): ?><div class="border-bottom border-secondary pb-2 mb-2"><div class="d-flex justify-content-between"><span class="text-white fw-bold"><?php echo $y['ad'].' '.substr($y['soyad'],0,1).'.'; ?></span><span class="text-warning small"><?php echo str_repeat('★', $y['puan']); ?></span></div><p class="text-muted small mb-0"><?php echo htmlspecialchars($y['yorum_metni']); ?></p><small class="text-secondary" style="font-size: 0.7rem;"><?php echo date('d.m.Y', strtotime($y['tarih'])); ?></small></div><?php endforeach; endif; ?>
                                    </div>
                                    <?php if(isset($_SESSION['user_id'])): ?><form method="POST" class="border-top border-secondary pt-3"><input type="hidden" name="saha_id" value="<?php echo $saha['saha_id']; ?>"><div class="text-center mb-2"><div class="rating"><input type="radio" name="puan" id="star5-<?php echo $saha['saha_id']; ?>" value="5"><label for="star5-<?php echo $saha['saha_id']; ?>">★</label><input type="radio" name="puan" id="star4-<?php echo $saha['saha_id']; ?>" value="4"><label for="star4-<?php echo $saha['saha_id']; ?>">★</label><input type="radio" name="puan" id="star3-<?php echo $saha['saha_id']; ?>" value="3"><label for="star3-<?php echo $saha['saha_id']; ?>">★</label><input type="radio" name="puan" id="star2-<?php echo $saha['saha_id']; ?>" value="2"><label for="star2-<?php echo $saha['saha_id']; ?>">★</label><input type="radio" name="puan" id="star1-<?php echo $saha['saha_id']; ?>" value="1"><label for="star1-<?php echo $saha['saha_id']; ?>">★</label></div><small class="text-muted">Puan Verin</small></div><div class="mb-2"><textarea name="yorum_metni" class="form-control bg-dark text-white border-secondary" rows="2" placeholder="Deneyiminizi yazın..." required></textarea></div><button type="submit" name="yorum_yap" class="btn btn-outline-success w-100 btn-sm">Yorumu Gönder</button></form><?php else: ?><div class="text-center mt-3"><small class="text-muted">Yorum yapmak için giriş yapmalısınız.</small></div><?php endif; ?>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <?php endforeach; ?>
        </div>
    </div>

    <?php include 'modals.php'; ?>
    <?php include 'footer.php'; ?>
    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script>
        var urlIl = "<?php echo $il_id; ?>";
        var urlIlce = "<?php echo $ilce_id; ?>";
    </script>
    <script src="sahalar.js"></script>
</body>
</html>