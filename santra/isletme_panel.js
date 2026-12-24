// Modal Kapatma
function closeAllModals() {
    var openModals = document.querySelectorAll('.modal.show');
    openModals.forEach(function(modal) { var instance = bootstrap.Modal.getInstance(modal); if (instance) instance.hide(); });
    document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
    document.body.classList.remove('modal-open');
}

// Sidebar Aç/Kapa
function toggleSidebarMenu() {
    if (window.innerWidth < 992) {
        document.getElementById('sidebar').classList.toggle('mobile-active');
        document.getElementById('mobileOverlay').classList.toggle('active');
    } else {
        document.getElementById('sidebar').classList.toggle('closed');
    }
}

// Sekme Değiştirme
function switchTab(tabId) {
    document.querySelectorAll('.tab-section').forEach(div => div.style.display = 'none');
    document.getElementById(tabId).style.display = 'block';
    document.querySelectorAll('.sidebar-menu a').forEach(a => a.classList.remove('active'));
    document.getElementById('link-' + tabId).classList.add('active');
    if (window.innerWidth < 992) toggleSidebarMenu();
}

// Sayfa Yüklendiğinde
window.onload = function() { 
    // PHP'den gelen aktif tab'ı kullan
    if(typeof window.config !== 'undefined') {
        switchTab(window.config.aktifTab); 
        var k_il = window.config.il;
        var k_ilce = window.config.ilce;
        if(k_il != '') ilceleriGetir(k_il, k_ilce);
    }
    
    var msg = document.getElementById('msgAlert'); 
    if(msg) { setTimeout(function() { msg.style.opacity = '0'; setTimeout(function(){ msg.style.display = 'none'; }, 500); }, 3000); }
    
    // GRAFİK OLUŞTURMA (Chart.js)
    if(document.getElementById('kazancChart') && typeof window.config !== 'undefined') {
        const ctx = document.getElementById('kazancChart').getContext('2d');
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: window.config.grafikGunler,
                datasets: [{
                    label: 'Günlük Kazanç (TL)',
                    data: window.config.grafikVeriler,
                    borderColor: '#22c55e',
                    backgroundColor: 'rgba(34, 197, 94, 0.2)',
                    borderWidth: 2,
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { labels: { color: 'white' } } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
                    x: { ticks: { color: '#94a3b8' }, grid: { display: false } }
                }
            }
        });
    }
};

// İlçe Getirme AJAX
$('#il_secimi').change(function(){ ilceleriGetir($(this).val(), ''); });
function ilceleriGetir(il_id, secili) {
    if(il_id != '') { 
        $.ajax({ 
            url: 'ajax_ilce.php', 
            method: 'POST', 
            data: {il_id: il_id}, 
            success: function(d){ 
                $('#ilce_secimi').html(d); 
                if(secili!='') $('#ilce_secimi').val(secili); 
            } 
        }); 
    } else { 
        $('#ilce_secimi').html('<option value="">Önce İl Seçiniz</option>'); 
    }
}

// Düzenleme Modalı - ADRES ve TELEFON Eklendi
function openEditModal(saha) {
    closeAllModals(); 
    setTimeout(function() {
        document.getElementById('edit_saha_id').value = saha.saha_id;
        document.getElementById('edit_saha_adi').value = saha.saha_adi;
        document.getElementById('edit_ucret').value = saha.saatlik_ucret;
        document.getElementById('edit_kapasite').value = saha.kapasite;
        document.getElementById('edit_adres').value = saha.adres || ''; // Yeni Alan
        document.getElementById('edit_telefon').value = saha.telefon || ''; // Yeni Alan
        document.getElementById('edit_eski_resim').value = saha.resim;
        document.getElementById('edit_aydinlatma').checked = (saha.aydinlatma_varmi == 1);
        new bootstrap.Modal(document.getElementById('editSahaModal')).show();
    }, 100);
}