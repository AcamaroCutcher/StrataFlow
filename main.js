/* =========================================================
   StrataFlow — interactions
   ========================================================= */
(() => {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);

  /* ---------- theme ---------- */
  const root = document.documentElement;
  const isDark = () => root.getAttribute("data-theme") === "dark";
  const toggle = $("theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  function syncThemeUI() {
    if (toggle) toggle.setAttribute("aria-label", isDark() ? "Switch to light theme" : "Switch to dark theme");
    if (metaTheme) metaTheme.setAttribute("content", isDark() ? "#0c0e0d" : "#f5f2ea");
  }
  if (toggle) toggle.addEventListener("click", () => {
    const t = isDark() ? "light" : "dark";
    root.setAttribute("data-theme", t);
    try { localStorage.setItem("sf-theme", t); } catch (e) { /* storage unavailable */ }
    syncThemeUI();
    window.dispatchEvent(new Event("themechange"));
  });
  syncThemeUI();

  /* ---------- year ---------- */
  if ($("year")) $("year").textContent = new Date().getFullYear();

  /* ---------- nav state ---------- */
  const nav = $("nav");
  const onScrollNav = () => nav.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScrollNav, { passive: true });
  onScrollNav();

  /* ---------- reveal on scroll ---------- */
  const revealTargets = document.querySelectorAll(".reveal, .pipeline");
  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
    revealTargets.forEach((el) => io.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add("in"));
  }

  /* ---------- cursor glow on cards ---------- */
  document.querySelectorAll(".impact").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });

  /* ---------- scroll-driven: strata stack + journey line ---------- */
  const strata = $("layers");
  const stack = $("stack");
  const legendItems = [...document.querySelectorAll("#strata-legend li")];
  const journey = $("journey");
  let ticking = false;

  function onScrollFX() {
    ticking = false;
    const vh = window.innerHeight;
    if (strata && stack) {
      const r = strata.getBoundingClientRect();
      const p = reduceMotion ? 1 : Math.min(1, Math.max(0, -r.top / (r.height - vh)));
      stack.style.setProperty("--p", p.toFixed(4));
      const active = Math.min(4, Math.floor(p * 5));
      legendItems.forEach((li) => {
        const i = +li.dataset.i;
        li.classList.toggle("on", i <= active);
        li.classList.toggle("current", i === active);
      });
    }
    if (journey) {
      const r = journey.getBoundingClientRect();
      const jp = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.3)));
      journey.style.setProperty("--jp", reduceMotion ? 1 : jp.toFixed(3));
    }
  }
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScrollFX); }
  }, { passive: true });
  window.addEventListener("resize", onScrollFX);
  onScrollFX();

  const D = window.FP_DATA;
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  /* =========================================================
     Hazard map compare slider
     ========================================================= */
  const hzFrame = $("hz-frame");
  if (hzFrame) {
    const range = $("hz-range");
    const inner = hzFrame.querySelector(".hz-inner");
    const setCut = () => {
      // slider value is % of the visible frame; convert to % of the (larger) inner map
      const fr = hzFrame.getBoundingClientRect(), ir = inner.getBoundingClientRect();
      const xFrame = (range.value / 100) * fr.width;
      const xInner = ((fr.left + xFrame - ir.left) / ir.width) * 100;
      hzFrame.style.setProperty("--cut-frame", `${range.value}%`);
      hzFrame.style.setProperty("--cut", `${xInner}%`);
    };
    range.addEventListener("input", setCut);
    window.addEventListener("resize", setCut);
    setCut();
    // gentle hint animation the first time the map is seen
    if (!reduceMotion && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        let t0 = null;
        const anim = (t) => {
          if (t0 === null) t0 = t;
          const k = Math.min(1, (t - t0) / 2200);
          range.value = 55 + Math.sin(k * Math.PI * 2) * 18 * (1 - k);
          setCut();
          if (k < 1) requestAnimationFrame(anim);
        };
        requestAnimationFrame(anim);
      }, { threshold: 0.5 });
      io.observe(hzFrame);
    }
    if (D) {
      const box = $("hz-labels");
      D.labels.forEach((l) => {
        const s = document.createElement("span");
        s.textContent = l.t; s.className = l.k;
        s.style.left = `${l.x * 100}%`; s.style.top = `${l.y * 100}%`;
        box.appendChild(s);
      });
      ["hz-fires", "hz-stat-fires"].forEach((id) => { if ($(id)) $(id).textContent = fmt(D.fires); });
      if ($("hz-stat-cell")) $("hz-stat-cell").textContent = `${Math.round(D.cell)} m`;
    }
  }

  /* =========================================================
     Contact form → composes an email (no backend required)
     ========================================================= */
  const form = $("contact-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      let ok = true;
      ["name", "email", "message"].forEach((k) => {
        const el = form.elements[k];
        const bad = !el.value.trim() || (k === "email" && !/^\S+@\S+\.\S+$/.test(el.value));
        el.classList.toggle("invalid", bad);
        if (bad) ok = false;
      });
      const status = $("form-status");
      if (!ok) { status.textContent = "Please fill in your name, a valid email, and a message."; status.style.color = "#e5484d"; return; }
      const subject = `StrataFlow inquiry: ${f.get("role")}${f.get("org") ? ` (${f.get("org")})` : ""}`;
      const body = `${f.get("message")}\n\n— ${f.get("name")}\n${f.get("email")}${f.get("org") ? `\n${f.get("org")}` : ""}\nRole: ${f.get("role")}`;
      window.location.href = `mailto:hello@ai-strataflow.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      status.style.color = "var(--sage)";
      status.textContent = "Opening your email app… If nothing happens, write to hello@ai-strataflow.com.";
    });
  }

  /* =========================================================
     Hero: wildfire spread on real Forest Park terrain
     ---------------------------------------------------------
     Grid: ~49 m cells. Elevation from AWS Terrain Tiles,
     land cover from OpenStreetMap. Simplified stochastic
     spread with wind + slope factors (illustrative only).
     ========================================================= */
  const canvas = $("fire");
  if (canvas && D) initFire(canvas, D);

  function initFire(canvas, D) {
    const ctx = canvas.getContext("2d");
    const GW = D.w, GH = D.h, N = GW * GH;
    const dec = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const eRaw = new Uint16Array(dec(D.elev).buffer);
    const elev = new Float32Array(N); for (let i = 0; i < N; i++) elev[i] = eRaw[i] / 10;
    const fuel = dec(D.fuel);
    const parkBits = dec(D.park);
    const inPark = (i) => (parkBits[i >> 3] >> (7 - (i & 7))) & 1;
    const SPREAD = D.spread, DUR = D.dur;
    const FUEL_NAME = ["Water", "Douglas-fir forest", "Grass / farmland", "Shrubland", "Residential", "Urban / industrial", "Wetland", "Mixed / developed"];
    const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    const BASE = 0.1;
    const IMG_W = GW * 5, IMG_H = GH * 5;           // basemap px
    const M_PER_IMG_PX = D.cell / 5;

    // static per-direction spread factor (target fuel × slope × diagonal)
    const stat = new Float32Array(8 * N);
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = DIRS[d], diag = dx && dy;
      const dist = D.cell * (diag ? Math.SQRT2 : 1);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const i = y * GW + x, sx = x - dx, sy = y - dy;
        if (sx < 0 || sy < 0 || sx >= GW || sy >= GH) continue;
        const tan = (elev[i] - elev[sy * GW + sx]) / dist;
        const slopeF = Math.min(4, Math.max(0.3, Math.exp(3.5 * tan)));
        stat[d * N + i] = SPREAD[fuel[i]] * slopeF * (diag ? 0.75 : 1);
      }
    }

    const state = new Uint8Array(N);    // 0 unburned 1 burning 2 burnt 3 nonburnable
    const timer = new Int16Array(N);
    const heat = new Float32Array(N);
    let burning = [], burnedCells = 0, steps = 0;
    const wf = new Float32Array(8);
    let windFrom = 85, U = 1.4;         // compass degrees wind comes FROM, relative speed

    function reset() {
      for (let i = 0; i < N; i++) { state[i] = (fuel[i] === 0 || fuel[i] === 5) ? 3 : 0; timer[i] = 0; heat[i] = 0; }
      burning = []; burnedCells = 0; steps = 0; smoke.length = 0;
      windFrom = 70 + Math.random() * 35; U = 1.2 + Math.random() * 0.4;
    }
    function ignite(i) {
      if (state[i] !== 0) return false;
      state[i] = 1; timer[i] = DUR[fuel[i]] + 2; heat[i] = 1; burning.push(i); return true;
    }
    let ignVisible = D.ign;
    function pickVisibleIgnitions() {
      const mw = IMG_W * scale, mh = IMG_H * scale, mobile = W < 700;
      const v = D.ign.filter((i) => {
        const sx = ox + ((i % GW) + 0.5) / GW * mw, sy = oy + (((i / GW) | 0) + 0.5) / GH * mh;
        return sx > W * (mobile ? 0.15 : 0.55) && sx < W * 0.92 && sy > H * (mobile ? 0.5 : 0.3) && sy < H * 0.8;
      });
      ignVisible = v.length ? v : D.ign;
    }
    function igniteScenario() {
      for (let k = 0; k < 20; k++) {
        const i = ignVisible[Math.floor(Math.random() * ignVisible.length)];
        if (state[i] === 0) { ignite(i); ignite(i + 1); ignite(i - GW); return; }
      }
    }
    function updateWind() {
      const toward = ((windFrom + 180) % 360) * Math.PI / 180 - Math.PI / 2;
      const wx = Math.cos(toward), wy = Math.sin(toward);
      for (let d = 0; d < 8; d++) {
        const [dx, dy] = DIRS[d];
        wf[d] = BASE * Math.exp(1.1 * U * (dx * wx + dy * wy) / Math.hypot(dx, dy));
      }
      return [wx, wy];
    }

    function step() {
      const [wx, wy] = updateWind();
      const next = [];
      for (let k = 0; k < burning.length; k++) {
        const i = burning[k];
        const x = i % GW, y = (i / GW) | 0;
        for (let d = 0; d < 8; d++) {
          const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
          if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
          const j = ny * GW + nx;
          if (state[j] !== 0) continue;
          if (Math.random() < stat[d * N + j] * wf[d]) {
            state[j] = 1; timer[j] = DUR[fuel[j]] + 2; heat[j] = 1; next.push(j);
          }
        }
        // ember spotting downwind from burning forest under strong wind
        if (fuel[i] === 1 && U > 1 && Math.random() < 0.0025 * U) {
          const dist = 5 + Math.random() * 12;
          const sx = Math.round(x + wx * dist + (Math.random() - 0.5) * 4);
          const sy = Math.round(y + wy * dist + (Math.random() - 0.5) * 4);
          if (sx >= 0 && sy >= 0 && sx < GW && sy < GH) {
            const j = sy * GW + sx;
            if (state[j] === 0 && Math.random() < SPREAD[fuel[j]]) { state[j] = 1; timer[j] = DUR[fuel[j]] + 2; heat[j] = 1; next.push(j); }
          }
        }
        if (--timer[i] <= 0) { state[i] = 2; burnedCells++; }
        else next.push(i);
      }
      burning = next;
      steps++;
    }

    /* ---- view transform: fit map so the park sits right-of-center ---- */
    let W, H, dpr, scale, ox, oy;
    const FOCUS = { x: 0.70, y: 0.47 };          // park centroid in map fractions
    function layout() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const mobile = W < 700;
      scale = Math.max(W / IMG_W, H / IMG_H) * (mobile ? 1.35 : 1.06);
      const mw = IMG_W * scale, mh = IMG_H * scale;
      const tx = mobile ? W * 0.5 : W * 0.66, ty = mobile ? H * 0.62 : H * 0.5;
      ox = Math.min(0, Math.max(W - mw, tx - FOCUS.x * mw));
      oy = Math.min(0, Math.max(H - mh, ty - FOCUS.y * mh));
      const kmPx = (1000 / M_PER_IMG_PX) * scale;
      pickVisibleIgnitions();
      const scaleEl = $("hud-scale");
      if (scaleEl) scaleEl.style.width = `${kmPx}px`;
    }

    /* ---- offscreen layers ---- */
    const terrainImgs = {};
    const terrainFor = (dark) => {
      const key = dark ? "dark" : "light";
      if (!terrainImgs[key]) {
        const im = new Image();
        im.onload = () => { if (!running) render(); };
        im.src = dark ? "assets/terrain.webp" : "assets/terrain-light.webp";
        terrainImgs[key] = im;
      }
      return terrainImgs[key];
    };
    window.addEventListener("themechange", () => { if (!running) render(); });
    const fireCv = document.createElement("canvas"); fireCv.width = GW; fireCv.height = GH;
    const fctx = fireCv.getContext("2d");
    const fImg = fctx.createImageData(GW, GH);
    const glowCv = document.createElement("canvas"); glowCv.width = Math.ceil(GW / 3); glowCv.height = Math.ceil(GH / 3);
    const gctx = glowCv.getContext("2d");
    // smoke sprite
    const makePuff = (c0, c1, c2) => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 64;
      const p = cv.getContext("2d");
      const g = p.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2);
      p.fillStyle = g; p.fillRect(0, 0, 64, 64);
      return cv;
    };
    const puffDark = makePuff("rgba(205,200,190,0.55)", "rgba(170,165,158,0.22)", "rgba(150,145,140,0)");
    const puffLight = makePuff("rgba(110,104,98,0.45)", "rgba(125,120,114,0.2)", "rgba(140,135,130,0)");
    const smoke = [];

    function render() {
      const dark = isDark();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = dark ? "#121614" : "#ece7db"; ctx.fillRect(0, 0, W, H);
      const mw = IMG_W * scale, mh = IMG_H * scale;
      const terrain = terrainFor(dark);
      if (terrain.complete && terrain.naturalWidth) ctx.drawImage(terrain, ox, oy, mw, mh);

      // fire + scar layer
      const d = fImg.data;
      for (let i = 0; i < N; i++) {
        const o = i * 4, s = state[i];
        if (s === 1) {
          const life = Math.min(1, timer[i] / (DUR[fuel[i]] + 2));
          const fl = 0.8 + Math.random() * 0.2;
          d[o] = 255; d[o + 1] = (90 + 140 * life) * fl; d[o + 2] = 30 + 70 * life * life; d[o + 3] = 255;
        } else if (s === 2) {
          const h = heat[i];
          if (h > 0.003) heat[i] = h * 0.975;
          d[o] = 18 + 200 * h; d[o + 1] = 12 + 60 * h * h; d[o + 2] = 10; d[o + 3] = (dark ? 175 : 150) + 80 * h;
        } else d[o + 3] = 0;
      }
      fctx.putImageData(fImg, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fireCv, ox, oy, mw, mh);
      // glow
      gctx.clearRect(0, 0, glowCv.width, glowCv.height);
      gctx.drawImage(fireCv, 0, 0, glowCv.width, glowCv.height);
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      ctx.globalAlpha = dark ? 0.55 : 0.35;
      ctx.drawImage(glowCv, ox, oy, mw, mh);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // smoke
      for (const p of smoke) {
        ctx.globalAlpha = p.a * Math.min(1, p.age / 12) * (1 - p.age / p.life);
        const r = p.r;
        ctx.drawImage(dark ? puffDark : puffLight, p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;

      drawLabels(mw, mh, dark);
    }

    function drawLabels(mw, mh, dark) {
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const l of D.labels) {
        const x = ox + l.x * mw, y = oy + l.y * mh;
        if (x < 20 || x > W - 20 || y < 70 || y > H - 20) continue;
        if (l.k === "park") { ctx.font = "italic 400 22px Fraunces, Georgia, serif"; ctx.fillStyle = dark ? "rgba(205,220,190,.85)" : "rgba(38,74,34,.92)"; }
        else if (l.k === "water") { ctx.font = "italic 400 14px Fraunces, Georgia, serif"; ctx.fillStyle = dark ? "rgba(140,175,200,.8)" : "rgba(40,88,128,.9)"; }
        else if (l.k === "road") { ctx.font = "500 9.5px 'IBM Plex Mono', monospace"; ctx.fillStyle = dark ? "rgba(220,210,190,.55)" : "rgba(70,62,52,.75)"; }
        else { ctx.font = "500 10px 'IBM Plex Mono', monospace"; ctx.fillStyle = dark ? "rgba(233,228,216,.6)" : "rgba(40,42,38,.75)"; }
        ctx.shadowColor = dark ? "rgba(0,0,0,.9)" : "rgba(255,255,255,.95)"; ctx.shadowBlur = 6;
        ctx.fillText(l.k === "place" || l.k === "road" ? l.t.toUpperCase().split("").join(" ") : l.t, x, y);
      }
      ctx.shadowBlur = 0;
    }

    function updateSmoke(wx, wy) {
      // emit from random burning cells
      const emit = Math.min(6, Math.ceil(burning.length / 40));
      for (let k = 0; k < emit && smoke.length < 420; k++) {
        const i = burning[(Math.random() * burning.length) | 0];
        if (i === undefined) break;
        smoke.push({
          x: ox + ((i % GW) + 0.5) * 5 * scale, y: oy + (((i / GW) | 0) + 0.5) * 5 * scale,
          r: 6 + Math.random() * 6, age: 0, life: 140 + Math.random() * 120, a: 0.45 + Math.random() * 0.25,
          vx: wx * (0.5 + Math.random() * 0.5) * U, vy: wy * (0.5 + Math.random() * 0.5) * U - 0.08,
        });
      }
      for (let k = smoke.length - 1; k >= 0; k--) {
        const p = smoke[k];
        p.age++; p.x += p.vx; p.y += p.vy; p.r += 0.22;
        if (p.age > p.life) smoke.splice(k, 1);
      }
    }

    /* ---- HUD ---- */
    const DIR16 = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
    function updateHud() {
      const mph = 12 + U * 14;
      $("hud-wind").textContent = `${DIR16[Math.round(windFrom / 22.5) % 16]} ${Math.round(mph)} mph`;
      $("hud-arrow").style.transform = `rotate(${(windFrom + 180) % 360}deg)`;
      const mins = steps;                       // 1 step ≈ 1 model minute
      $("hud-time").textContent = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
      const acres = (burnedCells + burning.length) * D.cell * D.cell / 4046.86;
      $("hud-burned").textContent = `${fmt(acres)} ac`;
    }

    /* ---- cursor readout ---- */
    const cursorEl = $("hud-cursor");
    const [W0, S0, E0, N0] = D.bbox;
    const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
    const yN = mercY(N0), yS = mercY(S0);
    function cellAt(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const fx = (clientX - r.left - ox) / (IMG_W * scale), fy = (clientY - r.top - oy) / (IMG_H * scale);
      if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return null;
      return { fx, fy, i: Math.floor(fy * GH) * GW + Math.floor(fx * GW) };
    }
    canvas.addEventListener("pointermove", (e) => {
      const c = cellAt(e.clientX, e.clientY);
      if (!c || !cursorEl) return;
      const lon = W0 + c.fx * (E0 - W0);
      const lat = (2 * Math.atan(Math.exp(yN + c.fy * (yS - yN))) - Math.PI / 2) * 180 / Math.PI;
      cursorEl.innerHTML = `<b>${lat.toFixed(4)}° N, ${Math.abs(lon).toFixed(4)}° W</b><br>${Math.round(elev[c.i])} m · ${FUEL_NAME[fuel[c.i]]}${inPark(c.i) ? " · Forest Park" : ""}`;
    });
    canvas.addEventListener("pointerdown", (e) => {
      const c = cellAt(e.clientX, e.clientY);
      if (!c) return;
      const x = c.i % GW, y = (c.i / GW) | 0;
      let any = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < GW && ny < GH) any = ignite(ny * GW + nx) || any;
      }
      if (!any && cursorEl) cursorEl.innerHTML = `<b>Nothing to burn here</b><br>${FUEL_NAME[fuel[c.i]]}. Try the forest.`;
    });

    /* ---- main loop ---- */
    let running = false, last = 0, idle = 0, fade = 0, fading = false;
    const STEP_MS = 75, MAX_STEPS = 420;
    function loop(t) {
      if (!running) return;
      if (t - last > STEP_MS) {
        last = t;
        windFrom += (Math.random() - 0.5) * 1.2;
        U = Math.min(1.7, Math.max(1.0, U + (Math.random() - 0.5) * 0.03));
        step(); updateHud();
        if (burning.length === 0) { if (++idle > 25) { igniteScenario(); idle = 0; } } else idle = 0;
        if (!fading && steps > MAX_STEPS) fading = true;
      }
      const toward = ((windFrom + 180) % 360) * Math.PI / 180 - Math.PI / 2;
      updateSmoke(Math.cos(toward), Math.sin(toward));
      render();
      if (fading) {
        fade = Math.min(1, fade + 0.02);
        if (fade >= 1) { reset(); igniteScenario(); fading = false; }
      } else fade = Math.max(0, fade - 0.03);
      if (fade > 0) { ctx.fillStyle = isDark() ? `rgba(18,22,20,${fade})` : `rgba(236,231,219,${fade})`; ctx.fillRect(0, 0, W, H); }
      requestAnimationFrame(loop);
    }

    layout(); reset(); igniteScenario();
    let rT;
    window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => { layout(); if (!running) render(); }, 150); });
    if (document.fonts) document.fonts.ready.then(() => { if (!running) render(); });

    if (reduceMotion) {
      for (let k = 0; k < 160; k++) step();
      updateHud(); render();
      return;
    }
    // warm start so visitors land on an active fire
    for (let k = 0; k < 35; k++) step();
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) { running = true; requestAnimationFrame(loop); }
      else if (!entry.isIntersecting) running = false;
    }).observe(canvas);
  }

  /* =========================================================
     Contact: rising embers
     ========================================================= */
  const emberCanvas = $("embers");
  if (emberCanvas && !reduceMotion) {
    const ectx = emberCanvas.getContext("2d");
    let ew, eh, active = false;
    const parts = [];
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ew = emberCanvas.clientWidth; eh = emberCanvas.clientHeight;
      emberCanvas.width = ew * dpr; emberCanvas.height = eh * dpr;
      ectx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = () => ({
      x: Math.random() * ew, y: eh + Math.random() * 40,
      r: 0.6 + Math.random() * 1.6, vy: 0.3 + Math.random() * 0.8,
      vx: (Math.random() - 0.5) * 0.3, life: 1, ph: Math.random() * 6.28,
    });
    size();
    window.addEventListener("resize", size);
    for (let i = 0; i < 55; i++) { const p = spawn(); p.y = Math.random() * eh; parts.push(p); }
    const tick = (t) => {
      if (!active) return;
      ectx.clearRect(0, 0, ew, eh);
      ectx.globalCompositeOperation = isDark() ? "lighter" : "source-over";
      for (const p of parts) {
        p.y -= p.vy; p.x += p.vx + Math.sin(t / 900 + p.ph) * 0.25;
        p.life = Math.min(1, p.y / eh + 0.1);
        if (p.y < -10) Object.assign(p, spawn());
        const g = ectx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(255,180,90,${0.7 * p.life})`);
        g.addColorStop(0.4, `rgba(255,106,43,${0.3 * p.life})`);
        g.addColorStop(1, "rgba(255,106,43,0)");
        ectx.fillStyle = g;
        ectx.beginPath(); ectx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2); ectx.fill();
      }
      requestAnimationFrame(tick);
    };
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !active) { active = true; requestAnimationFrame(tick); }
      else if (!e.isIntersecting) active = false;
    }).observe(emberCanvas);
  }
})();
