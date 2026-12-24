$(document).ready(function(){
    // ==========================================
    // 1. HOŞGELDİNİZ EKRANI
    // ==========================================
    if ($('#welcome-screen').length > 0) {
        setTimeout(function() {
            var screen = document.getElementById('welcome-screen');
            screen.classList.add('hidden'); 
            setTimeout(function() { 
                screen.style.display = 'none'; 
            }, 800); 
        }, 1000); 
    }

    // ==========================================
    // 2. ARAMA KUTUSU (İL/İLÇE AJAX)
    // ==========================================
    $('#il_secimi').change(function(){ 
        var il_id = $(this).val(); 
        $('#saha_secimi').html('<option value="">Önce İlçe Seçiniz</option>'); 
        
        if(il_id != '') { 
            $.ajax({ url: 'ajax_ilce.php', method: 'POST', data: {il_id: il_id}, success: function(d){ $('#ilce_secimi').html('<option value="">Tüm İlçeler</option>' + d); } }); 
        } else { $('#ilce_secimi').html('<option value="">Önce İl Seçiniz</option>'); } 
    });
    
    $('#ilce_secimi').change(function(){ 
        var ilce_id = $(this).val(); 
        if(ilce_id != '') { 
            $.ajax({ url: 'ajax_saha.php', method: 'POST', data: {ilce_id: ilce_id}, success: function(d){ $('#saha_secimi').html('<option value="">Saha Tipi (Hepsi)</option>' + d); } }); 
        } 
    });

    // ==========================================
    // 3. LOGO VE BUTON EFEKTLERİ
    // ==========================================
    $('#mainLogo').click(function() {
        var $this = $(this); $this.removeClass('rotate-active');
        setTimeout(function() { $this.addClass('rotate-active'); }, 10);
    });

    var btn = $('#scrollTopBtn');
    $(window).scroll(function() { 
        if ($(window).scrollTop() > 300) btn.fadeIn(); else btn.fadeOut(); 
    });
    btn.on('click', function(e) { 
        e.preventDefault(); $('html, body').animate({scrollTop:0}, 600); 
    });

    // ==========================================
    // 4. İSTATİSTİK SAYAÇLARI (GÜVENLİ YÖNTEM)
    // ==========================================
    var statsAnimated = false;
    function runCounter(el) {
        var target = parseInt(el.getAttribute('data-target'));
        if (isNaN(target) || target === 0) { el.innerText = target || "0"; return; }
        
        var duration = 1500; // Hızlandırıldı
        var start = 0; 
        var startTime = null;

        function animation(currentTime) {
            if (startTime === null) startTime = currentTime;
            var progress = (currentTime - startTime) / duration;
            if (progress > 1) progress = 1;
            var ease = 1 - Math.pow(1 - progress, 3);
            el.innerText = Math.floor(ease * target).toLocaleString('tr-TR');
            if (progress < 1) requestAnimationFrame(animation);
            else el.innerText = target.toLocaleString('tr-TR');
        }
        requestAnimationFrame(animation);
    }

    function checkScroll() {
        var section = document.querySelector('.stats-section');
        if (!section || statsAnimated) return;
        if (section.getBoundingClientRect().top < window.innerHeight) {
            statsAnimated = true;
            document.querySelectorAll('.stat-number').forEach(num => runCounter(num));
        }
    }
    window.addEventListener('scroll', checkScroll);
    checkScroll();

    // ==========================================
    // 5. YORUMLAR (DÜZELTİLDİ: KLONLAMA İPTAL)
    // ==========================================
    // Not: Yorumlar artık kopyalanmayacak, veritabanında kaç tane varsa o kadar görünecek.
    // CSS'teki animasyonu durdurmak için style ekliyoruz.
    $('.testimonial-track').css('animation', 'none'); 
    // Slider yerine yatay kaydırılabilir yapıyoruz (Mouse ile tut sürükle için CSS gerekebilir ama şu an statik durur)
    $('.testimonial-slider').css({'overflow-x': 'auto', 'white-space': 'nowrap', 'padding-bottom': '10px'});
    $('.testimonial-card').css({'display': 'inline-block', 'white-space': 'normal', 'vertical-align': 'top', 'margin-right': '20px'});

    // ==========================================
    // 6. MASKOT
    // ==========================================
    var mascotTimer; 
    if (window.innerWidth > 768) {
        $(document).mousemove(function(e) {
            if($('#mascot-container').hasClass('angry')) return;
            var eyes = $('.mascot-pupil');
            var x = e.pageX - 45, y = e.pageY - 45;
            var dist = Math.min(4, Math.sqrt(x*x + y*y));
            var angle = Math.atan2(y, x);
            eyes.css('transform', `translate(-50%, -50%) translate(${Math.cos(angle)*dist}px, ${Math.sin(angle)*dist}px)`);
        });
    }
    function resetMascot() { $('#mascot-container').removeClass('sad angry'); }
    $('#mascot-container').click(function(e) {
        e.stopPropagation(); clearTimeout(mascotTimer); resetMascot(); 
        $(this).addClass('angry'); mascotTimer = setTimeout(resetMascot, 500);
    });
});

// ==========================================
// 7. MENÜ SÜRÜKLEME (GELİŞTİRİLDİ)
// ==========================================
const navbar = document.getElementById('sideNavbar');
// Artık sadece "handle" değil, tüm "navbar" tutulabilir.
let isDragging = false, startX, startY, initialLeft, initialTop;

if (navbar) {
    navbar.addEventListener('mousedown', (e) => {
        // Eğer kullanıcı bir LİNKE veya BUTONA tıkladıysa sürükleme yapma (Tıklamasına izin ver)
        if (e.target.tagName.toLowerCase() === 'a' || e.target.closest('a')) return;

        isDragging = true; 
        startX = e.clientX; 
        startY = e.clientY;
        
        const rect = navbar.getBoundingClientRect(); 
        initialLeft = rect.left; 
        initialTop = rect.top;
        
        // CSS transform'u iptal et, manuel pozisyona geç
        navbar.style.transform = 'none'; 
        navbar.style.left = initialLeft + 'px'; 
        navbar.style.top = initialTop + 'px';
        
        navbar.style.cursor = 'grabbing'; 
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        navbar.style.left = (initialLeft + e.clientX - startX) + 'px';
        navbar.style.top = (initialTop + e.clientY - startY) + 'px';
    });

    document.addEventListener('mouseup', (e) => {
        if (isDragging) {
            isDragging = false; 
            navbar.style.cursor = 'default'; 
            document.body.style.userSelect = '';
            
            // Eğer hiç hareket etmediyse (sadece tıkladıysa) menüyü aç/kapa
            if (Math.abs(startX - e.clientX) < 5 && Math.abs(startY - e.clientY) < 5) {
                // Sadece boşluğa tıklandığında açılıp kapanmasını istiyorsan burayı açabilirsin
                // navbar.classList.toggle('closed');
            }
        }
    });
}

// Scroll Görünme Efekti
function checkFade() {
    document.querySelectorAll('.flip-card-container, .step-card, .testimonial-card').forEach(el => {
        if(el.getBoundingClientRect().top < window.innerHeight) el.classList.add('animate-fade-in');
    });
}
window.addEventListener('scroll', checkFade); window.addEventListener('load', checkFade);

var style = document.createElement('style');
style.innerHTML = `.animate-fade-in { opacity: 1 !important; transform: translateY(0) !important; }`;
document.head.appendChild(style);
<script>
$(document).ready(function() {
    // Giriş İşlemi
    girisIslemi();
    
    // Müşteri Kayıt
    kayitIslemi('#formMusteriKayit', '#formMusteriKod', '#msgMusteri', '#musteriDogrulamaEmail');
    kodDogrulamaIslemi('#formMusteriKod', '#msgMusteri');

    // İşletme Kayıt
    kayitIslemi('#formIsletmeKayit', '#formIsletmeKod', '#msgIsletme', '#isletmeDogrulamaEmail');
    kodDogrulamaIslemi('#formIsletmeKod', '#msgIsletme');
});
</script>