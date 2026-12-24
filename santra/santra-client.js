// SANTRA — Client-Side State Engine (1:1 faithful replacement for PHP/MySQL backend on GitHub Pages)
(function () {
  const STORE_KEY = "santra_app_state_v1";

  const DEFAULT_STATE = {
    session: null, // { id, ad, soyad, eposta, telefon, rol: 'musteri'|'isletme'|'yonetici', avatar }
    iller: [
      { id: "23", ad: "Elazığ", ilceler: ["Merkez", "Ataşehir", "Üniversite", "Çaydaçıra"] },
      { id: "12", ad: "Bingöl", ilceler: ["Merkez", "Genç", "Solhan"] },
      { id: "34", ad: "İstanbul", ilceler: ["Kadıköy", "Beşiktaş", "Üsküdar", "Bakırköy"] },
      { id: "06", ad: "Ankara", ilceler: ["Çankaya", "Yenimahalle", "Keçiören"] },
    ],
    ekipmanlar: [
      { id: "eq1", ad: "Krampon (Çift)", fiyat: 80 },
      { id: "eq2", ad: "Kaleci Eldiveni", fiyat: 60 },
      { id: "eq3", ad: "Maç Yeleği (14'lü)", fiyat: 50 },
      { id: "eq4", ad: "Profesyonel Maç Topu", fiyat: 40 },
    ],
    sahalar: [
      {
        id: 1,
        ad: "Santra Arena Merkez",
        tesis: "Santra Spor Tesisleri",
        il_id: "23",
        il_adi: "Elazığ",
        ilce: "Merkez",
        tip: "Kapalı Saha",
        fiyat: 1400,
        puan: 4.9,
        resim: "uploads/saha_1765626262_791.jpg",
        ozellikler: ["Kapalı Saha", "Otopark", "Duş", "Kafeterya"],
        doluSaatler: ["18:00", "21:00"],
      },
      {
        id: 2,
        ad: "Yıldız Park Halı Saha",
        tesis: "Yıldız Spor Kompleksi",
        il_id: "12",
        il_adi: "Bingöl",
        ilce: "Merkez",
        tip: "Açık Saha",
        fiyat: 1200,
        puan: 4.8,
        resim: "uploads/saha_1765626349_744.jpg",
        ozellikler: ["LED Aydınlatma", "FIFA Çim", "Krampon Kiralama"],
        doluSaatler: ["19:00", "22:00"],
      },
      {
        id: 3,
        ad: "Sporium 23 Halı Saha",
        tesis: "Sporium Elazığ",
        il_id: "23",
        il_adi: "Elazığ",
        ilce: "Ataşehir",
        tip: "7v7 Kapalı",
        fiyat: 1350,
        puan: 4.7,
        resim: "uploads/saha_1765628204_693d592c696cd.jpg",
        ozellikler: ["Tribün", "Canlı Skor", "Kafeterya", "Otopark"],
        doluSaatler: ["20:00"],
      },
      {
        id: 4,
        ad: "Santra Pro Üniversite",
        tesis: "Fırat Arena",
        il_id: "23",
        il_adi: "Elazığ",
        ilce: "Üniversite",
        tip: "8v8 Geniş Saha",
        fiyat: 1500,
        puan: 4.9,
        resim: "uploads/halisaha.png",
        ozellikler: ["Video Kayıt", "Wi-Fi", "Duş", "Otopark"],
        doluSaatler: ["18:00", "23:00"],
      },
    ],
    rezervasyonlar: [
      {
        id: 101,
        saha_id: 1,
        saha_adi: "Santra Arena Merkez",
        tarih: "2026-12-26",
        saat: "20:00",
        ekipmanlar: ["Kaleci Eldiveni"],
        tutar: 1460,
        durum: "Onaylandı",
        kullanici: "Taha Yasin",
      },
    ],
    favoriler: [1, 4],
    kartlar: [
      { id: 1, ad: "Taha Yasin Aksin", no: "4543 **** **** 8821", skt: "09/29" },
    ],
    yorumlar: [
      { ad: "Mehmet K.", saha: "Santra Arena Merkez", puan: 5, metin: "Saha zemini harika, online rezervasyon saniyeler içinde tamamlandı!" },
      { ad: "Emre D.", saha: "Yıldız Park Halı Saha", puan: 5, metin: "Saat seçimi ve ekipman ekleme özelliği çok pratik, hiç telefonla uğraşmadık." },
      { ad: "Burak Y.", saha: "Sporium 23 Halı Saha", puan: 5, metin: "Işıklandırma ve soyunma odaları tertemiz. Artık tüm maçları Santra'dan ayarlıyoruz." },
    ],
    kullanicilar: [
      { id: 1, ad: "Taha Yasin", soyad: "Aksin", eposta: "admin@santra.com", telefon: "0555 000 00 01", rol: "yonetici", avatar: "uploads/profil_27_1765672931.png" },
      { id: 2, ad: "Tesis", soyad: "Sahibi", eposta: "isletme@santra.com", telefon: "0555 000 00 02", rol: "isletme", avatar: "uploads/profil_14.webp" },
      { id: 3, ad: "Demo", soyad: "Oyuncu", eposta: "oyuncu@santra.com", telefon: "0555 000 00 03", rol: "musteri", avatar: "uploads/profil_14.webp" },
    ],
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        localStorage.setItem(STORE_KEY, JSON.stringify(DEFAULT_STATE));
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
      }
      return Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), JSON.parse(raw));
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  function saveState(st) {
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
  }

  window.SantraApp = {
    getState: loadState,
    saveState: saveState,
    esc: function (s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    },
    loginAs: function (rol) {
      const st = loadState();
      const user = st.kullanicilar.find((u) => u.rol === rol) || st.kullanicilar[0];
      st.session = user;
      saveState(st);
      window.location.reload();
    },
    logout: function () {
      const st = loadState();
      st.session = null;
      saveState(st);
      window.location.href = "index.html";
    },
    notify: function (msg, type) {
      let box = document.getElementById("santraToastBox");
      if (!box) {
        box = document.createElement("div");
        box.id = "santraToastBox";
        box.style.cssText = "position:fixed;bottom:22px;right:22px;z-index:9999;max-width:340px;";
        document.body.appendChild(box);
      }
      const el = document.createElement("div");
      el.className = "alert alert-" + (type || "success") + " shadow fw-semibold py-2 px-3 mb-2";
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => el.remove(), 2600);
    },
    mountChrome: function (activePage) {
      const st = loadState();
      const u = st.session;
      const isAct = (p) => (activePage === p ? "active" : "");

      // Side Navbar (exact original)
      const sideSlot = document.getElementById("santraSideNavbar");
      if (sideSlot) {
        sideSlot.innerHTML = `
          <div class="side-navbar" id="sideNavbar">
            <div class="menu-divider-toggle" id="menuHandle" title="Sürükle veya tıkla"></div>
            <div class="side-nav-links-wrapper">
              <a href="index.html" class="side-nav-link ${isAct("index")}">Ana Sayfa</a>
              ${
                !u
                  ? `<a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#registerModal">Üye Ol</a>
                     <a href="#" class="side-nav-link" data-bs-toggle="modal" data-bs-target="#isletmeModal">İşletme Ol</a>`
                  : ""
              }
              <a href="sahalar.html" class="side-nav-link ${isAct("sahalar")}">Sahalar</a>
              <a href="hakkimizda.html" class="side-nav-link ${isAct("hakkimizda")}">Hakkımızda</a>
              <a href="iletisim.html" class="side-nav-link ${isAct("iletisim")}">İletişim</a>
            </div>
          </div>
        `;
      }

      // Top Navbar (exact original)
      const navSlot = document.getElementById("santraTopNavbar");
      if (navSlot) {
        navSlot.innerHTML = `
          <nav class="navbar navbar-expand-lg navbar-dark bg-black sticky-top border-bottom border-secondary" style="z-index: 1200;">
            <div class="container">
              <a class="navbar-brand fw-bold" href="index.html">
                <img src="uploads/halisaha.png" alt="SANTRA Logo" class="navbar-brand-logo">
                <span style="color: #006400; position: relative; top: -2px; font-size: 1.8rem; letter-spacing: 1px;">SANTRA</span>
              </a>
              <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav"><span class="navbar-toggler-icon"></span></button>
              <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav mx-auto d-lg-none">
                  <li class="nav-item"><a class="nav-link ${isAct("index")}" href="index.html">Ana Sayfa</a></li>
                  ${
                    !u
                      ? `<li class="nav-item"><a class="nav-link text-success fw-bold" href="#" data-bs-toggle="modal" data-bs-target="#registerModal"><i class="fas fa-user-plus"></i> Üye Ol</a></li>
                         <li class="nav-item"><a class="nav-link text-warning" href="#" data-bs-toggle="modal" data-bs-target="#isletmeModal"><i class="fas fa-briefcase"></i> İşletme Ol</a></li>`
                      : ""
                  }
                  <li class="nav-item"><a class="nav-link ${isAct("sahalar")}" href="sahalar.html">Sahalar</a></li>
                  <li class="nav-item"><a class="nav-link ${isAct("hakkimizda")}" href="hakkimizda.html">Hakkımızda</a></li>
                  <li class="nav-item"><a class="nav-link ${isAct("iletisim")}" href="iletisim.html">İletişim</a></li>
                </ul>
                <div class="ms-auto">
                  ${
                    u
                      ? `<div class="dropdown">
                          <a href="#" class="d-flex align-items-center text-white text-decoration-none dropdown-toggle" data-bs-toggle="dropdown">
                            <img src="${this.esc(u.avatar || "uploads/profil_14.webp")}" class="rounded-circle me-2 border border-success" width="35" height="35" style="object-fit:cover;" alt="Profil">
                            <span>${this.esc(u.ad)}</span>
                          </a>
                          <ul class="dropdown-menu dropdown-menu-end dropdown-menu-dark shadow">
                            ${u.rol === "yonetici" ? `<li><a class="dropdown-item text-warning" href="admin.html">Yönetici Paneli</a></li>` : ""}
                            ${u.rol === "isletme" || u.rol === "yonetici" ? `<li><a class="dropdown-item text-info" href="isletme_panel.html">İşletme Paneli</a></li>` : ""}
                            <li><a class="dropdown-item" href="profil.html">Profilim</a></li>
                            <li><a class="dropdown-item" href="profil_kart.html">Kart Bilgilerim</a></li>
                            <li><a class="dropdown-item" href="favorilerim.html">Favorilerim</a></li>
                            <li><a class="dropdown-item" href="gecmis_maclarim.html">Maçlarım</a></li>
                            <li><a class="dropdown-item" href="profil_sifre.html">Şifre Değiştir</a></li>
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item text-danger" href="#" id="santraLogoutBtn">Çıkış Yap</a></li>
                          </ul>
                        </div>`
                      : `<button type="button" class="btn btn-outline-light me-2" data-bs-toggle="modal" data-bs-target="#loginModal"><i class="fas fa-sign-in-alt"></i> Giriş Yap</button>`
                  }
                </div>
              </div>
            </div>
          </nav>
        `;
      }

      // Modals (exact original modals.php + working client handlers & 1-click demo login)
      const modalSlot = document.getElementById("santraModals");
      if (modalSlot) {
        modalSlot.innerHTML = `
          <div class="modal fade" id="loginModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
              <div class="modal-content p-4 bg-dark text-white border-secondary">
                <div class="modal-header border-0">
                  <h5 class="modal-title fw-bold text-success">Giriş Yap</h5>
                  <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                  <div class="mb-3 p-2 rounded border border-secondary bg-black">
                    <div class="small text-muted mb-2">Hızlı Demo Girişi (Tek Tık):</div>
                    <div class="d-flex gap-2 flex-wrap">
                      <button type="button" class="btn btn-sm btn-outline-success flex-fill" onclick="SantraApp.loginAs('musteri')">Oyuncu</button>
                      <button type="button" class="btn btn-sm btn-outline-info flex-fill" onclick="SantraApp.loginAs('isletme')">İşletme</button>
                      <button type="button" class="btn btn-sm btn-outline-warning flex-fill" onclick="SantraApp.loginAs('yonetici')">Yönetici</button>
                    </div>
                  </div>
                  <form id="santraLoginForm">
                    <div class="mb-3">
                      <label class="form-label text-white small">E-posta Adresi</label>
                      <input type="email" name="eposta" class="form-control bg-black text-white border-secondary" placeholder="oyuncu@santra.com" required>
                    </div>
                    <div class="mb-3">
                      <label class="form-label text-white small">Şifre</label>
                      <input type="password" name="sifre" class="form-control bg-black text-white border-secondary" placeholder="••••••••" required>
                    </div>
                    <button type="submit" class="btn btn-success w-100 fw-bold py-2">GİRİŞ YAP</button>
                  </form>
                  <div class="text-center mt-3">
                    <a href="#" data-bs-toggle="modal" data-bs-target="#registerModal" class="text-decoration-none text-white small">
                      Hesabın yok mu? <span class="text-success">Kayıt Ol</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="modal fade" id="registerModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
              <div class="modal-content p-4 bg-dark text-white border-secondary">
                <div class="modal-header border-0">
                  <h5 class="modal-title fw-bold text-success">Kayıt Ol</h5>
                  <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                  <form id="santraRegisterForm">
                    <div class="row g-2 mb-3">
                      <div class="col-6"><label class="form-label text-white small">Ad</label><input type="text" name="ad" class="form-control bg-black text-white border-secondary" required></div>
                      <div class="col-6"><label class="form-label text-white small">Soyad</label><input type="text" name="soyad" class="form-control bg-black text-white border-secondary" required></div>
                    </div>
                    <div class="mb-3"><label class="form-label text-white small">E-posta</label><input type="email" name="eposta" class="form-control bg-black text-white border-secondary" required></div>
                    <div class="mb-3"><label class="form-label text-white small">Telefon</label><input type="text" name="telefon" class="form-control bg-black text-white border-secondary" placeholder="0555..."></div>
                    <div class="mb-3"><label class="form-label text-white small">Şifre (Min 8 Karakter)</label><input type="password" name="sifre" class="form-control bg-black text-white border-secondary" required minlength="8"></div>
                    <button type="submit" class="btn btn-success w-100 fw-bold py-2">KAYIT OL</button>
                  </form>
                </div>
              </div>
            </div>
          </div>

          <div class="modal fade" id="isletmeModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
              <div class="modal-content login-modal-content p-4 bg-dark text-white border-secondary">
                <div class="modal-header login-modal-header border-0">
                  <h5 class="modal-title fw-bold text-warning fs-4"><i class="fas fa-briefcase"></i> İşletme Ortağımız Ol</h5>
                  <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                  <p class="text-center text-muted small mb-3">Sahanızı milyonlara ulaştırmak için ilk adımı atın.</p>
                  <form id="santraIsletmeForm">
                    <div class="row g-2 mb-3">
                      <div class="col-6"><label class="form-label text-white small">Yetkili Ad</label><input type="text" name="ad" class="form-control bg-black text-white border-secondary" required></div>
                      <div class="col-6"><label class="form-label text-white small">Yetkili Soyad</label><input type="text" name="soyad" class="form-control bg-black text-white border-secondary" required></div>
                    </div>
                    <div class="mb-3"><label class="form-label text-white small">İşletme E-postası</label><input type="email" name="eposta" class="form-control bg-black text-white border-secondary" placeholder="ornek@saha.com" required></div>
                    <div class="mb-3"><label class="form-label text-white small">İşletme Telefonu</label><input type="text" name="telefon" class="form-control bg-black text-white border-secondary" placeholder="0555..." required></div>
                    <div class="mb-3"><label class="form-label text-white small">Şifre Belirle</label><input type="password" name="sifre" class="form-control bg-black text-white border-secondary" required minlength="8"></div>
                    <button type="submit" class="btn btn-warning w-100 fw-bold py-2 text-dark">KAYIT OL VE BAŞLA</button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      // Footer (exact original footer.php)
      const footerSlot = document.getElementById("santraFooter");
      if (footerSlot) {
        footerSlot.innerHTML = `
          <footer class="footer-area" style="background-color: #000; border-top: 1px solid #333; margin-top: auto; padding-top: 50px; padding-bottom: 20px;">
            <div class="container">
              <div class="row">
                <div class="col-lg-4 mb-4">
                  <div class="d-flex align-items-center mb-3">
                    <img src="uploads/halisaha.png" alt="SANTRA" style="height: 70px; margin-right: 15px;">
                    <h3 class="fw-bold mb-0" style="color: #006400; font-size: 2rem;">SANTRA</h3>
                  </div>
                  <p class="text-muted">Maç ayarlamak hiç bu kadar kolay olmamıştı. Hemen üye ol, sahanı seç ve oyna!</p>
                </div>
                <div class="col-lg-2 col-6 mb-4">
                  <h5 class="text-white mb-3">Kurumsal</h5>
                  <ul class="list-unstyled">
                    <li><a href="hakkimizda.html" class="text-muted text-decoration-none hover-green">Hakkımızda</a></li>
                    <li><a href="iletisim.html" class="text-muted text-decoration-none hover-green">İletişim</a></li>
                    <li><a href="sahalar.html" class="text-muted text-decoration-none hover-green">Sahalar</a></li>
                  </ul>
                </div>
                <div class="col-lg-3 col-6 mb-4">
                  <h5 class="text-white mb-3">Portfolyo</h5>
                  <ul class="list-unstyled">
                    <li><a href="https://ztcyber00.github.io" target="_blank" rel="noopener noreferrer" class="text-muted text-decoration-none hover-green">ZeroTrace Portfolyo ↗</a></li>
                    <li><a href="https://github.com/ZTcyber00/santra" target="_blank" rel="noopener noreferrer" class="text-muted text-decoration-none hover-green">GitHub Deposu ↗</a></li>
                  </ul>
                </div>
                <div class="col-lg-3 mb-4">
                  <h5 class="text-white mb-3">Bize Ulaşın</h5>
                  <p class="text-muted mb-2"><i class="fas fa-envelope text-success me-2"></i> tahaaksin@gmail.com</p>
                  <p class="text-muted mb-3"><i class="fas fa-map-marker-alt text-success me-2"></i> Elazığ, Türkiye</p>
                  <div>
                    <a href="https://www.instagram.com/taha_aksnn/" target="_blank" rel="noopener noreferrer" class="text-white fs-4 me-3 text-decoration-none"><i class="fab fa-instagram"></i></a>
                    <a href="https://tr.linkedin.com/in/zerotracee" target="_blank" rel="noopener noreferrer" class="text-white fs-4 text-decoration-none"><i class="fab fa-linkedin"></i></a>
                  </div>
                </div>
              </div>
              <div class="text-center pt-4 border-top border-secondary mt-3">
                <small class="text-muted">&copy; ${new Date().getFullYear()} SANTRA · Tüm Hakları Saklıdır.</small>
              </div>
            </div>
          </footer>
        `;
      }

      // Bind logout & auth forms
      document.getElementById("santraLogoutBtn")?.addEventListener("click", (e) => {
        e.preventDefault();
        this.logout();
      });

      document.getElementById("santraLoginForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const eposta = String(fd.get("eposta") || "").trim().toLowerCase();
        const state = loadState();
        let found = state.kullanicilar.find((k) => k.eposta.toLowerCase() === eposta);
        if (!found) {
          found = { id: Date.now(), ad: eposta.split("@")[0], soyad: "", eposta, telefon: "", rol: "musteri", avatar: "uploads/profil_14.webp" };
          state.kullanicilar.push(found);
        }
        state.session = found;
        saveState(state);
        window.location.reload();
      });

      document.getElementById("santraRegisterForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const state = loadState();
        const user = {
          id: Date.now(),
          ad: String(fd.get("ad") || "Oyuncu").trim(),
          soyad: String(fd.get("soyad") || "").trim(),
          eposta: String(fd.get("eposta") || "").trim(),
          telefon: String(fd.get("telefon") || "").trim(),
          rol: "musteri",
          avatar: "uploads/profil_14.webp",
        };
        state.kullanicilar.push(user);
        state.session = user;
        saveState(state);
        window.location.reload();
      });

      document.getElementById("santraIsletmeForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const state = loadState();
        const user = {
          id: Date.now(),
          ad: String(fd.get("ad") || "İşletme").trim(),
          soyad: String(fd.get("soyad") || "").trim(),
          eposta: String(fd.get("eposta") || "").trim(),
          telefon: String(fd.get("telefon") || "").trim(),
          rol: "isletme",
          avatar: "uploads/profil_14.webp",
        };
        state.kullanicilar.push(user);
        state.session = user;
        saveState(state);
        window.location.href = "isletme_panel.html";
      });

      // Draggable & toggleable side navbar (exact original behavior)
      const navbar = document.getElementById("sideNavbar");
      const handle = document.getElementById("menuHandle");
      if (navbar && handle) {
        let isDragging = false, startX = 0, startY = 0, initL = 0, initT = 0;
        handle.addEventListener("mousedown", (e) => {
          isDragging = true;
          startX = e.clientX;
          startY = e.clientY;
          const r = navbar.getBoundingClientRect();
          initL = r.left;
          initT = r.top;
          navbar.style.transform = "none";
          navbar.style.left = initL + "px";
          navbar.style.top = initT + "px";
          document.body.style.userSelect = "none";
        });
        document.addEventListener("mousemove", (e) => {
          if (!isDragging) return;
          navbar.style.left = initL + (e.clientX - startX) + "px";
          navbar.style.top = initT + (e.clientY - startY) + "px";
        });
        document.addEventListener("mouseup", (e) => {
          if (!isDragging) return;
          isDragging = false;
          document.body.style.userSelect = "";
          if (Math.abs(startX - e.clientX) < 5 && Math.abs(startY - e.clientY) < 5) {
            navbar.classList.toggle("closed");
          }
        });
      }
    },
  };
})();
