// Stadium Ambient Particles Canvas + Santra Rule-Based Q&A Assistant
(function () {
  // 1. Subtle stadium floating turf/light particles
  const canvas = document.getElementById("stadiumCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    let pts = [];

    function initCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.min(55, Math.floor(canvas.width / 26));
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.15 - Math.random() * 0.35,
        r: 1.2 + Math.random() * 1.8,
        gold: Math.random() > 0.85,
      }));
    }

    initCanvas();
    window.addEventListener("resize", initCanvas);

    function tick() {
      requestAnimationFrame(tick);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pts) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.gold ? "rgba(250, 204, 21, 0.55)" : "rgba(16, 185, 129, 0.55)";
        ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  }

  // 2. Santra Floating Ball Q&A Assistant
  const root = document.getElementById("santraAssistant");
  const launcher = document.getElementById("ballLauncher");
  const closeBtn = document.getElementById("assistantCloseBtn");
  const messagesEl = document.getElementById("assistantMessages");
  const chipsEl = document.getElementById("assistantChips");
  const formEl = document.getElementById("assistantForm");
  const inputEl = document.getElementById("assistantInput");
  if (!root || !launcher || !messagesEl) return;

  function getLang() {
    return localStorage.getItem("santra_lang") || "tr";
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i")
      .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
      .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  }

  const COPY = {
    tr: {
      welcome: "Selamun Aleyküm! Santra asistanıyım. Sahalar, paneller, kurulum veya kaynak kodlar hakkında sorabilirsin.",
      placeholder: "Bir soru yaz (ör. nasıl kurulur?)",
      chips: ["Santra nedir?", "Hangi paneller var?", "Nasıl kurulur?", "Geliştirici kim?"],
      fallback: "Bu soruya net eşleşme bulamadım. 'Santra nedir', 'paneller', 'kurulum' veya 'geliştirici' diye sorabilirsin.",
    },
    en: {
      welcome: "Hello! I'm the Santra assistant. Ask me about pitches, dashboards, local PHP setup, or the developer.",
      placeholder: "Ask a question (e.g. how to install?)",
      chips: ["What is Santra?", "Which dashboards?", "How to install?", "Who built it?"],
      fallback: "I didn't find an exact match. Try asking about Santra features, dashboards, setup, or the developer.",
    },
  };

  const KB = [
    {
      k: ["selam", "selamun", "aleykum", "merhaba", "hi", "hello"],
      tr: "Aleyküm Selam, hoş geldin! Santra halı saha rezervasyon sistemi hakkında ne bilmek istersin?",
      en: "Hello, welcome! What would you like to know about the Santra pitch booking platform?",
    },
    {
      k: ["santra", "nedir", "what", "ne ise yarar", "proje", "saha", "rezervasyon"],
      tr: "Santra, PHP + MySQL + AJAX + PHPMailer ile geliştirilmiş tam kapsamlı bir halı saha rezervasyon ve tesis yönetim platformudur. İl/ilçe/saat seçimi, ödeme, favoriler ve 3 ayrı rol paneli içerir.",
      en: "Santra is a full-stack PHP + MySQL + AJAX + PHPMailer football pitch reservation & facility management system with 3 role dashboards.",
    },
    {
      k: ["panel", "paneller", "rol", "admin", "isletme", "musteri", "dashboard"],
      tr: "3 ayrı panel bulunur:\n• Oyuncu/Müşteri (sahalar.php, odeme.php, favorilerim.php, profil.php)\n• İşletme Sahibi (isletme_panel.php)\n• Yönetici / Admin (admin.php, admin_ekipmanlar.php)",
      en: "Santra includes 3 dashboards:\n• Player/Customer (sahalar.php, odeme.php, profil.php)\n• Facility Owner (isletme_panel.php)\n• Admin (admin.php, admin_ekipmanlar.php)",
    },
    {
      k: ["kurulum", "kurulur", "xampp", "mysql", "php", "calistir", "install", "setup"],
      tr: "Santra PHP + MySQL tabanlıdır. XAMPP kurup proje klasörünü C:\\xampp\\htdocs\\santra içine atın, phpMyAdmin'den veritabanını oluşturup db.php bilgilerini girin ve http://localhost/santra/index.php adresini açın.",
      en: "Install XAMPP, copy the PHP project to htdocs/santra, create the MySQL DB, configure db.php, and open http://localhost/santra/index.php.",
    },
    {
      k: ["kim", "gelistirici", "taha", "zerotrace", "iletisim", "who", "developer"],
      tr: "Santra, Taha Yasin Aksin (ZeroTrace) tarafından geliştirildi. Portfolyo: https://ztcyber00.github.io",
      en: "Santra was built by Taha Yasin Aksin (ZeroTrace). Portfolio: https://ztcyber00.github.io",
    },
  ];

  function addMsg(text, isUser) {
    const d = document.createElement("div");
    d.className = "msg " + (isUser ? "msg-user" : "msg-bot");
    d.textContent = text;
    messagesEl.appendChild(d);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function answer(q) {
    const lang = getLang();
    const nq = norm(q);
    let best = null, bestScore = 0;
    for (const item of KB) {
      let sc = 0;
      for (const kw of item.k) if (nq.includes(kw)) sc += 2;
      if (sc > bestScore) { bestScore = sc; best = item; }
    }
    return best ? best[lang] : COPY[lang].fallback;
  }

  let lastAsk = 0;
  function ask(q) {
    const clean = String(q || "").trim().slice(0, 240);
    if (!clean || Date.now() - lastAsk < 450) return;
    lastAsk = Date.now();
    addMsg(clean, true);
    setTimeout(() => addMsg(answer(clean), false), 260);
  }

  function renderChips() {
    const c = COPY[getLang()];
    inputEl.placeholder = c.placeholder;
    chipsEl.innerHTML = "";
    c.chips.forEach((label) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip-q";
      b.textContent = label;
      b.addEventListener("click", () => ask(label));
      chipsEl.appendChild(b);
    });
    messagesEl.innerHTML = "";
    addMsg(c.welcome, false);
  }

  let suppressUntil = 0;
  function open() { root.classList.add("open"); document.getElementById("assistantPanel")?.setAttribute("aria-hidden", "false"); }
  function close() { root.classList.remove("open"); document.getElementById("assistantPanel")?.setAttribute("aria-hidden", "true"); suppressUntil = Date.now() + 900; }

  launcher.addEventListener("pointerenter", () => { if (Date.now() > suppressUntil) open(); });
  launcher.addEventListener("click", () => (root.classList.contains("open") ? close() : open()));
  closeBtn?.addEventListener("click", close);
  formEl.addEventListener("submit", (e) => { e.preventDefault(); const v = inputEl.value; inputEl.value = ""; ask(v); });
  document.querySelectorAll(".lang-opt").forEach((b) => b.addEventListener("click", () => setTimeout(renderChips, 40)));

  renderChips();
})();
