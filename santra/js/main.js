(function () {
  const DATA = window.SANTRA_DATA;
  let currentLang = localStorage.getItem("santra_lang") || "tr";
  let currentPage = "home";
  let selectedPitchIdx = 0;
  let selectedSlot = null;

  const sidebar = document.getElementById("sidebar");
  const sidebarResizer = document.getElementById("sidebarResizer");
  const collapseBtn = document.getElementById("collapseBtn");
  const navItems = document.querySelectorAll(".nav-item");
  const navIndicator = document.getElementById("navIndicator");
  const viewport = document.getElementById("pageViewport");
  const langButtons = document.querySelectorAll(".lang-opt");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileCloseBtn = document.getElementById("mobileCloseBtn");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const toastEl = document.getElementById("toast");
  const cursorGlow = document.getElementById("cursorGlow");
  const bootOverlay = document.getElementById("bootOverlay");

  if (bootOverlay) {
    if (sessionStorage.getItem("santra_booted") === "1") {
      bootOverlay.classList.add("done");
    } else {
      sessionStorage.setItem("santra_booted", "1");
      setTimeout(() => bootOverlay.classList.add("done"), 760);
    }
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url || typeof url !== "string") return "#";
    const t = url.trim();
    if (t.includes("..")) return "#";
    if (/^(https:\/\/|mailto:|#)/i.test(t)) return esc(t);
    if (/^(downloads|assets)\/[a-zA-Z0-9._/-]+$/.test(t)) return esc(t);
    return "#";
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("show"), 2000);
  }

  window.addEventListener("pointermove", (e) => {
    if (!cursorGlow) return;
    cursorGlow.style.opacity = "1";
    cursorGlow.style.left = e.clientX + "px";
    cursorGlow.style.top = e.clientY + "px";
  });

  // Restore sidebar preferences
  const savedW = localStorage.getItem("santra_sidebar_w");
  if (savedW) document.documentElement.style.setProperty("--sidebar-w", savedW + "px");
  if (localStorage.getItem("santra_sidebar_collapsed") === "1") sidebar.classList.add("collapsed");

  if (collapseBtn) {
    collapseBtn.addEventListener("click", () => {
      sidebar.classList.toggle("collapsed");
      localStorage.setItem("santra_sidebar_collapsed", sidebar.classList.contains("collapsed") ? "1" : "0");
      setTimeout(updateNavIndicator, 300);
    });
  }

  if (sidebarResizer) {
    let dragging = false;
    sidebarResizer.addEventListener("pointerdown", (e) => {
      if (sidebar.classList.contains("collapsed")) return;
      dragging = true;
      sidebar.classList.add("resizing");
      sidebarResizer.setPointerCapture(e.pointerId);
    });
    sidebarResizer.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const nextW = Math.max(200, Math.min(340, e.clientX));
      document.documentElement.style.setProperty("--sidebar-w", nextW + "px");
      localStorage.setItem("santra_sidebar_w", String(Math.round(nextW)));
    });
    const stop = () => {
      if (!dragging) return;
      dragging = false;
      sidebar.classList.remove("resizing");
    };
    sidebarResizer.addEventListener("pointerup", stop);
    sidebarResizer.addEventListener("pointercancel", stop);
  }

  function closeMobileMenu() {
    sidebar.classList.remove("mobile-open");
    sidebarBackdrop.classList.remove("show");
  }
  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener("click", () => {
      sidebar.classList.toggle("mobile-open");
      sidebarBackdrop.classList.toggle("show");
    });
  }
  if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeMobileMenu);
  if (mobileCloseBtn) mobileCloseBtn.addEventListener("click", closeMobileMenu);

  // Global routing + click outside collapses expanded desktop dock
  document.addEventListener("click", (e) => {
    if (
      window.innerWidth > 780 &&
      sidebar &&
      !sidebar.classList.contains("collapsed") &&
      !sidebar.classList.contains("resizing") &&
      !sidebar.contains(e.target)
    ) {
      sidebar.classList.add("collapsed");
      localStorage.setItem("santra_sidebar_collapsed", "1");
      setTimeout(updateNavIndicator, 300);
    }

    const routeEl = e.target.closest("[data-route]");
    if (routeEl) {
      e.preventDefault();
      const target = "#" + routeEl.getAttribute("data-route");
      if (window.location.hash !== target) history.pushState(null, "", target);
      renderCurrentPage();
      return;
    }

    const hashLink = e.target.closest('a[href^="#"]');
    if (hashLink && !hashLink.hasAttribute("download")) {
      const href = hashLink.getAttribute("href");
      if (href && href.length > 1) {
        e.preventDefault();
        if (window.location.hash !== href) history.pushState(null, "", href);
        renderCurrentPage();
      }
    }
  });

  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("data-lang");
      if (next && next !== currentLang) {
        currentLang = next;
        localStorage.setItem("santra_lang", currentLang);
        renderCurrentPage();
      }
    });
  });

  function updateNavIndicator() {
    let activeEl = null;
    navItems.forEach((item) => {
      const match = item.getAttribute("data-route") === currentPage;
      item.classList.toggle("active", match);
      if (match) activeEl = item;
    });
    document.querySelectorAll(".mb-item").forEach((item) => {
      item.classList.toggle("active", item.getAttribute("data-route") === currentPage);
    });
    if (activeEl && navIndicator) {
      navIndicator.style.transform = `translateY(${activeEl.offsetTop}px)`;
      navIndicator.style.height = `${activeEl.offsetHeight}px`;
    }
  }

  function updateLabels() {
    const ui = DATA.ui[currentLang];
    document.documentElement.lang = currentLang;
    langButtons.forEach((b) => b.classList.toggle("active", b.getAttribute("data-lang") === currentLang));
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = el.getAttribute("data-i18n").split(".").reduce((a, k) => (a ? a[k] : ""), ui);
      if (val) el.textContent = val;
    });
    document.querySelectorAll("[data-tooltip-key]").forEach((el) => {
      const val = el.getAttribute("data-tooltip-key").split(".").reduce((a, k) => (a ? a[k] : ""), ui);
      if (val) el.setAttribute("data-tooltip", val);
    });
  }

  function highlightLine(rawLine) {
    const line = esc(rawLine);
    const re =
      /(\/\/.*$|#.*$|&quot;(?:\\.|[^&]|&(?!quot;))*&quot;|&#39;(?:\\.|[^&]|&(?!#39;))*&#39;|\b(?:function|return|if|else|foreach|try|catch|const|let|var|class|echo|require_once|include|isset|SELECT|FROM|JOIN|WHERE|ORDER|BY|LIMIT)\b|\b\d+(?:\.\d+)?\b)/g;
    return line.replace(re, (m) => {
      if (m.startsWith("//") || m.startsWith("#")) return `<span class="tok-com">${m}</span>`;
      if (m.startsWith("&quot;") || m.startsWith("&#39;")) return `<span class="tok-str">${m}</span>`;
      if (/^\d/.test(m)) return `<span class="tok-num">${m}</span>`;
      return `<span class="tok-kw">${m}</span>`;
    });
  }

  function renderCodeWithLines(container, text) {
    const lines = text.split(/\r?\n/);
    const maxLines = 1200;
    const html = lines
      .slice(0, maxLines)
      .map((ln, i) => `<div class="code-line"><span class="ln">${i + 1}</span><span class="lc">${highlightLine(ln)}</span></div>`)
      .join("");
    container.innerHTML =
      html +
      (lines.length > maxLines
        ? `<div class="code-line"><span class="ln">…</span><span class="lc"><span class="tok-com">// +${lines.length - maxLines} more lines</span></span></div>`
        : "");
  }

  function pitchCardHtml(p, idx, ui) {
    return `
      <article class="card pitch-card">
        <div class="pitch-img-wrap">
          <img src="${safeUrl(p.img)}" alt="${esc(p.name)}" loading="lazy" />
          <span class="pitch-price">${p.price} ${esc(ui.pitches.perHour)}</span>
        </div>
        <div class="pitch-body">
          <div>
            <h3 class="pitch-title">${esc(p.name)}</h3>
            <div class="pitch-loc">${esc(p.city)}</div>
          </div>
          <div class="tag-row">
            ${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
          </div>
          <div class="slots-grid">
            ${p.slots
              .map(
                (s) =>
                  `<button type="button" class="slot-btn" ${s.booked ? "disabled" : ""} data-card-pitch="${idx}" data-card-slot="${esc(s.time)}">${esc(s.time)}</button>`
              )
              .join("")}
          </div>
        </div>
      </article>
    `;
  }

  function renderHome(ui) {
    const pitch = DATA.pitches[selectedPitchIdx] || DATA.pitches[0];
    return `
      <div class="page-enter">
        <section class="home-hero">
          <div class="card">
            <div class="eyebrow"><span class="pulse-dot"></span> ${esc(ui.home.badge)}</div>
            <h1 class="page-title">${esc(ui.home.title)}</h1>
            <p class="page-subtitle" style="margin-bottom:24px;">${esc(ui.home.lead)}</p>
            <div class="btn-row">
              <a href="#pitches" class="btn btn-primary">${esc(ui.home.ctaDemo)}</a>
              <a href="#modules" class="btn btn-secondary">${esc(ui.home.ctaCode)}</a>
              <a href="${safeUrl(DATA.zipUrl)}" download class="btn btn-secondary">⬇ ${esc(ui.home.ctaZip)}</a>
            </div>
          </div>

          <div class="card booking-box">
            <h2 class="section-heading" style="margin-bottom:4px;">⚽ ${esc(ui.home.bookingTitle)}</h2>
            <div>
              <label class="booking-label" for="demoPitchSelect">${esc(ui.home.bookingPitch)}</label>
              <select id="demoPitchSelect" class="booking-select">
                ${DATA.pitches
                  .map(
                    (p, i) =>
                      `<option value="${i}" ${i === selectedPitchIdx ? "selected" : ""}>${esc(p.name)} — ${esc(p.city)} (${p.price}₺)</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div>
              <span class="booking-label">${esc(ui.home.bookingSlot)}</span>
              <div class="slots-grid" id="demoSlotsGrid">
                ${pitch.slots
                  .map(
                    (s) =>
                      `<button type="button" class="slot-btn ${selectedSlot === s.time ? "selected" : ""}" ${s.booked ? "disabled" : ""} data-demo-slot="${esc(s.time)}">${esc(s.time)}</button>`
                  )
                  .join("")}
              </div>
            </div>
            <button type="button" class="btn btn-primary" id="demoBookBtn">${esc(ui.home.bookingBtn)}</button>
            <div class="booking-result" id="demoBookingResult"></div>
          </div>
        </section>

        <section class="stats-grid stagger">
          ${ui.home.stats
            .map(
              (s) => `<div class="stat-card"><div class="stat-value">${esc(s.value)}</div><div class="stat-label">${esc(s.label)}</div></div>`
            )
            .join("")}
        </section>

        <section>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h2 class="section-heading" style="margin:0;">${esc(ui.home.featuredTitle)}</h2>
            <a href="#pitches" class="mono" style="font-size:13px;">${esc(ui.home.featuredAll)}</a>
          </div>
          <div class="pitches-grid stagger">
            ${DATA.pitches.slice(0, 2).map((p, i) => pitchCardHtml(p, i, ui)).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function renderPitches(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.pitches.title)}</h1>
          <p class="page-subtitle">${esc(ui.pitches.subtitle)}</p>
        </header>
        <div class="pitches-grid stagger">
          ${DATA.pitches.map((p, i) => pitchCardHtml(p, i, ui)).join("")}
        </div>
      </div>
    `;
  }

  function renderModules(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.modules.title)}</h1>
          <p class="page-subtitle">${esc(ui.modules.subtitle)}</p>
        </header>

        <h2 class="section-heading">${esc(ui.modules.rolesTitle)}</h2>
        <div class="roles-grid stagger">
          ${ui.modules.roles
            .map(
              (r) => `
            <article class="card">
              <span class="role-badge">${esc(r.badge)}</span>
              <h3 style="margin:0 0 10px;font-size:16.5px;">${esc(r.title)}</h3>
              <ul style="margin:0;padding-left:18px;color:var(--text-muted);display:grid;gap:6px;font-size:14px;">
                ${r.items.map((it) => `<li>${esc(it)}</li>`).join("")}
              </ul>
            </article>
          `
            )
            .join("")}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:10px;">
          <h2 class="section-heading" style="margin:0;">${esc(ui.modules.filesTitle)}</h2>
          <a href="${safeUrl(DATA.zipUrl)}" download class="btn btn-primary btn-sm">⬇ ${esc(ui.modules.downloadZip)}</a>
        </div>
        <p class="page-subtitle" style="margin-bottom:16px;">${esc(ui.modules.filesHint)}</p>

        <div class="file-explorer">
          <div class="file-tree">
            ${DATA.sourceFiles
              .map(
                (f, i) =>
                  `<button type="button" class="file-btn ${i === 0 ? "active" : ""}" data-file-idx="${i}"><span>${esc(f.name)}</span><span style="opacity:0.6;font-size:10.5px;">${esc(f.size)}</span></button>`
              )
              .join("")}
          </div>
          <div style="min-width:0;display:flex;flex-direction:column;">
            <div class="code-viewer-head">
              <span id="activeFileName">${esc(DATA.sourceFiles[0].name)}</span>
              <div class="btn-row">
                <button type="button" class="btn btn-secondary btn-sm" id="copyFileBtn">${esc(ui.modules.copyBtn)}</button>
                <a id="downloadSingleBtn" href="${safeUrl(DATA.sourceFiles[0].path)}" download class="btn btn-primary btn-sm">⬇ ${esc(ui.modules.downloadFile)}</a>
              </div>
            </div>
            <div class="code-viewer-body" id="codeViewerBody">...</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSetup(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.setup.title)}</h1>
          <p class="page-subtitle">${esc(ui.setup.subtitle)}</p>
        </header>

        <section class="card" style="margin-bottom:24px;">
          <h2 class="section-heading">${esc(ui.setup.devTitle)}</h2>
          <p style="margin:0 0 18px;color:var(--text-muted);">${esc(ui.setup.devText)}</p>
          <div class="btn-row">
            <a href="${safeUrl(DATA.portfolioUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${esc(ui.setup.portfolioBtn)}</a>
            <a href="${safeUrl(DATA.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm mono">${esc(ui.setup.githubBtn)}</a>
          </div>
        </section>

        <h2 class="section-heading">${esc(ui.setup.stepsTitle)}</h2>
        ${ui.setup.steps
          .map(
            (st, i) => `
          <div style="margin-bottom:14px;">
            <div style="font-weight:600;font-size:14px;margin-bottom:6px;">${esc(st.title)}</div>
            <div class="code-block">
              <button type="button" class="copy-btn" data-step-copy="${i}">${esc(ui.modules.copyBtn)}</button>
              <pre><code>${esc(st.cmd)}</code></pre>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }

  function bindPitchCardSlots(ui) {
    viewport.querySelectorAll("[data-card-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pIdx = Number(btn.getAttribute("data-card-pitch"));
        const slot = btn.getAttribute("data-card-slot");
        const p = DATA.pitches[pIdx];
        if (!p) return;
        viewport.querySelectorAll(`[data-card-pitch="${pIdx}"]`).forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        showToast(`${p.name} · ${slot} (${p.price}₺) ✓`);
      });
    });
  }

  function bindHomeEvents(ui) {
    const sel = document.getElementById("demoPitchSelect");
    const bookBtn = document.getElementById("demoBookBtn");
    const resBox = document.getElementById("demoBookingResult");

    if (sel) {
      sel.addEventListener("change", () => {
        selectedPitchIdx = Number(sel.value);
        selectedSlot = null;
        renderCurrentPage();
      });
    }

    viewport.querySelectorAll("[data-demo-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSlot = btn.getAttribute("data-demo-slot");
        viewport.querySelectorAll("[data-demo-slot]").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
      });
    });

    if (bookBtn && resBox) {
      bookBtn.addEventListener("click", () => {
        if (!selectedSlot) {
          showToast(ui.home.bookingPickSlot);
          return;
        }
        const p = DATA.pitches[selectedPitchIdx];
        resBox.textContent = `[✓] ${p.name} · ${selectedSlot} (${p.price}₺) — ${ui.home.bookingOk}`;
        resBox.classList.add("show");
        showToast(`${p.name} · ${selectedSlot} ✓`);
      });
    }

    bindPitchCardSlots(ui);
  }

  function bindModulesEvents(ui) {
    const codeBody = document.getElementById("codeViewerBody");
    const nameEl = document.getElementById("activeFileName");
    const dlEl = document.getElementById("downloadSingleBtn");
    const copyBtn = document.getElementById("copyFileBtn");
    let currentCode = "";

    function loadFile(idx) {
      const f = DATA.sourceFiles[idx];
      if (!f || !/^downloads\/src\/[a-zA-Z0-9._-]+$/.test(f.path)) return;
      nameEl.textContent = f.name;
      dlEl.href = f.path;
      viewport.querySelectorAll(".file-btn").forEach((b) => b.classList.toggle("active", Number(b.getAttribute("data-file-idx")) === idx));

      fetch(f.path)
        .then((r) => (r.ok ? r.text() : Promise.reject()))
        .then((txt) => {
          currentCode = txt;
          renderCodeWithLines(codeBody, txt);
        })
        .catch(() => {
          currentCode = "";
          codeBody.textContent = "Dosya yüklenemedi.";
        });
    }

    viewport.querySelectorAll(".file-btn").forEach((btn) => {
      btn.addEventListener("click", () => loadFile(Number(btn.getAttribute("data-file-idx"))));
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        if (!currentCode) return;
        navigator.clipboard?.writeText(currentCode);
        showToast(ui.modules.copiedBtn);
      });
    }

    loadFile(0);
  }

  function renderCurrentPage() {
    const raw = (window.location.hash || "#home").replace(/^#/, "");
    const valid = ["home", "pitches", "modules", "setup"];
    currentPage = valid.includes(raw) ? raw : "home";
    const ui = DATA.ui[currentLang];
    updateLabels();

    if (currentPage === "home") {
      viewport.innerHTML = renderHome(ui);
      bindHomeEvents(ui);
    } else if (currentPage === "pitches") {
      viewport.innerHTML = renderPitches(ui);
      bindPitchCardSlots(ui);
    } else if (currentPage === "modules") {
      viewport.innerHTML = renderModules(ui);
      bindModulesEvents(ui);
    } else if (currentPage === "setup") {
      viewport.innerHTML = renderSetup(ui);
      viewport.querySelectorAll("[data-step-copy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-step-copy"));
          navigator.clipboard?.writeText(ui.setup.steps[i].cmd);
          showToast(ui.modules.copiedBtn);
        });
      });
    }

    updateNavIndicator();
    closeMobileMenu();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  window.addEventListener("hashchange", renderCurrentPage);
  window.addEventListener("popstate", renderCurrentPage);
  window.addEventListener("resize", updateNavIndicator);

  renderCurrentPage();
})();
