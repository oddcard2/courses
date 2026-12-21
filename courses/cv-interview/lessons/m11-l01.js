/* Lesson 11.1 · Why self-supervision */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgbStr = (c, a) => a === undefined ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);

/* seeded random numbers */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ================= Pretext-task gallery on a drawn scene ================= */
const Gal = (function () {
  const N = 288;
  const R = { SKY: 0, SUN: 1, CLOUD: 2, GRASS: 3, ROAD: 4, STRIPE: 5, WALL: 6, ROOF: 7, WIN: 8, DOOR: 9, TRUNK: 10, LEAF: 11, FENCE: 12, HILL: 13 };
  /* fixed luminance per region, used by the cheats, so measured numbers do not depend on the page theme */
  const LUM = [0.80, 1.0, 0.95, 0.48, 0.25, 0.9, 0.72, 0.30, 0.12, 0.38, 0.28, 0.36, 0.85, 0.58];
  const TEXAMP = [0.0, 0, 0.02, 0.14, 0.06, 0, 0.04, 0.05, 0.02, 0.03, 0.06, 0.16, 0, 0.10];
  const VARS = ["--accent-soft", "--hot", "--surface", "--good-soft", "--muted", "--surface", "--hot-soft", "--bad", "--accent", "--w3", "--muted", "--good", "--ink", "--good"];
  const OFF = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const POSNAME = ["top left", "top", "top right", "left", "right", "bottom left", "bottom", "bottom right"];
  let lab = null, tex = null, I = null, sceneCv = null;
  let task = 1, fix = false, sample = 1;
  const cheat = {};

  function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x / s), yi = Math.floor(y / s), fx = x / s - xi, fy = y / s - yi, sm = (t) => t * t * (3 - 2 * t);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1), u = sm(fx), v = sm(fy);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  function build() {
    lab = new Uint8Array(N * N); tex = new Float32Array(N * N); I = new Float32Array(N * N);
    const cl = [[60, 44, 15], [80, 36, 18], [102, 44, 15], [150, 70, 11], [164, 66, 13]];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, horizon = 168 + 10 * Math.sin(x / 37), hill = 150 - 26 * Math.exp(-(((x - 240) / 55) ** 2));
      let r = R.SKY;
      if (y > hill && y <= horizon) r = R.HILL;
      if (y > horizon) r = R.GRASS;
      if ((x - 236) ** 2 + (y - 44) ** 2 < 400) r = R.SUN;
      if (cl.some(([cx, cy, rr]) => (x - cx) ** 2 + (y - cy) ** 2 < rr * rr)) r = R.CLOUD;
      if (y > 172) { const cx = 158 + (y - 172) * 0.45, hw = 6 + (y - 172) * 0.42; if (Math.abs(x - cx) < hw) { r = R.ROAD; if (Math.abs(x - cx) < 1 + (y - 172) * 0.025 && Math.floor((y - 172) / 12) % 2 === 0) r = R.STRIPE; } }
      if (x >= 28 && x < 112 && y >= 122 && y < 204) {
        r = R.WALL;
        if ((x >= 40 && x < 60 && y >= 136 && y < 156) || (x >= 80 && x < 100 && y >= 136 && y < 156)) r = R.WIN;
        if (x >= 62 && x < 78 && y >= 170 && y < 204) r = R.DOOR;
      }
      if (y >= 84 && y < 122 && Math.abs(x - 70) <= (y - 84) * 50 / 38) r = R.ROOF;
      if (x >= 196 && x < 208 && y >= 140 && y < 214) r = R.TRUNK;
      if ((x - 202) ** 2 + ((y - 122) * 1.1) ** 2 < 34 * 34) r = R.LEAF;
      const onRoad = r === R.ROAD || r === R.STRIPE;
      if (!onRoad && y > 196 && ((y >= 222 && y < 225) || (y >= 236 && y < 239) || (y >= 216 && y < 246 && x % 26 < 3))) r = R.FENCE;
      lab[i] = r;
      tex[i] = vnoise(x, y, 7) * 0.6 + vnoise(x, y, 2.5) * 0.4;
      I[i] = r === R.SKY ? 0.88 - 0.22 * y / 170 : LUM[r] + TEXAMP[r] * (tex[i] - 0.5) * 2;
    }
  }
  function paintScene() {
    if (!sceneCv) { sceneCv = document.createElement("canvas"); sceneCv.width = N; sceneCv.height = N; }
    const g = sceneCv.getContext("2d", { willReadFrequently: true }), d = g.createImageData(N, N), cols = VARS.map(rgbOf), surf = rgbOf("--surface");
    cols[R.HILL] = mix(rgbOf("--good-soft"), rgbOf("--good"), 0.45);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, r = lab[i];
      let c = r === R.SKY ? mix(cols[0], surf, 0.55 * y / 170) : cols[r];
      const s = 1 + 1.6 * TEXAMP[r] * (tex[i] - 0.5) * 2;
      const o = 4 * i; d.data[o] = Math.min(255, c[0] * s); d.data[o + 1] = Math.min(255, c[1] * s); d.data[o + 2] = Math.min(255, c[2] * s); d.data[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }
  const px = (x, y) => I[y * N + x];

  /* ---- context prediction ---- */
  function ctxSample(rnd, f) {
    const P = 40, G = f ? 20 : 0, J = f ? 3 : 0, S = P + G, lo = S + J, hi = N - P - S - J;
    const ax = lo + Math.floor(rnd() * (hi - lo + 1)), ay = lo + Math.floor(rnd() * (hi - lo + 1)), k = Math.floor(rnd() * 8);
    const jx = J ? Math.round((rnd() * 2 - 1) * J) : 0, jy = J ? Math.round((rnd() * 2 - 1) * J) : 0;
    return { P, S, ax, ay, bx: ax + OFF[k][0] * S + jx, by: ay + OFF[k][1] * S + jy, k };
  }
  function ctxCost(s, k) {
    const { P, ax, ay, bx, by } = s, dx = OFF[k][0], dy = OFF[k][1];
    let c = 0, n = 0;
    if (dx === 0 || dy === 0) {
      for (let t = 0; t < P; t++) {
        let a, b;
        if (dx === 1) { a = px(ax + P - 1, ay + t); b = px(bx, by + t); }
        else if (dx === -1) { a = px(ax, ay + t); b = px(bx + P - 1, by + t); }
        else if (dy === 1) { a = px(ax + t, ay + P - 1); b = px(bx + t, by); }
        else { a = px(ax + t, ay); b = px(bx + t, by + P - 1); }
        c += Math.abs(a - b); n++;
      }
    } else {
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) {
        const axp = dx === 1 ? ax + P - 1 - u : ax + u, ayp = dy === 1 ? ay + P - 1 - v : ay + v;
        const bxp = dx === 1 ? bx + u : bx + P - 1 - u, byp = dy === 1 ? by + v : by + P - 1 - v;
        c += Math.abs(px(axp, ayp) - px(bxp, byp)); n++;
      }
    }
    return c / n;
  }
  function ctxCheat(s) {
    const costs = OFF.map((_, k) => ctxCost(s, k)), m = Math.min(...costs);
    const ties = costs.map((c, k) => Math.abs(c - m) < 1e-9 ? k : -1).filter(k => k >= 0);
    return { guess: ties[0], credit: ties.includes(s.k) ? 1 / ties.length : 0 };
  }
  /* ---- jigsaw ---- */
  function jigSample(rnd, f) {
    const C = 96, T = f ? 82 : 96, tiles = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const sx = f ? Math.floor(rnd() * (C - T + 1)) : 0, sy = f ? Math.floor(rnd() * (C - T + 1)) : 0;
      tiles.push({ x: c * C + sx, y: r * C + sy });
    }
    return { T, tiles };
  }
  function jigCheat(s) {
    const { T, tiles } = s; let credit = 0, n = 0;
    const edge = (a, b, dir) => { let c = 0; for (let t = 0; t < T; t++) c += dir === "r" ? Math.abs(px(a.x + T - 1, a.y + t) - px(b.x, b.y + t)) : Math.abs(px(a.x + t, a.y + T - 1) - px(b.x + t, b.y)); return c / T; };
    for (let i = 0; i < 9; i++) for (const dir of ["r", "b"]) {
      const r = Math.floor(i / 3), c = i % 3;
      if ((dir === "r" && c === 2) || (dir === "b" && r === 2)) continue;
      const truth = dir === "r" ? i + 1 : i + 3;
      const costs = tiles.map((t, j) => j === i ? Infinity : edge(tiles[i], t, dir)), m = Math.min(...costs);
      const ties = costs.map((v, j) => Math.abs(v - m) < 1e-9 ? j : -1).filter(j => j >= 0);
      credit += ties.includes(truth) ? 1 / ties.length : 0; n++;
    }
    return credit / n;
  }
  /* ---- exemplar ---- */
  const EP = 32;
  function exSeeds(rnd, n) { const s = []; for (let k = 0; k < n; k++) s.push([Math.floor(rnd() * (N - EP - 16)) + 8, Math.floor(rnd() * (N - EP - 16)) + 8]); return s; }
  function exStats(x, y, gain, bias) { let s = 0, s2 = 0; for (let v = 0; v < EP; v++) for (let u = 0; u < EP; u++) { const z = px(x + u, y + v) * gain + bias; s += z; s2 += z * z; } const n = EP * EP, m = s / n; return [m, Math.sqrt(Math.max(0, s2 / n - m * m))]; }
  function exRound(rnd, f) {
    const seeds = exSeeds(rnd, 16), ref = seeds.map(([x, y]) => exStats(x, y, 1, 0));
    let ok = 0, n = 0;
    for (let k = 0; k < 16; k++) for (let a = 0; a < 4; a++) {
      const [x0, y0] = seeds[k];
      const tx = Math.max(0, Math.min(N - EP, x0 + Math.round((rnd() * 2 - 1) * 6))), ty = Math.max(0, Math.min(N - EP, y0 + Math.round((rnd() * 2 - 1) * 6)));
      const gain = f ? 0.6 + rnd() * 0.8 : 1, bias = f ? (rnd() * 2 - 1) * 0.2 : 0, st = exStats(tx, ty, gain, bias);
      let best = -1, bd = Infinity;
      ref.forEach((r, j) => { const dd = (r[0] - st[0]) ** 2 + (r[1] - st[1]) ** 2; if (dd < bd) { bd = dd; best = j; } });
      ok += best === k; n++;
    }
    return ok / n;
  }
  function measure(t, f) {
    const key = t + ":" + f;
    if (cheat[key] !== undefined) return cheat[key];
    let v = null;
    if (t === 0) { const r = rngU(1); let e = 0; for (let i = 0; i < 20; i++) e += exRound(r, f); v = e / 20; }
    if (t === 1) { const r = rngU(1); let c = 0; for (let i = 0; i < 2000; i++) c += ctxCheat(ctxSample(r, f)).credit; v = c / 2000; }
    if (t === 2) { const r = rngU(1); let c = 0; for (let i = 0; i < 300; i++) c += jigCheat(jigSample(r, f)); v = c / 300; }
    cheat[key] = v; return v;
  }

  /* ---- drawing ---- */
  function clear(g, col) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = rgbStr(col); g.fillRect(0, 0, N, N); }
  function veil(g, a) { g.fillStyle = rgbStr(rgbOf("--bg"), a); g.fillRect(0, 0, N, N); }
  function box(g, x, y, w, h, col, lw, dash) { g.save(); g.strokeStyle = rgbStr(col); g.lineWidth = lw; g.setLineDash(dash || []); g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw); g.restore(); }
  function patchTo(g, sx, sy, sw, dx, dy, dw) { g.imageSmoothingEnabled = false; g.drawImage(sceneCv, sx, sy, sw, sw, dx, dy, dw, dw); }

  function drawExemplar(gi, go, rnd) {
    const seeds = exSeeds(rnd, 16), k = Math.floor(rnd() * 16), [sx, sy] = seeds[k];
    const sunk = rgbOf("--sunk"), ink = rgbOf("--ink"), acc = rgbOf("--accent"), mut = rgbOf("--muted");
    clear(gi, sunk);
    patchTo(gi, sx, sy, EP, 10, 96, 96); box(gi, 10, 96, 96, 96, ink, 2);
    const tmp = document.createElement("canvas"); tmp.width = tmp.height = 76; const tg = tmp.getContext("2d", { willReadFrequently: true });
    const slots = [[124, 14], [206, 14], [124, 104], [206, 104], [124, 194], [206, 194]];
    for (let a = 0; a < 6; a++) {
      const sc = 0.7 + rnd() * 0.7, rot = (rnd() * 2 - 1) * 20 * Math.PI / 180, tx = (rnd() * 2 - 1) * 6, ty = (rnd() * 2 - 1) * 6;
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.fillStyle = rgbStr(sunk); tg.fillRect(0, 0, 76, 76);
      tg.translate(38, 38); tg.rotate(rot); tg.scale(76 / EP / sc, 76 / EP / sc); tg.imageSmoothingEnabled = true;
      tg.drawImage(sceneCv, sx + tx, sy + ty, EP, EP, -EP / 2, -EP / 2, EP, EP);
      if (fix) {
        const gain = 0.6 + rnd() * 0.8, bias = (rnd() * 2 - 1) * 50, d = tg.getImageData(0, 0, 76, 76);
        for (let i = 0; i < d.data.length; i += 4) for (let c = 0; c < 3; c++) d.data[i + c] = Math.max(0, Math.min(255, (d.data[i + c] - 128) * gain + 128 + bias));
        tg.putImageData(d, 0, 0);
      }
      gi.drawImage(tmp, slots[a][0], slots[a][1]); box(gi, slots[a][0], slots[a][1], 76, 76, mut, 1);
    }
    gi.fillStyle = rgbStr(ink); gi.font = "600 15px sans-serif"; gi.fillText("seed", 10, 88); gi.fillText("copies", 10, 214);
    clear(go, sunk); go.drawImage(sceneCv, 0, 0); veil(go, 0.35);
    seeds.forEach(([x, y], j) => box(go, x, y, EP, EP, j === k ? acc : mut, j === k ? 3 : 1, j === k ? [] : [3, 3]));
    return { k };
  }
  function drawContext(gi, go, rnd) {
    const s = ctxSample(rnd, fix), ch = ctxCheat(s);
    const sunk = rgbOf("--sunk"), ink = rgbOf("--ink"), good = rgbOf("--good"), bad = rgbOf("--bad"), mut = rgbOf("--muted");
    clear(gi, sunk);
    patchTo(gi, s.ax, s.ay, s.P, 12, 84, 120); box(gi, 12, 84, 120, 120, ink, 2);
    patchTo(gi, s.bx, s.by, s.P, 156, 84, 120); box(gi, 156, 84, 120, 120, ink, 2);
    gi.fillStyle = rgbStr(ink); gi.font = "700 22px sans-serif"; gi.textAlign = "center"; gi.fillText("A", 72, 70); gi.fillText("B", 216, 70); gi.fillText("where is B?", 144, 250); gi.textAlign = "start";
    clear(go, sunk); go.drawImage(sceneCv, 0, 0); veil(go, 0.45);
    OFF.forEach(([dx, dy], k) => box(go, s.ax + dx * s.S, s.ay + dy * s.S, s.P, s.P, mut, 1, [3, 3]));
    go.drawImage(sceneCv, s.ax, s.ay, s.P, s.P, s.ax, s.ay, s.P, s.P); box(go, s.ax, s.ay, s.P, s.P, ink, 2);
    go.drawImage(sceneCv, s.bx, s.by, s.P, s.P, s.bx, s.by, s.P, s.P); box(go, s.bx, s.by, s.P, s.P, good, 3);
    if (ch.guess !== s.k) box(go, s.ax + OFF[ch.guess][0] * s.S, s.ay + OFF[ch.guess][1] * s.S, s.P, s.P, bad, 3, [5, 3]);
    return { s, ch };
  }
  function drawJigsaw(gi, go, rnd) {
    const s = jigSample(rnd, fix), perm = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = 8; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    const bg = rgbOf("--bg"), sunk = rgbOf("--sunk");
    const put = (g, order) => {
      clear(g, fix ? bg : sunk);
      for (let cell = 0; cell < 9; cell++) {
        const t = s.tiles[order[cell]], cx = (cell % 3) * 96, cy = Math.floor(cell / 3) * 96, off = fix ? 7 : 0;
        g.drawImage(sceneCv, t.x, t.y, s.T, s.T, cx + off, cy + off, s.T, s.T);
        if (!fix) box(g, cx, cy, 96, 96, bg, 1);
      }
    };
    put(gi, perm); put(go, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    return { perm };
  }
  function drawColour(gi, go) {
    const sunk = rgbOf("--sunk"), src = sceneCv.getContext("2d").getImageData(0, 0, N, N);
    const grey = new ImageData(N, N), out = new ImageData(N, N);
    for (let i = 0; i < src.data.length; i += 4) {
      const r = src.data[i], g = src.data[i + 1], b = src.data[i + 2], L = 0.299 * r + 0.587 * g + 0.114 * b;
      grey.data[i] = grey.data[i + 1] = grey.data[i + 2] = L; grey.data[i + 3] = 255;
      const t = fix ? 1 : 0.25;
      out.data[i] = L + (r - L) * t; out.data[i + 1] = L + (g - L) * t; out.data[i + 2] = L + (b - L) * t; out.data[i + 3] = 255;
    }
    clear(gi, sunk); gi.putImageData(grey, 0, 0); clear(go, sunk); go.putImageData(out, 0, 0);
    return {};
  }
  function inpaintMask(rnd) {
    const m = new Uint8Array(N * N);
    if (!fix) { for (let y = 96; y < 192; y++) for (let x = 96; x < 192; x++) m[y * N + x] = 1; }
    else {
      const blobs = []; for (let b = 0; b < 3; b++) blobs.push({ cx: 40 + rnd() * 208, cy: 40 + rnd() * 208, rx: 18 + rnd() * 22, ry: 14 + rnd() * 20, ph: rnd() * 6.28, w: 0.25 + rnd() * 0.2 });
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const b of blobs) {
        const dx = (x - b.cx) / b.rx, dy = (y - b.cy) / b.ry, th = Math.atan2(dy, dx), rr = 1 + b.w * Math.sin(3 * th + b.ph);
        if (dx * dx + dy * dy < rr * rr) { m[y * N + x] = 1; break; }
      }
    }
    return m;
  }
  function drawInpaint(gi, go, rnd) {
    const m = inpaintMask(rnd), sunk = rgbOf("--sunk"), bg = rgbOf("--bg");
    const src = sceneCv.getContext("2d").getImageData(0, 0, N, N), a = new ImageData(N, N), b = new ImageData(N, N);
    let area = 0;
    for (let i = 0; i < N * N; i++) {
      const o = 4 * i; area += m[i];
      for (let c = 0; c < 3; c++) { a.data[o + c] = m[i] ? sunk[c] : src.data[o + c]; b.data[o + c] = m[i] ? src.data[o + c] : 0.3 * src.data[o + c] + 0.7 * bg[c]; }
      a.data[o + 3] = b.data[o + 3] = 255;
    }
    gi.putImageData(a, 0, 0); go.putImageData(b, 0, 0);
    return { area: area / (N * N) };
  }
  function drawRotation(gi, go, rnd) {
    const steps = fix ? 4 : 8, k = Math.floor(rnd() * steps), ang = k * 360 / steps, bg = rgbOf("--bg");
    clear(gi, mix(rgbOf("--sunk"), rgbOf("--muted"), 0.6)); gi.save(); gi.translate(N / 2, N / 2); gi.rotate(ang * Math.PI / 180); gi.imageSmoothingEnabled = true; gi.drawImage(sceneCv, -N / 2, -N / 2); gi.restore();
    clear(go, bg); go.drawImage(sceneCv, 0, 0);
    return { ang, steps };
  }

  const INFO = [
    { name: "Exemplar CNN", fixL: "Change colour and contrast too", input: "a randomly shifted, scaled and rotated copy of a seed patch", target: "which of the seeds it came from (here 16; the paper used 8,000 or 16,000)", forces: "features that ignore the transformations but tell different patches apart", shortcut: "if the copies keep their brightness and contrast, matching those statistics identifies the seed" },
    { name: "Context prediction", fixL: "Gap and jitter", input: "patch A and one of its 8 neighbours, B", target: "which of the 8 positions B came from", forces: "parts and their layout", shortcut: "touching patches continue lines and textures across the border; chromatic aberration (not drawn here)" },
    { name: "Jigsaw", fixL: "Gaps between tiles", input: "nine tiles in a shuffled order", target: "which permutation was applied (one of 1,000 in the paper)", forces: "parts and the arrangement of the whole object", shortcut: "edges continue from tile to tile; tiles share brightness statistics" },
    { name: "Colorization", fixL: "Classify colour bins (rebalanced)", input: "the lightness channel only", target: "the two colour channels at every pixel", forces: "what each region is, since colour depends on it", shortcut: "few cheats; L2 regression gives washed-out averages, and the network never sees colour input" },
    { name: "Context encoder", fixL: "Random region masks", input: "the image with a region removed", target: "the missing pixels", forces: "scene structure and object completion", shortcut: "with a fixed central square, features latch onto the square's boundary and do not transfer to unmasked images" },
    { name: "Rotation", fixL: "Only 90° multiples", input: "the image, rotated", target: "which rotation was applied", forces: "objects and their usual orientation", shortcut: "angles that are not 90° multiples leave empty corners and interpolation blur" }
  ];
  const PAPER = [
    ["Paper result", "72.8%", "STL-10 accuracy, Exemplar CNN (64c5-128c5-256c5-512f)"],
    ["Paper result", "51.1 mAP", "VOC07 detection, fine-tuned (RotNet paper's table)"],
    ["Paper result", "53.2 mAP", "VOC07 detection, fine-tuned"],
    ["Paper result", "46.9 mAP", "VOC07 detection, fine-tuned"],
    ["Paper result", "44.5 mAP", "VOC07 detection, fine-tuned"],
    ["Paper result", "54.4 mAP", "VOC07 detection, fine-tuned"]
  ];

  function render() {
    if (!lab) { build(); paintScene(); }
    const gi = $("#ss1GalIn").getContext("2d"), go = $("#ss1GalOut").getContext("2d"), rnd = rngU(7919 * sample + 31 * task + (fix ? 1 : 0));
    const inf = INFO[task];
    $("#ss1GalFixL").textContent = inf.fixL;
    let r = null;
    if (task === 0) r = drawExemplar(gi, go, rnd);
    if (task === 1) r = drawContext(gi, go, rnd);
    if (task === 2) r = drawJigsaw(gi, go, rnd);
    if (task === 3) r = drawColour(gi, go);
    if (task === 4) r = drawInpaint(gi, go, rnd);
    if (task === 5) r = drawRotation(gi, go, rnd);
    let extra = "";
    if (task === 0) extra = ` This sample: seed ${r.k + 1} (highlighted on the right).`;
    if (task === 1) extra = ` This sample: B is at the ${POSNAME[r.s.k]} (green); the cheat ${r.ch.guess === r.s.k ? "guesses right" : "guesses " + POSNAME[r.ch.guess] + " (red dashes)"}.`;
    if (task === 2) extra = ` This sample: tile order ${r.perm.map(v => v + 1).join(" ")}.`;
    if (task === 4) extra = ` This mask covers ${pct(r.area, 0)} of the image.`;
    if (task === 5) extra = ` This sample: rotated by ${r.ang}°, class ${r.ang / (360 / r.steps) + 1} of ${r.steps}.`;
    $("#ss1GalInfo").innerHTML = `<b>${inf.name}.</b> Input: ${inf.input}. Target: ${inf.target}. Forces: ${inf.forces}. Shortcut: ${inf.shortcut}.${extra}`;
    $("#ss1GalIn").setAttribute("aria-label", `${inf.name} input: ${inf.input}`);
    $("#ss1GalOut").setAttribute("aria-label", `${inf.name} target: ${inf.target}`);
    const rows = [];
    if (task <= 2) {
      const off = measure(task, false), on = measure(task, true), chance = [1 / 16, 1 / 8, 1 / 8][task];
      rows.push(["Cheat, no fix", pct(off), "low-level rule only"], ["Cheat, with fix", pct(on), fix ? "fix is on" : "tick the fix"], ["Chance", pct(chance), task === 2 ? "right neighbour among 8 tiles" : task === 1 ? "8 positions" : "16 seeds"]);
    } else if (task === 5) {
      rows.push(["Corner check", fix ? "no signal" : "finds the 45° family", fix ? "every 90° multiple fills the square" : "empty corners in half the classes"], ["Cheat accuracy", fix ? "25%" : "25%", fix ? "= chance (1 of 4)" : "chance is 12.5% (1 of 8)"]);
    } else {
      rows.push(["Kind", "Illustration", task === 3 ? (fix ? "true colours" : "regression-to-the-mean look") : (fix ? "random shapes, up to a quarter" : "fixed central square")]);
    }
    rows.push(PAPER[task]);
    $("#ss1GalRes").innerHTML = resHTML(rows);
  }
  function init() {
    segInit("ss1GalT", task, (v) => { task = v; render(); });
    $("#ss1GalFix").addEventListener("change", (e) => { fix = e.target.checked; render(); });
    $("#ss1GalNew").addEventListener("click", () => { sample++; render(); });
    render();
  }
  return { init, render: () => { if (lab) paintScene(); render(); } };
})();

/* ================= Rank explorer (published numbers only) ================= */
const Rk = (function () {
  const PROTO = ["Linear probe", "k-NN", "Fine-tune", "ADE20k", "COCO"];
  const UNIT = ["% top-1", "% top-1", "% top-1", "mIoU", "box AP"];
  const AXMAX = [100, 100, 100, 60, 60];
  const COLV = { "Supervised": "--muted", "MoCo v3": "--accent", "DINO": "--good", "iBOT": "--w3", "BEiT": "--hot", "MAE": "--bad" };
  const DATA = [
    [ // ViT-B/16
      ["Supervised", [null, null, 82.3, 47.4, 47.9]],
      ["MoCo v3", [76.7, null, 83.2, 47.3, 47.9]],
      ["DINO", [78.2, 76.1, 82.8, null, null]],
      ["iBOT", [79.5, 77.1, 84.0, null, null]],
      ["BEiT", [56.7, null, 83.2, 47.1, 49.8]],
      ["MAE", [68.0, 27.3, 83.6, 48.1, 50.3]]
    ],
    [ // ViT-L/16
      ["Supervised", [null, null, 82.6, 49.9, 49.3]],
      ["MoCo v3", [77.6, null, 84.1, 49.1, 49.3]],
      ["iBOT", [81.0, 78.0, null, null, null]],
      ["BEiT", [73.5, null, 85.2, 53.3, 53.3]],
      ["MAE", [75.8, null, 85.9, 53.6, 53.3]]
    ]
  ];
  let p = 0, s = 0;
  function ranks(rows, j) { // average ranks for ties, 1 = best
    const have = rows.filter(r => r[1][j] != null), out = {};
    have.forEach(r => { const v = r[1][j], better = have.filter(q => q[1][j] > v).length, eq = have.filter(q => q[1][j] === v).length; out[r[0]] = better + (eq + 1) / 2; });
    return out;
  }
  function spearman(a, b) {
    const keys = Object.keys(a).filter(k => b[k] !== undefined);
    if (keys.length < 3) return null;
    const x = keys.map(k => a[k]), y = keys.map(k => b[k]), mx = x.reduce((t, v) => t + v, 0) / x.length, my = y.reduce((t, v) => t + v, 0) / y.length;
    let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
    return { r: sxy / Math.sqrt(sxx * syy), n: keys.length };
  }
  const fmtR = (r) => Number.isInteger(r) ? String(r) : r.toFixed(1);
  function render() {
    const rows = DATA[s], rk = ranks(rows, p);
    const sorted = rows.slice().sort((a, b) => (b[1][p] ?? -1) - (a[1][p] ?? -1));
    const ink = css("--ink");
    $("#ss1RkBars").innerHTML = sorted.map(r => {
      const v = r[1][p], w = v == null ? 0 : 100 * v / AXMAX[p];
      return `<div class="ss1-rkrow${v == null ? " ss1-rknr" : ""}"><span class="ss1-rkname">${v == null ? "" : "#" + fmtR(rk[r[0]]) + " "}${r[0]}</span><span class="ss1-rktrack"><span class="ss1-rkbar" style="width:${w.toFixed(1)}%;background:var(${COLV[r[0]]})"></span></span><span class="ss1-rkval" style="color:${ink}">${v == null ? "n/r" : v.toFixed(1)}</span></div>`;
    }).join("");
    $("#ss1RkBars").setAttribute("aria-label", `${PROTO[p]} on ${s ? "ViT-L/16" : "ViT-B/16"}: ` + sorted.filter(r => r[1][p] != null).map(r => `${r[0]} ${r[1][p]}`).join(", "));
    const allR = PROTO.map((_, j) => ranks(rows, j));
    const vals = rows.map(r => r[1][p]).filter(v => v != null), spread = Math.max(...vals) - Math.min(...vals);
    const res = [["Best", sorted[0][0], `${sorted[0][1][p].toFixed(1)} ${UNIT[p]}`], ["Spread", spread.toFixed(1), `best − worst among ${vals.length} reported`]];
    if (p !== 0) {
      const sp = spearman(allR[0], allR[p]);
      res.push(["Rank correlation with linear", sp ? sp.r.toFixed(2) : "n/a", sp ? `Spearman over ${sp.n} methods with both` : "fewer than 3 shared methods"]);
    } else {
      const sp = spearman(allR[0], allR[2]);
      res.push(["Rank correlation, linear vs fine-tune", sp ? sp.r.toFixed(2) : "n/a", sp ? `Spearman over ${sp.n} methods with both` : ""]);
    }
    $("#ss1RkRes").innerHTML = resHTML(res);
    $("#ss1RkTab").innerHTML = `<thead><tr><th>Method</th>${PROTO.map((h, j) => `<th class="num${j === p ? " ss1-rkcur" : ""}">${h}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(r => `<tr><td>${r[0]}</td>${r[1].map((v, j) => `<td class="num${j === p ? " ss1-rkcur" : ""}">${v == null ? "n/r" : v.toFixed(1) + ` <span class="muted">(${fmtR(allR[j][r[0]])})</span>`}</td>`).join("")}</tr>`).join("") + "</tbody>";
  }
  function init() {
    segInit("ss1RkP", p, (v) => { p = v; render(); });
    segInit("ss1RkS", s, (v) => { s = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Label-efficiency curves (SimCLR v2) ================= */
const Le = (function () {
  const SER = [
    { id: "sup", name: "Supervised ResNet-50", short: "Supervised R50", col: "--muted", pts: [[1, 25.4], [10, 56.4], [100, 76.6]], on: true, dash: "6 4" },
    { id: "v1", name: "SimCLR ResNet-50 (v1), fine-tuned", short: "SimCLR v1 R50", col: "--hot", pts: [[1, 48.3], [10, 65.6]], on: false },
    { id: "r50", name: "SimCLR v2 ResNet-50, fine-tuned", short: "v2 R50", col: "--accent", pts: [[1, 57.9], [10, 68.4], [100, 76.3]], on: true },
    { id: "big", name: "SimCLR v2 ResNet-152 (3×+SK), fine-tuned", short: "v2 R152 3×", col: "--w3", pts: [[1, 74.9], [10, 80.1], [100, 83.1]], on: true },
    { id: "dis", name: "SimCLR v2 ResNet-50, distilled from the big model", short: "R50 distilled", col: "--good", pts: [[1, 73.9], [10, 77.5]], on: true },
    { id: "sd", name: "SimCLR v2 ResNet-152 (3×+SK), self-distilled", short: "R152 self-dist.", col: "--bad", pts: [[1, 76.6], [10, 80.9]], on: false }
  ];
  const X0 = 50, X1 = 400, Y0 = 266, Y1 = 14, YMIN = 20, YMAX = 85;
  const xOf = (f) => X0 + (Math.log10(f) / 2) * (X1 - X0), yOf = (v) => Y0 - (v - YMIN) / (YMAX - YMIN) * (Y0 - Y1);
  let at = 0;
  function labelsToMatch(acc) {
    const pts = SER[0].pts.map(([f, v]) => [Math.log10(f), v]);
    if (acc <= pts[0][1]) return { f: 1, note: "at or below 1%" };
    for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; if (acc >= y0 && acc <= y1) return { f: 10 ** (x0 + (acc - y0) / (y1 - y0) * (x1 - x0)) }; }
    return { f: null, note: "more than all labels" };
  }
  function show(sr, pt) { $("#ss1LeOut").textContent = `${sr.name}: ${pt[1].toFixed(1)}% top-1 with ${pt[0]}% of the labels.`; }
  function render() {
    const svg = $("#ss1LeSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), line = css("--line"), surf = css("--surface");
    [20, 40, 60, 80].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: yOf(v), y2: yOf(v), stroke: line, "stroke-width": 1 }, svg); txt(svg, { x: X0 - 8, y: yOf(v) + 4, "text-anchor": "end", "font-size": 12 }, v + "%", `fill:${mut}`); });
    [1, 10, 100].forEach(f => { svgEl("line", { x1: xOf(f), x2: xOf(f), y1: Y0, y2: Y0 + 5, stroke: mut }, svg); txt(svg, { x: xOf(f), y: Y0 + 20, "text-anchor": "middle", "font-size": 12 }, f + "% labels", `fill:${mut}`); });
    const fx = [1, 10][at];
    svgEl("line", { x1: xOf(fx), x2: xOf(fx), y1: Y1, y2: Y0, stroke: css("--accent"), "stroke-width": 1, "stroke-dasharray": "2 4" }, svg);
    const labels = [];
    SER.forEach(sr => {
      if (!sr.on) return;
      const col = css(sr.col);
      svgEl("polyline", { points: sr.pts.map(([f, v]) => `${xOf(f)},${yOf(v)}`).join(" "), fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": sr.dash || "" }, svg);
      sr.pts.forEach(pt => {
        const g = svgEl("g", { tabindex: 0, class: "ss1-lept", role: "img", "aria-label": `${sr.name}: ${pt[1]}% at ${pt[0]}% labels` }, svg);
        svgEl("circle", { cx: xOf(pt[0]), cy: yOf(pt[1]), r: 12, fill: "transparent" }, g);
        svgEl("circle", { cx: xOf(pt[0]), cy: yOf(pt[1]), r: 5, fill: col, stroke: surf, "stroke-width": 2 }, g);
        g.addEventListener("mouseenter", () => show(sr, pt)); g.addEventListener("focus", () => show(sr, pt)); g.addEventListener("click", () => show(sr, pt));
      });
      const last = sr.pts[sr.pts.length - 1];
      labels.push({ y: yOf(last[1]), x: xOf(last[0]), sr });
    });
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 15) labels[i].y = labels[i - 1].y + 15;
    labels.forEach(l => txt(svg, { x: l.x + 10, y: l.y + 4, "font-size": 12 }, `${l.sr.short} ${l.sr.pts[l.sr.pts.length - 1][1]}`, `fill:${ink};stroke:${surf};stroke-width:4px;paint-order:stroke;stroke-linejoin:round`));
    const v = (id) => SER.find(q => q.id === id).pts[at][1];
    const m50 = labelsToMatch(v("r50")), md = labelsToMatch(v("dis"));
    const fmtNeed = (m) => m.f == null ? m.note : `${m.f.toFixed(1)}% (${(m.f / fx).toFixed(1)}×)`;
    $("#ss1LeRes").innerHTML = resHTML([
      ["Supervised R50", v("sup").toFixed(1) + "%", `at ${fx}% labels`],
      ["SimCLR v2 R50", v("r50").toFixed(1) + "%", `+${(v("r50") - v("sup")).toFixed(1)} points, same architecture`],
      ["Labels to match it", fmtNeed(m50), "supervised R50, interpolated"],
      ["R50 distilled", v("dis").toFixed(1) + "%", `supervised would need ${fmtNeed(md)}`]
    ]);
    if (!$("#ss1LeOut").textContent) $("#ss1LeOut").textContent = "Hover, tap or tab to a point to read its value.";
  }
  function init() {
    $("#ss1LeChk").innerHTML = SER.map(sr => `<label class="check"><input type="checkbox" data-id="${sr.id}"${sr.on ? " checked" : ""}> <span class="ss1-lesw" style="background:var(${sr.col})"></span>${sr.name}</label>`).join("");
    $("#ss1LeChk").querySelectorAll("input").forEach(cb => cb.addEventListener("change", () => { SER.find(q => q.id === cb.dataset.id).on = cb.checked; render(); }));
    segInit("ss1LeAt", at, (val) => { at = val; render(); });
    render();
  }
  return { init, render };
})();

/* ================= Flashcards ================= */
const CARDS = [
  ["What is a pretext task?", "An artificial task whose target is computed from the unlabelled image itself (patch position, tile order, colours, rotation). The network is trained on it, the pretext head is discarded, and the backbone's features are reused."],
  ["What two conditions make a pretext task useful?", "Solving it needs semantic understanding, and no cheaper low-level solution (shortcut) exists. Gradient descent finds the cheapest solution first."],
  ["Context prediction's shortcuts and fixes", "Lines and textures continuing across touching patches: a 48-pixel gap and up to 7 pixels of jitter. Chromatic aberration revealing absolute position: colour dropping or projecting out the green–magenta axis."],
  ["Why does rotation prediction use only 0°, 90°, 180°, 270°?", "90° multiples are flips and transposes of the pixel grid: no interpolation, no empty corners, so only the content reveals the angle."],
  ["Jigsaw: how many permutations, chosen how?", "1,000 of the 9! = 362,880 orders, chosen greedily to maximize Hamming distance, so no two classes are near-duplicates. Tiles also get per-tile normalization and random gaps."],
  ["Kolesnikov et al. 2019 in one line", "Architecture, width and the probed layer change pretext results more than the task: rankings flip between architectures, wider is better, residual nets keep pre-logits best, and linear probes need long training."],
  ["Goyal et al. 2019 in one line", "Jigsaw and colorization improve only log-linearly from 1 M to 100 M images; capacity and task difficulty matter; the gap to supervised features on semantic tasks stayed large."],
  ["Instance discrimination (Wu et al. 2018)", "Each image is its own class (1.28 M); non-parametric softmax over 128-d memory-bank features with τ = 0.07 and 4,096 NCE negatives. Bridge to contrastive learning."],
  ["Linear probe vs k-NN vs fine-tuning", "Probe: one linear layer on frozen features, measures linear separability. k-NN: no training, weighted vote of cosine neighbours (k = 20 or 200, τ = 0.07). Fine-tuning: all weights, measures quality as an initialization."],
  ["Why does MAE rank low on linear probes but high after fine-tuning?", "Reconstruction keeps information in a nonlinear form, not linearly separable: ViT-L probe 75.8 vs MoCo v3 77.6, fine-tuned 85.9 vs 84.1; tuning one block lifts MAE's probe from 73.5 to 81.0."],
  ["Low-shot protocol", "Train with 1% (12,811 images, ≤13 per class) or 10% (128,116) of ImageNet labels. SimCLR v2: ResNet-50 57.9% at 1% vs 25.4% supervised; 73.9% when distilled from a big model."],
  ["When does an augmentation's invariance hurt?", "When it changes the label: colour for flowers, birds or stains, rotation for documents or 6 vs 9, crops for small objects or counts. A label-preserving invariance costs nothing; a label-changing one raises the Bayes error."]
];

/* ================= Quiz ================= */
const QS = [
  { id: "head", type: "single", diff: 1,
    stem: "<p>After training a network to predict image rotations, what is kept for downstream tasks?</p>",
    options: [
      ["The 4-way rotation classifier, used as a feature", "Its output only says how the image is rotated, which downstream tasks do not need."],
      ["The backbone below the pretext head, used as a feature extractor or initialization", "Correct. The pretext task is a means to train the backbone; its head is discarded."],
      ["Nothing: the network is retrained from scratch with labels", "Then the pretraining would have been pointless; its weights are the product."],
      ["Only the first convolution layer", "All backbone layers are reused, although which layer's features work best must be checked."]
    ], correct: [1],
    explain: "<p>Every pretext method follows this recipe: train on a computed target, discard the head that predicts it, reuse the rest.</p>" },
  { id: "shortcuts", type: "multi", diff: 1,
    stem: "<p>Which of these are low-level shortcuts that a pretext-task design had to remove? Select all that apply.</p>",
    options: [
      ["Chromatic aberration revealing where a patch sat on the lens (context prediction)", "Correct. Fixed with colour dropping or projection."],
      ["Lines continuing across touching tiles (jigsaw)", "Correct. Fixed with random gaps between tiles."],
      ["Empty corners and interpolation blur after a 45° rotation", "Correct. Avoided by using only 90° multiples."],
      ["Recognizing that wheels appear below car doors", "This is the semantic knowledge the task is meant to teach, not a shortcut."],
      ["Features latching onto the boundary of a fixed central mask (context encoders)", "Correct. Fixed with random region masks."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>A shortcut solves the pretext task without the understanding the downstream task needs. Each paper of the period removed its own.</p>" },
  { id: "perm", type: "numeric", diff: 1,
    stem: "<p>How many possible orders of the 9 jigsaw tiles are there (the full answer space before Noroozi and Favaro picked 1,000)?</p>",
    answer: 362880, tol: 0, unit: "orders",
    mistakes: { 1000: "That is the size of the chosen subset, not of all orders.", 81: "That is 9², not 9!.", 40320: "That is 8!, the orders of 8 tiles." },
    explain: "<p>9! = 362,880. Most of these differ by swapping two tiles and are hard to tell apart, which is why a well-separated subset of 1,000 was used.</p>" },
  { id: "gap", type: "numeric", diff: 2,
    stem: "<p>On PASCAL VOC 2007 detection, random initialization gives 43.4 mAP, ImageNet-supervised pretraining 56.8 and rotation pretraining 54.4. What percentage of the gap between random and supervised does rotation close? Round to a whole percent.</p>",
    answer: 82, tol: 1, unit: "%",
    mistakes: { 96: "That is 54.4 / 56.8, a ratio of scores, not of the gap.", 18: "That is the part of the gap still open.", 11: "11.0 is the gain in points, not a percentage of the 13.4-point gap." },
    explain: "<p>(54.4 − 43.4) / (56.8 − 43.4) = 11.0 / 13.4 ≈ 82%. On classification the same calculation gives about 74%.</p>" },
  { id: "kolesnikov", type: "single", diff: 2,
    stem: "<p>Kolesnikov et al. (2019) trained rotation and relative-patch-location on ResNet-50 v1 and on RevNet-50 (both 4× wide). What did they find?</p>",
    options: [
      ["Rotation was best on both", "On ResNet-50 v1 rotation was last of the four tasks (41.7%), behind relative patch location (46.8%)."],
      ["Architecture made less than a point of difference", "It made huge differences: rotation scored 47.3% on RevNet-50 and 16.8% on VGG19-BN."],
      ["The ranking flipped: relative patch location best on ResNet-50 v1, rotation best on RevNet-50", "Correct. Conclusions about pretext tasks drawn on one architecture did not carry over."],
      ["Both tasks failed on residual networks", "Residual networks were the best; VGG was the weak one."]
    ], correct: [2],
    explain: "<p>Other findings of the same study: wider networks were consistently better, residual networks' pre-logits were always the best layer to probe, and the linear probe needed long SGD training.</p>" },
  { id: "goyal", type: "single", diff: 2,
    stem: "<p>Goyal et al. (2019) pretrained jigsaw on 1 M to 100 M images. Which statement matches their result?</p>",
    options: [
      ["Transfer improved roughly log-linearly with data, gained more with a ResNet-50 than with an AlexNet, and stayed well below supervised on semantic tasks", "Correct. Capacity and task difficulty (more permutations) mattered."],
      ["Transfer improved linearly with data and passed supervised pretraining at 100 M images", "Gains were log-linear and flattened; on VOC07 linear SVM the best jigsaw features gave 71.0 mAP against 88.0 for supervised."],
      ["More data made no difference at all", "It helped, just slowly."],
      ["Jigsaw lost to supervised pretraining on every task, including surface normals", "On surface-normal estimation jigsaw on 100 M images beat supervised ImageNet pretraining (22.4° against 26.4° mean error)."]
    ], correct: [0],
    explain: "<p>A fixed, easy pretext task saturates: once solved, more images add little error to learn from. Instance discrimination and masked modelling use targets that do not saturate as easily.</p>" },
  { id: "probe", type: "code", diff: 2,
    stem: "<p>A colleague evaluates a SimCLR ResNet-50 with this code and calls the result a linear probe. What should change?</p><pre><code>model = load_simclr_resnet50()          # encoder (2048-d) + projector (128-d)\nhead = nn.Linear(128, 1000)\nopt = SGD(list(model.parameters()) + list(head.parameters()), lr=0.1)\nfor x, y in train_loader:\n    z = model.projector(model.encoder(x))\n    loss = F.cross_entropy(head(z), y)\n    opt.zero_grad(); loss.backward(); opt.step()</code></pre>",
    options: [
      ["Nothing; this is the standard protocol", "The optimizer updates the backbone and the features come from the projector; neither matches the protocol."],
      ["Only lower the learning rate to 0.01", "The learning rate is not the problem; the protocol is."],
      ["Replace the cross-entropy with an MSE loss", "A linear probe is logistic regression; cross-entropy is right."],
      ["Freeze the backbone (no backbone parameters in the optimizer, eval mode, no gradients) and probe the 2,048-d encoder output instead of the 128-d projection", "Correct. As written it fine-tunes the whole network, and SimCLR probes before the projection head, where features are more general."]
    ], correct: [3],
    explain: "<p>A linear probe trains only a linear layer on frozen features. Updating the backbone turns it into fine-tuning, a different protocol with different numbers. Lesson 11.2 explains why features before the projection head transfer better.</p>" },
  { id: "knn", type: "numeric", diff: 3,
    stem: "<p>A weighted k-NN classifier with k = 5 and τ = 0.07 finds neighbours with cosine similarities and labels: 0.82 dog, 0.78 cat, 0.75 dog, 0.71 cat, 0.70 cat. What share of the vote (in %) does \"dog\" get, with weights exp(s/τ)? One decimal.</p>",
    answer: 58.9, tol: 0.3, unit: "%",
    mistakes: { 40: "That is the unweighted majority vote, 2 of 5.", 42.7: "That is the result with τ = 0.5.", 50: "The weights are not equal; the closest neighbour counts most." },
    explain: "<p>Weights ∝ exp(s/0.07): dog gets exp(11.71) + exp(10.71), cat exp(11.14) + exp(10.14) + exp(10.0). Normalized, dog gets 58.9% and wins, although cat has three of five neighbours. Small τ lets the closest neighbours decide.</p>" },
  { id: "mae", type: "single", diff: 3,
    stem: "<p>MAE ViT-L scores 75.8% with a linear probe (MoCo v3: 77.6%) but 85.9% after fine-tuning (MoCo v3: 84.1%). Fine-tuning only its last block lifts it from 73.5% to 81.0%. Which explanation fits best?</p>",
    options: [
      ["MAE's features are poor; fine-tuning learns new features from scratch", "Fine-tuning one block is not enough to learn features from scratch, yet it gains 7.5 points: the information was already there."],
      ["The linear probe for MAE was trained on fewer images", "Both use the full ImageNet training set."],
      ["MAE's features hold the information in a form a single linear layer cannot separate; one nonlinear block on top unlocks most of it", "Correct. Reconstruction keeps detail rather than discarding nuisance variation, so classes are not linearly separable, while fine-tuning can rearrange the features."],
      ["Fine-tuning numbers are always higher, so rankings never change", "They are higher, but here the ranking changes, which is the point."]
    ], correct: [2],
    explain: "<p>Invariance objectives (MoCo v3, DINO) make classes linearly separable by discarding what augmentations change; reconstruction keeps it. The probe rewards the first, fine-tuning the second.</p>" },
  { id: "bn", type: "single", diff: 3,
    stem: "<p>An MAE ViT-B/16 scores 32.3% with DINO's linear-probe protocol and 67.4% when a BatchNorm without affine parameters is added before the linear layer. Why can one normalization layer matter so much for a convex problem?</p>",
    options: [
      ["The probe runs for a fixed budget of epochs, and very unequal feature scales make the problem ill-conditioned, so gradient descent barely uses many dimensions; standardizing fixes the conditioning", "Correct. Without regularization, rescaling a dimension can be undone by its weight, so the best achievable classifier is the same; but the probe is never trained to that optimum."],
      ["BatchNorm adds nonlinearity, so the probe is no longer linear", "BatchNorm at evaluation is a fixed affine map per dimension; the classifier stays linear."],
      ["BatchNorm leaks test labels into the probe", "It uses only feature statistics, no labels."],
      ["Without BatchNorm the features are random", "They are the same frozen features in both cases."]
    ], correct: [0],
    explain: "<p>The Hessian's eigenvalues scale with the feature variances (M1). If they differ by orders of magnitude, a fixed learning rate is too large for some directions and too small for others. That is why MAE's protocol standardizes the features, and why protocol details must match before comparing numbers.</p>" },
  { id: "flowers", type: "single", diff: 1,
    stem: "<p>You pretrain a backbone with SimCLR's standard augmentations (including strong colour jitter) for a flower-species classifier. Probe accuracy disappoints on species that differ mainly in colour. What is the most likely cause?</p>",
    options: [
      ["Too few pretraining epochs", "Possible in general, but it would not single out the colour-defined species."],
      ["The linear probe should be replaced by k-NN", "k-NN uses the same features, which lack the colour information."],
      ["Flowers are too small in the images", "That would affect all species, not mainly the colour-defined ones."],
      ["The colour-jitter invariance trained the features to discard colour, the information these labels depend on", "Correct. An augmentation is a claim that the label does not depend on what it changes; here the claim is false. LooC-style colour-sensitive embeddings improved fine-grained species accuracy."]
    ], correct: [3],
    explain: "<p>Weaken hue jitter, or keep a colour-sensitive branch. M4: a label-changing invariance raises the Bayes error of any classifier on the features.</p>" },
  { id: "bayes", type: "single", diff: 3,
    stem: "<p>Handwritten 6s and 9s are equally frequent. A representation is made exactly invariant to 180° rotation. What is the best possible accuracy at telling 6 from 9 using only that representation?</p>",
    options: [
      ["100%: invariance never removes information", "It removes the difference between an image and its rotation, which here is the label."],
      ["75%", "There is no partial information left about the rotation; the features are identical."],
      ["50%: a 6 and its rotated 9 get the same features, so any classifier must give them the same answer", "Correct. On each orbit holding a 6 and its rotated 9, one of the two is always wrong: the Bayes error becomes 0.5."],
      ["It depends on the classifier's capacity", "No classifier, however large, can separate identical inputs."]
    ], correct: [2],
    explain: "<p>Invariance to a label-preserving transformation costs nothing; to a label-changing one it costs at least min(q<sub>a</sub>, q<sub>b</sub>)/(q<sub>a</sub> + q<sub>b</sub>) on each affected orbit (M4).</p>" },
  { id: "protocols", type: "multi", diff: 2,
    stem: "<p>Which of these change a linear-probe number <i>without changing the pretrained backbone</i>? Select all that apply.</p>",
    options: [
      ["Which layer or token the features come from", "Correct. BEiT-B is best on block 9 of 12 (56.7%)."],
      ["A BatchNorm without affine before the linear layer", "Correct. 32.3% → 67.4% for MAE ViT-B under DINO's protocol."],
      ["The probe's learning rate and number of epochs", "Correct. MoCo needed a learning rate of 30; Kolesnikov et al. needed about 500 epochs."],
      ["The number of pretraining epochs", "That changes the backbone itself."],
      ["Augmentation while training the probe", "Correct. Random crops and flips during probe training change the result."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Compare backbones only under one fixed protocol, and report it.</p>" },
  { id: "recipe", type: "order", diff: 1,
    stem: "<p>Put SimCLR v2's semi-supervised recipe in order.</p>",
    items: ["Pretrain a large ResNet with contrastive learning on all images, no labels", "Fine-tune it on the 1% or 10% labelled subset", "Use it as a teacher to label all unlabelled images with soft predictions", "Train a student (same size or smaller) to match the teacher's predictions"],
    start: [2, 0, 3, 1],
    explain: "<p>Pretrain → fine-tune → distil. The unlabelled images are used twice: for pretraining and for distillation. A ResNet-50 student reached 73.9% top-1 with 1% of labels.</p>" }
];

/* ================= Open-ended ================= */
const OES = [
  { id: "shortcut", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "What is a pretext task in self-supervised learning, and why did every pretext-task paper need to fight shortcuts? Give two concrete examples.",
    model: `<p><b>Definition.</b> A pretext task creates a target from the unlabelled image itself: hide or change something and ask the network to predict it (patch position, tile order, colours, rotation angle). After training, the head that predicts the target is discarded and the backbone's features are reused for real tasks.</p>
<p><b>Why shortcuts.</b> Gradient descent finds the cheapest solution to the training loss. If a task can be solved from low-level cues, the network learns those cues first and the loss goes down without semantic learning. Pixels are locally redundant and cameras leave artifacts, so such cues are common.</p>
<ul><li><b>Context prediction:</b> touching patches continue lines across the border (fixed with a 48-pixel gap and up to 7 pixels of jitter); chromatic aberration revealed each patch's position on the lens (fixed by colour dropping or projecting out the green–magenta axis).</li>
<li><b>Rotation:</b> 45° rotations leave empty corners and interpolation blur, so only 90° multiples are used; they are flips and transposes with no trace.</li></ul>
<p>Other examples: jigsaw (edge continuity → gaps; brightness → per-tile normalization), context encoders (fixed central mask boundary → random regions).</p>`,
    must: ["Defines a pretext task: target computed from the data, head discarded, backbone reused", "Explains that the cheapest solution is learned first", "Gives two concrete shortcuts with their fixes"],
    nice: ["Mentions how chromatic aberration was discovered (absolute-position prediction, nearest neighbours)"],
    senior: ["Connects it to modern shortcuts: BN leakage in contrastive learning, duplicates, camera artifacts, and says to assume one exists"],
    flags: ["Says pretext tasks learn semantics automatically", "Cannot name a single shortcut"],
    follow: ["Why does a gap reduce but not remove the context cheat?", "Why is rotation prediction useless for aerial images?", "How would you detect a shortcut in a new objective?"] },
  { id: "protocols", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the linear probe, weighted k-NN and fine-tuning as evaluation protocols for a self-supervised backbone. When would you use each, and why can they rank methods differently?",
    model: `<p><b>Linear probe:</b> freeze the backbone, train a logistic-regression layer on features from one layer. Measures linear separability. Sensitive to layer choice, feature normalization (BatchNorm without affine), learning rate and epochs. Right when the backbone will be used frozen with light heads.</p>
<p><b>Weighted k-NN:</b> no training; vote of the k most similar training images by cosine similarity, weights exp(s/τ), typically k = 20 or 200, τ = 0.07. Cheap, nearly hyperparameter-free, good for monitoring training and a direct proxy for retrieval. Cannot reweight dimensions, so it fails when cosine geometry is dominated by nuisance directions.</p>
<p><b>Fine-tuning:</b> train all weights. Measures quality as an initialization. Recipe-dependent; differences under a point are often noise. Right when the deployed model will be fine-tuned.</p>
<p><b>Why they disagree.</b> Invariance-based methods (MoCo v3, DINO) discard nuisance variation and give linearly separable features; reconstruction (MAE) keeps information in a nonlinear form. ViT-L: MAE 75.8 vs MoCo v3 77.6 on the probe, 85.9 vs 84.1 fine-tuned; MAE ViT-B gets 27.3 with k-NN against 68.0 with the probe. Add dense probes for segmentation or depth with a frozen backbone.</p>`,
    must: ["Defines all three precisely", "Gives the use case for each", "Explains the MAE reversal with numbers or a mechanism"],
    nice: ["Mentions low-shot and dense probes as further protocols"],
    senior: ["Insists on fixed, reported protocol details and picks the protocol from the deployment plan"],
    flags: ["Treats linear-probe accuracy as the single truth", "Thinks k-NN needs training"],
    follow: ["Why does a BatchNorm layer change MAE's probe from 32% to 67%?", "What would you report for a backbone meant for semantic segmentation?", "How do you choose k and τ?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team pretrained a ViT with a new self-supervised objective. k-NN accuracy on ImageNet is 30%, far below DINO's 76%, and a manager wants to abandon it. What do you check before deciding?",
    model: `<p><b>1. Is the protocol the problem?</b> Run a linear probe with standardized features (BatchNorm without affine) and a learning-rate sweep, on several layers and tokens ([CLS], averaged patch tokens). MAE ViT-B scores 27.3 with k-NN but 68.0 with a proper probe and 83.6 after fine-tuning, so low k-NN alone does not mean bad features.</p>
<p><b>2. Partial fine-tuning.</b> Fine-tune only the last block or two. A large jump (MAE ViT-L: 73.5 → 81.0 with one block) means the information is present but not linearly arranged.</p>
<p><b>3. Collapse.</b> Compute the singular-value spectrum or effective rank of the embeddings; check per-dimension standard deviation. Partial collapse gives low k-NN and low probe accuracy together (lesson 11.3).</p>
<p><b>4. Feature geometry.</b> Look for a few dimensions with huge variance that dominate cosine similarity; whitening or normalizing them may fix k-NN.</p>
<p><b>5. Decide by the deployment.</b> If the backbone will be fine-tuned or used for dense tasks, evaluate that way (fine-tuning, ADE20k, detection). Only if it is meant for frozen retrieval is k-NN the decisive number.</p>`,
    must: ["Checks a proper linear probe (normalization, sweep, layers)", "Considers fine-tuning or partial fine-tuning before judging", "Checks for collapse"],
    nice: ["Quotes MAE's k-NN versus probe versus fine-tune numbers as precedent"],
    senior: ["Ties the decision to how the backbone will be deployed and proposes dense or low-shot protocols accordingly"],
    flags: ["Abandons the method on one k-NN number", "Compares numbers obtained under different protocols"],
    follow: ["How would you measure collapse without labels?", "What if the probe is also low but fine-tuning is high?", "Which layer would you probe first in a ViT, and why?"] },
  { id: "system", code: "S", label: "System design", diff: 2,
    prompt: "A hospital network has 2 million unlabelled chest X-rays and 5,000 labelled ones for a 14-finding classifier. Design the pretraining and evaluation plan.",
    model: `<p><b>Pretraining.</b> Start from a strong general backbone (DINOv2 or similar) and continue self-supervised pretraining on the 2 M X-rays, or pretrain from scratch if the domain gap is large. Choose augmentations from the domain: random crops of moderate size, small rotations and scale changes, brightness and contrast (scanner differences), no colour jitter (greyscale), no horizontal flips if laterality matters (heart position), no large rotations (radiographs have a standard orientation).</p>
<p><b>Evaluation protocols.</b> Hold out a test set from a different hospital. Report: linear probe and k-NN on frozen features (fast, for comparing checkpoints); low-shot fine-tuning with 1% and 10% of the 5,000 labels plus the full set, against a supervised ImageNet-initialized baseline; and the number of labels the baseline needs to match. Check per-finding AUC, not only the mean.</p>
<p><b>Shortcuts.</b> Check that features do not cluster by hospital, scanner or burned-in text markers; such cues can make pretraining easy and transfer poor.</p>
<p><b>Deployment.</b> If several tasks share the backbone, keep it frozen with light heads; otherwise fine-tune with LP-FT (lesson 4.5) to protect robustness.</p>`,
    must: ["Uses the unlabelled data for in-domain self-supervised pretraining", "Chooses augmentations from domain invariances and names ones to drop", "Defines evaluation with low-shot protocols and an external test site"],
    nice: ["Quantifies label efficiency against a supervised baseline"],
    senior: ["Checks for site and scanner shortcuts, and chooses frozen versus fine-tuned deployment explicitly"],
    flags: ["Copies ImageNet augmentations unchanged", "Evaluates only on the training hospital"],
    follow: ["Which objective family would you pick, and why?", "How would you detect that features encode the hospital?", "When would you not bother with in-domain pretraining?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss Kolesnikov et al. (2019) and Goyal et al. (2019). What did each show about pretext-task self-supervision, and how did their conclusions shape what came next?",
    model: `<p><b>Kolesnikov, Zhai and Beyer.</b> Four pretext tasks on four architectures at several widths, evaluated with linear probes on ImageNet. Architecture mattered as much as the task (rotation 47.3% on RevNet-50 vs 16.8% on VGG19-BN), and task rankings flipped between architectures (relative patch location best on ResNet-50 v1, rotation best on RevNet-50). Wider networks were consistently better; residual networks' pre-logits were the best layer while VGG degraded toward the top; probes needed long training. The best rotation model reached 55.4%, against 38.7% for the original AlexNet version.</p>
<p><b>Goyal, Mahajan, Gupta and Misra.</b> Scaled jigsaw and colorization to 100 M images, larger models and harder tasks. Gains were log-linear in data, larger with ResNet-50 than AlexNet, and the semantic gap to supervised features stayed large (71.0 vs 88.0 VOC07 linear-SVM mAP), although jigsaw matched or beat supervised pretraining on detection fine-tuning and surface normals. They also proposed a standard benchmark.</p>
<p><b>What followed.</b> Together they showed that comparisons needed careful protocols and that fixed, easy pretexts saturate. The field moved to objectives whose targets do not saturate: instance discrimination and contrastive learning (MoCo, SimCLR), then masked modelling, with standardized linear, k-NN, low-shot and transfer protocols.</p>`,
    must: ["States Kolesnikov's architecture, width and layer findings", "States Goyal's log-linear scaling and persistent gap", "Connects both to the shift toward contrastive and masked objectives"],
    nice: ["Gives specific numbers from either paper"],
    senior: ["Draws the methodological lesson: compare methods only under controlled architecture and protocol, which still applies to today's leaderboards"],
    flags: ["Claims pretext tasks beat supervised pretraining across the board in 2019", "Confuses the two papers' findings"],
    follow: ["Why might residual networks keep useful features at the top?", "Why does a harder jigsaw help a ResNet more than an AlexNet?", "Would these conclusions hold for ViTs?"] }
];

Course.lesson({
  id: "m11-l01",
  setup() {
    Gal.init(); Rk.init(); Le.init();
    Course.onTheme(() => { Gal.render(); Rk.render(); Le.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
