// Cybersecurity Matrix Rain Canvas + ZeroTrace Smart Rule-Based Q&A Computer Widget
(function () {
  // ===== 1. CYBERSECURITY MATRIX CANVAS =====
  const canvas = document.getElementById("cyberCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const chars = "01ABCDEF0123456789ZT#$/>_<:;";
    const fontSize = 14;
    let columns = 0;
    let drops = [];

    function resizeCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      columns = Math.ceil(canvas.width / fontSize);
      drops = Array.from({ length: columns }, () => Math.random() * -40);
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    let lastFrame = 0;
    function drawMatrix(ts) {
      requestAnimationFrame(drawMatrix);
      if (ts - lastFrame < 55) return; // smooth ~18 FPS hacker cadence
      lastFrame = ts;

      ctx.fillStyle = "rgba(7, 9, 14, 0.10)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = `${fontSize}px "JetBrains Mono", monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = chars[Math.floor(Math.random() * chars.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;

        if (Math.random() > 0.92) {
          ctx.fillStyle = "#38bdf8";
        } else {
          ctx.fillStyle = "#22c55e";
        }

        ctx.fillText(text, x, y);

        if (y > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i] += 0.85;
      }
    }

    requestAnimationFrame(drawMatrix);
  }

  // ===== 2. MINI COMPUTER Q&A ASSISTANT =====
  const root = document.getElementById("cyberAssistant");
  const launcher = document.getElementById("computerLauncher");
  const closeBtn = document.getElementById("assistantCloseBtn");
  const messagesEl = document.getElementById("assistantMessages");
  const chipsEl = document.getElementById("assistantChips");
  const formEl = document.getElementById("assistantForm");
  const inputEl = document.getElementById("assistantInput");

  if (!root || !launcher || !messagesEl) return;

  function getLang() {
    return localStorage.getItem("zt_lang") || "tr";
  }

  function normalize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/ç/g, "c")
      .replace(/ğ/g, "g")
      .replace(/ı/g, "i")
      .replace(/İ/g, "i")
      .replace(/ö/g, "o")
      .replace(/ş/g, "s")
      .replace(/ü/g, "u")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const COPY = {
    tr: {
      welcome:
        "Selamun Aleyküm! Ben ZeroTrace soru-cevap asistanıyım. Taha'nın projeleri, eğitimi, stajı, sertifikaları veya iletişim bilgileri hakkında aşağıdan seçebilir ya da istediğini yazabilirsin.",
      placeholder: "Bir soru yaz (ör. wifiway nasıl çalışır?)",
      chips: [
        "Taha kimdir?",
        "Projelerini özetle",
        "wifiway nedir?",
        "Tasyc & Oyun",
        "Staj & Eğitim",
        "Nasıl ulaşırım?",
      ],
      fallback:
        "Bu soru hazır bilgi kitimde tam eşleşmedi ama Taha'ya doğrudan ulaşabilirsin: tahaaksin@gmail.com — ya da yukarıdaki kısa konulardan (projeler, staj, sertifikalar, araçlar) birini sorabilirsin.",
      fallbackAction: { label: "Hakkımda & İletişim →", hash: "#about" },
    },
    en: {
      welcome:
        "Hi! I'm the ZeroTrace Q&A assistant. Pick a quick topic below or type any question about Taha's projects, education, internship, certificates, or contact info.",
      placeholder: "Ask a question (e.g. how to run wifiway?)",
      chips: [
        "Who is Taha?",
        "Summarize projects",
        "What is wifiway?",
        "Tasyc & 3D Game",
        "Internship & Edu",
        "How to contact?",
      ],
      fallback:
        "I didn't find an exact match for that question, but you can reach Taha directly at tahaaksin@gmail.com — or ask about projects, internship, certificates, or tools.",
      fallbackAction: { label: "About & Contact →", hash: "#about" },
    },
  };

  // Curated lightweight keyword-scored knowledge base
  const KB = [
    {
      keywords: ["merhaba", "selam", "selamun", "aleykum", "sa", "slm", "hi", "hello", "hey", "nasilsin", "naber"],
      tr: "Aleyküm Selam, hoş geldin! Taha Yasin Aksin (ZeroTrace) hakkında ne öğrenmek istersin? Projeler, staj, sertifikalar veya iletişim için sorabilirsin.",
      en: "Hey there! Welcome. What would you like to know about Taha Yasin Aksin (ZeroTrace)? Ask about projects, internship, certificates, or contact.",
    },
    {
      keywords: ["kim", "kimdir", "taha", "zerotrace", "hakkinda", "who", "about", "kendini", "tanit"],
      tr: "Taha Yasin Aksin (ZeroTrace / @ZTcyber00), Fırat Üniversitesi Dijital Adli Bilişim Mühendisliği öğrencisi (2024–2028). Linux, ağ güvenliği, Python otomasyon, PC–Android araçları ve 3D web/Electron uygulamaları geliştiriyor.",
      en: "Taha Yasin Aksin (ZeroTrace / @ZTcyber00) is a Digital Forensics Engineering student at Fırat University (2024–2028). He builds Linux network security tools, Python automations, PC–Android suites, and 3D Electron apps.",
      action: { tr: "Hakkımda Sayfasını Aç →", en: "Open About Page →", hash: "#about" },
    },
    {
      keywords: ["proje", "projeler", "projelerini", "projects", "github", "repo", "neler yapti", "uygulama"],
      tr: "Şu an vitrinde 8 aktif proje var:\n• Zero (Electron + Gemini Live 1 + OCR yapay zeka sesli masaüstü asistanı)\n• wifiway (Wi-Fi tarama & güvenlik test TUI aracı)\n• Wireshark PCAP Analyzer (Scapy + PySide6 + ML trafik analiz aracı)\n• SANTRA (PHP + MySQL halı saha platformu)\n• OFP (Kotlin Android müzik & farkındalık uygulaması)\n• Tasyc (PC–Android kontrol, kamera/OBS ve APK)\n• Park Macera Studio (Three.js + Electron 3D oyun)\n• MultiNetAttack (Aircrack-ng çoklu ağ otomasyonu)\nHepsinin kaynak dosyalarını siteden okuyup ZIP/APK indirebilirsin.",
      en: "There are 8 active projects showcased:\n• Zero (Electron + Gemini Live 1 + OCR AI voice desktop assistant)\n• wifiway (Linux Wi-Fi security & analysis TUI)\n• Wireshark PCAP Analyzer (Scapy + PySide6 + ML traffic analyzer)\n• SANTRA (PHP + MySQL pitch booking platform)\n• OFP (Kotlin Android music & awareness app)\n• Tasyc (PC–Android companion, OBS cam & APK)\n• Park Macera Studio (Three.js + Electron 3D game)\n• MultiNetAttack (Aircrack-ng automation)\nYou can inspect source files and download ZIP/APK right here.",
      action: { tr: "Projelerimi Aç →", en: "Open Projects →", hash: "#projects" },
    },
    {
      keywords: ["zero", "sesli", "asistan", "gemini", "voice", "uinput", "ocr", "wayland"],
      tr: "Zero, Taha'nın geliştirdiği Electron + Node.js + Python tabanlı yapay zeka sesli masaüstü asistanıdır. Gemini Live 1 (WebRTC) ve yüksek kotalı Akıllı Mod (Gemini 2.5 Flash + Türkçe Neural TTS), 31 araç, Türkçe OCR + ızgara görüşlü ekran tıklama, tarayıcı sekme kontrolü ve taşınabilir kurulum (Linux/Windows/macOS) içerir.",
      en: "Zero is Taha's cross-platform Electron + Node.js + Python AI voice desktop assistant powered by Gemini Live 1 (WebRTC) and high-quota Smart Mode (Gemini 2.5 Flash + Neural TTS), with 31 tools, Turkish OCR + grid vision clicking, browser tab control, and portable installers.",
      action: { tr: "Zero Projesini İncele →", en: "Inspect Zero →", hash: "#project/zero" },
    },
    {
      keywords: ["wifiway", "wifi", "handshake", "deauth", "evil twin", "pmkid", "wps", "nmap"],
      tr: "wifiway, Linux (Kali/Parrot/Ubuntu) için Python + Rich ile geliştirilmiş Wi-Fi ağ tarama ve yetkili ortam güvenlik test aracı. Çalıştırmak için:\ngit clone https://github.com/ZTcyber00/wifiway.git\npip3 install -r requirements.txt\nsudo python3 wifiway.py",
      en: "wifiway is a Python + Rich TUI Wi-Fi scanning and authorized security testing tool for Linux. To run it:\ngit clone https://github.com/ZTcyber00/wifiway.git\npip3 install -r requirements.txt\nsudo python3 wifiway.py",
      action: { tr: "wifiway Detayına Git →", en: "Inspect wifiway →", hash: "#project/wifiway" },
    },
    {
      keywords: ["ofp", "filistin", "palestine", "muzik", "sarki", "ilahi", "kotlin"],
      tr: "OFP, Filistin şarkıları, günlük farkındalık notu, çalma listeleri, dinleme istatistikleri ve uyku zamanlayıcısı içeren Kotlin/Android müzik uygulamasıdır.",
      en: "OFP is a native Kotlin Android music & Palestine awareness app with curated songs, daily notes, playlists, stats, and a sleep timer.",
      action: { tr: "OFP Projesini İncele →", en: "Inspect OFP →", hash: "#project/ofp" },
    },
    {
      keywords: ["santra", "hali saha", "halisaha", "rezervasyon", "php", "mysql", "futbol"],
      tr: "SANTRA, PHP + MySQL + AJAX + PHPMailer ile geliştirilmiş 3 panelli (Müşteri, İşletme, Admin) halı saha rezervasyon platformudur. Özel canlı sitesi: https://ztcyber00.github.io/santra/",
      en: "SANTRA is a 3-panel PHP + MySQL + AJAX football pitch booking platform. Live site: https://ztcyber00.github.io/santra/",
      action: { tr: "SANTRA Detayına Git →", en: "Inspect SANTRA →", hash: "#project/santra" },
    },
    {
      keywords: ["wireshark", "pcap", "scapy", "trafik", "paket", "cic", "analiz", "ag analiz", "pyside", "flag"],
      tr: "Wireshark PCAP Analyzer, .pcap ağ kayıtlarını Scapy ile CICFlowMeter özelliklerine çevirip Scikit-learn Random Forest modeliyle saldırı tespiti ve paket içi flag/içerik taraması yapan PySide6 masaüstü uygulamasıdır.",
      en: "Wireshark PCAP Analyzer is a PySide6 desktop app that parses .pcap captures with Scapy into CICFlowMeter flow features for Random Forest attack detection and payload/flag scanning.",
      action: { tr: "Wireshark PCAP Analyzer'ı İncele →", en: "Inspect Wireshark Analyzer →", hash: "#project/wireshark-pcap-analyzer" },
    },
    {
      keywords: ["tasyc", "android", "apk", "companion", "obs", "kamera", "camera", "scrcpy", "telefon"],
      tr: "Tasyc v2.0, Linux ve Windows uyumlu PC–Android kontrol merkezidir. Yeni Kotlin + Jetpack Compose Android uygulaması (Tasyc-Release.apk), canlı masaüstü izleme + fare/klavye, PC & Telefon donanım özellikleri, onaylı PC kapatma, kablosuz kamera/OBS, scrcpy/ADB ve çift yönlü dosya/pano transferi içeriyor.",
      en: "Tasyc v2.0 is a cross-platform Linux & Windows PC–Android control suite with a rebuilt Kotlin + Jetpack Compose Android APK, live desktop mirror + touchpad/keyboard, PC & Phone hardware specs, confirmed PC shutdown, wireless camera/OBS, scrcpy/ADB, and file/clipboard transfer.",
      action: { tr: "Tasyc v2.0 Sayfasına Git →", en: "Inspect Tasyc v2.0 →", hash: "#project/tasyc" },
    },
    {
      keywords: ["oyun", "game", "park", "macera", "three", "electron", "3d", "glb", "race", "marble"],
      tr: "Park Macera Studio, Three.js + three-mesh-bvh + Matter.js + Electron ile geliştirilen 3D oyun koleksiyonu. İçinde ParkGame, RaceGame ve MarbleGame modları var; 'npm install && npm run dev' ile çalışıyor.",
      en: "Park Macera Studio is a 3D game collection built with Three.js, BVH collisions, Matter.js physics, and Electron (ParkGame, RaceGame, MarbleGame). Run with 'npm install && npm run dev'.",
      action: { tr: "Park Macera Studio'yu İncele →", en: "Inspect 3D Game →", hash: "#project/park-macera-studio" },
    },
    {
      keywords: ["multinetattack", "multi", "aircrack", "aireplay", "airodump"],
      tr: "MultiNetAttack, harici kütüphane gerektirmeden Python 3 standart kütüphanesi ile airmon-ng, airodump-ng ve aireplay-ng araçlarını otomatikleştiren laboratuvar test betiğidir.",
      en: "MultiNetAttack is a zero-dependency Python 3 lab automation script wrapping airmon-ng, airodump-ng, and aireplay-ng.",
      action: { tr: "MultiNetAttack'ı İncele →", en: "Inspect MultiNetAttack →", hash: "#project/multinetattack" },
    },
    {
      keywords: ["staj", "bingol", "valilik", "deneyim", "is", "intern", "internship", "topluluk", "okul", "egitim", "firat", "universite", "bolum", "education"],
      tr: "• Eğitim: Fırat Üniversitesi — Dijital Adli Bilişim Mühendisliği (2024 – 2028)\n• Staj: Bingöl Valiliği İl Özel İdaresi Bilgi İşlem (20 Temmuz 2026 – 14 Ağustos 2026)\n• Topluluk: Fırat Üniversitesi Siber Güvenlik Topluluğu (Ekim 2025 – Aralık 2025)",
      en: "• Education: Fırat University — Digital Forensics Engineering (2024 – 2028)\n• Internship: Bingöl Governorship Special Provincial Admin IT Dept (Jul 20 – Aug 14, 2026)\n• Community: Fırat University Cybersecurity Club (Oct 2025 – Dec 2025)",
      action: { tr: "Hakkımda Sayfasını Aç →", en: "Open About →", hash: "#about" },
    },
    {
      keywords: ["sertifika", "sertifikalar", "egitimler", "akbank", "insiderrs", "mudanya", "certificate", "certificates"],
      tr: "3 siber güvenlik sertifikası bulunuyor:\n• Akbank — Siber Güvenlik Eğitimi Sertifikası (Şubat 2026)\n• Insiderrs ACADEMY — İleri Seviye Siber Güvenlik Eğitimi (Haziran 2025)\n• Mudanya Üniversitesi — İleri Seviye Siber Güvenlik Eğitimi (Haziran 2025)",
      en: "3 cybersecurity certifications:\n• Akbank — Cybersecurity Training Certificate (Feb 2026)\n• Insiderrs ACADEMY — Advanced Cybersecurity Training (Jun 2025)\n• Mudanya University — Advanced Cybersecurity Training (Jun 2025)",
      action: { tr: "Sertifikaları Gör →", en: "View Certificates →", hash: "#certificates" },
    },
    {
      keywords: ["arac", "araclar", "kullandiklarim", "ai", "antigravity", "claude", "dil", "python", "linux", "stack", "tools", "teknoloji"],
      tr: "Aktif kullandığı araçlar:\n• AI: Antigravity, Claude Pro\n• Geliştirme: Python 3, FastAPI, JavaScript, Three.js, Electron, Linux, Termux\n• Siber Güvenlik: Aircrack-ng, Nmap, Tshark/Wireshark, Hashcat, Reaver, MDK4, ADB/scrcpy",
      en: "Active tools & stack:\n• AI: Antigravity, Claude Pro\n• Dev: Python 3, FastAPI, JavaScript, Three.js, Electron, Linux, Termux\n• Security: Aircrack-ng, Nmap, Tshark/Wireshark, Hashcat, Reaver, MDK4, ADB/scrcpy",
      action: { tr: "Projeler & Araçlar →", en: "Projects & Stack →", hash: "#projects" },
    },
    {
      keywords: ["iletisim", "ulas", "ulasirim", "mail", "eposta", "email", "linkedin", "contact", "reach", "mesaj"],
      tr: "Taha'ya şu kanallardan doğrudan ulaşabilirsin:\n• E-posta: tahaaksin@gmail.com\n• GitHub: github.com/ZTcyber00\n• LinkedIn: linkedin.com/in/zerotracee",
      en: "You can reach Taha directly via:\n• Email: tahaaksin@gmail.com\n• GitHub: github.com/ZTcyber00\n• LinkedIn: linkedin.com/in/zerotracee",
      action: { tr: "İletişim Bölümüne Git →", en: "Go to Contact →", hash: "#about" },
    },
  ];

  function findAnswer(question) {
    const lang = getLang();
    const q = normalize(question);
    const words = q.split(" ").filter(Boolean);
    let best = null;
    let bestScore = 0;

    for (const item of KB) {
      let score = 0;
      for (const kw of item.keywords) {
        if (q.includes(kw)) score += kw.length > 4 ? 3 : 2;
        for (const w of words) {
          if (w.length >= 3 && (kw.startsWith(w) || w.startsWith(kw))) {
            score += 1;
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }

    if (best && bestScore >= 2) {
      return {
        text: best[lang],
        action: best.action ? { label: best.action[lang], hash: best.action.hash } : null,
      };
    }

    return {
      text: COPY[lang].fallback,
      action: COPY[lang].fallbackAction,
    };
  }

  function addMessage(text, isUser, action) {
    const div = document.createElement("div");
    div.className = "msg " + (isUser ? "msg-user" : "msg-bot");
    div.style.whiteSpace = "pre-line";
    div.textContent = text;

    if (action && typeof action.hash === "string" && /^#[a-z0-9/-]+$/i.test(action.hash)) {
      const br = document.createElement("br");
      const a = document.createElement("a");
      a.href = action.hash;
      a.className = "msg-action";
      a.textContent = action.label;
      div.appendChild(br);
      div.appendChild(a);
    }

    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  let lastAskAt = 0;
  function askQuestion(question) {
    const clean = String(question || "").trim().slice(0, 240);
    if (!clean) return;
    if (Date.now() - lastAskAt < 450) return;
    lastAskAt = Date.now();
    addMessage(clean, true);

    const typing = document.createElement("div");
    typing.className = "msg msg-bot";
    typing.innerHTML = '<span class="typing-dots"><span></span><span></span><span></span></span>';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    setTimeout(() => {
      typing.remove();
      const res = findAnswer(clean);
      addMessage(res.text, false, res.action);
    }, 340);
  }

  function renderChipsAndCopy(resetWelcome) {
    const lang = getLang();
    const c = COPY[lang];
    inputEl.placeholder = c.placeholder;

    chipsEl.innerHTML = "";
    c.chips.forEach((q) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-q";
      btn.textContent = q;
      btn.addEventListener("click", () => askQuestion(q));
      chipsEl.appendChild(btn);
    });

    if (resetWelcome || messagesEl.children.length === 0) {
      messagesEl.innerHTML = "";
      addMessage(c.welcome, false);
    }
  }

  // Open on hover over the mini computer, or toggle on click
  let suppressHoverUntil = 0;
  function openAssistant() {
    root.classList.add("open");
    document.getElementById("assistantPanel")?.setAttribute("aria-hidden", "false");
  }
  function closeAssistant() {
    root.classList.remove("open");
    document.getElementById("assistantPanel")?.setAttribute("aria-hidden", "true");
    suppressHoverUntil = Date.now() + 900;
  }

  function onLauncherHover() {
    if (Date.now() > suppressHoverUntil) {
      openAssistant();
    }
  }

  launcher.addEventListener("pointerenter", onLauncherHover);
  launcher.addEventListener("mouseenter", onLauncherHover);

  launcher.addEventListener("click", () => {
    if (root.classList.contains("open")) {
      closeAssistant();
    } else {
      suppressHoverUntil = 0;
      openAssistant();
      setTimeout(() => inputEl.focus(), 200);
    }
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      closeAssistant();
    });
  }

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = inputEl.value;
    inputEl.value = "";
    askQuestion(val);
  });

  // Sync chips & welcome when user clicks TR | EN toggle
  document.querySelectorAll(".lang-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      setTimeout(() => renderChipsAndCopy(true), 40);
    });
  });

  renderChipsAndCopy(true);
})();
