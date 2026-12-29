(() => {
  "use strict";

  const WORLD_W = 1600;
  const WORLD_H = 900;

  const canvas = document.getElementById("reef-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  // Respect reduced motion preferences
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener?.("change", (e) => {
    reducedMotion = e.matches;
  });

  // Deterministic PRNG for art-directed procedural placement
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerpRGB(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t)),
    ];
  }

  function rgba(rgb, a = 1) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`;
  }

  function rgbStr(rgb) {
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  // Lighting mood presets
  const MOODS = {
    abyssal: {
      waterTop: [22, 118, 152],
      waterUpper: [10, 62, 102],
      waterMid: [6, 33, 68],
      waterDeep: [2, 12, 30],
      waterBottom: [1, 7, 20],
      fogFar: [14, 68, 104],
      fogMid: [7, 42, 76],
      rayColor: [115, 228, 250],
      causticColor: [130, 240, 255],
      runePrimary: [76, 246, 226],
      runeSecondary: [255, 202, 108],
      wallTint: [10, 32, 54],
      glowBoost: 1.0,
      rayOpacity: 0.16,
      coralPalette: [
        [64, 245, 222],   // electric aqua
        [255, 116, 146],  // glowing rose-coral
        [255, 174, 102],  // warm reef peach
        [106, 188, 255],  // biolume cerulean
        [184, 126, 255],  // abyssal violet
        [130, 255, 198],  // seafoam mint
      ],
      jellyColor: [120, 225, 255],
      fishColor: [165, 248, 255],
    },
    twilight: {
      waterTop: [46, 104, 168],
      waterUpper: [26, 52, 118],
      waterMid: [15, 28, 76],
      waterDeep: [7, 13, 38],
      waterBottom: [4, 7, 24],
      fogFar: [42, 66, 132],
      fogMid: [22, 38, 92],
      rayColor: [168, 198, 255],
      causticColor: [182, 208, 255],
      runePrimary: [148, 192, 255],
      runeSecondary: [232, 146, 255],
      wallTint: [20, 26, 58],
      glowBoost: 1.15,
      rayOpacity: 0.15,
      coralPalette: [
        [142, 198, 255],  // moonlit blue
        [218, 126, 255],  // luminous orchid
        [255, 134, 188],  // twilight pink
        [92, 240, 232],   // cyan accent
        [170, 142, 255],  // indigo glow
        [255, 204, 152],  // warm pearl
      ],
      jellyColor: [206, 154, 255],
      fishColor: [195, 220, 255],
    },
    bloom: {
      waterTop: [14, 102, 138],
      waterUpper: [8, 52, 92],
      waterMid: [5, 24, 58],
      waterDeep: [2, 10, 26],
      waterBottom: [1, 6, 18],
      fogFar: [14, 72, 104],
      fogMid: [8, 36, 70],
      rayColor: [96, 255, 226],
      causticColor: [140, 255, 236],
      runePrimary: [255, 122, 204],
      runeSecondary: [78, 255, 228],
      wallTint: [10, 28, 50],
      glowBoost: 1.48,
      rayOpacity: 0.19,
      coralPalette: [
        [255, 108, 194],  // vivid magenta bloom
        [68, 255, 228],   // neon turquoise
        [255, 182, 96],   // amber fire coral
        [152, 118, 255],  // ultraviolet polyp
        [118, 255, 168],  // bio-emerald
        [255, 126, 134],  // electric coral
      ],
      jellyColor: [255, 142, 224],
      fishColor: [148, 255, 232],
    },
  };

  let targetMoodKey = "abyssal";
  let activeMood = cloneMood(MOODS.abyssal);

  function cloneMood(m) {
    return {
      waterTop: [...m.waterTop],
      waterUpper: [...m.waterUpper],
      waterMid: [...m.waterMid],
      waterDeep: [...m.waterDeep],
      waterBottom: [...m.waterBottom],
      fogFar: [...m.fogFar],
      fogMid: [...m.fogMid],
      rayColor: [...m.rayColor],
      causticColor: [...m.causticColor],
      runePrimary: [...m.runePrimary],
      runeSecondary: [...m.runeSecondary],
      wallTint: [...m.wallTint],
      glowBoost: m.glowBoost,
      rayOpacity: m.rayOpacity,
      coralPalette: m.coralPalette.map((c) => [...c]),
      jellyColor: [...m.jellyColor],
      fishColor: [...m.fishColor],
    };
  }

  function updateMood(dt) {
    const t = 1 - Math.exp(-dt * 2.4);
    const target = MOODS[targetMoodKey];
    for (const k of [
      "waterTop",
      "waterUpper",
      "waterMid",
      "waterDeep",
      "waterBottom",
      "fogFar",
      "fogMid",
      "rayColor",
      "causticColor",
      "runePrimary",
      "runeSecondary",
      "wallTint",
      "jellyColor",
      "fishColor",
    ]) {
      activeMood[k] = lerpRGB(activeMood[k], target[k], t);
    }
    activeMood.glowBoost = lerp(activeMood.glowBoost, target.glowBoost, t);
    activeMood.rayOpacity = lerp(activeMood.rayOpacity, target.rayOpacity, t);
    for (let i = 0; i < activeMood.coralPalette.length; i++) {
      activeMood.coralPalette[i] = lerpRGB(
        activeMood.coralPalette[i],
        target.coralPalette[i],
        t
      );
    }
  }

  // Viewport transform (world -> screen, cover fit preserving composition)
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.max(1, Math.round(viewW * dpr));
    canvas.height = Math.max(1, Math.round(viewH * dpr));
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;

    // Cover-fit with slight leeway so tall/wide screens stay balanced
    const sx = viewW / WORLD_W;
    const sy = viewH / WORLD_H;
    scale = Math.max(sx, sy);
    offsetX = (viewW - WORLD_W * scale) * 0.5;
    offsetY = (viewH - WORLD_H * scale) * 0.5;
  }

  window.addEventListener("resize", resize);
  resize();

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return {
      x: (x - offsetX) / scale,
      y: (y - offsetY) / scale,
    };
  }

  // Pointer & parallax state
  const pointer = {
    tx: 0,
    ty: 0,
    x: 0,
    y: 0,
    wx: WORLD_W * 0.5,
    wy: WORLD_H * 0.5,
    active: false,
  };

  // Interactive shockwave pulses
  const pulses = [];

  function spawnPulse(wx, wy, strength = 1) {
    pulses.push({
      x: wx,
      y: wy,
      radius: 10,
      maxRadius: 1180,
      speed: 440,
      strength,
      alpha: 0.95,
    });
    // Burst extra bioluminescent spores near pulse origin
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.35;
      const spd = 28 + Math.random() * 88;
      burstSpores.push({
        x: wx,
        y: wy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 16,
        r: 1.4 + Math.random() * 2.8,
        life: 0,
        maxLife: 1.4 + Math.random() * 1.4,
        paletteIdx: Math.floor(Math.random() * 6),
      });
    }
  }

  function pulseEnergyAt(wx, wy) {
    let e = 0;
    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      const dist = Math.hypot(wx - p.x, wy - p.y);
      const band = Math.abs(dist - p.radius);
      if (band < 130) {
        const wave = 1 - band / 130;
        e += wave * wave * p.alpha * p.strength;
      }
    }
    return clamp(e, 0, 1.8);
  }

  // Soft radial glow sprite generator (super fast additive bloom)
  const glowCanvasCache = new Map();
  function getGlowSprite(r, g, b) {
    const key = `${r},${g},${b}`;
    if (glowCanvasCache.has(key)) return glowCanvasCache.get(key);
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const gctx = c.getContext("2d");
    const grad = gctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.24, `rgba(${r},${g},${b},0.56)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.16)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    if (glowCanvasCache.size > 96) {
      const firstKey = glowCanvasCache.keys().next().value;
      glowCanvasCache.delete(firstKey);
    }
    glowCanvasCache.set(key, c);
    return c;
  }

  function drawGlow(targetCtx, x, y, radius, rgb, alpha) {
    if (alpha <= 0.005 || radius <= 0.5) return;
    // Quantize slightly so cache hits stay high during smooth mood transitions
    const qr = (rgb[0] >> 2) << 2;
    const qg = (rgb[1] >> 2) << 2;
    const qb = (rgb[2] >> 2) << 2;
    const sprite = getGlowSprite(qr, qg, qb);
    targetCtx.save();
    targetCtx.globalCompositeOperation = "lighter";
    targetCtx.globalAlpha = clamp(alpha, 0, 1);
    targetCtx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    targetCtx.restore();
  }

  // Subtle filmic grain tile
  function createGrainCanvas() {
    const c = document.createElement("canvas");
    c.width = 180;
    c.height = 180;
    const g = c.getContext("2d");
    const img = g.createImageData(c.width, c.height);
    const rng = mulberry32(99173);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rng() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = Math.min(255, v + 12);
      img.data[i + 3] = 16;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const grainCanvas = createGrainCanvas();
  let grainPattern = null;

  // =========================================================================
  // ANCIENT RUIN & WALL PROCEDURAL BUILDERS (Cached Offscreen Layers)
  // =========================================================================

  function makeLayerCanvas() {
    const c = document.createElement("canvas");
    c.width = WORLD_W + 240; // generous bleed for parallax
    c.height = WORLD_H + 140;
    return c;
  }

  const BLEED_X = 120;
  const BLEED_Y = 70;

  function drawStoneBlock(g, x, y, w, h, rng, toneBase = [24, 48, 72], edgeAlpha = 0.2) {
    const jitter = (rng() - 0.5) * 14;
    const r = clamp(toneBase[0] + jitter * 0.7, 6, 95);
    const gr = clamp(toneBase[1] + jitter * 0.85, 12, 120);
    const b = clamp(toneBase[2] + jitter, 20, 145);

    const inset = 1.6 + rng() * 1.4;
    const bx = x + inset;
    const by = y + inset;
    const bw = Math.max(4, w - inset * 2);
    const bh = Math.max(4, h - inset * 2);

    // Recessed mortar shadow
    g.fillStyle = "rgba(2, 8, 18, 0.72)";
    g.fillRect(x, y, w, h);

    // Slight weathered corner polygon
    const c1 = rng() * 3.5;
    const c2 = rng() * 3.5;
    const c3 = rng() * 3.5;
    const c4 = rng() * 3.5;

    g.beginPath();
    g.moveTo(bx + c1, by);
    g.lineTo(bx + bw - c2, by + (rng() - 0.5) * 1.5);
    g.lineTo(bx + bw, by + c2);
    g.lineTo(bx + bw - (rng() - 0.5) * 1.5, by + bh - c3);
    g.lineTo(bx + bw - c3, by + bh);
    g.lineTo(bx + c4, by + bh + (rng() - 0.5) * 1.2);
    g.lineTo(bx, by + bh - c4);
    g.lineTo(bx + (rng() - 0.5) * 1.2, by + c1);
    g.closePath();

    const grad = g.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, `rgb(${Math.round(r + 10)},${Math.round(gr + 15)},${Math.round(b + 20)})`);
    grad.addColorStop(0.55, `rgb(${Math.round(r)},${Math.round(gr)},${Math.round(b)})`);
    grad.addColorStop(1, `rgb(${Math.round(r * 0.68)},${Math.round(gr * 0.72)},${Math.round(b * 0.78)})`);
    g.fillStyle = grad;
    g.fill();

    // Top-left bevel highlight from surface light
    g.strokeStyle = `rgba(128, 212, 245, ${edgeAlpha * (0.6 + rng() * 0.6)})`;
    g.lineWidth = 1.25;
    g.beginPath();
    g.moveTo(bx + 1, by + bh * 0.6);
    g.lineTo(bx + 1, by + c1 + 1);
    g.lineTo(bx + bw - c2 - 2, by + 1);
    g.stroke();

    // Bottom shadow rim
    g.strokeStyle = "rgba(1, 6, 16, 0.5)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(bx + c4, by + bh - 1);
    g.lineTo(bx + bw - c3, by + bh - 1);
    g.lineTo(bx + bw - 1, by + bh * 0.25);
    g.stroke();

    // Occasional cracks and pitting
    if (rng() > 0.62) {
      const sx = bx + rng() * bw * 0.7 + bw * 0.15;
      const sy = by + (rng() > 0.5 ? 0 : bh);
      const dir = sy === by ? 1 : -1;
      g.strokeStyle = "rgba(2, 8, 18, 0.55)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx, sy);
      let cx = sx;
      let cy = sy;
      const steps = 2 + Math.floor(rng() * 3);
      for (let s = 0; s < steps; s++) {
        cx += (rng() - 0.5) * 14;
        cy += dir * (4 + rng() * (bh * 0.24));
        g.lineTo(cx, clamp(cy, by + 2, by + bh - 2));
      }
      g.stroke();
    }

    // Fine sediment speckles / barnacles
    if (rng() > 0.48) {
      const count = 2 + Math.floor(rng() * 4);
      for (let i = 0; i < count; i++) {
        const px = bx + rng() * bw;
        const py = by + rng() * bh;
        g.fillStyle = `rgba(92, 162, 194, ${0.08 + rng() * 0.1})`;
        g.beginPath();
        g.arc(px, py, 0.8 + rng() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function drawMasonryWallPolygon(g, points, rng, opts = {}) {
    const {
      rowH = 38,
      blockW = 72,
      toneBase = [22, 46, 72],
      edgeAlpha = 0.22,
      moss = true,
      insetBorder = true,
    } = opts;

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const [px, py] of points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    g.save();
    g.beginPath();
    g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.closePath();

    // Base fill
    g.fillStyle = `rgb(${toneBase[0] - 8},${toneBase[1] - 12},${toneBase[2] - 14})`;
    g.fill();
    g.clip();

    // Fitted cyclopean stone courses
    let rowIdx = 0;
    for (let y = minY - rowH * 0.2; y < maxY + rowH; ) {
      const h = rowH * (0.78 + rng() * 0.48);
      const offset = rowIdx % 2 === 0 ? 0 : blockW * 0.45 + (rng() - 0.5) * 14;
      for (let x = minX - offset - 20; x < maxX + blockW; ) {
        const w = blockW * (0.72 + rng() * 0.65);
        drawStoneBlock(g, x, y, w, h, rng, toneBase, edgeAlpha);
        x += w;
      }
      y += h;
      rowIdx++;
    }

    // Subtle dark gradient toward base for grounding & underwater depth
    const vGrad = g.createLinearGradient(0, minY, 0, maxY);
    vGrad.addColorStop(0, "rgba(60, 175, 220, 0.12)");
    vGrad.addColorStop(0.32, "rgba(6, 26, 48, 0.08)");
    vGrad.addColorStop(1, "rgba(1, 8, 22, 0.62)");
    g.fillStyle = vGrad;
    g.fillRect(minX - 10, minY - 10, maxX - minX + 20, maxY - minY + 20);

    // Optional soft hanging sea-moss drapes on top edges
    if (moss) {
      for (let i = 0; i < points.length - 1; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[i + 1];
        if (Math.abs(y2 - y1) < Math.abs(x2 - x1) * 0.55 && x2 > x1) {
          const segs = Math.floor((x2 - x1) / 14);
          for (let s = 0; s < segs; s++) {
            const t = (s + rng()) / segs;
            const mx = lerp(x1, x2, t);
            const my = lerp(y1, y2, t);
            const mh = 8 + rng() * 26;
            const mw = 5 + rng() * 9;
            g.fillStyle = `rgba(12, 66, 78, ${0.42 + rng() * 0.25})`;
            g.beginPath();
            g.ellipse(mx, my + mh * 0.45, mw, mh * 0.55, 0, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }

    g.restore();

    if (insetBorder) {
      g.save();
      g.beginPath();
      g.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
      g.closePath();
      g.strokeStyle = "rgba(110, 212, 245, 0.16)";
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
  }

  function drawCarvedColumn(g, x, topY, bottomY, width, rng, toneBase = [24, 52, 80]) {
    const h = bottomY - topY;
    const hw = width * 0.5;
    // Column body
    const grad = g.createLinearGradient(x - hw, 0, x + hw, 0);
    grad.addColorStop(0, `rgb(${toneBase[0] - 8},${toneBase[1] - 12},${toneBase[2] - 14})`);
    grad.addColorStop(0.28, `rgb(${toneBase[0] + 18},${toneBase[1] + 28},${toneBase[2] + 36})`);
    grad.addColorStop(0.62, `rgb(${toneBase[0] + 2},${toneBase[1] + 6},${toneBase[2] + 10})`);
    grad.addColorStop(1, `rgb(${toneBase[0] - 10},${toneBase[1] - 14},${toneBase[2] - 16})`);
    g.fillStyle = grad;
    g.fillRect(x - hw, topY, width, h);

    // Fluting grooves
    const flutes = 5;
    for (let i = 1; i < flutes; i++) {
      const fx = x - hw + (width * i) / flutes;
      g.strokeStyle = "rgba(2, 10, 22, 0.42)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(fx, topY + 18);
      g.lineTo(fx, bottomY - 14);
      g.stroke();
      g.strokeStyle = "rgba(140, 225, 255, 0.12)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(fx + 2, topY + 18);
      g.lineTo(fx + 2, bottomY - 14);
      g.stroke();
    }

    // Horizontal stone drums
    for (let dy = topY + 56; dy < bottomY - 30; dy += 52 + rng() * 24) {
      g.strokeStyle = "rgba(2, 9, 20, 0.65)";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(x - hw - 1, dy);
      g.lineTo(x + hw + 1, dy);
      g.stroke();
      g.strokeStyle = "rgba(140, 220, 250, 0.14)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - hw + 1, dy + 2);
      g.lineTo(x + hw - 1, dy + 2);
      g.stroke();
    }

    // Capital cap
    g.fillStyle = `rgb(${toneBase[0] + 6},${toneBase[1] + 12},${toneBase[2] + 18})`;
    g.fillRect(x - hw - 10, topY, width + 20, 14);
    g.fillRect(x - hw - 5, topY + 14, width + 10, 10);
    g.strokeStyle = "rgba(145, 232, 255, 0.24)";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x - hw - 10, topY + 1);
    g.lineTo(x + hw + 10, topY + 1);
    g.stroke();

    // Base plinth
    g.fillStyle = `rgb(${toneBase[0] - 4},${toneBase[1] - 4},${toneBase[2]})`;
    g.fillRect(x - hw - 9, bottomY - 18, width + 18, 18);
  }

  // Far submerged ruins silhouette layer
  const farRuinsCanvas = makeLayerCanvas();
  (function buildFarRuins() {
    const g = farRuinsCanvas.getContext("2d");
    const rng = mulberry32(101);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    // Distant jagged sea ridges
    g.fillStyle = "rgba(8, 34, 62, 0.72)";
    g.beginPath();
    g.moveTo(-140, 960);
    g.lineTo(-140, 520);
    g.lineTo(90, 440);
    g.lineTo(280, 490);
    g.lineTo(440, 380);
    g.lineTo(590, 530);
    g.lineTo(790, 590);
    g.lineTo(1010, 510);
    g.lineTo(1180, 355);
    g.lineTo(1360, 430);
    g.lineTo(1560, 390);
    g.lineTo(1760, 480);
    g.lineTo(1760, 960);
    g.closePath();
    g.fill();

    // Distant sunken aqueduct spanning the abyssal mist
    g.fillStyle = "rgba(10, 44, 76, 0.56)";
    g.fillRect(360, 340, 880, 34);
    for (let ax = 410; ax <= 1160; ax += 120) {
      // Pier
      g.fillRect(ax - 18, 374, 36, 360);
      // Arch spandrel cutout via path trick: draw arch top shoulders
      if (ax < 1160) {
        const cx = ax + 60;
        const archR = 42;
        g.beginPath();
        g.moveTo(ax + 18, 374);
        g.lineTo(ax + 102, 374);
        g.lineTo(ax + 102, 374 + archR);
        g.arc(cx, 374 + archR, archR, 0, Math.PI, true);
        g.closePath();
        g.fill();
      }
    }

    // Broken tall obelisk silhouettes far behind central arch
    const obelisks = [
      { x: 645, top: 190, w: 38, tilt: -0.06 },
      { x: 965, top: 162, w: 46, tilt: 0.04 },
      { x: 1068, top: 255, w: 34, tilt: 0.09 },
      { x: 515, top: 245, w: 32, tilt: -0.08 },
    ];
    for (const ob of obelisks) {
      g.save();
      g.translate(ob.x, 620);
      g.rotate(ob.tilt);
      const h = 620 - ob.top;
      g.fillStyle = "rgba(9, 40, 70, 0.58)";
      g.beginPath();
      g.moveTo(-ob.w * 0.58, 0);
      g.lineTo(-ob.w * 0.42, -h + 26);
      g.lineTo(0, -h);
      g.lineTo(ob.w * 0.42, -h + 28);
      g.lineTo(ob.w * 0.58, 0);
      g.closePath();
      g.fill();
      // Subtle lit edge
      g.strokeStyle = "rgba(104, 212, 245, 0.14)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-ob.w * 0.42, -h + 26);
      g.lineTo(0, -h);
      g.lineTo(ob.w * 0.42, -h + 28);
      g.stroke();
      g.restore();
    }

    // Subtle cracks / vertical breaks in aqueduct
    g.fillStyle = "rgba(6, 26, 52, 0.45)";
    for (let i = 0; i < 14; i++) {
      const rx = 380 + rng() * 820;
      g.fillRect(rx, 340, 2 + rng() * 3, 28 + rng() * 14);
    }

    g.restore();
  })();

  // Midground Sanctuary Arch & Sunken Temple Ruins
  const midSanctuaryCanvas = makeLayerCanvas();
  (function buildMidSanctuary() {
    const g = midSanctuaryCanvas.getContext("2d");
    const rng = mulberry32(2026);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    // Lower chasm stone plinth / sunken sanctuary terrace
    drawMasonryWallPolygon(
      g,
      [
        [430, 680],
        [1170, 680],
        [1240, 960],
        [360, 960],
      ],
      rng,
      { rowH: 34, blockW: 68, toneBase: [16, 36, 58], edgeAlpha: 0.18, moss: false }
    );

    // Flanking Sanctuary Pylons
    drawMasonryWallPolygon(
      g,
      [
        [595, 250],
        [678, 250],
        [692, 695],
        [575, 695],
      ],
      rng,
      { rowH: 36, blockW: 54, toneBase: [20, 44, 70], edgeAlpha: 0.25 }
    );
    drawMasonryWallPolygon(
      g,
      [
        [922, 240],
        [1008, 240],
        [1030, 695],
        [908, 695],
      ],
      rng,
      { rowH: 36, blockW: 54, toneBase: [20, 44, 70], edgeAlpha: 0.25 }
    );

    // Carved fluted columns hugging the inner sanctuary arch
    drawCarvedColumn(g, 694, 300, 682, 42, rng, [24, 52, 82]);
    drawCarvedColumn(g, 906, 294, 682, 42, rng, [24, 52, 82]);

    // Monumental Archway Curve & Voussoir Keystone Blocks
    const archCX = 800;
    const archCY = 372;
    const innerR = 92;
    const outerR = 148;

    // Deep dark opening glow hint painted subtly behind arch
    const voidGrad = g.createRadialGradient(archCX, 490, 20, archCX, 470, 190);
    voidGrad.addColorStop(0, "rgba(18, 92, 130, 0.32)");
    voidGrad.addColorStop(0.55, "rgba(6, 34, 66, 0.55)");
    voidGrad.addColorStop(1, "rgba(2, 10, 24, 0.72)");
    g.fillStyle = voidGrad;
    g.beginPath();
    g.arc(archCX, archCY, innerR + 4, Math.PI, 0, false);
    g.lineTo(archCX + innerR + 4, 690);
    g.lineTo(archCX - innerR - 4, 690);
    g.closePath();
    g.fill();

    // Arch stone ring (voussoirs)
    const stones = 11;
    for (let i = 0; i < stones; i++) {
      const a0 = Math.PI + (Math.PI * i) / stones;
      const a1 = Math.PI + (Math.PI * (i + 1)) / stones;
      const isKeystone = i === 5;
      const or = isKeystone ? outerR + 18 : outerR + (rng() - 0.5) * 8;
      const ir = isKeystone ? innerR - 6 : innerR;
      g.beginPath();
      g.arc(archCX, archCY, or, a0 + 0.014, a1 - 0.014, false);
      g.arc(archCX, archCY, ir, a1 - 0.014, a0 + 0.014, true);
      g.closePath();

      const shade = isKeystone ? 36 : 24 + (rng() - 0.5) * 10;
      g.fillStyle = `rgb(${Math.round(shade)},${Math.round(shade + 26)},${Math.round(shade + 50)})`;
      g.fill();
      g.strokeStyle = "rgba(2, 9, 20, 0.75)";
      g.lineWidth = 2.2;
      g.stroke();

      // Lit upper rim highlight
      g.strokeStyle = "rgba(130, 228, 255, 0.25)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(archCX, archCY, or - 2, a0 + 0.03, a1 - 0.03, false);
      g.stroke();
    }

    // Broken diagonal lintel beam resting across top left pylon
    g.save();
    g.translate(652, 240);
    g.rotate(-0.07);
    drawMasonryWallPolygon(
      g,
      [
        [-84, -22],
        [106, -18],
        [98, 20],
        [-78, 24],
      ],
      rng,
      { rowH: 26, blockW: 48, toneBase: [26, 54, 84], edgeAlpha: 0.3 }
    );
    g.restore();

    // Fractured right crown parapet
    g.save();
    g.translate(966, 228);
    g.rotate(0.05);
    drawMasonryWallPolygon(
      g,
      [
        [-72, -16],
        [72, -24],
        [66, 18],
        [-64, 22],
      ],
      rng,
      { rowH: 26, blockW: 46, toneBase: [25, 52, 82], edgeAlpha: 0.28 }
    );
    g.restore();

    // Sunken concentric stone seal inside the arch upper opening
    const sealY = 398;
    const sealR = 52;
    g.save();
    g.translate(archCX, sealY);
    g.fillStyle = "rgba(16, 40, 66, 0.84)";
    g.beginPath();
    g.arc(0, 0, sealR, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(116, 214, 245, 0.22)";
    g.lineWidth = 2.4;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, sealR * 0.68, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, sealR * 0.36, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI * 2 * k) / 8;
      g.beginPath();
      g.moveTo(Math.cos(a) * sealR * 0.36, Math.sin(a) * sealR * 0.36);
      g.lineTo(Math.cos(a) * sealR * 0.94, Math.sin(a) * sealR * 0.94);
      g.stroke();
    }
    g.restore();

    // Sunken stone steps leading down toward the center chasm
    const stepCount = 6;
    for (let i = 0; i < stepCount; i++) {
      const sw = 230 + i * 54;
      const sy = 640 + i * 24;
      const sh = 24;
      drawMasonryWallPolygon(
        g,
        [
          [800 - sw * 0.5, sy],
          [800 + sw * 0.5, sy],
          [800 + sw * 0.5 + 14, sy + sh],
          [800 - sw * 0.5 - 14, sy + sh],
        ],
        rng,
        {
          rowH: 22,
          blockW: 56,
          toneBase: [24 - i * 1.4, 52 - i * 2, 78 - i * 2.5],
          edgeAlpha: 0.28,
          moss: false,
        }
      );
      // Soft top sheen highlight on each step lip
      g.fillStyle = "rgba(125, 224, 255, 0.12)";
      g.fillRect(800 - sw * 0.5, sy, sw, 3);
    }

    g.restore();
  })();

  // Recessed left & right wall alcoves (positioned cleanly above coral shelf crowns)
  const leftAlcoves = [
    { x: 112, y: 172, w: 68, h: 118 },
    { x: 248, y: 354, w: 72, h: 118 },
    { x: 358, y: 548, w: 66, h: 110 },
  ];
  const rightAlcoves = [
    { x: 1318, y: 136, w: 66, h: 116 },
    { x: 1214, y: 334, w: 72, h: 116 },
    { x: 1114, y: 526, w: 66, h: 108 },
  ];

  // Left & Right Towering Ancient Walls (closer canyon plane)
  const mainWallsCanvas = makeLayerCanvas();
  (function buildMainWalls() {
    const g = mainWallsCanvas.getContext("2d");
    const rng = mulberry32(4207);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    // LEFT ANCIENT CITADEL WALL
    drawMasonryWallPolygon(
      g,
      [
        [-150, -90],
        [152, -90],
        [176, 86],
        [248, 128],
        [258, 220],
        [330, 260],
        [342, 330],
        [432, 368],
        [452, 505],
        [520, 560],
        [548, 705],
        [635, 765],
        [650, 980],
        [-150, 980],
      ],
      rng,
      { rowH: 42, blockW: 78, toneBase: [18, 40, 66], edgeAlpha: 0.24, moss: true }
    );

    // Recessed vertical alcove panels on left ancient wall
    for (const a of leftAlcoves) {
      g.fillStyle = "rgba(4, 14, 28, 0.78)";
      g.beginPath();
      g.arc(a.x + a.w * 0.5, a.y + a.w * 0.5, a.w * 0.5, Math.PI, 0, false);
      g.lineTo(a.x + a.w, a.y + a.h);
      g.lineTo(a.x, a.y + a.h);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(116, 214, 245, 0.24)";
      g.lineWidth = 2.2;
      g.stroke();
      // Interior beveled stone frame
      g.strokeStyle = "rgba(1, 6, 16, 0.6)";
      g.lineWidth = 4;
      g.strokeRect(a.x + 8, a.y + a.w * 0.5, a.w - 16, a.h - a.w * 0.5 - 6);
    }

    // Carved left wall buttress pillar
    drawCarvedColumn(g, 206, 118, 705, 48, rng, [20, 44, 72]);

    // RIGHT ANCIENT CITADEL WALL
    drawMasonryWallPolygon(
      g,
      [
        [1418, -90],
        [1760, -90],
        [1760, 980],
        [956, 980],
        [988, 755],
        [1066, 680],
        [1092, 540],
        [1168, 485],
        [1182, 345],
        [1262, 280],
        [1278, 175],
        [1358, 112],
        [1392, 22],
      ],
      rng,
      { rowH: 42, blockW: 78, toneBase: [18, 40, 66], edgeAlpha: 0.24, moss: true }
    );

    // Recessed right wall alcoves
    for (const a of rightAlcoves) {
      g.fillStyle = "rgba(4, 14, 28, 0.78)";
      g.beginPath();
      g.arc(a.x + a.w * 0.5, a.y + a.w * 0.5, a.w * 0.5, Math.PI, 0, false);
      g.lineTo(a.x + a.w, a.y + a.h);
      g.lineTo(a.x, a.y + a.h);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(116, 214, 245, 0.24)";
      g.lineWidth = 2.2;
      g.stroke();
      g.strokeStyle = "rgba(1, 6, 16, 0.6)";
      g.lineWidth = 4;
      g.strokeRect(a.x + 8, a.y + a.w * 0.5, a.w - 16, a.h - a.w * 0.5 - 6);
    }

    // Carved right wall buttress pillar
    drawCarvedColumn(g, 1398, 92, 685, 50, rng, [20, 44, 72]);

    // Fallen ancient fluted pillar resting diagonally across the right mid-lower wall
    g.save();
    g.translate(1095, 622);
    g.rotate(0.46);
    drawCarvedColumn(g, 0, -90, 92, 38, rng, [26, 56, 86]);
    g.restore();

    // Carved ancient frieze bands wrapping both walls
    function drawFrieze(x, y, w, count) {
      g.save();
      g.fillStyle = "rgba(10, 26, 48, 0.65)";
      g.fillRect(x, y, w, 24);
      g.strokeStyle = "rgba(120, 218, 248, 0.18)";
      g.lineWidth = 1.4;
      g.strokeRect(x, y, w, 24);
      const step = w / count;
      for (let i = 0; i < count; i++) {
        const fx = x + i * step + step * 0.2;
        g.strokeRect(fx, y + 6, step * 0.6, 12);
      }
      g.restore();
    }
    drawFrieze(30, 344, 290, 10);
    drawFrieze(1235, 314, 315, 11);

    g.restore();
  })();

  // Foreground dark reef framing corners
  const fgFrameCanvas = makeLayerCanvas();
  (function buildFgFrame() {
    const g = fgFrameCanvas.getContext("2d");
    const rng = mulberry32(8831);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    // Bottom-left craggy ledge silhouette
    const leftRock = [
      [-150, 980],
      [-150, 690],
      [-40, 712],
      [64, 742],
      [158, 765],
      [256, 812],
      [352, 838],
      [445, 882],
      [525, 980],
    ];
    g.fillStyle = "#040d1d";
    g.beginPath();
    g.moveTo(leftRock[0][0], leftRock[0][1]);
    for (const [px, py] of leftRock) g.lineTo(px, py);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(74, 226, 220, 0.2)";
    g.lineWidth = 2.4;
    g.beginPath();
    for (let i = 1; i < leftRock.length - 1; i++) {
      const [px, py] = leftRock[i];
      if (i === 1) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();

    // Bottom-right craggy ledge silhouette
    const rightRock = [
      [1055, 980],
      [1132, 875],
      [1235, 830],
      [1332, 795],
      [1428, 742],
      [1536, 708],
      [1760, 668],
      [1760, 980],
    ];
    g.fillStyle = "#040d1d";
    g.beginPath();
    g.moveTo(rightRock[0][0], rightRock[0][1]);
    for (const [px, py] of rightRock) g.lineTo(px, py);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(255, 134, 178, 0.18)";
    g.lineWidth = 2.4;
    g.beginPath();
    for (let i = 1; i < rightRock.length - 1; i++) {
      const [px, py] = rightRock[i];
      if (i === 1) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();

    // Subtle weathered foreground stone chunks
    for (let i = 0; i < 6; i++) {
      const sx = i < 3 ? 20 + i * 110 : 1220 + (i - 3) * 115;
      const sy = 835 + rng() * 50;
      g.fillStyle = "rgba(10, 26, 48, 0.7)";
      g.beginPath();
      g.ellipse(sx, sy, 28 + rng() * 22, 12 + rng() * 8, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
      g.fill();
    }

    g.restore();
  })();

  // =========================================================================
  // ANCIENT GLOWING RUNES
  // =========================================================================

  const runes = [
    // Central sanctuary seal (big concentric glyph)
    { x: 800, y: 398, type: "seal", size: 46, phase: 0.0, layer: "mid", sec: false },
    // Left sanctuary pylon vertical glyphs
    { x: 636, y: 332, type: "diamond", size: 17, phase: 0.8, layer: "mid", sec: false },
    { x: 636, y: 396, type: "wave", size: 17, phase: 1.4, layer: "mid", sec: true },
    { x: 636, y: 462, type: "eye", size: 18, phase: 2.1, layer: "mid", sec: false },
    { x: 636, y: 530, type: "trident", size: 18, phase: 2.8, layer: "mid", sec: false },
    // Right sanctuary pylon vertical glyphs
    { x: 966, y: 326, type: "diamond", size: 17, phase: 1.1, layer: "mid", sec: false },
    { x: 966, y: 392, type: "wave", size: 17, phase: 1.9, layer: "mid", sec: true },
    { x: 966, y: 458, type: "eye", size: 18, phase: 2.6, layer: "mid", sec: false },
    { x: 966, y: 526, type: "trident", size: 18, phase: 3.3, layer: "mid", sec: false },
    // Left main wall runes (centered cleanly inside recessed alcoves above coral crowns)
    { x: 146, y: 230, type: "spiral", size: 22, phase: 0.4, layer: "wall", sec: false },
    { x: 284, y: 410, type: "eye", size: 23, phase: 1.7, layer: "wall", sec: true },
    { x: 391, y: 602, type: "diamond", size: 20, phase: 2.5, layer: "wall", sec: false },
    { x: 76, y: 422, type: "trident", size: 20, phase: 3.6, layer: "wall", sec: false },
    { x: 148, y: 588, type: "wave", size: 22, phase: 4.1, layer: "wall", sec: false },
    // Right main wall runes (centered cleanly inside recessed alcoves above coral crowns)
    { x: 1351, y: 194, type: "spiral", size: 22, phase: 0.9, layer: "wall", sec: true },
    { x: 1250, y: 390, type: "eye", size: 23, phase: 2.2, layer: "wall", sec: false },
    { x: 1147, y: 580, type: "diamond", size: 20, phase: 3.1, layer: "wall", sec: false },
    { x: 1475, y: 410, type: "trident", size: 21, phase: 4.4, layer: "wall", sec: false },
    { x: 1405, y: 572, type: "wave", size: 22, phase: 5.0, layer: "wall", sec: true },
  ];

  function drawRuneShape(g, r) {
    const s = r.size;
    g.beginPath();
    switch (r.type) {
      case "seal":
        g.arc(0, 0, s, 0, Math.PI * 2);
        g.moveTo(s * 0.68, 0);
        g.arc(0, 0, s * 0.68, 0, Math.PI * 2);
        g.moveTo(s * 0.34, 0);
        g.arc(0, 0, s * 0.34, 0, Math.PI * 2);
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          g.moveTo(Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.34);
          g.lineTo(Math.cos(a) * s * 0.96, Math.sin(a) * s * 0.96);
        }
        break;
      case "diamond":
        g.moveTo(0, -s);
        g.lineTo(s * 0.68, 0);
        g.lineTo(0, s);
        g.lineTo(-s * 0.68, 0);
        g.closePath();
        g.moveTo(0, -s * 0.42);
        g.lineTo(s * 0.28, 0);
        g.lineTo(0, s * 0.42);
        g.lineTo(-s * 0.28, 0);
        g.closePath();
        break;
      case "wave":
        g.moveTo(-s * 0.85, -s * 0.36);
        g.bezierCurveTo(-s * 0.35, -s * 0.82, s * 0.35, s * 0.12, s * 0.85, -s * 0.36);
        g.moveTo(-s * 0.85, s * 0.08);
        g.bezierCurveTo(-s * 0.35, -s * 0.38, s * 0.35, s * 0.56, s * 0.85, s * 0.08);
        g.moveTo(-s * 0.65, s * 0.52);
        g.bezierCurveTo(-s * 0.2, s * 0.16, s * 0.2, s * 0.88, s * 0.65, s * 0.52);
        break;
      case "eye":
        g.moveTo(-s * 0.92, 0);
        g.quadraticCurveTo(0, -s * 0.72, s * 0.92, 0);
        g.quadraticCurveTo(0, s * 0.72, -s * 0.92, 0);
        g.moveTo(s * 0.28, 0);
        g.arc(0, 0, s * 0.28, 0, Math.PI * 2);
        g.moveTo(0, -s * 0.92);
        g.lineTo(0, -s * 0.48);
        g.moveTo(0, s * 0.48);
        g.lineTo(0, s * 0.92);
        break;
      case "trident":
        g.moveTo(0, s * 0.92);
        g.lineTo(0, -s * 0.92);
        g.moveTo(-s * 0.58, -s * 0.68);
        g.lineTo(-s * 0.58, -s * 0.08);
        g.quadraticCurveTo(0, s * 0.16, s * 0.58, -s * 0.08);
        g.lineTo(s * 0.58, -s * 0.68);
        g.moveTo(-s * 0.32, s * 0.56);
        g.lineTo(s * 0.32, s * 0.56);
        break;
      case "spiral":
        for (let t = 0; t <= 26; t++) {
          const ang = t * 0.48;
          const rad = (t / 26) * s * 0.85;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (t === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        break;
    }
  }

  function renderRunes(layerName, time, px, py) {
    ctx.save();
    ctx.translate(px, py);
    for (const r of runes) {
      if (r.layer !== layerName) continue;
      const breath = 0.48 + 0.32 * Math.sin(time * 1.15 + r.phase);
      const wake = pulseEnergyAt(r.x, r.y);
      const glow = clamp((breath + wake * 0.95) * activeMood.glowBoost, 0.25, 1.55);
      const col = r.sec ? activeMood.runeSecondary : activeMood.runePrimary;

      // Wide ambient halo
      drawGlow(ctx, r.x, r.y, r.size * (2.6 + wake * 1.4), col, glow * 0.28);

      // Crisp etched glyph stroke
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.strokeStyle = rgba(col, glow * 0.48);
      ctx.lineWidth = r.type === "seal" ? 6.2 : 5.2;
      drawRuneShape(ctx, r);
      ctx.stroke();

      ctx.strokeStyle = rgba(lerpRGB(col, [245, 255, 255], 0.55), glow * 0.85);
      ctx.lineWidth = r.type === "seal" ? 2.1 : 1.9;
      drawRuneShape(ctx, r);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  // =========================================================================
  // GLOWING CORAL SHELVES & PROCEDURAL FLORA
  // =========================================================================

  // Six cascading main coral shelves jutting from the ancient walls + 2 fg edges
  // Intentional color themes create warm-vs-cool focal harmony against deep-blue water
  const shelfDefs = [
    // Left upper — cool bioluminescent cyan & seafoam
    { id: "L1", side: 1, x: 175, y: 318, w: 295, h: 48, seed: 11, layer: "wall", theme: [0, 3, 5, 0] },
    // Left middle (hero glowing shelf) — warm glowing rose-coral & peach
    { id: "L2", side: 1, x: 268, y: 512, w: 342, h: 56, seed: 23, layer: "wall", theme: [1, 2, 1, 0] },
    // Left lower — electric violet & aqua
    { id: "L3", side: 1, x: 355, y: 716, w: 330, h: 58, seed: 37, layer: "wall", theme: [4, 0, 1, 4] },
    // Right upper — luminous seafoam & cerulean
    { id: "R1", side: -1, x: 1418, y: 276, w: 290, h: 46, seed: 49, layer: "wall", theme: [5, 0, 3, 5] },
    // Right middle (hero glowing shelf) — warm amber-peach & rose-magenta
    { id: "R2", side: -1, x: 1326, y: 472, w: 352, h: 56, seed: 61, layer: "wall", theme: [2, 1, 4, 2] },
    // Right lower — electric aqua & violet-rose
    { id: "R3", side: -1, x: 1236, y: 678, w: 342, h: 58, seed: 73, layer: "wall", theme: [0, 4, 5, 1] },
    // Foreground subtle shelves
    { id: "FL", side: 1, x: 52, y: 752, w: 265, h: 44, seed: 89, layer: "fg", theme: [0, 5, 3, 0] },
    { id: "FR", side: -1, x: 1542, y: 726, w: 265, h: 44, seed: 97, layer: "fg", theme: [1, 4, 2, 1] },
  ];

  // Build deterministic flora data for every coral shelf
  function buildShelfFlora(shelf) {
    const rng = mulberry32(shelf.seed * 7919);
    const pickCol = () => shelf.theme[Math.floor(rng() * shelf.theme.length)];
    const items = [];
    const startX = shelf.side === 1 ? shelf.x - shelf.w * 0.14 : shelf.x - shelf.w * 0.86;
    const endX = shelf.side === 1 ? shelf.x + shelf.w * 0.86 : shelf.x + shelf.w * 0.14;

    // 1. Overlapping glowing plate / shelf corals (Montipora tiers)
    const plates = shelf.layer === "fg" ? 4 : 6 + Math.floor(rng() * 3);
    for (let i = 0; i < plates; i++) {
      const t = (i + 0.1 + rng() * 0.8) / plates;
      const px = lerp(startX, endX, t);
      const py = shelf.y + (rng() - 0.35) * 16 + i * 2.1;
      items.push({
        kind: "plate",
        x: px,
        y: py,
        rx: 28 + rng() * 44,
        ry: 9 + rng() * 11,
        tilt: (rng() - 0.5) * 0.18 + (shelf.side * -0.05),
        scallops: 6 + Math.floor(rng() * 5),
        paletteIdx: i === 0 ? shelf.theme[0] : pickCol(),
        phase: rng() * Math.PI * 2,
      });
    }

    // 2. Branching staghorn corals
    const staghorns = shelf.layer === "fg" ? 2 : 3 + Math.floor(rng() * 2);
    for (let i = 0; i < staghorns; i++) {
      const t = 0.12 + rng() * 0.78;
      items.push({
        kind: "staghorn",
        x: lerp(startX, endX, t),
        y: shelf.y - 2 + rng() * 8,
        height: 44 + rng() * 46,
        angle: -Math.PI * 0.5 + (rng() - 0.5) * 0.36 + shelf.side * 0.12,
        paletteIdx: pickCol(),
        phase: rng() * Math.PI * 2,
        seed: Math.floor(rng() * 100000),
      });
    }

    // 3. Translucent sea fans (gorgonians)
    const fans = shelf.layer === "fg" ? 2 : 2 + Math.floor(rng() * 2);
    for (let i = 0; i < fans; i++) {
      const t = 0.16 + rng() * 0.72;
      items.push({
        kind: "fan",
        x: lerp(startX, endX, t),
        y: shelf.y + 4,
        height: 50 + rng() * 50,
        spread: 0.65 + rng() * 0.45,
        paletteIdx: pickCol(),
        phase: rng() * Math.PI * 2,
        seed: Math.floor(rng() * 100000),
      });
    }

    // 4. Bioluminescent tube sponges
    const tubes = shelf.layer === "fg" ? 2 : 3 + Math.floor(rng() * 2);
    for (let i = 0; i < tubes; i++) {
      const t = 0.08 + rng() * 0.82;
      const baseX = lerp(startX, endX, t);
      const count = 2 + Math.floor(rng() * 3);
      const stalks = [];
      for (let s = 0; s < count; s++) {
        stalks.push({
          dx: (s - (count - 1) * 0.5) * (9 + rng() * 5),
          h: 24 + rng() * 36,
          r: 5 + rng() * 4.5,
          lean: (rng() - 0.5) * 0.35 + shelf.side * 0.08,
        });
      }
      items.push({
        kind: "tubes",
        x: baseX,
        y: shelf.y + 2,
        stalks,
        paletteIdx: pickCol(),
        phase: rng() * Math.PI * 2,
      });
    }

    // 5. Undulating anemones
    const anemones = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < anemones; i++) {
      const t = 0.15 + rng() * 0.72;
      items.push({
        kind: "anemone",
        x: lerp(startX, endX, t),
        y: shelf.y + 1 + rng() * 6,
        tentacles: 9 + Math.floor(rng() * 6),
        len: 20 + rng() * 22,
        paletteIdx: pickCol(),
        phase: rng() * Math.PI * 2,
      });
    }

    // 6. Hanging glowing bell polyps beneath the coral ledge
    const bells = shelf.layer === "fg" ? 3 : 5 + Math.floor(rng() * 4);
    for (let i = 0; i < bells; i++) {
      const t = 0.12 + rng() * 0.78;
      items.push({
        kind: "bell",
        x: lerp(startX, endX, t),
        y: shelf.y + shelf.h * 0.62 + rng() * 14,
        len: 14 + rng() * 34,
        r: 4 + rng() * 5,
        paletteIdx: pickCol(),
        phase: rng() * Math.PI * 2,
      });
    }

    // 7. Gentle kelp ribbons near the outer wall edge
    if (shelf.layer === "fg" || shelf.id === "L2" || shelf.id === "R2" || shelf.id === "L3" || shelf.id === "R3") {
      const kelpCount = shelf.layer === "fg" ? 3 : 2;
      for (let i = 0; i < kelpCount; i++) {
        const kx = shelf.side === 1 ? startX + 26 + rng() * 72 : endX - 26 - rng() * 72;
        items.push({
          kind: "kelp",
          x: kx,
          y: shelf.y + 6,
          height: shelf.layer === "fg" ? 130 + rng() * 90 : 95 + rng() * 75,
          phase: rng() * Math.PI * 2,
          paletteIdx: i % 2 === 0 ? shelf.theme[0] : 5,
        });
      }
    }

    return items;
  }

  const shelves = shelfDefs.map((s) => ({
    ...s,
    flora: buildShelfFlora(s),
    // Generate organic scalloped shelf stone contour
    contour: (() => {
      const rng = mulberry32(s.seed * 313);
      const pts = [];
      const x0 = s.side === 1 ? s.x - s.w * 0.25 : s.x - s.w * 0.92;
      const x1 = s.side === 1 ? s.x + s.w * 0.92 : s.x + s.w * 0.25;
      const topSteps = 8;
      for (let i = 0; i <= topSteps; i++) {
        const t = i / topSteps;
        pts.push([lerp(x0, x1, t), s.y + Math.sin(t * Math.PI) * -4 + (rng() - 0.5) * 7]);
      }
      // Curved tapering underside rock wedge
      const botSteps = 7;
      for (let i = botSteps; i >= 0; i--) {
        const t = i / botSteps;
        const arch = s.side === 1 ? Math.pow(1 - t, 0.72) : Math.pow(t, 0.72);
        const by = s.y + s.h * (0.35 + arch * 1.15) + (rng() - 0.5) * 10;
        pts.push([lerp(x0, x1, t), by]);
      }
      return { pts, x0, x1 };
    })(),
  }));

  function drawStaghornBranch(g, x, y, len, angle, depth, col, time, phase, swayAmt) {
    if (depth <= 0 || len < 6) return;
    const sway = Math.sin(time * 1.3 + phase + depth * 0.8) * swayAmt;
    const a = angle + sway;
    const nx = x + Math.cos(a) * len;
    const ny = y + Math.sin(a) * len;

    g.strokeStyle = rgba(col, 0.72 + (3 - depth) * 0.08);
    g.lineWidth = Math.max(1.8, depth * 2.25);
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      (x + nx) * 0.5 + Math.cos(a + Math.PI * 0.5) * len * 0.12,
      (y + ny) * 0.5 + Math.sin(a + Math.PI * 0.5) * len * 0.12,
      nx,
      ny
    );
    g.stroke();

    // Glowing rounded polyp tip at terminal branch
    if (depth === 1) {
      g.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.55), 0.92);
      g.beginPath();
      g.arc(nx, ny, 2.8, 0, Math.PI * 2);
      g.fill();
    } else {
      // Subtle glowing polyp buds along branch midpoint
      if (depth === 2) {
        g.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.45), 0.7);
        g.beginPath();
        g.arc((x + nx) * 0.5, (y + ny) * 0.5, 1.8, 0, Math.PI * 2);
        g.fill();
      }
      const spread = 0.42 + (depth === 3 ? 0.12 : 0.05);
      drawStaghornBranch(g, nx, ny, len * 0.72, a - spread, depth - 1, col, time, phase + 0.5, swayAmt * 1.25);
      drawStaghornBranch(g, nx, ny, len * 0.74, a + spread * 0.92, depth - 1, col, time, phase + 1.1, swayAmt * 1.25);
      if (depth >= 3) {
        drawStaghornBranch(g, nx, ny, len * 0.62, a + 0.05, depth - 2, col, time, phase + 2.2, swayAmt * 1.2);
      }
    }
  }

  function drawSeaFan(g, x, y, h, spread, col, time, phase, seed) {
    const rng = mulberry32(seed);
    const sway = Math.sin(time * 0.95 + phase) * 0.09;
    g.save();
    g.translate(x, y);
    g.rotate(sway);

    const rays = 5;
    for (let i = 0; i < rays; i++) {
      const t = i / (rays - 1) - 0.5;
      const baseAngle = -Math.PI * 0.5 + t * spread;
      const rLen = h * (0.72 + (1 - Math.abs(t) * 1.4) * 0.34);
      const ex = Math.cos(baseAngle) * rLen;
      const ey = Math.sin(baseAngle) * rLen;

      g.strokeStyle = rgba(col, 0.54);
      g.lineWidth = 2.1;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(ex * 0.42 + Math.sin(time + i) * 5, ey * 0.6, ex, ey);
      g.stroke();

      // Delicate lacy cross filaments
      for (let k = 1; k <= 4; k++) {
        const kt = k / 5;
        const bx = ex * kt;
        const by = ey * kt;
        const twigLen = 8 + rng() * 11;
        g.strokeStyle = rgba(lerpRGB(col, [255, 255, 255], 0.35), 0.38);
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(
          bx + Math.cos(baseAngle - 0.72) * twigLen,
          by + Math.sin(baseAngle - 0.72) * twigLen
        );
        g.moveTo(bx, by);
        g.lineTo(
          bx + Math.cos(baseAngle + 0.72) * twigLen,
          by + Math.sin(baseAngle + 0.72) * twigLen
        );
        g.stroke();
      }
    }
    g.restore();
  }

  function renderCoralShelf(shelf, time, px, py) {
    ctx.save();
    ctx.translate(px, py);

    // 1. Cast soft downward bounce glow onto the ancient wall behind/below the shelf
    const shelfMidX = (shelf.contour.x0 + shelf.contour.x1) * 0.5;
    const dominantCol = activeMood.coralPalette[shelf.flora[0].paletteIdx];
    const pulseE = pulseEnergyAt(shelfMidX, shelf.y);
    const bounceAlpha = clamp((0.2 + pulseE * 0.25) * activeMood.glowBoost, 0.14, 0.6);
    drawGlow(ctx, shelfMidX, shelf.y + 8, shelf.w * 0.68, dominantCol, bounceAlpha);

    // 2. Render kelp behind the rock ledge
    for (const item of shelf.flora) {
      if (item.kind !== "kelp") continue;
      const col = activeMood.coralPalette[item.paletteIdx];
      const grad = ctx.createLinearGradient(item.x, item.y, item.x, item.y - item.height);
      grad.addColorStop(0, "rgba(8, 36, 48, 0.88)");
      grad.addColorStop(0.65, rgba(lerpRGB([16, 86, 98], col, 0.35), 0.75));
      grad.addColorStop(1, rgba(col, 0.55));
      ctx.strokeStyle = grad;
      ctx.lineWidth = shelf.layer === "fg" ? 8 : 5.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      const segs = 12;
      for (let s = 0; s <= segs; s++) {
        const st = s / segs;
        const sway =
          Math.sin(time * 1.1 + item.phase + st * 3.1) * st * 22 +
          pointer.x * st * 8;
        const kx = item.x + sway;
        const ky = item.y - st * item.height;
        if (s === 0) ctx.moveTo(kx, ky);
        else ctx.lineTo(kx, ky);
      }
      ctx.stroke();

      // Delicate translucent kelp leaf blades along the stem
      for (let s = 2; s < segs - 1; s += 2) {
        const st = s / segs;
        const sway =
          Math.sin(time * 1.1 + item.phase + st * 3.1) * st * 22 +
          pointer.x * st * 8;
        const kx = item.x + sway;
        const ky = item.y - st * item.height;
        const side = s % 4 === 0 ? 1 : -1;
        const leafLen = (shelf.layer === "fg" ? 26 : 19) * (1 - st * 0.35);
        ctx.fillStyle = rgba(lerpRGB([16, 86, 98], col, 0.42), 0.48);
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.quadraticCurveTo(
          kx + side * leafLen * 0.65,
          ky - leafLen * 0.4,
          kx + side * leafLen,
          ky - leafLen * 0.05
        );
        ctx.quadraticCurveTo(
          kx + side * leafLen * 0.55,
          ky + leafLen * 0.25,
          kx,
          ky
        );
        ctx.fill();
      }
    }

    // 3. Draw back coral flora (sea fans, staghorns)
    for (const item of shelf.flora) {
      const col = activeMood.coralPalette[item.paletteIdx];
      const itemPulse = pulseEnergyAt(item.x, item.y);
      const glowA = clamp((0.28 + 0.1 * Math.sin(time * 1.8 + item.phase) + itemPulse * 0.45) * activeMood.glowBoost, 0.15, 0.9);
      if (item.kind === "fan") {
        drawGlow(ctx, item.x, item.y - item.height * 0.55, item.height * 0.75, col, glowA * 0.45);
        drawSeaFan(ctx, item.x, item.y, item.height, item.spread, col, time, item.phase, item.seed);
      } else if (item.kind === "staghorn") {
        drawGlow(ctx, item.x, item.y - item.height * 0.65, item.height * 0.82, col, glowA * 0.52);
        drawStaghornBranch(ctx, item.x, item.y, item.height * 0.48, item.angle, 3, col, time, item.phase, 0.055);
      }
    }

    // 4. Sculpted rock shelf ledge body
    const { pts } = shelf.contour;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();

    const rockGrad = ctx.createLinearGradient(0, shelf.y - 8, 0, shelf.y + shelf.h * 1.45);
    rockGrad.addColorStop(0, rgbStr(lerpRGB(activeMood.wallTint, [62, 138, 178], 0.34)));
    rockGrad.addColorStop(0.32, rgbStr(activeMood.wallTint));
    rockGrad.addColorStop(1, "rgba(2, 9, 22, 0.96)");
    ctx.fillStyle = rockGrad;
    ctx.fill();

    // Soft caustic/light sand drift cap across shelf top
    ctx.strokeStyle = rgba(activeMood.causticColor, 0.3 + pulseE * 0.25);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();

    // 5. Glowing scalloped shelf / plate corals jutting across the rim
    for (const item of shelf.flora) {
      if (item.kind !== "plate") continue;
      const col = activeMood.coralPalette[item.paletteIdx];
      const itemPulse = pulseEnergyAt(item.x, item.y);
      const shimmer = 0.72 + 0.18 * Math.sin(time * 1.4 + item.phase) + itemPulse * 0.55;

      // Ambient downward/rim bloom
      drawGlow(ctx, item.x, item.y, item.rx * 1.45, col, clamp(shimmer * 0.26 * activeMood.glowBoost, 0.1, 0.7));

      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.tilt);

      // Dark underside lip shadow for 3D shelf thickness
      ctx.fillStyle = rgbStr(lerpRGB([4, 14, 30], col, 0.22));
      ctx.beginPath();
      ctx.ellipse(0, 5.5, item.rx * 0.96, item.ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous top plate body with scalloped ruffled edge
      const pGrad = ctx.createRadialGradient(0, -item.ry * 0.25, 2, 0, 0, item.rx);
      pGrad.addColorStop(0, rgba(lerpRGB(col, [255, 255, 255], 0.38), 0.9));
      pGrad.addColorStop(0.62, rgba(col, 0.85));
      pGrad.addColorStop(1, rgba(lerpRGB(col, [12, 36, 62], 0.55), 0.92));
      ctx.fillStyle = pGrad;

      ctx.beginPath();
      const segs = item.scallops * 4;
      for (let s = 0; s <= segs; s++) {
        const a = (Math.PI * 2 * s) / segs;
        const ruffle = 1 + 0.12 * Math.sin(a * item.scallops);
        const rx = Math.cos(a) * item.rx * ruffle;
        const ry = Math.sin(a) * item.ry * ruffle;
        if (s === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();

      // Electric glowing rim edge
      ctx.strokeStyle = rgba(lerpRGB(col, [255, 255, 255], 0.65), clamp(0.65 + shimmer * 0.3, 0.5, 1));
      ctx.lineWidth = 2.1;
      ctx.stroke();

      // Subtle concentric growth ridge
      ctx.strokeStyle = rgba([255, 255, 255], 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, -1, item.rx * 0.58, item.ry * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    // 6. Tube sponges & undulating anemones perched on the shelf
    for (const item of shelf.flora) {
      const col = activeMood.coralPalette[item.paletteIdx];
      const itemPulse = pulseEnergyAt(item.x, item.y);
      const glow = clamp((0.62 + 0.24 * Math.sin(time * 2.1 + item.phase) + itemPulse * 0.6) * activeMood.glowBoost, 0.3, 1.3);

      if (item.kind === "tubes") {
        for (const st of item.stalks) {
          const sx = item.x + st.dx;
          const sway = Math.sin(time * 1.45 + item.phase + st.dx * 0.1) * 3.5;
          const tx = sx + Math.sin(st.lean) * st.h + sway;
          const ty = item.y - st.h;

          const tGrad = ctx.createLinearGradient(sx, item.y, tx, ty);
          tGrad.addColorStop(0, rgbStr(lerpRGB([8, 22, 42], col, 0.28)));
          tGrad.addColorStop(0.7, rgba(col, 0.85));
          tGrad.addColorStop(1, rgba(lerpRGB(col, [255, 255, 255], 0.55), 0.95));

          ctx.strokeStyle = tGrad;
          ctx.lineWidth = st.r * 2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(sx, item.y);
          ctx.quadraticCurveTo((sx + tx) * 0.5, item.y - st.h * 0.55, tx, ty);
          ctx.stroke();

          // Dark hollow sponge mouth rimmed in bright glow
          ctx.fillStyle = "rgba(4, 16, 30, 0.72)";
          ctx.beginPath();
          ctx.ellipse(tx, ty, st.r * 0.82, st.r * 0.45, st.lean * 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = rgba(lerpRGB(col, [255, 255, 255], 0.75), clamp(glow * 0.85, 0.4, 1));
          ctx.lineWidth = 1.6;
          ctx.stroke();

          drawGlow(ctx, tx, ty, st.r * 4.4, col, clamp(glow * 0.24, 0.08, 0.5));
        }
      } else if (item.kind === "anemone") {
        for (let t = 0; t < item.tentacles; t++) {
          const frac = t / (item.tentacles - 1) - 0.5;
          const a = -Math.PI * 0.5 + frac * 1.45;
          const sway = Math.sin(time * 2.2 + item.phase + t * 0.65) * 6;
          const ex = item.x + Math.cos(a) * item.len + sway;
          const ey = item.y + Math.sin(a) * item.len;
          ctx.strokeStyle = rgba(col, 0.72);
          ctx.lineWidth = 2.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(item.x + frac * 12, item.y + 2);
          ctx.quadraticCurveTo(item.x + frac * 18 + sway * 0.4, item.y - item.len * 0.5, ex, ey);
          ctx.stroke();

          ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.72), 0.95);
          ctx.beginPath();
          ctx.arc(ex, ey, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        drawGlow(ctx, item.x, item.y - item.len * 0.5, item.len * 1.35, col, clamp(glow * 0.25, 0.08, 0.5));
      } else if (item.kind === "bell") {
        const sway = Math.sin(time * 1.3 + item.phase) * 5;
        const bx = item.x + sway;
        const by = item.y + item.len;
        ctx.strokeStyle = rgba(col, 0.35);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - 4);
        ctx.quadraticCurveTo(item.x + sway * 0.4, item.y + item.len * 0.5, bx, by);
        ctx.stroke();

        drawGlow(ctx, bx, by + 2, item.r * 5.2, col, clamp(glow * 0.34, 0.1, 0.68));
        ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.55), 0.92);
        ctx.beginPath();
        ctx.arc(bx, by, item.r, Math.PI, 0, false);
        ctx.lineTo(bx + item.r, by + item.r * 0.45);
        ctx.quadraticCurveTo(bx, by + item.r * 0.85, bx - item.r, by + item.r * 0.45);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // AMBIENT LIFE: JELLYFISH, SCHOOLING FISH, BUBBLES, PLANKTON
  // =========================================================================

  const jellyfish = [
    { x: 675, y: 245, r: 22, speedY: 0.45, driftX: 28, phase: 0.2, tentCount: 6, depth: 0.55 },
    { x: 912, y: 345, r: 16, speedY: 0.55, driftX: 22, phase: 2.4, tentCount: 5, depth: 0.42 },
    { x: 798, y: 175, r: 28, speedY: 0.36, driftX: 36, phase: 4.1, tentCount: 7, depth: 0.68 },
  ];

  function renderJellyfish(time, px, py) {
    ctx.save();
    for (const j of jellyfish) {
      const pulse = Math.sin(time * 1.45 + j.phase);
      const squash = 0.86 + pulse * 0.14;
      const stretch = 1.08 - pulse * 0.1;
      const x = j.x + Math.sin(time * 0.32 + j.phase) * j.driftX + px * j.depth;
      const y = j.y + Math.sin(time * j.speedY + j.phase * 1.4) * 26 + py * j.depth;
      const tilt = Math.cos(time * 0.32 + j.phase) * 0.14;
      const col = activeMood.jellyColor;

      drawGlow(ctx, x, y, j.r * 3.4, col, 0.22 * activeMood.glowBoost);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      // Trailing translucent sinuous tentacles
      for (let t = 0; t < j.tentCount; t++) {
        const tx = ((t / (j.tentCount - 1)) - 0.5) * j.r * 1.35;
        const len = j.r * (2.6 + (t % 2) * 1.15);
        ctx.strokeStyle = rgba(col, 0.38);
        ctx.lineWidth = t === Math.floor(j.tentCount / 2) ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(tx, j.r * 0.28);
        const segs = 9;
        for (let s = 1; s <= segs; s++) {
          const st = s / segs;
          const sx = tx + Math.sin(time * 2.2 - st * 4.5 + t + j.phase) * (8 * st + 2);
          const sy = j.r * 0.28 + st * len;
          ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // Translucent dome bell
      ctx.save();
      ctx.scale(squash, stretch);
      const bellGrad = ctx.createRadialGradient(0, -j.r * 0.25, 2, 0, 0, j.r * 1.1);
      bellGrad.addColorStop(0, rgba([240, 252, 255], 0.52));
      bellGrad.addColorStop(0.55, rgba(col, 0.32));
      bellGrad.addColorStop(1, rgba(col, 0.08));
      ctx.fillStyle = bellGrad;
      ctx.beginPath();
      ctx.arc(0, 0, j.r, Math.PI, 0, false);
      ctx.quadraticCurveTo(j.r * 0.72, j.r * 0.36, 0, j.r * 0.24);
      ctx.quadraticCurveTo(-j.r * 0.72, j.r * 0.36, -j.r, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgba(lerpRGB(col, [255, 255, 255], 0.65), 0.72);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }
    ctx.restore();
  }

  // Two gentle schools of tiny luminous reef fish
  const fish = [];
  (function initFish() {
    const rng = mulberry32(5512);
    // School 1: Midground near arch
    for (let i = 0; i < 20; i++) {
      fish.push({
        school: 0,
        x: 560 + rng() * 480,
        y: 340 + rng() * 190,
        vx: 26 + rng() * 22,
        vy: (rng() - 0.5) * 10,
        size: 5 + rng() * 4.5,
        phase: rng() * Math.PI * 2,
      });
    }
    // School 2: Closer reef drifting left
    for (let i = 0; i < 16; i++) {
      fish.push({
        school: 1,
        x: 420 + rng() * 760,
        y: 520 + rng() * 180,
        vx: -(28 + rng() * 20),
        vy: (rng() - 0.5) * 12,
        size: 6 + rng() * 5,
        phase: rng() * Math.PI * 2,
      });
    }
  })();

  function updateFish(dt, time) {
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      // Soft school cohesion & center pull
      let cx = 0,
        cy = 0,
        count = 0;
      for (let j = 0; j < fish.length; j++) {
        if (i === j || fish[j].school !== f.school) continue;
        const other = fish[j];
        const dx = other.x - f.x;
        const dy = other.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 16000) {
          cx += other.x;
          cy += other.y;
          count++;
          if (d2 < 460 && d2 > 1) {
            const inv = 1 / Math.sqrt(d2);
            f.vx -= dx * inv * 38 * dt;
            f.vy -= dy * inv * 38 * dt;
          }
        }
      }
      if (count > 0) {
        cx /= count;
        cy /= count;
        f.vx += (cx - f.x) * 0.22 * dt;
        f.vy += (cy - f.y) * 0.22 * dt;
      }

      // Gentle cruising current bias
      const targetVx = f.school === 0 ? 34 : -38;
      f.vx = lerp(f.vx, targetVx, dt * 0.6);
      f.vy += Math.sin(time * 0.9 + f.phase) * 10 * dt;
      const homeY = f.school === 0 ? 430 : 605;
      f.vy += (homeY - f.y) * 0.14 * dt;

      // Gently scatter away from pointer
      if (pointer.active) {
        const dx = f.x - pointer.wx;
        const dy = f.y - pointer.wy;
        const d = Math.hypot(dx, dy);
        if (d < 130 && d > 1) {
          const push = (1 - d / 130) * 260;
          f.vx += (dx / d) * push * dt;
          f.vy += (dy / d) * push * dt;
        }
      }

      // Speed clamp
      const spd = Math.hypot(f.vx, f.vy);
      if (spd > 130) {
        f.vx = (f.vx / spd) * 130;
        f.vy = (f.vy / spd) * 130;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Seamless horizontal wrap through canyon corridor
      if (f.x > 1380) f.x = 220;
      if (f.x < 220) f.x = 1380;
      f.y = clamp(f.y, 190, 740);
    }
  }

  function renderFish(schoolId, time, px, py, alphaScale) {
    ctx.save();
    ctx.translate(px, py);
    const col = schoolId === 0 ? activeMood.fishColor : activeMood.coralPalette[2];
    for (const f of fish) {
      if (f.school !== schoolId) continue;
      const ang = Math.atan2(f.vy, f.vx);
      const tailWag = Math.sin(time * 12 + f.phase) * 0.25;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(ang);
      ctx.globalAlpha = alphaScale;

      // Tail fin
      ctx.fillStyle = rgba(col, 0.55);
      ctx.beginPath();
      ctx.moveTo(-f.size * 0.7, 0);
      ctx.lineTo(-f.size * 1.65, -f.size * 0.55 + tailWag * f.size);
      ctx.lineTo(-f.size * 1.65, f.size * 0.55 + tailWag * f.size);
      ctx.closePath();
      ctx.fill();

      // Sleek body
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.35), 0.82);
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size, f.size * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny luminous dorsal glint
      ctx.fillStyle = rgba([255, 255, 255], 0.65);
      ctx.beginPath();
      ctx.arc(f.size * 0.35, -f.size * 0.1, f.size * 0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  // Marine snow & rising bioluminescent spores
  const motes = [];
  const burstSpores = [];
  (function initMotes() {
    const rng = mulberry32(7741);
    for (let i = 0; i < 165; i++) {
      const isSpore = rng() > 0.66;
      motes.push({
        x: rng() * (WORLD_W + 160) - 80,
        y: rng() * WORLD_H,
        r: isSpore ? 1.4 + rng() * 2.6 : 0.8 + rng() * 2.2,
        vy: isSpore ? -(8 + rng() * 18) : 5 + rng() * 13,
        drift: 8 + rng() * 22,
        phase: rng() * Math.PI * 2,
        depth: 0.25 + rng() * 0.9,
        isSpore,
        paletteIdx: Math.floor(rng() * 6),
      });
    }
  })();

  // Rising refractive bubble vents
  const bubbleVents = [
    { x: 422, y: 695 },
    { x: 1185, y: 655 },
    { x: 642, y: 660 },
    { x: 960, y: 640 },
    { x: 300, y: 498 },
    { x: 1320, y: 458 },
  ];
  const bubbles = [];
  let bubbleTimer = 0;

  function updateAtmosphere(dt, time) {
    for (const m of motes) {
      m.y += m.vy * dt;
      m.x += Math.sin(time * 0.55 + m.phase) * m.drift * 0.35 * dt;
      if (m.y < -20) m.y = WORLD_H + 20;
      if (m.y > WORLD_H + 20) m.y = -20;
      if (m.x < -100) m.x = WORLD_W + 100;
      if (m.x > WORLD_W + 100) m.x = -100;
    }

    for (let i = burstSpores.length - 1; i >= 0; i--) {
      const b = burstSpores[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        burstSpores.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.28, dt);
      b.vy -= 14 * dt;
    }

    // Spawn rising bubble streams periodically
    bubbleTimer -= dt;
    if (bubbleTimer <= 0) {
      bubbleTimer = 0.24 + Math.random() * 0.34;
      const vent = bubbleVents[Math.floor(Math.random() * bubbleVents.length)];
      bubbles.push({
        x: vent.x + (Math.random() - 0.5) * 20,
        y: vent.y,
        r: 2 + Math.random() * 5.2,
        vy: 38 + Math.random() * 44,
        phase: Math.random() * Math.PI * 2,
      });
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.y -= b.vy * dt;
      b.x += Math.sin(time * 2.4 + b.phase) * 18 * dt;
      if (b.y < -30) bubbles.splice(i, 1);
    }

    // Update shockwave pulses
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.radius += p.speed * dt;
      p.alpha = clamp(1 - p.radius / p.maxRadius, 0, 1);
      if (p.radius >= p.maxRadius) pulses.splice(i, 1);
    }
  }

  function renderAtmosphere(time, px, py) {
    // 1. Marine snow & floating bioluminescent spores
    for (const m of motes) {
      const x = m.x + px * m.depth * 1.15;
      const y = m.y + py * m.depth * 1.05;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2.2 + m.phase);
      if (m.isSpore) {
        const col = activeMood.coralPalette[m.paletteIdx];
        drawGlow(ctx, x, y, m.r * 4.5, col, twinkle * 0.28 * activeMood.glowBoost);
        ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.5), twinkle * 0.85);
      } else {
        ctx.fillStyle = rgba(activeMood.rayColor, twinkle * 0.34);
      }
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Burst spores from pulse clicks
    for (const b of burstSpores) {
      const k = 1 - b.life / b.maxLife;
      const col = activeMood.coralPalette[b.paletteIdx];
      drawGlow(ctx, b.x + px * 0.8, b.y + py * 0.8, b.r * 5, col, k * 0.45);
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.55), k * 0.9);
      ctx.beginPath();
      ctx.arc(b.x + px * 0.8, b.y + py * 0.8, b.r * (0.6 + 0.4 * k), 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Refractive rising bubbles
    for (const b of bubbles) {
      const bx = b.x + px * 0.65;
      const by = b.y + py * 0.65;
      ctx.save();
      ctx.strokeStyle = rgba(activeMood.causticColor, 0.48);
      ctx.fillStyle = rgba(activeMood.rayColor, 0.08);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny specular crescent highlight
      ctx.fillStyle = "rgba(240, 252, 255, 0.72)";
      ctx.beginPath();
      ctx.arc(bx - b.r * 0.34, by - b.r * 0.32, Math.max(0.9, b.r * 0.24), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Interactive expanding bioluminescent pulse rings
    for (const p of pulses) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = rgba(activeMood.runePrimary, p.alpha * 0.55);
      ctx.lineWidth = 3.2 + p.alpha * 4;
      ctx.beginPath();
      ctx.arc(p.x + px * 0.5, p.y + py * 0.5, p.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(activeMood.runeSecondary, p.alpha * 0.26);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x + px * 0.5, p.y + py * 0.5, p.radius * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // DEEP WATER, GOD RAYS & ANIMATED CAUSTICS
  // =========================================================================

  const raySpecs = [
    { x: 260, w: 120, tilt: 0.22, speed: 0.28, phase: 0.1, weight: 0.55 },
    { x: 485, w: 175, tilt: 0.19, speed: 0.22, phase: 1.4, weight: 0.85 },
    { x: 705, w: 220, tilt: 0.15, speed: 0.19, phase: 2.3, weight: 1.0 },
    { x: 925, w: 155, tilt: 0.12, speed: 0.26, phase: 3.7, weight: 0.72 },
    { x: 1135, w: 135, tilt: 0.08, speed: 0.23, phase: 5.0, weight: 0.52 },
  ];

  function renderWaterBackdrop() {
    const grad = ctx.createLinearGradient(0, -80, 0, WORLD_H + 80);
    grad.addColorStop(0.0, rgbStr(activeMood.waterTop));
    grad.addColorStop(0.22, rgbStr(activeMood.waterUpper));
    grad.addColorStop(0.52, rgbStr(activeMood.waterMid));
    grad.addColorStop(0.8, rgbStr(activeMood.waterDeep));
    grad.addColorStop(1.0, rgbStr(activeMood.waterBottom));
    ctx.fillStyle = grad;
    ctx.fillRect(-200, -140, WORLD_W + 400, WORLD_H + 280);

    // Sunlit shimmering halo above the central sanctuary corridor
    drawGlow(ctx, 800, -25, 620, activeMood.rayColor, 0.28);
  }

  function renderSurfaceCaustics(time) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Subtle undulating ocean underside shimmer along top edge
    for (let band = 0; band < 3; band++) {
      ctx.fillStyle = rgba(activeMood.causticColor, 0.08 - band * 0.018);
      ctx.beginPath();
      ctx.moveTo(-200, -120);
      for (let x = -200; x <= WORLD_W + 200; x += 36) {
        const y =
          28 +
          band * 24 +
          Math.sin(x * 0.012 + time * (1.1 + band * 0.35) + band * 2.1) * 14 +
          Math.cos(x * 0.025 - time * 0.8 + band) * 8;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WORLD_W + 200, -120);
      ctx.closePath();
      ctx.fill();
    }

    // Drifting caustic ribbons flickering subtly across the water corridor
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const yBase = 110 + i * 76;
      const alpha = (0.058 - i * 0.0065) * (0.7 + 0.3 * Math.sin(time * 0.9 + i));
      if (alpha <= 0.005) continue;
      ctx.strokeStyle = rgba(activeMood.causticColor, alpha);
      ctx.beginPath();
      for (let x = -80; x <= WORLD_W + 80; x += 30) {
        const y =
          yBase +
          Math.sin(x * 0.018 + time * 1.15 + i * 1.6) * 14 +
          Math.sin(x * 0.037 - time * 0.7 + i) * 7;
        if (x === -80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderGodRays(time, px) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const r of raySpecs) {
      const drift = Math.sin(time * r.speed + r.phase) * 44;
      const breath = 0.72 + 0.28 * Math.sin(time * (r.speed * 1.8) + r.phase);
      const topX = r.x + drift + px * 0.3;
      const botX = topX + Math.tan(r.tilt) * WORLD_H;
      const topW = r.w * 0.56;
      const botW = r.w * 1.65;

      const grad = ctx.createLinearGradient(topX, -80, botX, WORLD_H * 0.92);
      grad.addColorStop(0.0, rgba(activeMood.rayColor, activeMood.rayOpacity * r.weight * breath));
      grad.addColorStop(0.42, rgba(activeMood.rayColor, activeMood.rayOpacity * 0.52 * r.weight * breath));
      grad.addColorStop(0.88, rgba(activeMood.rayColor, 0.012));
      grad.addColorStop(1.0, "rgba(0,0,0,0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX - topW * 0.5, -80);
      ctx.lineTo(topX + topW * 0.5, -80);
      ctx.lineTo(botX + botW * 0.5, WORLD_H + 40);
      ctx.lineTo(botX - botW * 0.5, WORLD_H + 40);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function renderDepthFog(alpha, rgb) {
    ctx.fillStyle = rgba(rgb, alpha);
    ctx.fillRect(-200, -140, WORLD_W + 400, WORLD_H + 280);
  }

  // =========================================================================
  // MAIN RENDER LOOP
  // =========================================================================

  let paused = false;
  let simTime = 0;
  let lastTs = performance.now();

  function renderFrame(dt) {
    updateMood(dt);

    // Smooth parallax follow (plus whisper-subtle breathing sway even idle)
    const idleX = reducedMotion ? 0 : Math.sin(simTime * 0.22) * 8;
    const idleY = reducedMotion ? 0 : Math.cos(simTime * 0.19) * 4;
    pointer.x = lerp(pointer.x, pointer.tx + idleX, 1 - Math.exp(-dt * 4.2));
    pointer.y = lerp(pointer.y, pointer.ty + idleY, 1 - Math.exp(-dt * 4.2));

    if (!paused) {
      const motionDt = reducedMotion ? dt * 0.22 : dt;
      simTime += motionDt;
      updateFish(motionDt, simTime);
      updateAtmosphere(motionDt, simTime);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Fill letterbox safety color
    ctx.fillStyle = rgbStr(activeMood.waterBottom);
    ctx.fillRect(0, 0, viewW, viewH);

    // Enter virtual world space
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Deep-blue water gradient & sunlit crest
    renderWaterBackdrop();

    // 2. Distant submerged ruins & aqueduct silhouette
    ctx.drawImage(
      farRuinsCanvas,
      -BLEED_X + pointer.x * 0.18,
      -BLEED_Y + pointer.y * 0.14
    );
    renderDepthFog(0.26, activeMood.fogFar);

    // 3. Soft diagonal volumetric god rays behind midground arch
    renderGodRays(simTime, pointer.x);

    // 4. Distant schooling fish drifting behind the arch
    renderFish(0, simTime, pointer.x * 0.32, pointer.y * 0.25, 0.52);

    // 5. Midground sanctuary arch, broken lintel, carved columns & steps
    // Soft mysterious abyssal mist glowing gently from inside the sunken archway
    drawGlow(
      ctx,
      800 + pointer.x * 0.34,
      515 + pointer.y * 0.25,
      195,
      activeMood.runePrimary,
      (0.16 + 0.06 * Math.sin(simTime * 0.9)) * activeMood.glowBoost
    );
    ctx.drawImage(
      midSanctuaryCanvas,
      -BLEED_X + pointer.x * 0.36,
      -BLEED_Y + pointer.y * 0.28
    );
    renderRunes("mid", simTime, pointer.x * 0.36, pointer.y * 0.28);

    // Warm abyssal blue haze separating midground ruins from foreground walls
    renderDepthFog(0.14, activeMood.fogMid);

    // Animated water surface caustics drifting across the deep corridor behind closer walls
    renderSurfaceCaustics(simTime);

    // 6. Ethereal translucent jellyfish pulsing through the central chasm
    renderJellyfish(simTime, pointer.x * 0.52, pointer.y * 0.42);

    // 7. Towering left & right ancient walls with carved alcoves & buttresses
    ctx.drawImage(
      mainWallsCanvas,
      -BLEED_X + pointer.x * 0.58,
      -BLEED_Y + pointer.y * 0.42
    );
    renderRunes("wall", simTime, pointer.x * 0.58, pointer.y * 0.42);

    // 8. Main cascading glowing coral shelves
    for (const shelf of shelves) {
      if (shelf.layer === "wall") {
        renderCoralShelf(shelf, simTime, pointer.x * 0.64, pointer.y * 0.48);
      }
    }

    // 9. Closer school of glowing reef fish weaving across the shelves
    renderFish(1, simTime, pointer.x * 0.78, pointer.y * 0.55, 0.88);

    // 10. Subtle bioluminescent cursor wake shimmering in the water
    if (pointer.active) {
      drawGlow(ctx, pointer.wx, pointer.wy, 120, activeMood.runePrimary, 0.14 * activeMood.glowBoost);
    }

    // 11. Foreground dark reef frame + rim-lit coral ledges
    ctx.drawImage(
      fgFrameCanvas,
      -BLEED_X + pointer.x * 0.94,
      -BLEED_Y + pointer.y * 0.66
    );
    for (const shelf of shelves) {
      if (shelf.layer === "fg") {
        renderCoralShelf(shelf, simTime, pointer.x * 0.94, pointer.y * 0.66);
      }
    }

    // 12. Marine snow, bioluminescent spores, bubbles & click pulses
    renderAtmosphere(simTime, pointer.x, pointer.y);

    // 13. Subtle painterly grain overlay
    if (!grainPattern) grainPattern = ctx.createPattern(grainCanvas, "repeat");
    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(-160, -100, WORLD_W + 320, WORLD_H + 200);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(ts) {
    const dt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
    lastTs = ts;
    renderFrame(dt);
    requestAnimationFrame(loop);
  }

  // Trigger a gentle welcoming pulse shortly after load
  setTimeout(() => {
    if (!reducedMotion) spawnPulse(800, 412, 0.75);
  }, 550);

  requestAnimationFrame(loop);

  // =========================================================================
  // INTERACTIVE CONTROLS & OPTIONAL WEB AUDIO AMBIANCE
  // =========================================================================

  canvas.addEventListener("pointermove", (e) => {
    const nx = e.clientX / viewW - 0.5;
    const ny = e.clientY / viewH - 0.5;
    pointer.tx = clamp(nx * -34, -22, 22);
    pointer.ty = clamp(ny * -22, -14, 14);
    const w = screenToWorld(e.clientX, e.clientY);
    pointer.wx = w.x;
    pointer.wy = w.y;
    pointer.active = true;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.tx = 0;
    pointer.ty = 0;
    pointer.active = false;
  });

  canvas.addEventListener("pointerdown", (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    spawnPulse(w.x, w.y, 1.0);
    playPulseChime(w.x / WORLD_W);
  });

  // Mood buttons
  const moodButtons = Array.from(document.querySelectorAll("[data-mood].pill"));
  const moodOrder = ["abyssal", "twilight", "bloom"];

  function setMood(moodKey) {
    if (!MOODS[moodKey]) return;
    targetMoodKey = moodKey;
    document.body.dataset.mood = moodKey;
    for (const btn of moodButtons) {
      btn.classList.toggle("is-active", btn.dataset.mood === moodKey);
    }
    spawnPulse(800, 412, 0.65);
  }

  for (const btn of moodButtons) {
    btn.addEventListener("click", () => setMood(btn.dataset.mood));
  }

  // Pulse button
  document.getElementById("btn-pulse").addEventListener("click", () => {
    spawnPulse(800, 412, 1.15);
    playPulseChime(0.5);
  });

  // Pause button
  const btnPause = document.getElementById("btn-pause");
  function togglePause() {
    paused = !paused;
    btnPause.setAttribute("aria-pressed", String(paused));
    btnPause.setAttribute("aria-label", paused ? "Resume animation" : "Pause animation");
  }
  btnPause.addEventListener("click", togglePause);

  // HUD hide/show toggle
  const btnHud = document.getElementById("btn-hud");
  const hudRestore = document.getElementById("hud-restore");
  function toggleHud() {
    document.body.classList.toggle("hud-hidden");
  }
  btnHud.addEventListener("click", toggleHud);
  hudRestore.addEventListener("click", toggleHud);

  // Optional ambient underwater synthesizer (Web Audio API, starts muted)
  let audioCtx = null;
  let audioGain = null;
  let audioEnabled = false;
  const btnAudio = document.getElementById("btn-audio");

  function initAudio() {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return false;
    audioCtx = new AudioContextCtor();
    audioGain = audioCtx.createGain();
    audioGain.gain.value = 0.0001;
    audioGain.connect(audioCtx.destination);

    // Warm low-pass filtered pink-ish ocean noise drone
    const bufferSize = audioCtx.sampleRate * 3;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + 0.02 * white) / 1.02;
      last = data[i];
      data[i] *= 2.4;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const lpf = audioCtx.createBiquadFilter();
    lpf.type = "lowpass";
    lpf.frequency.value = 210;
    lpf.Q.value = 0.9;

    const noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.22;
    noise.connect(lpf);
    lpf.connect(noiseGain);
    noiseGain.connect(audioGain);
    noise.start();

    // Subtle harmonic chord pad (D2, A2, E3)
    const freqs = [73.42, 110.0, 164.81];
    freqs.forEach((f, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = audioCtx.createGain();
      g.gain.value = idx === 0 ? 0.07 : 0.028;

      const lfo = audioCtx.createOscillator();
      lfo.frequency.value = 0.09 + idx * 0.04;
      const lfoGain = audioCtx.createGain();
      lfoGain.gain.value = idx === 0 ? 0.022 : 0.012;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      lfo.start();

      osc.connect(g);
      g.connect(audioGain);
      osc.start();
    });

    return true;
  }

  function playPulseChime(normX = 0.5) {
    if (!audioEnabled || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const notes = [293.66, 329.63, 440.0, 493.88, 587.33];
    const baseFreq = notes[Math.floor(clamp(normX, 0, 0.999) * notes.length)];
    const osc = audioCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.015, now + 1.4);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(g);
    g.connect(audioGain);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  function toggleAudio() {
    if (!audioCtx) {
      if (!initAudio()) return;
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    audioEnabled = !audioEnabled;
    const now = audioCtx.currentTime;
    audioGain.gain.cancelScheduledValues(now);
    audioGain.gain.setTargetAtTime(audioEnabled ? 0.55 : 0.0001, now, 0.45);
    btnAudio.setAttribute("aria-pressed", String(audioEnabled));
  }

  btnAudio.addEventListener("click", toggleAudio);

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    if (k === " ") {
      e.preventDefault();
      togglePause();
    } else if (k === "p") {
      spawnPulse(800, 412, 1.15);
      playPulseChime(0.5);
    } else if (k === "m") {
      const next = moodOrder[(moodOrder.indexOf(targetMoodKey) + 1) % moodOrder.length];
      setMood(next);
    } else if (k === "s") {
      toggleAudio();
    } else if (k === "h") {
      toggleHud();
    }
  });
})();
