(function () {
  const DATA = window.SITE_DATA;
  let currentLang = localStorage.getItem("zt_lang") || "tr";
  let currentTheme = localStorage.getItem("zt_theme") || "light";

  const langBtn = document.getElementById("langToggle");
  const themeBtn = document.getElementById("themeToggle");
  const root = document.getElementById("projectDetailRoot");

  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("id");

  function getNested(obj, path) {
    return path.split(".").reduce((acc, key) => (acc ? acc[key] : ""), obj);
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (themeBtn) themeBtn.textContent = theme === "dark" ? "☀" : "☾";
    localStorage.setItem("zt_theme", theme);
  }

  function renderDetail() {
    const ui = DATA.ui[currentLang];
    document.documentElement.lang = currentLang;
    if (langBtn) langBtn.textContent = currentLang === "tr" ? "EN" : "TR";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = getNested(ui, el.getAttribute("data-i18n"));
      if (val) el.textContent = val;
    });

    const idx = DATA.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) {
      document.title = `${ui.detail.notFoundTitle} — ZeroTrace`;
      root.innerHTML = `
        <h1>${ui.detail.notFoundTitle}</h1>
        <p class="body-text">${ui.detail.notFoundText}</p>
        <a href="index.html#projects" class="btn btn-primary">${ui.nav.backHome}</a>
      `;
      return;
    }

    const p = DATA.projects[idx];
    const prev = idx > 0 ? DATA.projects[idx - 1] : null;
    const next = idx < DATA.projects.length - 1 ? DATA.projects[idx + 1] : null;

    document.title = `${p.name} — ZeroTrace`;

    const screenshotsHtml =
      p.screenshots && p.screenshots.length > 0
        ? `
        <section class="detail-section">
          <h2>${ui.detail.screenshotsTitle}</h2>
          <p class="body-text">${ui.detail.screenshotsHint}</p>
          <div class="screenshots-grid">
            ${p.screenshots
              .map((s) =>
                s.src
                  ? `<figure class="screenshot-card">
                       <img src="${s.src}" alt="${escapeHtml(s.caption[currentLang])}" loading="lazy" />
                       <figcaption class="screenshot-caption">${escapeHtml(s.caption[currentLang])}</figcaption>
                     </figure>`
                  : `<figure class="screenshot-card">
                       <div class="screenshot-placeholder">${escapeHtml(s.placeholderCode || "")}</div>
                       <figcaption class="screenshot-caption">${escapeHtml(s.caption[currentLang])}</figcaption>
                     </figure>`
              )
              .join("")}
          </div>
        </section>
      `
        : "";

    const disclaimerHtml = p.disclaimer
      ? `
        <section class="detail-section">
          <div class="disclaimer-box">
            <strong>${ui.detail.disclaimerTitle}</strong>
            ${escapeHtml(p.disclaimer[currentLang])}
          </div>
        </section>
      `
      : "";

    root.innerHTML = `
      <header class="detail-header">
        <div class="detail-badges">
          <span class="tag">${p.language}</span>
          <span class="tag">${p.license}</span>
          <span class="tag">${p.updated}</span>
        </div>
        <h1 class="detail-title">${p.name}</h1>
        <p class="detail-summary">${p.summary[currentLang]}</p>
        <div class="hero-actions">
          <a href="${p.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">${ui.detail.repoBtn}</a>
          <a href="index.html#projects" class="btn btn-secondary">${ui.nav.backHome}</a>
        </div>
      </header>

      <section class="detail-section">
        <h2>${ui.detail.purposeTitle}</h2>
        <p class="body-text">${p.purpose[currentLang]}</p>
      </section>

      <section class="detail-section">
        <h2>${ui.detail.featuresTitle}</h2>
        <ul class="feature-list">
          ${p.features[currentLang].map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
        </ul>
      </section>

      <section class="detail-section">
        <h2>${ui.detail.techTitle}</h2>
        <div class="tag-row">
          ${p.tech.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
        </div>
      </section>

      ${screenshotsHtml}

      <section class="detail-section">
        <h2>${ui.detail.setupTitle}</h2>
        <p class="body-text"><strong>${ui.detail.requirementsTitle}:</strong> ${escapeHtml(p.requirements[currentLang])}</p>
        ${p.steps
          .map(
            (st, i) => `
            <div class="step-card">
              <div class="step-title">${escapeHtml(st.title[currentLang])}</div>
              <div class="code-block">
                <button class="copy-btn" type="button" data-copy-idx="${i}">${ui.detail.copyBtn}</button>
                <pre><code>${escapeHtml(st.cmd)}</code></pre>
              </div>
            </div>
          `
          )
          .join("")}
      </section>

      ${disclaimerHtml}

      <nav class="detail-nav" aria-label="Project pagination">
        <div>
          ${prev ? `<a href="project.html?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary">${ui.detail.prevProject} (${prev.name})</a>` : ""}
        </div>
        <div>
          ${next ? `<a href="project.html?id=${encodeURIComponent(next.id)}" class="btn btn-secondary">${next.name} ${ui.detail.nextProject}</a>` : ""}
        </div>
      </nav>
    `;

    root.querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-copy-idx"));
        const text = p.steps[i].cmd;
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text).then(() => {
            btn.textContent = ui.detail.copiedBtn;
            setTimeout(() => {
              btn.textContent = ui.detail.copyBtn;
            }, 1500);
          });
        }
      });
    });
  }

  if (langBtn) {
    langBtn.addEventListener("click", () => {
      currentLang = currentLang === "tr" ? "en" : "tr";
      localStorage.setItem("zt_lang", currentLang);
      renderDetail();
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      currentTheme = currentTheme === "light" ? "dark" : "light";
      applyTheme(currentTheme);
    });
  }

  applyTheme(currentTheme);
  renderDetail();
})();
