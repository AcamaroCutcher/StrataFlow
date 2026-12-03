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

  /* ---------- hero: keep the live-scenario HUD just above the audience paths ---------- */
  const heroPaths = document.querySelector(".paths-hero");
  if (heroPaths && window.ResizeObserver) {
    new ResizeObserver(([e]) => {
      heroPaths.parentElement.style.setProperty("--paths-h", `${Math.round(e.target.offsetHeight)}px`);
    }).observe(heroPaths);
  }

  /* ---------- scroll-driven: journey line, photo bands, parallax, progress ---------- */
  const journey = $("journey");
  // --t: 0 → 1 as an element travels from the bottom of the viewport to the top
  // --reveal: 0 → 1 as an element's top edge rises from the bottom to 45% of the viewport
  const scrollEls = [...document.querySelectorAll("[data-scroll], .section-alt")];
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  let ticking = false;
  function onScrollFX() {
    ticking = false;
    const vh = window.innerHeight;
    if (journey) {
      const r = journey.getBoundingClientRect();
      const jp = clamp01((vh * 0.85 - r.top) / (r.height + vh * 0.3));
      journey.style.setProperty("--jp", reduceMotion ? 1 : jp.toFixed(3));
    }
    if (nav) {
      const max = document.documentElement.scrollHeight - vh;
      nav.style.setProperty("--sp", max > 0 ? (window.scrollY / max).toFixed(4) : 0);
    }
    if (reduceMotion) return;
    for (const el of scrollEls) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) continue;
      el.style.setProperty("--t", clamp01((vh - r.top) / (vh + r.height)).toFixed(4));
      el.style.setProperty("--reveal", clamp01((vh - r.top) / (vh * 0.55)).toFixed(4));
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
     Shared Forest Park grid (~49 m cells)
     Elevation from AWS Terrain Tiles, land cover from OSM.
     ========================================================= */
  const FUEL_NAME = ["Water", "Douglas-fir forest", "Grass / farmland", "Shrubland", "Residential", "Urban / industrial", "Wetland", "Mixed / developed"];
  const G = D ? buildGrid(D) : null;
  const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(Math.floor(mins % 60)).padStart(2, "0")}`;
  const DIR16 = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
  const compass = (deg) => DIR16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

  function buildGrid(D) {
    const GW = D.w, GH = D.h, N = GW * GH;
    const dec = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const eRaw = new Uint16Array(dec(D.elev).buffer);
    const elev = new Float32Array(N); for (let i = 0; i < N; i++) elev[i] = eRaw[i] / 10;
    const fuel = dec(D.fuel);
    const parkBits = dec(D.park);
    const park = new Uint8Array(N); for (let i = 0; i < N; i++) park[i] = (parkBits[i >> 3] >> (7 - (i & 7))) & 1;
    const burnable = new Float32Array(N); for (let i = 0; i < N; i++) burnable[i] = fuel[i] === 0 || fuel[i] === 5 ? 0 : 1;
    // hillshade (light from the NW), used by the strata layers
    const shade = new Float32Array(N);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const xl = Math.max(0, x - 1), xr = Math.min(GW - 1, x + 1), yu = Math.max(0, y - 1), yd = Math.min(GH - 1, y + 1);
      const dzdx = (elev[y * GW + xr] - elev[y * GW + xl]) / ((xr - xl) * D.cell) * 2.2;
      const dzdy = (elev[yd * GW + x] - elev[yu * GW + x]) / ((yd - yu) * D.cell) * 2.2;
      const n = Math.hypot(dzdx, dzdy, 1);
      shade[y * GW + x] = Math.max(0, (dzdx * 0.55 + dzdy * 0.55 + 1 * 0.63) / n);
    }
    return { GW, GH, N, elev, fuel, park, burnable, shade, cell: D.cell, SPREAD: D.spread, DUR: D.dur };
  }

  /* =========================================================
     Fire spread engine: minimum-travel-time (Dijkstra) on a
     16-neighbour stencil. Every cell gets a continuous arrival
     time, so fronts are coherent and can be drawn sub-cell.
     Rate = fuel × slope × wind × smooth spatial noise.
     Simplified and illustrative, not a production model.
     ========================================================= */
  const NB = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],
              [1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].map(([dx, dy]) => {
    const d = Math.hypot(dx, dy);
    const hx = Math.abs(dx) === 2 ? dx / 2 : 0, hy = Math.abs(dy) === 2 ? dy / 2 : 0;
    // cells a move passes through (diagonals: the two orthogonal cells; knight moves: the two cells it crosses)
    const via = d < 1.5 ? (d > 1 ? [[dx, 0], [0, dy]] : null) : [[hx, hy], [hx || dx, hy || dy]];
    return { dx, dy, d, ux: dx / d, uy: dy / d, via };
  });
  const FLICK = new Float32Array(4096).map(() => 0.88 + Math.random() * 0.24);

  function createFireModel(G) {
    const { GW, GH, N, elev, fuel, burnable, SPREAD, DUR, cell } = G;
    const K = 0.11, FAR = 1e9;
    const A = new Float32Array(N), E = new Float32Array(N), done = new Uint8Array(N), noise = new Float32Array(N);
    let hT = new Float64Array(8192), hI = new Int32Array(8192), hn = 0;

    function push(t, i) {
      if (hn === hT.length) {
        const t2 = new Float64Array(hn * 2), i2 = new Int32Array(hn * 2);
        t2.set(hT); i2.set(hI); hT = t2; hI = i2;
      }
      let k = hn++;
      while (k > 0) { const p = (k - 1) >> 1; if (hT[p] <= t) break; hT[k] = hT[p]; hI[k] = hI[p]; k = p; }
      hT[k] = t; hI[k] = i;
    }
    function pop() {
      const top = hI[0], t = hT[--hn], i = hI[hn];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1; if (c >= hn) break;
        if (c + 1 < hn && hT[c + 1] < hT[c]) c++;
        if (hT[c] >= t) break;
        hT[k] = hT[c]; hI[k] = hI[c]; k = c;
      }
      hT[k] = t; hI[k] = i;
      return top;
    }
    // smooth value noise: patchy fuel moisture / loading, so fronts finger naturally
    function regenNoise() {
      const oct = (s) => {
        const gw = Math.ceil(GW / s) + 2, gh = Math.ceil(GH / s) + 2;
        return { s, gw, r: new Float32Array(gw * gh).map(() => Math.random()) };
      };
      const sm = (t) => t * t * (3 - 2 * t);
      const samp = (o, x, y) => {
        const fx = x / o.s, fy = y / o.s, x0 = fx | 0, y0 = fy | 0, tx = sm(fx - x0), ty = sm(fy - y0), r = o.r, w = o.gw;
        const a = r[y0 * w + x0] + (r[y0 * w + x0 + 1] - r[y0 * w + x0]) * tx;
        const b = r[(y0 + 1) * w + x0] + (r[(y0 + 1) * w + x0 + 1] - r[(y0 + 1) * w + x0]) * tx;
        return a + (b - a) * ty;
      };
      const o1 = oct(11), o2 = oct(4);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++)
        noise[y * GW + x] = 0.45 + 1.1 * (0.65 * samp(o1, x, y) + 0.35 * samp(o2, x, y));
    }
    const dur = (i) => DUR[fuel[i]] * (0.95 + 0.55 * noise[i]);

    const m = { A, E, done, T: 0, windFrom: 85, U: 1.4, wx: 0, wy: 0, burned: 0, active: [], x0: GW, y0: GH, x1: -1, y1: -1 };
    m.setWind = () => {
      const tw = ((m.windFrom + 180) % 360) * Math.PI / 180 - Math.PI / 2;
      m.wx = Math.cos(tw); m.wy = Math.sin(tw);
    };
    m.reset = (windFrom, U) => {
      A.fill(FAR); E.fill(FAR); done.fill(0); hn = 0;
      m.T = 0; m.burned = 0; m.active.length = 0;
      m.x0 = GW; m.y0 = GH; m.x1 = -1; m.y1 = -1;
      m.windFrom = windFrom; m.U = U; m.setWind();
      regenNoise();
    };
    m.ignite = (i, t = m.T) => {
      if (!burnable[i] || done[i] || A[i] <= t) return false;
      A[i] = t; E[i] = t + dur(i); push(t, i); return true;
    };
    m.idle = () => hn === 0 && m.active.length === 0;

    function process(i, t) {
      done[i] = 1; m.burned++; m.active.push(i);
      const x = i % GW, y = (i / GW) | 0;
      if (x < m.x0) m.x0 = x; if (x > m.x1) m.x1 = x; if (y < m.y0) m.y0 = y; if (y > m.y1) m.y1 = y;
      const ri = K * SPREAD[fuel[i]] * noise[i], kw = 1.35 * m.U, wx = m.wx, wy = m.wy;
      for (let n = 0; n < 16; n++) {
        const nb = NB[n], nx = x + nb.dx, ny = y + nb.dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny * GW + nx;
        if (done[j]) continue;
        if (!burnable[j]) {
          // let the drawn burn scar reach the edge of roads / water instead of stopping mid-cell
          if (nb.d < 1.5) { const tv = t + 3; if (tv < A[j]) { A[j] = tv; E[j] = tv + 4; } }
          continue;
        }
        if (nb.via) {
          const v = nb.via;
          if (nb.d > 2 ? !(burnable[(y + v[0][1]) * GW + x + v[0][0]] && burnable[(y + v[1][1]) * GW + x + v[1][0]])
                       : !(burnable[(y + v[0][1]) * GW + x + v[0][0]] || burnable[(y + v[1][1]) * GW + x + v[1][0]])) continue;
        }
        const rj = K * SPREAD[fuel[j]] * noise[j];
        const rf = 2 * ri * rj / (ri + rj);
        const tan = (elev[j] - elev[i]) / (nb.d * cell);
        const slopeF = Math.min(4, Math.max(0.3, Math.exp(3.5 * tan)));
        const windF = Math.exp(kw * (nb.ux * wx + nb.uy * wy));
        const tj = t + nb.d / (rf * windF * slopeF) * (0.88 + Math.random() * 0.24);
        if (tj < A[j]) { A[j] = tj; E[j] = tj + dur(j); push(tj, j); }
      }
      // ember spotting downwind from burning forest
      if (fuel[i] === 1 && m.U > 1.05 && Math.random() < 0.0035 * m.U * m.U) {
        const dist = 5 + Math.random() * 10, lat = (Math.random() - 0.5) * 5;
        const sx = Math.round(x + wx * dist - wy * lat), sy = Math.round(y + wy * dist + wx * lat);
        if (sx >= 0 && sy >= 0 && sx < GW && sy < GH) {
          const j = sy * GW + sx, tj = t + 2 + Math.random() * 5;
          if (burnable[j] && !done[j] && Math.random() < SPREAD[fuel[j]] && tj < A[j]) { A[j] = tj; E[j] = tj + dur(j); push(tj, j); }
        }
      }
    }
    m.advance = (dt) => {
      const T1 = m.T + dt;
      while (hn && hT[0] <= T1) {
        const t = hT[0], i = pop();
        if (!done[i] && t <= A[i]) process(i, t);
      }
      m.T = T1;
      const act = m.active; let k = 0;
      for (let n = 0; n < act.length; n++) { const i = act[n]; if (E[i] > T1) act[k++] = i; }
      act.length = k;
    };
    m.status = (i) => {
      if (!done[i] || A[i] > m.T) return null;
      return E[i] > m.T ? "burning" : "burned";
    };

    /* Paint the fire/scar into an RGBA buffer covering grid rect (gx0, gy0) at S px per cell.
       Arrival time, extinction time and the burnable mask are bilinearly interpolated, so the
       front is a smooth contour rather than a field of square cells. Returns the dirty rect. */
    m.paint = (buf, bw, bh, gx0, gy0, S, dark, frame) => {
      if (m.x1 < 0) return null;
      const T = m.T, inv = 1 / S;
      const px0 = Math.max(0, Math.floor((m.x0 - 2 - gx0) * S)), px1 = Math.min(bw, Math.ceil((m.x1 + 3 - gx0) * S));
      const py0 = Math.max(0, Math.floor((m.y0 - 2 - gy0) * S)), py1 = Math.min(bh, Math.ceil((m.y1 + 3 - gy0) * S));
      if (px1 <= px0 || py1 <= py0) return null;
      const cr = dark ? 20 : 78, cg = dark ? 15 : 64, cb = dark ? 12 : 54, ca = dark ? 200 : 135;
      const fo = (frame >> 1) * 977;
      for (let py = py0; py < py1; py++) {
        const gy = gy0 + (py + 0.5) * inv - 0.5;
        let qy = Math.floor(gy); if (qy < 0) qy = 0; else if (qy > GH - 2) qy = GH - 2;
        let fy = gy - qy; if (fy < 0) fy = 0; else if (fy > 1) fy = 1;
        const row = py * bw;
        for (let px = px0; px < px1; px++) {
          const gx = gx0 + (px + 0.5) * inv - 0.5;
          let qx = Math.floor(gx); if (qx < 0) qx = 0; else if (qx > GW - 2) qx = GW - 2;
          const i00 = qy * GW + qx, i10 = i00 + 1, i01 = i00 + GW, i11 = i01 + 1;
          const a00 = A[i00], a10 = A[i10], a01 = A[i01], a11 = A[i11], Tl = T + 1;
          if (a00 > Tl && a10 > Tl && a01 > Tl && a11 > Tl) { buf[row + px] = 0; continue; }
          let fx = gx - qx; if (fx < 0) fx = 0; else if (fx > 1) fx = 1;
          const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
          const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
          if (a > T + 0.9) { buf[row + px] = 0; continue; }
          const mk = burnable[i00] * w00 + burnable[i10] * w10 + burnable[i01] * w01 + burnable[i11] * w11;
          if (mk < 0.5) { buf[row + px] = 0; continue; }
          const e = E[i00] * w00 + E[i10] * w10 + E[i01] * w01 + E[i11] * w11;
          const age = T - a;
          let r, g, b, al;
          if (age < 0) {                          // soft leading edge
            const k = 1 + age / 0.9;
            r = 255; g = 214; b = 120; al = 190 * k * k;
          } else if (T < e) {                     // flaming
            const fl = FLICK[(px * 7 + py * 13 + fo) & 4095];
            if (age < 1.4) {
              const k = age / 1.4;
              r = 255; g = Math.min(255, (246 - 70 * k) * fl); b = (190 - 140 * k); al = 255;
            } else {
              const u = Math.min(1, (age - 1.4) / Math.max(1, e - a - 1.4));
              if (u < 0.5) { const k = u * 2; r = 255; g = Math.min(255, (176 - 96 * k) * fl); b = 50 - 26 * k; }
              else { const k = (u - 0.5) * 2; r = 255 - 85 * k; g = (80 - 44 * k) * fl; b = 24 - 8 * k; }
              al = 255 - 20 * u;
            }
          } else {                                // cooling embers -> char
            const h = Math.exp(-(T - e) / 16);
            r = cr + (170 - cr) * h; g = cg + (42 - cg) * h; b = cb + (16 - cb) * h; al = ca + (235 - ca) * h;
          }
          buf[row + px] = ((al << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
        }
      }
      return { x: px0, y: py0, w: px1 - px0, h: py1 - py0 };
    };
    // per-cell flame intensity for the bloom pass
    m.paintGlow = (buf) => {
      buf.fill(0);
      const T = m.T;
      for (const i of m.active) {
        const u = Math.max(0, Math.min(1, (T - A[i]) / (E[i] - A[i])));
        const k = 1 - u;
        buf[i] = (((255 * k) << 24) | (30 << 16) | ((110 + 110 * k) << 8) | 255) >>> 0;
      }
    };
    return m;
  }

  /* =========================================================
     Hero: wildfire spread on real Forest Park terrain
     ========================================================= */
  const canvas = $("fire");
  if (canvas && G) initHero(canvas);

  function initHero(canvas) {
    const ctx = canvas.getContext("2d");
    const { GW, GH, N, elev, fuel, park } = G;
    const S = 3;                                     // fire raster px per grid cell
    const IMG_W = GW * 5, IMG_H = GH * 5;            // basemap px
    const M_PER_IMG_PX = D.cell / 5;
    const MIN_PER_SEC = 14, MAX_T = 420;
    const fire = createFireModel(G);

    function newScenario() {
      fire.reset(70 + Math.random() * 35, 1.2 + Math.random() * 0.4);
      fireBuf.fill(0); fctx.putImageData(fImg, 0, 0);
      smoke.length = 0;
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
        if (fire.ignite(i)) { fire.ignite(i + 1); fire.ignite(i - GW); return; }
      }
    }

    /* ---- view transform: fit map so the park sits right-of-center ---- */
    let W, H, dpr, scale, ox, oy;
    const FOCUS = { x: 0.70, y: 0.47 };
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
      pickVisibleIgnitions();
      const scaleEl = $("hud-scale");
      if (scaleEl) scaleEl.style.width = `${(1000 / M_PER_IMG_PX) * scale}px`;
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
    const fireCv = document.createElement("canvas"); fireCv.width = GW * S; fireCv.height = GH * S;
    const fctx = fireCv.getContext("2d");
    const fImg = fctx.createImageData(GW * S, GH * S);
    const fireBuf = new Uint32Array(fImg.data.buffer);
    const glowFull = document.createElement("canvas"); glowFull.width = GW; glowFull.height = GH;
    const glctx = glowFull.getContext("2d");
    const glImg = glctx.createImageData(GW, GH);
    const glBuf = new Uint32Array(glImg.data.buffer);
    const glowCv = document.createElement("canvas"); glowCv.width = Math.ceil(GW / 4); glowCv.height = Math.ceil(GH / 4);
    const gctx = glowCv.getContext("2d");
    const makePuff = (c0, c1, c2) => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 64;
      const p = cv.getContext("2d");
      const g = p.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2);
      p.fillStyle = g; p.fillRect(0, 0, 64, 64);
      return cv;
    };
    const puffDark = makePuff("rgba(205,200,190,0.5)", "rgba(170,165,158,0.2)", "rgba(150,145,140,0)");
    const puffLight = makePuff("rgba(110,104,98,0.4)", "rgba(125,120,114,0.18)", "rgba(140,135,130,0)");
    const smoke = [];
    let frame = 0;

    /* ---- pointer state ---- */
    const mouse = { x: 0, y: 0, in: false, down: false, lastCell: -1 };
    const ripples = [];

    function render() {
      const dark = isDark();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = dark ? "#121614" : "#ece7db"; ctx.fillRect(0, 0, W, H);
      const mw = IMG_W * scale, mh = IMG_H * scale;
      const terrain = terrainFor(dark);
      if (terrain.complete && terrain.naturalWidth) ctx.drawImage(terrain, ox, oy, mw, mh);

      const dirty = fire.paint(fireBuf, GW * S, GH * S, 0, 0, S, dark, frame++);
      if (dirty) fctx.putImageData(fImg, 0, 0, dirty.x, dirty.y, dirty.w, dirty.h);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fireCv, ox, oy, mw, mh);

      // bloom: per-cell intensity, downsampled for a cheap blur, added on top
      if (fire.active.length) {
        fire.paintGlow(glBuf);
        glctx.putImageData(glImg, 0, 0);
        gctx.clearRect(0, 0, glowCv.width, glowCv.height);
        gctx.drawImage(glowFull, 0, 0, glowCv.width, glowCv.height);
        ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
        ctx.globalAlpha = dark ? 0.75 : 0.4;
        ctx.drawImage(glowCv, ox, oy, mw, mh);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }

      for (const p of smoke) {
        ctx.globalAlpha = p.a * Math.min(1, p.age / 12) * (1 - p.age / p.life);
        ctx.drawImage(dark ? puffDark : puffLight, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      ctx.globalAlpha = 1;

      drawLabels(mw, mh, dark);
      drawPointer(dark);
    }

    function drawPointer(dark) {
      const cellPx = 5 * scale;
      for (let k = ripples.length - 1; k >= 0; k--) {
        const r = ripples[k]; r.t += 1;
        const u = r.t / 40;
        if (u >= 1) { ripples.splice(k, 1); continue; }
        ctx.beginPath(); ctx.arc(r.x, r.y, cellPx * (1.5 + u * 6), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,${dark ? 150 : 110},60,${(1 - u) * 0.8})`; ctx.lineWidth = 2 * (1 - u) + 0.5; ctx.stroke();
      }
      if (!mouse.in || reduceMotion) return;
      const R = Math.max(10, cellPx * 1.6);
      ctx.save();
      ctx.translate(mouse.x, mouse.y);
      ctx.strokeStyle = dark ? "rgba(255,200,150,.9)" : "rgba(194,65,12,.9)";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 4]); ctx.lineDashOffset = -frame * 0.25;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(-R - 5, 0); ctx.lineTo(-R + 3, 0); ctx.moveTo(R - 3, 0); ctx.lineTo(R + 5, 0);
      ctx.moveTo(0, -R - 5); ctx.lineTo(0, -R + 3); ctx.moveTo(0, R - 3); ctx.lineTo(0, R + 5);
      ctx.stroke();
      ctx.restore();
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
        ctx.fillText(l.k === "place" || l.k === "road" ? l.t.toUpperCase().split("").join(" ") : l.t, x, y);
      }
      ctx.shadowBlur = 0;
    }

    function updateSmoke() {
      const act = fire.active, T = fire.T;
      const emit = Math.min(5, Math.ceil(act.length / 60));
      for (let k = 0; k < emit && smoke.length < 380; k++) {
        const i = act[(Math.random() * act.length) | 0];
        if (i === undefined || T - fire.A[i] > 6) continue;     // smoke from the active front
        smoke.push({
          x: ox + ((i % GW) + 0.5) * 5 * scale, y: oy + (((i / GW) | 0) + 0.5) * 5 * scale,
          r: 6 + Math.random() * 6, age: 0, life: 140 + Math.random() * 120, a: 0.4 + Math.random() * 0.25,
          vx: fire.wx * (0.5 + Math.random() * 0.5) * fire.U, vy: fire.wy * (0.5 + Math.random() * 0.5) * fire.U - 0.08,
        });
      }
      for (let k = smoke.length - 1; k >= 0; k--) {
        const p = smoke[k];
        p.age++; p.x += p.vx; p.y += p.vy; p.r += 0.22;
        if (p.age > p.life) smoke.splice(k, 1);
      }
    }

    /* ---- HUD ---- */
    function updateHud() {
      $("hud-wind").textContent = `${compass(fire.windFrom)} ${Math.round(12 + fire.U * 14)} mph`;
      $("hud-arrow").style.transform = `rotate(${(fire.windFrom + 180) % 360}deg)`;
      $("hud-time").textContent = hhmm(fire.T);
      $("hud-burned").textContent = `${fmt(fire.burned * D.cell * D.cell / 4046.86)} ac`;
    }

    /* ---- pointer: readout, hover reticle, click or drag to ignite ---- */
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
    function readout(c) {
      if (!cursorEl) return;
      const lon = W0 + c.fx * (E0 - W0);
      const lat = (2 * Math.atan(Math.exp(yN + c.fy * (yS - yN))) - Math.PI / 2) * 180 / Math.PI;
      const st = fire.status(c.i);
      const fireTxt = st === "burning" ? ` · <em class="hot">burning now</em>` : st === "burned" ? ` · burned at ${hhmm(fire.A[c.i])}` : "";
      cursorEl.innerHTML = `<b>${lat.toFixed(4)}° N, ${Math.abs(lon).toFixed(4)}° W</b><br>${Math.round(elev[c.i])} m · ${FUEL_NAME[fuel[c.i]]}${park[c.i] ? " · Forest Park" : ""}${fireTxt}`;
    }
    function igniteAt(c, ripple) {
      const x = c.i % GW, y = (c.i / GW) | 0;
      let any = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx && dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < GW && ny < GH) any = fire.ignite(ny * GW + nx) || any;
      }
      if (any && ripple) ripples.push({ x: mouse.x, y: mouse.y, t: 0 });
      return any;
    }
    const setMouse = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    };
    canvas.addEventListener("pointermove", (e) => {
      setMouse(e); mouse.in = e.pointerType === "mouse";
      const c = cellAt(e.clientX, e.clientY);
      if (!c) return;
      readout(c);
      if (mouse.down && c.i !== mouse.lastCell) {          // drag paints a line of fire
        mouse.lastCell = c.i;
        if (igniteAt(c, false) && Math.random() < 0.25) ripples.push({ x: mouse.x, y: mouse.y, t: 10 });
      }
      if (!running) render();
    });
    canvas.addEventListener("pointerleave", () => { mouse.in = false; mouse.down = false; if (!running) render(); });
    canvas.addEventListener("pointerdown", (e) => {
      setMouse(e);
      const c = cellAt(e.clientX, e.clientY);
      if (!c) return;
      if (e.pointerType === "mouse") mouse.down = true;
      mouse.lastCell = c.i;
      const any = igniteAt(c, true);
      if (!any && cursorEl) cursorEl.innerHTML = `<b>Nothing to burn here</b><br>${FUEL_NAME[fuel[c.i]]}${fire.status(c.i) ? ", already burned" : ""}. Try unburned forest.`;
      if (!running) render();
    });
    window.addEventListener("pointerup", () => { mouse.down = false; });

    /* ---- main loop ---- */
    let running = false, last = 0, idleFor = 0, fade = 0, fading = false;
    function loop(t) {
      if (!running) return;
      const dtMs = last ? Math.min(50, t - last) : 16; last = t;
      if (!fading) {
        const dt = dtMs / 1000 * MIN_PER_SEC;
        fire.windFrom += (Math.random() - 0.5) * 0.5 * dt;
        fire.U = Math.min(1.7, Math.max(1.0, fire.U + (Math.random() - 0.5) * 0.02 * dt));
        fire.setWind();
        fire.advance(dt);
        if (fire.idle()) { idleFor += dt; if (idleFor > 20) { igniteScenario(); idleFor = 0; } } else idleFor = 0;
        if (fire.T > MAX_T) fading = true;
      }
      updateSmoke();
      updateHud();
      render();
      if (fading) {
        fade = Math.min(1, fade + 0.025);
        if (fade >= 1) { newScenario(); igniteScenario(); fire.advance(20); fading = false; }
      } else fade = Math.max(0, fade - 0.03);
      if (fade > 0) { ctx.fillStyle = isDark() ? `rgba(18,22,20,${fade})` : `rgba(236,231,219,${fade})`; ctx.fillRect(0, 0, W, H); }
      requestAnimationFrame(loop);
    }

    layout(); newScenario(); igniteScenario();
    let rT;
    window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => { layout(); if (!running) render(); }, 150); });
    if (document.fonts) document.fonts.ready.then(() => { if (!running) render(); });

    if (reduceMotion) {
      fire.advance(160);
      updateHud(); render();
      return;
    }
    fire.advance(40);                                    // warm start: land on an active fire
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) { running = true; last = 0; requestAnimationFrame(loop); }
      else if (!entry.isIntersecting) running = false;
    }).observe(canvas);
  }

  /* =========================================================
     Strata: five real-data layers of the same patch of
     Forest Park, stacked in 3D. Scroll lifts them apart;
     the pointer tilts the stack and drills a core sample.
     ========================================================= */
  const strataEl = $("layers");
  if (strataEl && G) initStrata(strataEl);

  function initStrata(section) {
    const { GW, GH, elev, fuel, park, shade, burnable } = G;
    const stack = $("stack"), wrap = stack.parentElement;
    const layers = [...stack.querySelectorAll(".layer")];
    const legend = [...document.querySelectorAll("#strata-legend li")];
    const readoutRows = {};
    document.querySelectorAll("#core-readout [data-i]").forEach((r) => { readoutRows[r.dataset.i] = r.querySelector("dd"); });
    const readoutEl = $("core-readout");

    // crop: a square of the park's northern ridge, Willamette to Skyline
    const CX = 206, CY = 62, CW = 136, S = 3, PX = CW * S;
    const mk = (L) => { const c = document.createElement("canvas"); c.width = c.height = PX; L.prepend(c); return c.getContext("2d"); };
    const [tCtx, fCtx, wCtx, xCtx, hCtx] = layers.map(mk);
    // weather gets an opaque shaded-relief base under its (transparent) particle canvas
    const wBase = document.createElement("canvas"); wBase.width = wBase.height = PX;
    layers[2].prepend(wBase);
    const wbCtx = wBase.getContext("2d");

    let eMin = Infinity, eMax = -Infinity;
    for (let y = CY; y < CY + CW; y++) for (let x = CX; x < CX + CW; x++) { const e = elev[y * GW + x]; if (e < eMin) eMin = e; if (e > eMax) eMax = e; }
    const bil = (arr, gx, gy) => {
      let x0 = Math.floor(gx), y0 = Math.floor(gy);
      x0 = Math.max(0, Math.min(GW - 2, x0)); y0 = Math.max(0, Math.min(GH - 2, y0));
      const fx = Math.max(0, Math.min(1, gx - x0)), fy = Math.max(0, Math.min(1, gy - y0)), i = y0 * GW + x0;
      return (arr[i] * (1 - fx) + arr[i + 1] * fx) * (1 - fy) + (arr[i + GW] * (1 - fx) + arr[i + GW + 1] * fx) * fy;
    };
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
    const lerp3 = (stops, t) => {
      t = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
      const k = t | 0, f = t - k, a = stops[k], b = stops[k + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    };
    const gxOf = (px) => CX + (px + 0.5) / S - 0.5;
    const cellOf = (px, py) => Math.min(GH - 1, CY + ((py / S) | 0)) * GW + Math.min(GW - 1, CX + ((px / S) | 0));

    /* ---- terrain: hypsometric tint × hillshade + 20 m contours ---- */
    function drawTerrain(dark) {
      const img = tCtx.createImageData(PX, PX), d = img.data;
      const stops = dark ? [[38, 52, 50], [56, 62, 48], [86, 78, 58], [124, 108, 82]]
                         : [[214, 222, 200], [204, 200, 164], [186, 164, 124], [160, 130, 98]];
      const water = dark ? [30, 52, 70] : [168, 198, 216];
      const line = dark ? [236, 224, 196] : [92, 70, 48];
      const ev = new Float32Array(PX * PX);
      for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) ev[py * PX + px] = bil(elev, gxOf(px), CY + (py + 0.5) / S - 0.5);
      for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) {
        const o = (py * PX + px) * 4, e = ev[py * PX + px];
        const sh = 0.5 + 0.75 * bil(shade, gxOf(px), CY + (py + 0.5) / S - 0.5);
        let c = fuel[cellOf(px, py)] === 0 ? water : lerp3(stops, (e - eMin) / (eMax - eMin));
        const k = fuel[cellOf(px, py)] === 0 ? 1 : sh;
        let r = c[0] * k, g = c[1] * k, b = c[2] * k;
        if (px < PX - 1 && py < PX - 1) {
          const b0 = Math.floor(e / 20), bR = Math.floor(ev[py * PX + px + 1] / 20), bD = Math.floor(ev[(py + 1) * PX + px] / 20);
          if (b0 !== bR || b0 !== bD) {
            const major = Math.max(b0, bR, bD) % 5 === 0, a = major ? 0.55 : 0.22;
            r += (line[0] - r) * a; g += (line[1] - g) * a; b += (line[2] - b) * a;
          }
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
      tCtx.putImageData(img, 0, 0);
    }

    /* ---- fuels: land-cover classes with canopy texture + park boundary ---- */
    const FUEL_COL = {
      dark: [[34, 58, 78], [44, 86, 52], [150, 138, 72], [104, 120, 62], [96, 86, 78], [66, 66, 68], [58, 104, 98], [88, 106, 78]],
      light: [[150, 186, 208], [62, 110, 64], [222, 206, 124], [150, 168, 92], [214, 200, 186], [184, 180, 176], [128, 176, 158], [160, 178, 128]],
    };
    function drawFuels(dark) {
      const img = fCtx.createImageData(PX, PX), d = img.data, pal = dark ? FUEL_COL.dark : FUEL_COL.light;
      const edge = dark ? [255, 150, 90] : [194, 65, 12];
      for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) {
        const o = (py * PX + px) * 4, i = cellOf(px, py), f = fuel[i], c = pal[f];
        const sh = 0.72 + 0.45 * bil(shade, gxOf(px), CY + (py + 0.5) / S - 0.5);
        const tex = f === 1 ? 0.78 + 0.4 * hash(px >> 1, py >> 1) : f === 3 || f === 7 ? 0.9 + 0.2 * hash(px, py) : 1;
        const k = f === 0 ? 1 : sh * tex;
        let r = c[0] * k, g = c[1] * k, b = c[2] * k;
        const inP = park[i];
        if ((px > 1 && park[cellOf(px - 2, py)] !== inP) || (py > 1 && park[cellOf(px, py - 2)] !== inP)) { r = edge[0]; g = edge[1]; b = edge[2]; }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
      fCtx.putImageData(img, 0, 0);
    }

    /* ---- hazard: the burn-probability map, cropped, with a block grid ---- */
    const hazImgs = {};
    let hazData = null;
    function drawHazard(dark) {
      const key = dark ? "dark" : "light";
      let im = hazImgs[key];
      if (!im) {
        im = hazImgs[key] = new Image();
        im.onload = () => { if (isDark() === dark) drawHazard(dark); };
        im.src = dark ? "assets/hazard.webp" : "assets/hazard-light.webp";
      }
      if (!im.complete || !im.naturalWidth) return;
      hCtx.drawImage(im, CX * 5, CY * 5, CW * 5, CW * 5, 0, 0, PX, PX);
      try { hazData = hCtx.getImageData(0, 0, PX, PX).data; } catch (e) { hazData = null; }   // tainted on file://
      hCtx.strokeStyle = dark ? "rgba(233,228,216,.16)" : "rgba(29,33,30,.14)";
      hCtx.lineWidth = 1;
      hCtx.beginPath();
      for (let k = 0; k <= PX; k += 24) { hCtx.moveTo(k + 0.5, 0); hCtx.lineTo(k + 0.5, PX); hCtx.moveTo(0, k + 0.5); hCtx.lineTo(PX, k + 0.5); }
      hCtx.stroke();
      snapshotSwatches();
    }
    const HAZ = [[[120, 143, 110], "Very low"], [[214, 196, 92], "Low"], [[235, 142, 52], "Moderate"], [[226, 82, 36], "High"], [[170, 26, 32], "Very high"]];
    function hazardAt(px, py, i) {
      if (!burnable[i]) return "None (non-burnable)";
      if (!hazData) return "See map";
      const o = (Math.min(PX - 1, py) * PX + Math.min(PX - 1, px)) * 4;
      let best = 0, bd = Infinity;
      HAZ.forEach(([c], k) => { const dd = (hazData[o] - c[0]) ** 2 + (hazData[o + 1] - c[1]) ** 2 + (hazData[o + 2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = k; } });
      return HAZ[best][1];
    }

    /* ---- weather: wind particles steered by the terrain ---- */
    const WIND_FROM = 80, WIND_MPH = 24;
    const tw = ((WIND_FROM + 180) % 360) * Math.PI / 180 - Math.PI / 2;
    const WX = Math.cos(tw), WY = Math.sin(tw);
    const vel = new Float32Array(CW * CW * 3);          // vx, vy, speed factor per crop cell
    for (let y = 0; y < CW; y++) for (let x = 0; x < CW; x++) {
      const gx = CX + x, gy = CY + y, i = gy * GW + gx;
      const ex = (elev[i + 1] - elev[i - 1]) / (2 * D.cell), ey = (elev[i + GW] - elev[i - GW]) / (2 * D.cell);
      const sp = 0.55 + 0.9 * (elev[i] - eMin) / (eMax - eMin);      // faster over the ridge
      let vx = WX - ex * 2.2, vy = WY - ey * 2.2;                      // bend around / down slopes
      const n = Math.hypot(vx, vy) || 1;
      const o = (y * CW + x) * 3; vel[o] = vx / n * sp; vel[o + 1] = vy / n * sp; vel[o + 2] = sp;
    }
    const parts = Array.from({ length: 320 }, () => spawn({}, true));
    function spawn(p, anywhere) {
      if (anywhere || Math.random() < 0.6) { p.x = Math.random() * PX; p.y = Math.random() * PX; }
      else { p.x = PX - 2; p.y = Math.random() * PX; }
      p.life = 50 + Math.random() * 110; return p;
    }
    function stepWind(dark, fadeTrails) {
      if (fadeTrails) {
        wCtx.globalCompositeOperation = "destination-out";
        wCtx.fillStyle = "rgba(0,0,0,.09)"; wCtx.fillRect(0, 0, PX, PX);
        wCtx.globalCompositeOperation = "source-over";
      }
      wCtx.strokeStyle = dark ? "rgba(200,224,242,.8)" : "rgba(34,78,118,.75)";
      wCtx.lineWidth = 1.4; wCtx.lineCap = "round";
      wCtx.beginPath();
      for (const p of parts) {
        const cx = Math.min(CW - 1, Math.max(0, (p.x / S) | 0)), cy = Math.min(CW - 1, Math.max(0, (p.y / S) | 0)), o = (cy * CW + cx) * 3;
        const nx = p.x + vel[o] * 2.1, ny = p.y + vel[o + 1] * 2.1;
        wCtx.moveTo(p.x, p.y); wCtx.lineTo(nx, ny);
        p.x = nx; p.y = ny;
        if (--p.life < 0 || nx < 0 || ny < 0 || nx > PX || ny > PX) spawn(p, false);
      }
      wCtx.stroke();
    }

    /* ---- fire behavior: the same spread engine as the hero, on this crop ---- */
    const fireM = createFireModel(G);
    const fcv = document.createElement("canvas"); fcv.width = fcv.height = PX;
    const fctx2 = fcv.getContext("2d");
    const fImg = fctx2.createImageData(PX, PX), fBuf = new Uint32Array(fImg.data.buffer);
    const baseCv = document.createElement("canvas"); baseCv.width = baseCv.height = PX;
    const starts = [];
    for (let y = CY + 40; y < CY + 100; y++) for (let x = CX + 70; x < CX + 110; x++) { const i = y * GW + x; if (fuel[i] === 1 && park[i]) starts.push(i); }
    function newFire() {
      fireM.reset(WIND_FROM - 10 + Math.random() * 20, 1.3);
      fBuf.fill(0);
      fctx2.clearRect(0, 0, PX, PX);   // paint() only redraws the new fire's bounding box, so wipe old scars
      const i = starts[(Math.random() * starts.length) | 0];
      fireM.ignite(i); fireM.ignite(i + 1); fireM.ignite(i + GW);
    }
    function drawFireBase(dark) {
      const b = baseCv.getContext("2d"), img = b.createImageData(PX, PX), d = img.data;
      for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) {
        const o = (py * PX + px) * 4, i = cellOf(px, py);
        const sh = 0.6 + 0.6 * bil(shade, gxOf(px), CY + (py + 0.5) / S - 0.5);
        const v = dark ? 30 * sh : 226 * (0.82 + 0.18 * sh);
        const wet = fuel[i] === 0;
        d[o] = wet ? v * 0.8 : v; d[o + 1] = wet ? v * 0.9 : v * 0.97; d[o + 2] = wet ? v * 1.15 : v * 0.92; d[o + 3] = 255;
      }
      b.putImageData(img, 0, 0);
    }
    function drawWindBase(dark) {
      const img = wbCtx.createImageData(PX, PX), d = img.data;
      const base = dark ? [30, 44, 58] : [214, 226, 236];
      for (let py = 0; py < PX; py++) for (let px = 0; px < PX; px++) {
        const o = (py * PX + px) * 4, wet = fuel[cellOf(px, py)] === 0;
        const sh = 0.7 + 0.5 * bil(shade, gxOf(px), CY + (py + 0.5) / S - 0.5);
        const k = wet ? (dark ? 0.8 : 0.93) : sh;
        d[o] = base[0] * k; d[o + 1] = base[1] * k; d[o + 2] = Math.min(255, base[2] * k * (wet ? 1.08 : 1)); d[o + 3] = 255;
      }
      wbCtx.putImageData(img, 0, 0);
    }
    let fFrame = 0;
    function drawFire(dark) {
      const dirty = fireM.paint(fBuf, PX, PX, CX, CY, S, dark, fFrame++);
      if (dirty) fctx2.putImageData(fImg, 0, 0, dirty.x, dirty.y, dirty.w, dirty.h);
      xCtx.drawImage(baseCv, 0, 0);
      xCtx.drawImage(fcv, 0, 0);
    }

    /* ---- swatches in the legend mirror the real layers ---- */
    const swatches = {};
    legend.forEach((li) => { swatches[li.dataset.i] = li.querySelector(".swatch"); });
    function snapshotSwatches() {
      layers.forEach((L, i) => {
        const sw = swatches[i]; if (!sw) return;
        try { sw.style.backgroundImage = `url(${L.querySelector("canvas:last-of-type").toDataURL("image/png")})`; sw.style.backgroundSize = "cover"; sw.style.backgroundPosition = "center"; }
        catch (e) { /* tainted canvas (file://): keep CSS swatch */ }
      });
    }

    function drawStatic() {
      const dark = isDark();
      drawTerrain(dark); drawFuels(dark); drawWindBase(dark); drawFireBase(dark); drawHazard(dark);
      wCtx.clearRect(0, 0, PX, PX);
      for (let k = 0; k < 40; k++) stepWind(dark, true);
      drawFire(dark);
      snapshotSwatches();
    }

    /* ---- scroll: lift layers apart ---- */
    let p = 0;
    const LAYER_GAP = 52;   // keep in sync with --gap in styles.css
    function onScroll() {
      const vh = window.innerHeight, r = section.getBoundingClientRect();
      p = reduceMotion ? 1 : Math.min(1, Math.max(0, -r.top / (r.height - vh)));
      stack.style.setProperty("--p", p.toFixed(4));
      // layer i drops into place over p ∈ [(i-0.5)/6, (i+0.5)/6]; the full stack holds for the last quarter
      const landed = Math.min(4, Math.max(0, p * 6 - 0.5));
      stack.style.setProperty("--core-h", `${Math.max(12, landed * LAYER_GAP)}px`);
      const active = Math.min(4, Math.floor(p * 6));
      // only layers that have landed catch the pointer; incoming ones let it fall through
      layers.forEach((L, i) => L.classList.toggle("dormant", i > 0 && p * 6 - i < 0.1));
      legend.forEach((li) => {
        const i = +li.dataset.i;
        li.classList.toggle("on", i <= active);
        li.classList.toggle("current", i === active);
      });
    }
    let sTick = false;
    window.addEventListener("scroll", () => { if (!sTick) { sTick = true; requestAnimationFrame(() => { sTick = false; onScroll(); }); } }, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    /* ---- focus a layer from the legend (hover / keyboard) and jump to it (click) ---- */
    function setFocus(i) {
      stack.classList.toggle("has-focus", i !== null);
      layers.forEach((L, k) => { L.classList.toggle("focus", k === i); L.classList.toggle("above", i !== null && k > i); });
      legend.forEach((li) => li.classList.toggle("hover", +li.dataset.i === i));
      if (readoutEl) readoutEl.querySelectorAll("[data-i]").forEach((r) => r.classList.toggle("hl", +r.dataset.i === i));
    }
    function jumpTo(i) {
      const top = window.scrollY + section.getBoundingClientRect().top;
      const target = top + ((i + 0.75) / 6) * (section.offsetHeight - window.innerHeight);
      window.scrollTo({ top: target, behavior: reduceMotion ? "auto" : "smooth" });
    }
    legend.forEach((li) => {
      const i = +li.dataset.i;
      li.tabIndex = 0; li.setAttribute("role", "button");
      li.addEventListener("pointerenter", () => setFocus(i));
      li.addEventListener("pointerleave", () => setFocus(null));
      li.addEventListener("focus", () => setFocus(i));
      li.addEventListener("blur", () => setFocus(null));
      li.addEventListener("click", () => jumpTo(i));
      li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); jumpTo(i); } });
    });

    /* ---- pointer over the stack: tilt + core sample ---- */
    let probe = null;
    function probeAt(fx, fy) {
      const px = Math.min(PX - 1, Math.max(0, (fx * PX) | 0)), py = Math.min(PX - 1, Math.max(0, (fy * PX) | 0));
      const i = cellOf(px, py), x = i % GW, y = (i / GW) | 0;
      probe = { px, py, i };
      stack.style.setProperty("--cx", `${(fx * 100).toFixed(2)}%`);
      stack.style.setProperty("--cy", `${(fy * 100).toFixed(2)}%`);
      stack.classList.add("probing");
      if (readoutEl) readoutEl.classList.add("sampling");
      const dzx = (elev[i + 1] - elev[i - 1]) / (2 * D.cell), dzy = (elev[i + GW] - elev[i - GW]) / (2 * D.cell);
      const slope = Math.atan(Math.hypot(dzx, dzy)) * 180 / Math.PI;
      const o = ((y - CY) * CW + (x - CX)) * 3;
      if (readoutRows[0]) readoutRows[0].textContent = `${Math.round(elev[i])} m · ${Math.round(slope)}° slope`;
      if (readoutRows[1]) readoutRows[1].textContent = FUEL_NAME[fuel[i]] + (park[i] ? " · in park" : "");
      if (readoutRows[2]) readoutRows[2].textContent = `${compass(WIND_FROM)} wind · ${Math.round(WIND_MPH * vel[o + 2])} mph here`;
      updateFireReadout();
      if (readoutRows[4]) readoutRows[4].textContent = hazardAt(px, py, i);
    }
    function updateFireReadout() {
      if (!probe || !readoutRows[3]) return;
      const i = probe.i, st = fireM.status(i);
      readoutRows[3].textContent = !burnable[i] ? "Won't carry fire"
        : st === "burning" ? "Burning now" : st === "burned" ? `Burned at ${hhmm(fireM.A[i])}` : "Unburned";
      readoutRows[3].classList.toggle("hot", st === "burning");
    }
    function endProbe() {
      probe = null;
      stack.classList.remove("probing");
      if (readoutEl) readoutEl.classList.remove("sampling");
    }
    wrap.addEventListener("pointermove", (e) => {
      const r = wrap.getBoundingClientRect();
      if (!reduceMotion) {
        stack.style.setProperty("--tx", (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        stack.style.setProperty("--ty", (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      }
      const L = e.target.closest ? e.target.closest(".layer") : null;
      if (L && L.clientWidth) {
        const fx = e.offsetX / L.clientWidth, fy = e.offsetY / L.clientHeight;
        if (fx >= 0 && fy >= 0 && fx <= 1 && fy <= 1) {
          probeAt(fx, fy);
          const i = layers.indexOf(L);
          legend.forEach((li) => li.classList.toggle("hover", +li.dataset.i === i));
          return;
        }
      }
      endProbe();
      legend.forEach((li) => li.classList.remove("hover"));
    });
    wrap.addEventListener("pointerleave", () => {
      stack.style.setProperty("--tx", 0); stack.style.setProperty("--ty", 0);
      endProbe();
      legend.forEach((li) => li.classList.remove("hover"));
    });

    /* ---- animate weather + fire only while on screen ---- */
    newFire();
    fireM.advance(60);
    drawStatic();
    window.addEventListener("themechange", () => { drawStatic(); if (probe) probeAt(probe.px / PX, probe.py / PX); });
    if (reduceMotion) return;
    let on = false, lastT = 0;
    function tick(t) {
      if (!on) return;
      const dt = lastT ? Math.min(50, t - lastT) : 16; lastT = t;
      const dark = isDark();
      stepWind(dark, true);
      fireM.advance(dt / 1000 * 22);
      if (fireM.T > 300 || fireM.idle()) newFire();
      drawFire(dark);
      updateFireReadout();
      requestAnimationFrame(tick);
    }
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !on) { on = true; lastT = 0; requestAnimationFrame(tick); }
      else if (!e.isIntersecting) on = false;
    }).observe(section);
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
