// SÜRÜKLEME VE GİZLEME JS (TAM HAREKET)
const navbar = document.getElementById('sideNavbar');
const handle = document.getElementById('menuHandle');
let isDragging = false;
let startX, startY, initialLeft, initialTop;

// Tıklama anı
if(handle) {
    handle.addEventListener('mousedown', (e) => {
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const rect = navbar.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        navbar.style.transform = 'none'; 
        navbar.style.left = initialLeft + 'px';
        navbar.style.top = initialTop + 'px';
        
        handle.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
    });
}

// Sürükleme anı
document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    navbar.style.left = (initialLeft + dx) + 'px';
    navbar.style.top = (initialTop + dy) + 'px';
});

// Bırakma anı
document.addEventListener('mouseup', (e) => {
    if (isDragging) {
        isDragging = false;
        handle.style.cursor = 'grab';
        document.body.style.userSelect = '';
        
        if (Math.abs(startX - e.clientX) < 5 && Math.abs(startY - e.clientY) < 5) {
            navbar.classList.toggle('closed');
        }
    }
});

$(document).ready(function(){
    setTimeout(function() { $('.alert').fadeOut('slow'); }, 2000);
    
    // urlIl ve urlIlce değişkenleri sahalar.php içerisindeki script bloğundan gelecek
    if(typeof urlIl !== 'undefined' && urlIl != '') { ilceleriGetir(urlIl, urlIlce); }
    
    $('#il_secimi').change(function(){ var il_id = $(this).val(); ilceleriGetir(il_id, ''); });
    
    function ilceleriGetir(il_id, secili_ilce) { 
        if(il_id != '') { 
            $.ajax({ 
                url: 'ajax_ilce.php', 
                method: 'POST', 
                data: {il_id: il_id}, 
                success: function(d){ 
                    $('#ilce_secimi').html('<option value="">Tümü</option>' + d); 
                    if(secili_ilce != '') { $('#ilce_secimi').val(secili_ilce); } 
                } 
            }); 
        } else { 
            $('#ilce_secimi').html('<option value="">Tümü</option>'); 
        } 
    }
});

function saatleriGuncelle(sahaId, yeniTarih) { 
    document.getElementById('form-tarih-' + sahaId).value = yeniTarih; 
    $.ajax({ 
        url: 'ajax_saat_getir.php', 
        method: 'POST', 
        data: {saha_id: sahaId, tarih: yeniTarih}, 
        success: function(response) { $('#saat-listesi-' + sahaId).html(response); } 
    }); 
}

function ekipmanAdiminaGec(id, saat) { 
    document.getElementById('adim-saat-' + id).style.display = 'none'; 
    document.getElementById('adim-ekipman-' + id).style.display = 'block'; 
    document.getElementById('input-saat-' + id).value = saat; 
    document.getElementById('goster-saat-' + id).innerText = saat; 
}

function saatAdiminaDon(id) { 
    document.getElementById('adim-ekipman-' + id).style.display = 'none'; 
    document.getElementById('adim-saat-' + id).style.display = 'block'; 
}