// SANTRA — Clean Vanilla JS Animations (Mascot, Logo Spin, Scroll-to-Top, Counters, Fade-in)
(function () {
  document.addEventListener("DOMContentLoaded", function () {
    // 1. Logo spin on click
    const mainLogo = document.getElementById("mainLogo");
    if (mainLogo) {
      mainLogo.addEventListener("click", function () {
        mainLogo.classList.remove("rotate-active");
        setTimeout(() => mainLogo.classList.add("rotate-active"), 10);
      });
    }

    // 2. Scroll-to-top button
    const scrollBtn = document.getElementById("scrollTopBtn");
    if (scrollBtn) {
      window.addEventListener("scroll", function () {
        scrollBtn.style.display = window.scrollY > 280 ? "flex" : "none";
      });
      scrollBtn.addEventListener("click", function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    // 3. Animated stat counters
    let statsAnimated = false;
    function runCounter(el) {
      const target = parseInt(el.getAttribute("data-target") || el.textContent, 10);
      if (isNaN(target) || target === 0) {
        el.textContent = "0";
        return;
      }
      const duration = 1200;
      let startTime = null;
      function frame(ts) {
        if (!startTime) startTime = ts;
        const p = Math.min(1, (ts - startTime) / duration);
        const ease = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.floor(ease * target).toLocaleString("tr-TR");
        if (p < 1) requestAnimationFrame(frame);
        else el.textContent = target.toLocaleString("tr-TR");
      }
      requestAnimationFrame(frame);
    }

    function checkStats() {
      const sec = document.querySelector(".stats-section");
      if (!sec || statsAnimated) return;
      if (sec.getBoundingClientRect().top < window.innerHeight) {
        statsAnimated = true;
        document.querySelectorAll(".stat-number").forEach(runCounter);
      }
    }
    window.addEventListener("scroll", checkStats);
    setTimeout(checkStats, 200);

    // 4. Interactive Mascot (eye tracking + angry click)
    const mascot = document.getElementById("mascot-container");
    if (mascot) {
      let mascotTimer;
      if (window.innerWidth > 768) {
        document.addEventListener("mousemove", function (e) {
          if (mascot.classList.contains("angry")) return;
          const rect = mascot.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const dist = Math.min(4, Math.sqrt(dx * dx + dy * dy) / 25);
          const angle = Math.atan2(dy, dx);
          mascot.querySelectorAll(".mascot-pupil").forEach((eye) => {
            eye.style.transform = `translate(-50%, -50%) translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px)`;
          });
        });
      }
      mascot.addEventListener("click", function (e) {
        e.stopPropagation();
        clearTimeout(mascotTimer);
        mascot.classList.remove("sad", "angry");
        mascot.classList.add("angry");
        mascotTimer = setTimeout(() => mascot.classList.remove("sad", "angry"), 550);
      });
    }

    // 5. Scroll fade-in for cards
    function checkFade() {
      document.querySelectorAll(".flip-card-container, .step-card, .testimonial-card").forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) {
          el.classList.add("animate-fade-in");
        }
      });
    }
    window.addEventListener("scroll", checkFade);
    checkFade();
  });
})();
