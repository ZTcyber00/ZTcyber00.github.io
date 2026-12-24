(function () {
  const DATA = window.SITE_DATA;
  let currentLang = localStorage.getItem("zt_lang") || "tr";
  let activeFilter = "all";
  let currentRoute = { page: "home", param: null };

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

  // Short 0.8s first-visit boot screen (once per session)
  if (bootOverlay) {
    if (sessionStorage.getItem("zt_booted") === "1") {
      bootOverlay.classList.add("done");
    } else {
      sessionStorage.setItem("zt_booted", "1");
      setTimeout(() => bootOverlay.classList.add("done"), 820);
    }
  }

  function getVisibleProjects() {
    return DATA.projects.filter((p) => !p.hidden);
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
    const trimmed = url.trim();
    if (trimmed.includes("..")) return "#";
    if (/^(https:\/\/|mailto:|#)/i.test(trimmed)) return esc(trimmed);
    if (/^(downloads|assets)\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return esc(trimmed);
    return "#";
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("show"), 1800);
  }

  // Subtle ambient cursor light
  window.addEventListener("pointermove", (e) => {
    if (!cursorGlow) return;
    cursorGlow.style.opacity = "1";
    cursorGlow.style.left = e.clientX + "px";
    cursorGlow.style.top = e.clientY + "px";
  });

  // Restore sidebar width & collapsed state
  const savedW = localStorage.getItem("zt_sidebar_w");
  if (savedW) {
    document.documentElement.style.setProperty("--sidebar-w", savedW + "px");
  }
  if (localStorage.getItem("zt_sidebar_collapsed") === "1") {
    sidebar.classList.add("collapsed");
  }

  // Collapsible left sidebar
  if (collapseBtn) {
    collapseBtn.addEventListener("click", () => {
      sidebar.classList.toggle("collapsed");
      localStorage.setItem(
        "zt_sidebar_collapsed",
        sidebar.classList.contains("collapsed") ? "1" : "0"
      );
      setTimeout(updateNavIndicator, 300);
    });
  }

  // Resizable left sidebar (drag handle)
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
      const nextW = Math.max(200, Math.min(360, e.clientX));
      document.documentElement.style.setProperty("--sidebar-w", nextW + "px");
      localStorage.setItem("zt_sidebar_w", String(Math.round(nextW)));
    });

    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      sidebar.classList.remove("resizing");
    };
    sidebarResizer.addEventListener("pointerup", stopDrag);
    sidebarResizer.addEventListener("pointercancel", stopDrag);
  }

  // Mobile drawer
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
  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", closeMobileMenu);
  }
  if (mobileCloseBtn) {
    mobileCloseBtn.addEventListener("click", closeMobileMenu);
  }

  // Synchronous click routing + collapse expanded desktop menu on outside click + clickable project cards
  document.addEventListener("click", (e) => {
    // 1. If desktop sidebar is expanded and user clicks outside it, collapse it smoothly
    if (
      window.innerWidth > 780 &&
      sidebar &&
      !sidebar.classList.contains("collapsed") &&
      !sidebar.classList.contains("resizing") &&
      !sidebar.contains(e.target)
    ) {
      sidebar.classList.add("collapsed");
      localStorage.setItem("zt_sidebar_collapsed", "1");
      setTimeout(updateNavIndicator, 300);
    }

    // 2. Sidebar & mobile nav route clicks
    const routeEl = e.target.closest("[data-route]");
    if (routeEl) {
      e.preventDefault();
      const targetHash = "#" + routeEl.getAttribute("data-route");
      if (window.location.hash !== targetHash) {
        history.pushState(null, "", targetHash);
      }
      renderCurrentPage();
      return;
    }

    // 3. Internal hash links
    const hashLink = e.target.closest('a[href^="#"]');
    if (hashLink && !hashLink.hasAttribute("download")) {
      const href = hashLink.getAttribute("href");
      if (href && href.length > 1) {
        e.preventDefault();
        if (window.location.hash !== href) {
          history.pushState(null, "", href);
        }
        renderCurrentPage();
        return;
      }
    }

    // 4. Clicking anywhere on a project card opens its detail page (unless clicking a button/link inside)
    const projectCard = e.target.closest(".project-card[data-project-id]");
    if (projectCard && !e.target.closest("a, button")) {
      const pid = projectCard.getAttribute("data-project-id");
      if (pid) {
        const target = "#project/" + encodeURIComponent(pid);
        if (window.location.hash !== target) {
          history.pushState(null, "", target);
        }
        renderCurrentPage();
      }
    }
  });

  // Explicit TR / EN pill buttons
  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextLang = btn.getAttribute("data-lang");
      if (nextLang && nextLang !== currentLang) {
        currentLang = nextLang;
        localStorage.setItem("zt_lang", currentLang);
        renderCurrentPage();
      }
    });
  });

  // Sliding active indicator in left menu + mobile bottom bar sync
  function updateNavIndicator() {
    const activeNavKey = currentRoute.page === "project" ? "projects" : currentRoute.page;
    let activeEl = null;
    navItems.forEach((item) => {
      const match = item.getAttribute("data-route") === activeNavKey;
      item.classList.toggle("active", match);
      if (match) activeEl = item;
    });
    document.querySelectorAll(".mb-item").forEach((item) => {
      item.classList.toggle("active", item.getAttribute("data-route") === activeNavKey);
    });
    if (activeEl && navIndicator) {
      navIndicator.style.transform = `translateY(${activeEl.offsetTop}px)`;
      navIndicator.style.height = `${activeEl.offsetHeight}px`;
      navIndicator.style.opacity = "1";
    }
  }

  function updateSidebarLabels() {
    const ui = DATA.ui[currentLang];
    document.documentElement.lang = currentLang;

    langButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === currentLang);
    });

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const path = el.getAttribute("data-i18n").split(".");
      const val = path.reduce((acc, k) => (acc ? acc[k] : ""), ui);
      if (val) el.textContent = val;
    });

    document.querySelectorAll("[data-tooltip-key]").forEach((el) => {
      const path = el.getAttribute("data-tooltip-key").split(".");
      const val = path.reduce((acc, k) => (acc ? acc[k] : ""), ui);
      if (val) el.setAttribute("data-tooltip", val);
    });
  }

  function parseHash() {
    const raw = (window.location.hash || "#home").replace(/^#/, "");
    if (raw.startsWith("project/")) {
      return { page: "project", param: decodeURIComponent(raw.slice("project/".length)) };
    }
    const valid = ["home", "projects", "about", "certificates"];
    if (raw === "contact") return { page: "about", param: null };
    return { page: valid.includes(raw) ? raw : "home", param: null };
  }

  function statusBadge(status, ui) {
    if (status === "antigravity") {
      return `<span class="status-pill antigravity">${ui.projects.statusAntigravity}</span>`;
    }
    return `<span class="status-pill active">${ui.projects.statusActive}</span>`;
  }

  function projectBannerHtml(p) {
    const cat = p.category || "security";
    const meta = {
      security: { label: "SEC // NET", icon: "◈" },
      system: { label: "SYS // BRIDGE", icon: "⬡" },
      game: { label: "3D // STUDIO", icon: "◆" },
    }[cat] || { label: "MODULE", icon: "◈" };

    const extraStyle =
      p.id === "ofp"
        ? ` style="background-image:linear-gradient(90deg,rgba(7,9,14,0.62),rgba(7,9,14,0.28) 55%,rgba(7,9,14,0.68)),url('assets/palestine-flag.svg');background-size:cover;background-position:center;"`
        : p.id === "park-macera-studio"
          ? ` style="background-image:linear-gradient(120deg,rgba(7,9,14,0.72),rgba(7,9,14,0.88)),url('assets/screenshots/park-game-menu.jpg');"`
          : "";

    const bannerLabel = p.id === "ofp" ? "OFP // FREE PALESTINE" : meta.label;

    return `
      <div class="project-banner cat-${esc(cat)}"${extraStyle}>
        <span class="project-banner-left"><span>${meta.icon}</span><span>${bannerLabel}</span></span>
        <span class="project-banner-lang">${esc(p.language)}</span>
      </div>
    `;
  }

  function projectCardHtml(p, ui) {
    const liveBtn = p.liveUrl
      ? `<a href="${safeUrl(p.liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">🌐 ${esc(ui.projects.openLive)} ↗</a>`
      : "";
    const zipBtn = p.zipUrl
      ? `<a href="${safeUrl(p.zipUrl)}" download class="btn btn-secondary btn-sm">⬇ ${esc(ui.projects.downloadZip)}</a>`
      : "";
    const apkBtn = p.apkUrl
      ? `<a href="${safeUrl(p.apkUrl)}" download class="btn btn-secondary btn-sm">⬇ ${esc(ui.projects.downloadApk)}</a>`
      : "";
    return `
      <article class="card project-card" data-project-id="${esc(p.id)}">
        <div>
          ${projectBannerHtml(p)}
          <div class="project-top">
            <h3 class="project-name">${esc(p.name)}</h3>
            ${statusBadge(p.status, ui)}
          </div>
          <p class="project-desc">${esc(p.summary[currentLang])}</p>
          <div class="tag-row">
            ${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
          </div>
        </div>
        <div class="project-actions">
          <a href="#project/${encodeURIComponent(p.id)}" class="btn btn-primary btn-sm">${esc(ui.projects.viewDetails)} →</a>
          ${liveBtn}
          ${zipBtn}
          ${apkBtn}
          <a href="${safeUrl(p.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm mono">${esc(ui.projects.openGithub)} ↗</a>
        </div>
      </article>
    `;
  }

  function highlightLine(rawLine, ext) {
    const line = esc(rawLine);
    if (ext === "md" || ext === "txt") {
      if (/^#{1,6}\s/.test(rawLine)) return `<span class="tok-kw">${line}</span>`;
      return line;
    }
    const tokenRe =
      /(#.*$|\/\/.*$|&quot;(?:\\.|[^&]|&(?!quot;))*&quot;|&#39;(?:\\.|[^&]|&(?!#39;))*&#39;|\b(?:def|class|import|from|return|if|elif|else|for|while|try|except|with|as|async|await|const|let|var|function|export|default|new|true|false|null|None|True|False|echo|set|if|exist)\b|\b\d+(?:\.\d+)?\b)/g;

    return line.replace(tokenRe, (m) => {
      if (m.startsWith("#") || m.startsWith("//")) return `<span class="tok-com">${m}</span>`;
      if (m.startsWith("&quot;") || m.startsWith("&#39;")) return `<span class="tok-str">${m}</span>`;
      if (/^\d/.test(m)) return `<span class="tok-num">${m}</span>`;
      return `<span class="tok-kw">${m}</span>`;
    });
  }

  function renderCodeWithLines(container, text, filename) {
    const ext = (filename.split(".").pop() || "").toLowerCase();
    const lines = text.split(/\r?\n/);
    const maxLines = 1500;
    const shown = lines.slice(0, maxLines);
    const html = shown
      .map(
        (ln, i) =>
          `<div class="code-line"><span class="ln">${i + 1}</span><span class="lc">${highlightLine(ln, ext)}</span></div>`
      )
      .join("");
    const suffix =
      lines.length > maxLines
        ? `<div class="code-line"><span class="ln">…</span><span class="lc"><span class="tok-com">// +${lines.length - maxLines} more lines (download file for full view)</span></span></div>`
        : "";
    container.innerHTML = html + suffix;
  }

  // PAGE 1: HOME
  function renderHome(ui) {
    const featured = getVisibleProjects().filter((p) => p.featured);
    return `
      <div class="page-enter">
        <section class="home-hero">
          <div class="card">
            <div class="eyebrow"><span class="pulse-dot"></span> ${esc(ui.home.badge)}</div>
            <h1 class="page-title">${esc(ui.home.title)}</h1>
            <p class="hero-handle mono">${esc(ui.home.handle)}</p>
            <p class="hero-lead">${esc(ui.home.lead)}</p>
            <div class="btn-row">
              <a href="#projects" class="btn btn-primary">${esc(ui.home.ctaProjects)} →</a>
              <a href="#about" class="btn btn-secondary">${esc(ui.home.ctaAbout)}</a>
              <a href="${DATA.profile.githubUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost mono">${esc(ui.home.ctaGithub)} ↗</a>
            </div>
          </div>

          <div class="terminal-card" id="homeTerminal">
            <div class="terminal-bar">
              <span class="dot dot-r"></span>
              <span class="dot dot-y"></span>
              <span class="dot dot-g"></span>
              <span class="terminal-title mono">${esc(ui.home.terminalTitle)}</span>
            </div>
            <div class="terminal-body">
              <div class="term-history" id="termHistory">
                ${ui.home.terminalLines
                  .map(
                    (line) => `
                  <div>
                    <div class="term-cmd">$ ${esc(line.cmd)}</div>
                    <div class="term-out">${esc(line.out)}</div>
                  </div>
                `
                  )
                  .join("")}
              </div>
              <form class="term-input-row" id="termForm" autocomplete="off">
                <span>$</span>
                <input
                  type="text"
                  id="termInput"
                  class="term-input"
                  maxlength="80"
                  placeholder="${currentLang === "tr" ? "komut yaz: help, ls, open wifiway..." : "type command: help, ls, open wifiway..."}"
                  aria-label="Interactive terminal command"
                />
              </form>
            </div>
            <div class="term-hint mono">${currentLang === "tr" ? "İnteraktif terminal · 'help' yazarak komutları gör" : "Interactive terminal · type 'help' for commands"}</div>
          </div>
        </section>

        <section class="stats-grid stagger">
          ${ui.home.stats
            .map(
              (s) => `
            <div class="stat-card">
              <div class="stat-value">${esc(s.value)}</div>
              <div class="stat-label">${esc(s.label)}</div>
            </div>
          `
            )
            .join("")}
        </section>

        <section>
          <div class="section-bar">
            <h2 class="section-heading">${esc(ui.home.featuredTitle)}</h2>
            <a href="#projects" class="mono" style="font-size:13px;">${esc(ui.home.featuredAll)}</a>
          </div>
          <div class="projects-grid stagger">
            ${featured.map((p) => projectCardHtml(p, ui)).join("")}
          </div>
        </section>
      </div>
    `;
  }

  // PAGE 2: PROJECTS
  function renderProjects(ui) {
    const visible = getVisibleProjects();
    const filtered =
      activeFilter === "all"
        ? visible
        : visible.filter((p) => p.category === activeFilter);

    const filters = [
      { key: "all", label: ui.projects.filterAll },
      { key: "security", label: ui.projects.filterSecurity },
      { key: "system", label: ui.projects.filterSystem },
      { key: "game", label: ui.projects.filterGame },
    ];

    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.projects.title)}</h1>
          <p class="page-subtitle">${esc(ui.projects.subtitle)}</p>
        </header>

        <div class="filter-bar">
          ${filters
            .map(
              (f) => `
            <button type="button" class="filter-btn ${activeFilter === f.key ? "active" : ""}" data-filter="${f.key}">
              ${esc(f.label)}
            </button>
          `
            )
            .join("")}
        </div>

        <div class="projects-grid stagger">
          ${filtered.map((p) => projectCardHtml(p, ui)).join("")}
        </div>

        <section class="detail-block" style="margin-top:44px;">
          <h2 class="section-heading" style="margin-bottom:6px;">${esc(ui.about.stackTitle)}</h2>
          <p class="page-subtitle" style="margin-bottom:18px;">${esc(ui.about.stackSubtitle)}</p>
          <div class="stack-grid stagger">
            ${ui.about.stackGroups
              .map(
                (g) => `
              <div class="card">
                <div class="stack-head">
                  <h3>${esc(g.title)}</h3>
                  <span class="stack-badge">${esc(g.badge)}</span>
                </div>
                <div class="chip-list">
                  ${g.items
                    .map(
                      (item) => `<span class="chip ${item === "Antigravity" || item === "Claude Pro" ? "highlight" : ""}">${esc(item)}</span>`
                    )
                    .join("")}
                </div>
              </div>
            `
              )
              .join("")}
          </div>
        </section>
      </div>
    `;
  }

  // PAGE 2B: PROJECT DETAIL
  function renderProjectDetail(id, ui) {
    const visible = getVisibleProjects();
    const idx = visible.findIndex((p) => p.id === id);
    if (idx === -1) {
      return `<div class="page-enter"><p>Project not found.</p><a href="#projects" class="btn btn-primary">${ui.detail.backProjects}</a></div>`;
    }

    const p = visible[idx];
    const prev = idx > 0 ? visible[idx - 1] : null;
    const next = idx < visible.length - 1 ? visible[idx + 1] : null;

    const filesSection =
      p.files && p.files.length > 0
        ? `
        <section class="detail-block">
          <h2>${esc(ui.detail.filesTitle)}</h2>
          <p class="page-subtitle" style="margin-bottom:14px;">${esc(ui.detail.filesHint)}</p>
          <div class="file-explorer">
            <div class="file-tree" id="fileTree">
              ${p.files
                .map(
                  (f, i) => `
                <button type="button" class="file-btn ${i === 0 ? "active" : ""}" data-file-idx="${i}">
                  <span>${esc(f.name)}</span>
                  <span class="file-size">${esc(f.size)}</span>
                </button>
              `
                )
                .join("")}
            </div>
            <div class="code-viewer">
              <div class="code-viewer-head">
                <span id="activeFileName">${esc(p.files[0].name)}</span>
                <div class="btn-row">
                  <button type="button" class="btn btn-ghost btn-sm" id="copyFileBtn">${esc(ui.detail.copyBtn)}</button>
                  <a id="downloadSingleFileBtn" href="${safeUrl(p.files[0].path)}" download class="btn btn-secondary btn-sm">⬇ ${esc(ui.detail.downloadFile)}</a>
                </div>
              </div>
              <pre class="code-viewer-body" id="codeViewerBody">${esc(ui.detail.loadingFile)}</pre>
            </div>
          </div>
        </section>
      `
        : `
        <section class="detail-block">
          <h2>${esc(ui.detail.filesTitle)}</h2>
          <div class="card"><p style="margin:0;color:var(--text-muted);">${esc(ui.detail.noFiles)}</p></div>
        </section>
      `;

    const screenshotsSection =
      p.screenshots && p.screenshots.length > 0
        ? `
        <section class="detail-block">
          <h2>${esc(ui.detail.screenshotsTitle)}</h2>
          <p class="page-subtitle" style="margin-bottom:14px;">${esc(ui.detail.screenshotsHint)}</p>
          <div class="screenshots-grid">
            ${p.screenshots
              .map((s) =>
                s.src
                  ? `<figure class="screenshot-card"><img src="${safeUrl(s.src)}" alt="${esc(s.caption[currentLang])}" style="width:100%;display:block;" /><figcaption class="screenshot-caption">${esc(s.caption[currentLang])}</figcaption></figure>`
                  : `<figure class="screenshot-card"><div class="screenshot-placeholder">${esc(s.placeholderCode || "")}</div><figcaption class="screenshot-caption">${esc(s.caption[currentLang])}</figcaption></figure>`
              )
              .join("")}
          </div>
        </section>
      `
        : "";

    const disclaimerSection = p.disclaimer
      ? `
        <section class="detail-block">
          <div class="disclaimer-box">
            <strong>${esc(ui.detail.disclaimerTitle)}</strong><br/>
            ${esc(p.disclaimer[currentLang])}
          </div>
        </section>
      `
      : "";

    const integritySection = p.sha256
      ? `
        <section class="detail-block">
          <div class="integrity-box">
            <div class="integrity-head">
              <strong>🔒 ${esc(ui.detail.integrityTitle)}</strong>
              <a href="downloads/zips/CHECKSUMS.sha256" download class="mono" style="font-size:12px;">${esc(ui.detail.integrityVerify)} ⬇</a>
            </div>
            <p class="integrity-owner">${esc(ui.detail.integrityOwner)}</p>
            <div class="integrity-hash-row">
              <code class="integrity-hash mono">SHA-256: ${esc(p.sha256)}</code>
              <button type="button" class="btn btn-secondary btn-sm" id="copyShaBtn">${esc(ui.detail.copyBtn)}</button>
            </div>
          </div>
        </section>
      `
      : "";

    return `
      <div class="page-enter">
        <div class="detail-top-bar">
          <a href="#projects" class="btn btn-ghost btn-sm">${esc(ui.detail.backProjects)}</a>
          <div class="btn-row">
            ${p.liveUrl ? `<a href="${safeUrl(p.liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">🌐 ${esc(ui.detail.openLive)} ↗</a>` : ""}
            ${p.zipUrl ? `<a href="${safeUrl(p.zipUrl)}" download class="btn btn-secondary btn-sm">⬇ ${esc(ui.detail.downloadZip)}</a>` : ""}
            ${p.apkUrl ? `<a href="${safeUrl(p.apkUrl)}" download class="btn btn-secondary btn-sm">⬇ ${esc(ui.detail.downloadApk)}</a>` : ""}
            <a href="${safeUrl(p.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm mono">${esc(ui.detail.openGithub)} ↗</a>
          </div>
        </div>

        <header class="page-header">
          <div class="tag-row" style="margin-bottom:12px;">
            <span class="tag">${esc(p.language)}</span>
            <span class="tag">${esc(p.license)}</span>
            <span class="tag">${esc(p.updated)}</span>
          </div>
          <h1 class="page-title mono">${esc(p.name)}</h1>
          <p class="page-subtitle">${esc(p.summary[currentLang])}</p>
        </header>

        <section class="detail-block card">
          <h2>${esc(ui.detail.purposeTitle)}</h2>
          <p style="margin:0;color:var(--text-muted);">${esc(p.purpose[currentLang])}</p>
        </section>

        <section class="detail-block card">
          <h2>${esc(ui.detail.featuresTitle)}</h2>
          <ul class="feature-list">
            ${p.features[currentLang].map((f) => `<li>${esc(f)}</li>`).join("")}
          </ul>
        </section>

        ${filesSection}

        <section class="detail-block">
          <h2>${esc(ui.detail.setupTitle)}</h2>
          <p class="page-subtitle" style="margin-bottom:14px;"><strong>${esc(ui.detail.requirementsTitle)}:</strong> ${esc(p.requirements[currentLang])}</p>
          ${p.steps
            .map(
              (st, i) => `
            <div class="step-card">
              <div class="step-title">${esc(st.title[currentLang])}</div>
              <div class="code-block">
                <button type="button" class="copy-btn" data-step-copy="${i}">${esc(ui.detail.copyBtn)}</button>
                <pre><code>${esc(st.cmd)}</code></pre>
              </div>
            </div>
          `
            )
            .join("")}
        </section>

        <section class="detail-block">
          <h2>${esc(ui.detail.techTitle)}</h2>
          <div class="tag-row">
            ${p.tech.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
          </div>
        </section>

        ${screenshotsSection}
        ${disclaimerSection}
        ${integritySection}

        <div class="detail-top-bar" style="padding-top:20px;border-top:1px solid var(--border);">
          <div>${prev ? `<a href="#project/${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">${esc(ui.detail.prevProject)}: ${esc(prev.name)}</a>` : ""}</div>
          <div>${next ? `<a href="#project/${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">${esc(next.name)} ${esc(ui.detail.nextProject)}</a>` : ""}</div>
        </div>
      </div>
    `;
  }

  function bindProjectDetailEvents(id, ui) {
    const p = getVisibleProjects().find((x) => x.id === id);
    if (!p) return;

    viewport.querySelectorAll("[data-step-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-step-copy"));
        navigator.clipboard?.writeText(p.steps[idx].cmd);
        btn.textContent = ui.detail.copiedBtn;
        showToast(ui.detail.copiedBtn);
        setTimeout(() => (btn.textContent = ui.detail.copyBtn), 1400);
      });
    });

    const copyShaBtn = document.getElementById("copyShaBtn");
    if (copyShaBtn && p.sha256) {
      copyShaBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(p.sha256);
        copyShaBtn.textContent = ui.detail.copiedBtn;
        showToast(ui.detail.copiedBtn);
        setTimeout(() => (copyShaBtn.textContent = ui.detail.copyBtn), 1400);
      });
    }

    if (p.files && p.files.length > 0) {
      const codeBody = document.getElementById("codeViewerBody");
      const activeFileName = document.getElementById("activeFileName");
      const dlBtn = document.getElementById("downloadSingleFileBtn");
      const copyFileBtn = document.getElementById("copyFileBtn");
      let currentFileText = "";

      function loadFile(fileIdx) {
        const f = p.files[fileIdx];
        if (!f || !/^downloads\/[a-zA-Z0-9._/-]+$/.test(f.path) || f.path.includes("..")) return;
        activeFileName.textContent = f.name;
        dlBtn.href = f.path;
        codeBody.textContent = ui.detail.loadingFile;

        viewport.querySelectorAll(".file-btn").forEach((b) => {
          b.classList.toggle("active", Number(b.getAttribute("data-file-idx")) === fileIdx);
        });

        fetch(f.path)
          .then((res) => {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.text();
          })
          .then((txt) => {
            currentFileText = txt;
            renderCodeWithLines(codeBody, txt, f.name);
          })
          .catch(() => {
            currentFileText = "";
            codeBody.textContent = ui.detail.fileError;
          });
      }

      viewport.querySelectorAll(".file-btn").forEach((btn) => {
        btn.addEventListener("click", () => loadFile(Number(btn.getAttribute("data-file-idx"))));
      });

      if (copyFileBtn) {
        copyFileBtn.addEventListener("click", () => {
          if (!currentFileText) return;
          navigator.clipboard?.writeText(currentFileText);
          showToast(ui.detail.copiedBtn);
        });
      }

      loadFile(0);
    }
  }

  // PAGE 3: ABOUT + UNIFIED CONTACT
  function renderAbout(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.about.title)}</h1>
          <p class="page-subtitle">${esc(ui.about.subtitle)}</p>
        </header>

        <section class="card detail-block">
          <p style="margin:0 0 14px;color:var(--text-muted);">${esc(ui.about.p1)}</p>
          <p style="margin:0;color:var(--text-muted);">${esc(ui.about.p2)}</p>
        </section>

        <section class="detail-block">
          <h2 class="section-heading" style="margin-bottom:16px;">${esc(ui.about.expTitle)}</h2>
          <div class="timeline stagger">
            ${ui.about.experience
              .map(
                (e) => `
              <div class="card">
                <div class="timeline-head">
                  <span class="timeline-role">${esc(e.role)}</span>
                  <span class="timeline-period">${esc(e.period)}</span>
                </div>
                <div class="timeline-org">${esc(e.org)} · ${esc(e.location)}</div>
                <p class="timeline-desc">${esc(e.desc)}</p>
              </div>
            `
              )
              .join("")}
          </div>
        </section>

        <section class="card detail-block" id="contactSection">
          <h2 class="section-heading" style="margin-bottom:6px;">${esc(ui.contact.title)}</h2>
          <p class="page-subtitle" style="margin-bottom:18px;">${esc(ui.contact.subtitle)}</p>

          <div class="contact-unified">
            <div class="contact-row">
              <div class="contact-row-left" style="flex:1;">
                <span class="contact-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>
                </span>
                <div>
                  <div class="contact-row-title">${esc(ui.contact.emailLabel)}</div>
                  <div class="contact-row-val mono">${esc(DATA.profile.email)}</div>
                </div>
              </div>
              <div class="contact-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" id="copyEmailBtn">${esc(ui.contact.copyEmail)}</button>
                <a href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(DATA.profile.email)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${esc(ui.contact.openGmail)} ↗</a>
              </div>
            </div>

            <a href="${safeUrl(DATA.profile.githubUrl)}" target="_blank" rel="noopener noreferrer" class="contact-row">
              <div class="contact-row-left">
                <span class="contact-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.36 1.12 2.94.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2z"/></svg>
                </span>
                <div>
                  <div class="contact-row-title">${esc(ui.contact.githubLabel)}</div>
                  <div class="contact-row-val mono">github.com/ZTcyber00</div>
                </div>
              </div>
              <span class="mono" style="font-size:13px;color:var(--accent);">↗</span>
            </a>

            <a href="${safeUrl(DATA.profile.linkedinUrl)}" target="_blank" rel="noopener noreferrer" class="contact-row">
              <div class="contact-row-left">
                <span class="contact-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5A2 2 0 1 0 5.25 7.5A2 2 0 1 0 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.69 9.45 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.03 13.04 12.7 13.14 12.46C13.4 11.8 14 11.12 15.02 11.12C16.34 11.12 16.95 12.13 16.95 13.61V19.5H20.33V13.02H20.44Z"/></svg>
                </span>
                <div>
                  <div class="contact-row-title">${esc(ui.contact.linkedinLabel)}</div>
                  <div class="contact-row-val mono">linkedin.com/in/zerotracee</div>
                </div>
              </div>
              <span class="mono" style="font-size:13px;color:var(--accent);">↗</span>
            </a>
          </div>
        </section>
      </div>
    `;
  }

  // PAGE 4: CERTIFICATES
  function renderCertificates(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.certificates.title)}</h1>
          <p class="page-subtitle">${esc(ui.certificates.subtitle)}</p>
        </header>

        <p class="section-label">${esc(ui.certificates.certHeading)}</p>
        <div class="cert-grid stagger">
          ${ui.certificates.items
            .map(
              (c) => `
            <article class="card cert-card">
              <div>
                <div class="cert-issuer">${esc(c.issuer)}</div>
                <h3 class="cert-title">${esc(c.name)}</h3>
              </div>
              <div>
                <span class="tag" style="display:inline-block;margin-bottom:10px;">${esc(c.tag)}</span>
                <div class="cert-dates">${esc(c.date)} · ${esc(c.validity)}</div>
              </div>
            </article>
          `
            )
            .join("")}
        </div>

        <p class="section-label">${esc(ui.certificates.eduHeading)}</p>
        <div class="timeline stagger">
          ${ui.certificates.education
            .map(
              (ed) => `
            <div class="card">
              <div class="timeline-head">
                <span class="timeline-role">${esc(ed.degree)}</span>
                <span class="timeline-period">${esc(ed.period)}</span>
              </div>
              <div class="timeline-org">${esc(ed.school)} · ${esc(ed.location)}</div>
              <p class="timeline-desc">${esc(ed.desc)}</p>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  // PAGE 5: CONTACT
  function renderContact(ui) {
    return `
      <div class="page-enter">
        <header class="page-header">
          <h1 class="page-title">${esc(ui.contact.title)}</h1>
          <p class="page-subtitle">${esc(ui.contact.subtitle)}</p>
        </header>

        <div class="contact-grid stagger">
          <div class="card contact-card">
            <h3>${esc(ui.contact.emailLabel)}</h3>
            <p class="mono" style="color:var(--accent);">${esc(DATA.profile.email)}</p>
            <div class="btn-row">
              <a href="mailto:${DATA.profile.email}" class="btn btn-primary btn-sm">${esc(ui.contact.sendEmail)}</a>
              <button type="button" class="btn btn-secondary btn-sm" id="copyEmailBtn">${esc(ui.contact.copyEmail)}</button>
            </div>
          </div>

          <div class="card contact-card">
            <h3>${esc(ui.contact.githubLabel)}</h3>
            <p>${esc(ui.contact.githubDesc)}</p>
            <a href="${DATA.profile.githubUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm mono">github.com/ZTcyber00 ↗</a>
          </div>

          <div class="card contact-card">
            <h3>${esc(ui.contact.linkedinLabel)}</h3>
            <p>${esc(ui.contact.linkedinDesc)}</p>
            <a href="${DATA.profile.linkedinUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm mono">in/zerotracee ↗</a>
          </div>
        </div>
      </div>
    `;
  }

  function bindInteractiveTerminal() {
    const termBox = document.getElementById("homeTerminal");
    const termForm = document.getElementById("termForm");
    const termInput = document.getElementById("termInput");
    const termHistory = document.getElementById("termHistory");
    if (!termBox || !termForm || !termInput || !termHistory) return;

    const cmdLog = [];
    let logIdx = -1;

    termBox.addEventListener("click", () => termInput.focus());

    function appendEntry(cmd, out) {
      const wrap = document.createElement("div");
      const c = document.createElement("div");
      c.className = "term-cmd";
      c.textContent = "$ " + cmd;
      wrap.appendChild(c);

      if (out) {
        const o = document.createElement("div");
        o.className = "term-out";
        o.style.whiteSpace = "pre-line";
        o.textContent = out;
        wrap.appendChild(o);
      }

      termHistory.appendChild(wrap);
      termHistory.scrollTop = termHistory.scrollHeight;
    }

    function goHash(h) {
      if (window.location.hash !== h) history.pushState(null, "", h);
      renderCurrentPage();
    }

    termInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && cmdLog.length > 0) {
        e.preventDefault();
        logIdx = logIdx === -1 ? cmdLog.length - 1 : Math.max(0, logIdx - 1);
        termInput.value = cmdLog[logIdx];
      } else if (e.key === "ArrowDown" && cmdLog.length > 0) {
        e.preventDefault();
        if (logIdx === -1) return;
        logIdx++;
        if (logIdx >= cmdLog.length) {
          logIdx = -1;
          termInput.value = "";
        } else {
          termInput.value = cmdLog[logIdx];
        }
      }
    });

    termForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const raw = termInput.value.trim();
      termInput.value = "";
      if (!raw) return;

      cmdLog.push(raw);
      logIdx = -1;

      const lower = raw.toLowerCase();
      const tr = currentLang === "tr";

      if (lower === "clear" || lower === "cls") {
        termHistory.innerHTML = "";
        return;
      }

      if (lower === "help") {
        appendEntry(
          raw,
          tr
            ? "Komutlar: help, whoami, ls, cat focus.txt, open <proje>, projects, certs, about, contact, lang, clear"
            : "Commands: help, whoami, ls, cat focus.txt, open <project>, projects, certs, about, contact, lang, clear"
        );
        return;
      }

      if (lower === "whoami") {
        appendEntry(raw, "Taha Yasin Aksin (ZeroTrace / @ZTcyber00) — Fırat Üni. Dijital Adli Bilişim Müh.");
        return;
      }

      if (lower === "ls" || lower === "ls ~/projects/" || lower === "ls projects") {
        appendEntry(raw, getVisibleProjects().map((p) => p.id + "/").join("   "));
        return;
      }

      if (lower === "cat focus.txt") {
        appendEntry(raw, "Network Security · Digital Forensics · Linux · Python · FastAPI · Three.js");
        return;
      }

      if (lower === "projects" || lower === "projeler") {
        goHash("#projects");
        return;
      }

      if (lower === "certs" || lower === "sertifikalar") {
        goHash("#certificates");
        return;
      }

      if (lower === "about" || lower === "hakkinda" || lower === "contact" || lower === "iletisim") {
        goHash("#about");
        return;
      }

      if (lower === "lang") {
        currentLang = currentLang === "tr" ? "en" : "tr";
        localStorage.setItem("zt_lang", currentLang);
        renderCurrentPage();
        return;
      }

      if (lower.startsWith("open ")) {
        const target = lower.slice(5).trim();
        const found = getVisibleProjects().find(
          (p) => p.id.toLowerCase() === target || p.name.toLowerCase().includes(target)
        );
        if (found) {
          goHash("#project/" + encodeURIComponent(found.id));
          return;
        }
        appendEntry(
          raw,
          tr
            ? `Proje bulunamadı: '${target}'. Mevcutlar: wifiway, tasyc, park-macera-studio, multinetattack`
            : `Project not found: '${target}'. Available: wifiway, tasyc, park-macera-studio, multinetattack`
        );
        return;
      }

      appendEntry(
        raw,
        tr
          ? `Komut tanınmadı: '${raw}'. Kullanılabilir komutlar için 'help' yaz.`
          : `Command not found: '${raw}'. Type 'help' for available commands.`
      );
    });
  }

  function renderCurrentPage() {
    currentRoute = parseHash();
    const ui = DATA.ui[currentLang];
    updateSidebarLabels();

    if (currentRoute.page === "home") {
      viewport.innerHTML = renderHome(ui);
      bindInteractiveTerminal();
    } else if (currentRoute.page === "projects") {
      viewport.innerHTML = renderProjects(ui);
      viewport.querySelectorAll(".filter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilter = btn.getAttribute("data-filter");
          renderCurrentPage();
        });
      });
    } else if (currentRoute.page === "project") {
      viewport.innerHTML = renderProjectDetail(currentRoute.param, ui);
      bindProjectDetailEvents(currentRoute.param, ui);
    } else if (currentRoute.page === "about") {
      viewport.innerHTML = renderAbout(ui);
      const copyEmailBtn = document.getElementById("copyEmailBtn");
      if (copyEmailBtn) {
        copyEmailBtn.addEventListener("click", () => {
          navigator.clipboard?.writeText(DATA.profile.email);
          showToast(ui.contact.copiedEmail);
        });
      }
    } else if (currentRoute.page === "certificates") {
      viewport.innerHTML = renderCertificates(ui);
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
