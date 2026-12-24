<?php
include 'db.php';

if(isset($_POST['saha_id']) && isset($_POST['tarih'])) {
    $saha_id = $_POST['saha_id'];
    $tarih = $_POST['tarih'];
    
    // Dolu saatleri çek
    $stmt = $conn->prepare("SELECT baslangic_saati FROM Rezervasyonlar WHERE saha_id = ? AND tarih = ?");
    $stmt->execute([$saha_id, $tarih]);
    $rezervasyonlar = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $doluSaatler = [];
    foreach($rezervasyonlar as $rez) {
        $doluSaatler[] = substr($rez['baslangic_saati'], 0, 5);
    }
    
    $saatler = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];
    
    // HTML Olarak geri döndür (Butonları oluştur)
    $output = '<div class="row">';
    foreach($saatler as $saat) {
        if(in_array($saat, $doluSaatler)) {
            $output .= '<div class="col-4 col-md-3"><button class="btn btn-danger saat-btn" disabled>'.$saat.'<br><small>DOLU</small></button></div>';
        } else {
            // Butona tıklayınca JS fonksiyonunu çalıştır
            $output .= '<div class="col-4 col-md-3"><button onclick="ekipmanAdiminaGec('.$saha_id.', \''.$saat.'\')" class="btn btn-outline-success saat-btn">'.$saat.'<br><small>SEÇ</small></button></div>';
        }
    }
    $output .= '</div>';
    
    echo $output;
}
?>