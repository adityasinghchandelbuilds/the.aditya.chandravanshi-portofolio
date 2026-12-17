(() => {
  const FRAME_COUNT = 96;
  const FRAME_DIR = "frames";
  const FRAME_PREFIX = "frame_";
  const FRAME_EXT = ".png";
  const CONCURRENT_LOADS = 6;
  const DAMPING = 14;

  const canvas = document.getElementById("frame-canvas");
  const ctx = canvas ? canvas.getContext("2d", { alpha: false }) : null;
  const bgVignette = document.getElementById("bg-vignette");

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const frames = new Array(FRAME_COUNT).fill(null);
  const loaded = new Array(FRAME_COUNT).fill(false);

  let targetProgress = 0;
  let currentFrameFloat = 0;
  let lastRenderedIndex = -1;
  let rafId = null;
  let lastTimestamp = 0;
  let viewportWidth = 0;
  let viewportHeight = 0;

  function getFramePath(index) {
    const num = String(index + 1).padStart(4, "0");
    return `${FRAME_DIR}/${FRAME_PREFIX}${num}${FRAME_EXT}`;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportWidth = canvas.clientWidth || window.innerWidth;
    viewportHeight = canvas.clientHeight || window.innerHeight;

    canvas.width = Math.max(1, Math.floor(viewportWidth * dpr));
    canvas.height = Math.max(1, Math.floor(viewportHeight * dpr));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    lastRenderedIndex = -1;
    renderFrame(Math.round(currentFrameFloat), true);
  }

  function findClosestLoadedFrame(desiredIndex) {
    if (loaded[desiredIndex]) return desiredIndex;
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = desiredIndex - offset;
      if (prev >= 0 && loaded[prev]) return prev;
      const next = desiredIndex + offset;
      if (next < FRAME_COUNT && loaded[next]) return next;
    }
    return -1;
  }

  function drawCoverImage(img) {
    const imgWidth = img.naturalWidth || img.width;
    const imgHeight = img.naturalHeight || img.height;
    if (!imgWidth || !imgHeight) return;

    const canvasAspect = viewportWidth / viewportHeight;
    const imgAspect = imgWidth / imgHeight;

    let drawWidth;
    let drawHeight;
    let offsetX;
    let offsetY;

    if (canvasAspect > imgAspect) {
      drawWidth = viewportWidth;
      drawHeight = viewportWidth / imgAspect;
      offsetX = 0;
      offsetY = (viewportHeight - drawHeight) * 0.35;
    } else {
      drawHeight = viewportHeight;
      drawWidth = viewportHeight * imgAspect;
      offsetX = (viewportWidth - drawWidth) * 0.5;
      offsetY = 0;
    }

    ctx.fillStyle = "#02040a";
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
  }

  function renderFrame(desiredIndex, force = false) {
    if (!ctx) return;
    const clampedIndex = Math.max(0, Math.min(FRAME_COUNT - 1, desiredIndex));
    const renderIndex = findClosestLoadedFrame(clampedIndex);
    if (renderIndex === -1) return;
    if (!force && renderIndex === lastRenderedIndex) return;

    const img = frames[renderIndex];
    if (!img) return;
    drawCoverImage(img);
    lastRenderedIndex = renderIndex;
  }

  function updateTargetFromScroll() {
    const scrollTop =
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    targetProgress = Math.max(0, Math.min(1, scrollTop / maxScroll));
    window.__portfolioScrollProgress = targetProgress;

    if (bgVignette) {
      const extraDim = Math.min(0.32, targetProgress * 0.36);
      bgVignette.style.backgroundColor = `rgba(2, 5, 14, ${extraDim.toFixed(3)})`;
    }
  }

  function tick(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    const targetFrame = targetProgress * (FRAME_COUNT - 1);

    if (prefersReducedMotion) {
      currentFrameFloat = targetFrame;
    } else {
      const factor = 1 - Math.exp(-DAMPING * dt);
      currentFrameFloat += (targetFrame - currentFrameFloat) * factor;
    }

    const diff = Math.abs(targetFrame - currentFrameFloat);
    if (diff < 0.002) {
      currentFrameFloat = targetFrame;
    }

    renderFrame(Math.round(currentFrameFloat));

    if (diff >= 0.002) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTimestamp = 0;
    }
  }

  function scheduleRender() {
    if (rafId === null) {
      lastTimestamp = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function onScroll() {
    updateTargetFromScroll();
    scheduleRender();
  }

  function buildLoadOrder() {
    const order = [];
    const seen = new Set();
    const add = (idx) => {
      if (idx >= 0 && idx < FRAME_COUNT && !seen.has(idx)) {
        seen.add(idx);
        order.push(idx);
      }
    };
    add(0);
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < FRAME_COUNT; i += step) add(i);
    }
    for (let i = 0; i < FRAME_COUNT; i++) add(i);
    return order;
  }

  function loadSingleFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      const markReady = () => {
        frames[index] = img;
        loaded[index] = true;
        if (
          index === 0 ||
          Math.abs(index - Math.round(currentFrameFloat)) <= 1
        ) {
          renderFrame(Math.round(currentFrameFloat), true);
        }
        resolve();
      };
      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(markReady).catch(markReady);
        } else {
          markReady();
        }
      };
      img.onerror = () => resolve();
      img.src = getFramePath(index);
    });
  }

  async function preloadFrames() {
    const queue = buildLoadOrder();
    const first = queue.shift();
    if (first !== undefined) await loadSingleFrame(first);

    const workers = Array.from({ length: CONCURRENT_LOADS }, async () => {
      while (queue.length > 0) {
        const nextIndex = queue.shift();
        if (nextIndex !== undefined) await loadSingleFrame(nextIndex);
      }
    });
    await Promise.all(workers);
  }

  // Mobile Nav & Active Section Highlighting
  function initNavigation() {
    const toggle = document.getElementById("nav-toggle");
    const navLinks = document.getElementById("nav-links");
    const links = Array.from(document.querySelectorAll(".nav-link"));

    if (toggle && navLinks) {
      toggle.addEventListener("click", () => {
        const open = navLinks.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
      });

      links.forEach((link) => {
        link.addEventListener("click", () => {
          navLinks.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        });
      });
    }

    const sections = links
      .map((link) => {
        const id = link.getAttribute("href");
        return id && id.startsWith("#") ? document.querySelector(id) : null;
      })
      .filter(Boolean);

    if ("IntersectionObserver" in window && sections.length) {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const targetHref = `#${entry.target.id}`;
              links.forEach((l) => {
                l.classList.toggle(
                  "is-active",
                  l.getAttribute("href") === targetHref
                );
              });
            }
          });
        },
        { rootMargin: "-35% 0px -55% 0px" }
      );
      sections.forEach((sec) => navObserver.observe(sec));
    }
  }

  // Interactive Skill Filtering
  function initSkillFilters() {
    const buttons = document.querySelectorAll(".filter-btn");
    const cards = document.querySelectorAll(".skill-card");

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const filter = btn.dataset.filter;
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });

        cards.forEach((card) => {
          const match =
            filter === "all" || card.dataset.category === filter;
          card.classList.toggle("is-hidden", !match);
        });
      });
    });
  }

  // 3D Card Pointer Tilt
  function initTiltCards() {
    if (prefersReducedMotion) return;
    const tiltCards = document.querySelectorAll(".tilt-card");

    tiltCards.forEach((card) => {
      const maxTilt = card.classList.contains("project-card-3d") ? 9 : 6;

      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const rotY = (px - 0.5) * maxTilt * 2;
        const rotX = (0.5 - py) * maxTilt * 2;

        card.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px)`;
        card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      });

      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  // Scroll Reveal Observer
  function initReveals() {
    const revealEls = document.querySelectorAll(".reveal");
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    revealEls.forEach((el) => observer.observe(el));
  }

  // Accurate Project Details Modal
  function initProjectModal() {
    const PROJECTS = {
      "python-data": {
        category: "Python & Data Structures",
        title: "Core Python & Data Processing Model",
        desc: "A Python-based workflow focused on structured dataset processing and exploratory analysis using foundational data structures.",
        highlights: [
          "Uses core Python data structures (lists, dictionaries, sets, tuples) for clean data organization",
          "Handles structured input parsing, filtering, and summary aggregation",
          "Built with modular, readable functions for repeatable analysis workflows",
        ],
      },
      "web-basics": {
        category: "Frontend Engineering",
        title: "Web Development Basics",
        desc: "Responsive web interfaces constructed with semantic HTML5 and modern CSS3 layout patterns.",
        highlights: [
          "Semantic HTML5 structure designed for clarity and accessibility",
          "CSS3 Flexbox and Grid layouts engineered for mobile, tablet, and desktop screens",
          "Clean visual hierarchy and responsive typography",
        ],
      },
      "ai-ml": {
        category: "AI & ML Workflows",
        title: "AI & Machine Learning Exploration",
        desc: "Hands-on exploration of core machine learning concepts paired with practical Python data analysis workflows.",
        highlights: [
          "Focuses on foundational ML concepts, data preparation, and analytical workflows",
          "Connects Python programming with structured data analytics practices",
          "Built as a practical learning foundation for applied AI engineering",
        ],
      },
    };

    const modal = document.getElementById("project-modal");
    const backdrop = document.getElementById("modal-backdrop");
    const closeBtn = document.getElementById("modal-close");
    const categoryEl = document.getElementById("modal-category");
    const titleEl = document.getElementById("modal-title");
    const descEl = document.getElementById("modal-desc");
    const highlightsEl = document.getElementById("modal-highlights");

    function openProject(key) {
      const data = PROJECTS[key] || PROJECTS["python-data"];
      categoryEl.textContent = data.category;
      titleEl.textContent = data.title;
      descEl.textContent = data.desc;
      highlightsEl.innerHTML = "";
      data.highlights.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        highlightsEl.appendChild(li);
      });
      modal.hidden = false;
    }

    function closeModal() {
      modal.hidden = true;
    }

    document.querySelectorAll(".project-card-3d").forEach((card) => {
      card.addEventListener("click", () => openProject(card.dataset.project));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openProject(card.dataset.project);
        }
      });
    });

    closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", closeModal);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closeModal();
    });
  }

  // Copy Email Helper
  function initCopyEmail() {
    const btn = document.getElementById("copy-email-btn");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      const email = "adityasingh98767@gmail.com";
      try {
        await navigator.clipboard.writeText(email);
        btn.textContent = "Copied: " + email;
        setTimeout(() => {
          btn.textContent = "Copy Email Address";
        }, 2200);
      } catch {
        window.location.href = `mailto:${email}`;
      }
    });
  }

  resizeCanvas();
  updateTargetFromScroll();
  currentFrameFloat = targetProgress * (FRAME_COUNT - 1);
  preloadFrames();

  initNavigation();
  initSkillFilters();
  initTiltCards();
  initReveals();
  initProjectModal();
  initCopyEmail();

  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => {
    resizeCanvas();
    updateTargetFromScroll();
    scheduleRender();
  });
})();
