function toggleSidebarMenu() {
    if (window.innerWidth < 992) {
        document.getElementById('sidebar').classList.toggle('mobile-active');
        document.getElementById('mobileOverlay').classList.toggle('active');
    } else {
        document.getElementById('sidebar').classList.toggle('menu-closed');
    }
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-section').forEach(div => div.style.display = 'none');
    var selectedTab = document.getElementById(tabId);
    if(selectedTab) { selectedTab.style.display = 'block'; }
    
    document.querySelectorAll('.sidebar-menu a').forEach(a => a.classList.remove('active'));
    var activeLink = document.getElementById('link-' + tabId);
    if(activeLink) { activeLink.classList.add('active'); }
    
    if (window.innerWidth < 992) { 
        document.getElementById('sidebar').classList.remove('mobile-active');
        document.getElementById('mobileOverlay').classList.remove('active');
    }
}

function safeOpenModal(modalId) {
    document.querySelectorAll('.modal.show').forEach(el => {
        var instance = bootstrap.Modal.getInstance(el);
        if (instance) { instance.hide(); }
    });
    var modalEl = document.getElementById(modalId);
    if(modalEl) {
        var modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
        modalInstance.show();
    }
}

function openModal(modalId) { safeOpenModal(modalId); }

// Kullanıcı İşlemleri
function openUserModal(element = null) {
    if(element && element.dataset && element.dataset.info) {
        var user = JSON.parse(element.dataset.info);
        document.getElementById('u_id').value = user.kullanici_id; 
        document.getElementById('u_ad').value = user.ad; 
        document.getElementById('u_soyad').value = user.soyad; 
        document.getElementById('u_eposta').value = user.eposta; 
        document.getElementById('u_telefon').value = user.telefon; 
        document.getElementById('u_rol').value = user.rol; 
        document.getElementById('btn-uye-sil').style.display = 'block'; 
    } else { 
        document.getElementById('u_id').value = ""; 
        document.getElementById('u_ad').value = ""; 
        document.getElementById('u_soyad').value = ""; 
        document.getElementById('u_eposta').value = ""; 
        document.getElementById('u_telefon').value = ""; 
        document.getElementById('btn-uye-sil').style.display = 'none'; 
    } 
    safeOpenModal('userModal');
}

// Tesis İşlemleri
function openTesisModal(element = null) { 
    if(element && element.dataset && element.dataset.info) {
        var tesis = JSON.parse(element.dataset.info);
        document.getElementById('t_id').value = tesis.tesis_id; 
        document.getElementById('t_adi').value = tesis.tesis_adi; 
        document.getElementById('t_il').value = tesis.il_id; 
        ilceGetir(tesis.il_id, tesis.ilce_id); 
        document.getElementById('t_adres').value = tesis.adres; 
        document.getElementById('t_tel').value = tesis.iletisim_no; 
        document.getElementById('t_sahip').value = tesis.kullanici_id; 
        document.getElementById('btn-tesis-sil').style.display = 'block'; 
    } else { 
        document.getElementById('t_id').value = ""; 
        document.getElementById('t_adi').value = ""; 
        document.getElementById('t_il').value = ""; 
        document.getElementById('t_ilce').innerHTML = '<option value="">Önce İl Seç</option>'; 
        document.getElementById('t_adres').value = ""; 
        document.getElementById('t_tel').value = ""; 
        document.getElementById('t_sahip').value = ""; 
        document.getElementById('btn-tesis-sil').style.display = 'none'; 
    } 
    safeOpenModal('tesisModal');
}

// Saha İşlemleri
function openFieldModal(element = null) { 
    if(element && element.dataset && element.dataset.info) {
        var field = JSON.parse(element.dataset.info);
        fillFieldModal(field);
    } else if (element && typeof element === 'object' && !element.dataset) {
        fillFieldModal(element);
    } else { 
        document.getElementById('s_id').value = ""; 
        document.getElementById('s_tesis_id').value = ""; 
        document.getElementById('s_adi').value = ""; 
        document.getElementById('s_ucret').value = ""; 
        document.getElementById('s_kapasite').value = ""; 
        document.getElementById('s_aydinlatma').checked = false;
        document.getElementById('btn-saha-sil').style.display = 'none'; 
    } 
    safeOpenModal('fieldModal');
}

function fillFieldModal(field) {
    document.getElementById('s_id').value = field.saha_id; 
    document.getElementById('s_tesis_id').value = field.tesis_id; 
    document.getElementById('s_adi').value = field.saha_adi; 
    document.getElementById('s_ucret').value = field.saatlik_ucret; 
    document.getElementById('s_kapasite').value = field.kapasite; 
    document.getElementById('s_aydinlatma').checked = (field.aydinlatma_varmi == 1); 
    document.getElementById('btn-saha-sil').style.display = 'block';
}

function openFieldModalFromDash(fieldObj) {
    openFieldModal(fieldObj);
}

// Ekipman İşlemleri (YENİ)
function openEquipmentModal(element = null) {
    if(element && element.dataset && element.dataset.info) {
        var eq = JSON.parse(element.dataset.info);
        document.getElementById('e_id').value = eq.id;
        document.getElementById('e_adi').value = eq.ekipman_adi;
        document.getElementById('e_ucret').value = eq.ucret;
        document.getElementById('btn-ekipman-sil').style.display = 'block';
    } else {
        document.getElementById('e_id').value = "";
        document.getElementById('e_adi').value = "";
        document.getElementById('e_ucret').value = "";
        document.getElementById('btn-ekipman-sil').style.display = 'none';
    }
    safeOpenModal('equipmentModal');
}

// AJAX ve Olay Dinleyicileri
$(document).ready(function() {
    $('#t_il').change(function(){ ilceGetir($(this).val(), ''); });
});

function ilceGetir(il_id, secili_ilce) { 
    if(il_id != '') { 
        $.ajax({ url: 'ajax_ilce.php', method: 'POST', data: {il_id: il_id}, success: function(d){ $('#t_ilce').html(d); if(secili_ilce!='') $('#t_ilce').val(secili_ilce); } }); 
    } else { $('#t_ilce').html('<option value="">Önce İl Seç</option>'); } 
}

function loadReservations(date, element) { 
    document.querySelectorAll('.calendar-day').forEach(d => d.classList.remove('active')); 
    element.classList.add('active'); 
    var formData = new FormData(); 
    formData.append('tarih_getir', date); 
    fetch('admin.php', { method: 'POST', body: formData }).then(r => r.text()).then(d => { document.getElementById('rezervasyon-listesi').innerHTML = d; }); 
}

// Sayfa Yüklendiğinde
window.onload = function() { 
    // globalActiveTab değişkeni admin.php içinde tanımlandı
    if(typeof globalActiveTab !== 'undefined') {
        switchTab(globalActiveTab); 
    }
    
    var msg = document.getElementById('msgAlert'); 
    if(msg) { 
        setTimeout(function() { 
            msg.style.transition = "opacity 0.5s ease"; 
            msg.style.opacity = '0'; 
            setTimeout(function(){ msg.style.display = 'none'; }, 500); 
        }, 3000); 
    }
    var scrollPos = localStorage.getItem('scrollPos');
    if (scrollPos) {
        window.scrollTo(0, scrollPos);
        localStorage.removeItem('scrollPos');
    }
};

window.addEventListener("beforeunload", function() {
    localStorage.setItem('scrollPos', window.scrollY);
});