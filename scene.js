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
    // Notify sound-sensitive underwater sentries patrolling the central walkway
    if (typeof notifySentriesOfSound === "function") {
      notifySentriesOfSound(wx, wy, 280 + strength * 220, strength);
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

  // Very distant horizon reef ridge & misty sea spires (deepest parallax plane)
  const deepHorizonReefCanvas = makeLayerCanvas();
  (function buildDeepHorizonReef() {
    const g = deepHorizonReefCanvas.getContext("2d");
    const rng = mulberry32(419);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    // Sweeping hazy ocean mountains far behind everything
    const ridgeGrad = g.createLinearGradient(0, 260, 0, WORLD_H + 60);
    ridgeGrad.addColorStop(0, "rgba(18, 72, 108, 0.24)");
    ridgeGrad.addColorStop(0.55, "rgba(8, 38, 68, 0.42)");
    ridgeGrad.addColorStop(1, "rgba(3, 14, 32, 0.62)");
    g.fillStyle = ridgeGrad;

    g.beginPath();
    g.moveTo(-160, 960);
    g.lineTo(-160, 470);
    for (let x = -120; x <= 1760; x += 55) {
      const ridge =
        435 +
        Math.sin(x * 0.0042 + 0.8) * 78 +
        Math.cos(x * 0.011 + 1.4) * 34 +
        (rng() - 0.5) * 26;
      g.lineTo(x, ridge);
    }
    g.lineTo(1760, 960);
    g.closePath();
    g.fill();

    // Distant silhouette sea arches & towering reef stacks
    const stacks = [
      { x: 350, y: 470, w: 120, h: 250 },
      { x: 560, y: 505, w: 88, h: 210 },
      { x: 800, y: 535, w: 150, h: 190 },
      { x: 1035, y: 488, w: 104, h: 225 },
      { x: 1255, y: 448, w: 132, h: 265 },
    ];
    for (const s of stacks) {
      g.fillStyle = "rgba(10, 48, 82, 0.28)";
      g.beginPath();
      g.moveTo(s.x - s.w * 0.55, s.y + s.h);
      g.quadraticCurveTo(s.x - s.w * 0.36, s.y + s.h * 0.35, s.x - s.w * 0.14, s.y);
      g.quadraticCurveTo(s.x, s.y - 22, s.x + s.w * 0.2, s.y + 8);
      g.quadraticCurveTo(s.x + s.w * 0.42, s.y + s.h * 0.45, s.x + s.w * 0.58, s.y + s.h);
      g.closePath();
      g.fill();

      // Misty table-coral cap silhouettes jutting from distant spires
      g.fillStyle = "rgba(22, 84, 122, 0.24)";
      g.beginPath();
      g.ellipse(s.x - s.w * 0.2, s.y + 42, 42 + rng() * 24, 7 + rng() * 4, -0.06, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(s.x + s.w * 0.24, s.y + 78, 36 + rng() * 20, 6 + rng() * 4, 0.08, 0, Math.PI * 2);
      g.fill();
    }

    g.restore();
  })();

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

  // Secondary distant reefs layer (soft terraced mounds + misty branching coral silhouettes)
  const distantReefsCanvas = makeLayerCanvas();
  const distantReefLights = [];
  (function buildDistantReefs() {
    const g = distantReefsCanvas.getContext("2d");
    const rng = mulberry32(3109);
    g.save();
    g.translate(BLEED_X, BLEED_Y);

    function drawDistantBranch(x, y, len, angle, depth) {
      if (depth <= 0 || len < 7) return;
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      g.strokeStyle = "rgba(14, 58, 92, 0.52)";
      g.lineWidth = Math.max(1.5, depth * 1.9);
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      if (depth === 1 && rng() > 0.35) {
        distantReefLights.push({
          x: nx,
          y: ny,
          r: 2.2 + rng() * 2.4,
          phase: rng() * Math.PI * 2,
          paletteIdx: rng() > 0.55 ? 0 : rng() > 0.4 ? 3 : 1,
        });
      }
      drawDistantBranch(nx, ny, len * 0.72, angle - 0.38 - rng() * 0.14, depth - 1);
      drawDistantBranch(nx, ny, len * 0.74, angle + 0.34 + rng() * 0.14, depth - 1);
    }

    // Soft terraced reef mounds framing the left, center-low, and right background
    const mounds = [
      { cx: 340, topY: 545, w: 460, h: 360 },
      { cx: 560, topY: 588, w: 320, h: 300 },
      { cx: 1035, topY: 575, w: 340, h: 315 },
      { cx: 1265, topY: 530, w: 480, h: 370 },
    ];
    for (const m of mounds) {
      const mGrad = g.createLinearGradient(0, m.topY, 0, m.topY + m.h);
      mGrad.addColorStop(0, "rgba(16, 62, 98, 0.62)");
      mGrad.addColorStop(0.45, "rgba(9, 36, 66, 0.72)");
      mGrad.addColorStop(1, "rgba(4, 16, 36, 0.84)");
      g.fillStyle = mGrad;
      g.beginPath();
      g.moveTo(m.cx - m.w * 0.55, m.topY + m.h);
      g.quadraticCurveTo(m.cx - m.w * 0.42, m.topY + 18, m.cx, m.topY);
      g.quadraticCurveTo(m.cx + m.w * 0.42, m.topY + 14, m.cx + m.w * 0.55, m.topY + m.h);
      g.closePath();
      g.fill();

      // Subtle rim light along top contour
      g.strokeStyle = "rgba(88, 198, 232, 0.16)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(m.cx - m.w * 0.36, m.topY + 38);
      g.quadraticCurveTo(m.cx, m.topY - 2, m.cx + m.w * 0.36, m.topY + 36);
      g.stroke();

      // Distant coral fans / branching silhouettes crowning each mound
      for (let i = 0; i < 4; i++) {
        const bx = m.cx + (i - 1.5) * (m.w * 0.18) + (rng() - 0.5) * 28;
        const by = m.topY + 18 + Math.abs(i - 1.5) * 18;
        drawDistantBranch(bx, by, 26 + rng() * 18, -Math.PI * 0.5 + (rng() - 0.5) * 0.28, 3);
      }

      // Soft distant tiered table corals
      for (let p = 0; p < 3; p++) {
        const px = m.cx + (rng() - 0.5) * m.w * 0.55;
        const py = m.topY + 34 + rng() * 48;
        const prx = 24 + rng() * 32;
        const pry = 6 + rng() * 5;
        g.fillStyle = "rgba(18, 72, 108, 0.55)";
        g.beginPath();
        g.ellipse(px, py, prx, pry, (rng() - 0.5) * 0.12, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(96, 224, 240, 0.22)";
        g.lineWidth = 1.4;
        g.stroke();
        distantReefLights.push({
          x: px + (rng() - 0.5) * prx * 0.8,
          y: py - 1,
          r: 2.0 + rng() * 1.8,
          phase: rng() * Math.PI * 2,
          paletteIdx: p % 2 === 0 ? 0 : 5,
        });
      }
    }

    g.restore();
  })();

  function renderDistantReefLights(time, px, py) {
    ctx.save();
    ctx.translate(px, py);
    for (const d of distantReefLights) {
      const shimmer = 0.35 + 0.35 * Math.sin(time * 1.3 + d.phase);
      const col = activeMood.coralPalette[d.paletteIdx];
      drawGlow(ctx, d.x, d.y, d.r * 5.2, col, shimmer * 0.26 * activeMood.glowBoost);
      ctx.fillStyle = rgba(lerpRGB(col, [240, 255, 255], 0.45), shimmer * 0.68);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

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
      const distToPlayer = Math.hypot(r.x - player.x, r.y - player.y);
      const prox = distToPlayer < 190 ? Math.pow(1 - distToPlayer / 190, 1.5) * 0.85 : 0;
      const glow = clamp((breath + wake * 0.95 + prox) * activeMood.glowBoost, 0.25, 1.65);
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

      // Gently scatter away from pointer or player diver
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
      {
        const pdx = f.x - player.x;
        const pdy = f.y - player.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd < 150 && pd > 1) {
          const push = (1 - pd / 150) * (player.dashTimer > 0 ? 480 : 310);
          f.vx += (pdx / pd) * push * dt;
          f.vy += (pdy / pd) * push * dt;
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

  // =========================================================================
  // LAYERED SEA PLANTS, GLOWING OCEAN DECORATIONS & GARLANDS
  // =========================================================================

  // Far swaying kelp forest & ribbon grass (behind central sanctuary)
  const farSeaPlants = [];
  (function initFarSeaPlants() {
    const rng = mulberry32(6101);
    const zones = [
      [340, 565],
      [620, 745],
      [855, 985],
      [1045, 1265],
    ];
    for (const [xMin, xMax] of zones) {
      for (let i = 0; i < 6; i++) {
        farSeaPlants.push({
          x: lerp(xMin, xMax, rng()),
          y: 640 + rng() * 140,
          h: 170 + rng() * 210,
          kind: rng() > 0.45 ? "kelp" : "ribbon",
          phase: rng() * Math.PI * 2,
          paletteIdx: rng() > 0.5 ? 0 : 5,
          thickness: 2.5 + rng() * 3.5,
        });
      }
    }
  })();

  // Midground lush sea plants growing around the sanctuary base & sunken steps
  const midSeaPlants = [];
  (function initMidSeaPlants() {
    const rng = mulberry32(6203);
    const clusters = [
      { cx: 525, y: 695, count: 6 },
      { cx: 615, y: 735, count: 5 },
      { cx: 990, y: 728, count: 5 },
      { cx: 1085, y: 688, count: 6 },
      { cx: 710, y: 775, count: 4 },
      { cx: 895, y: 772, count: 4 },
    ];
    for (const c of clusters) {
      for (let i = 0; i < c.count; i++) {
        const r = rng();
        midSeaPlants.push({
          x: c.cx + (rng() - 0.5) * 95,
          y: c.y + (rng() - 0.5) * 18,
          h: 72 + rng() * 115,
          kind: r > 0.62 ? "kelp" : r > 0.32 ? "fern" : "spiral",
          phase: rng() * Math.PI * 2,
          paletteIdx: r > 0.7 ? 0 : r > 0.4 ? 5 : r > 0.2 ? 3 : 4,
          lean: (rng() - 0.5) * 0.22,
        });
      }
    }
  })();

  function renderSeaPlantGroup(list, time, px, py, alphaScale, isFar) {
    ctx.save();
    ctx.translate(px, py);
    for (const p of list) {
      const col = activeMood.coralPalette[p.paletteIdx];
      const baseCol = isFar
        ? lerpRGB([10, 48, 76], col, 0.22)
        : lerpRGB([10, 56, 74], col, 0.36);
      const tipCol = isFar ? lerpRGB(baseCol, col, 0.45) : lerpRGB(col, [235, 255, 255], 0.25);

      const segs = isFar ? 9 : 11;
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y - p.h);
      grad.addColorStop(0, rgba(baseCol, alphaScale * 0.85));
      grad.addColorStop(0.75, rgba(lerpRGB(baseCol, col, 0.55), alphaScale * 0.8));
      grad.addColorStop(1, rgba(tipCol, alphaScale * (isFar ? 0.45 : 0.92)));

      if (p.kind === "kelp" || p.kind === "ribbon") {
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.thickness || (isFar ? 3.5 : 4.2);
        ctx.lineCap = "round";
        ctx.beginPath();
        const pts = [];
        for (let s = 0; s <= segs; s++) {
          const st = s / segs;
          const sway =
            Math.sin(time * (isFar ? 0.75 : 1.05) + p.phase + st * 2.8) * st * (isFar ? 18 : 22) +
            (p.lean || 0) * st * p.h;
          const kx = p.x + sway;
          const ky = p.y - st * p.h;
          pts.push([kx, ky, st]);
          if (s === 0) ctx.moveTo(kx, ky);
          else ctx.lineTo(kx, ky);
        }
        ctx.stroke();

        // Leaf blades / translucent buoys along kelp
        if (p.kind === "kelp") {
          for (let s = 2; s < pts.length - 1; s += 2) {
            const [kx, ky, st] = pts[s];
            const side = s % 4 === 0 ? 1 : -1;
            const len = (isFar ? 18 : 22) * (1 - st * 0.35);
            ctx.fillStyle = rgba(lerpRGB(baseCol, col, 0.45), alphaScale * (isFar ? 0.34 : 0.58));
            ctx.beginPath();
            ctx.moveTo(kx, ky);
            ctx.quadraticCurveTo(kx + side * len * 0.6, ky - len * 0.45, kx + side * len, ky - len * 0.08);
            ctx.quadraticCurveTo(kx + side * len * 0.55, ky + len * 0.25, kx, ky);
            ctx.fill();
            // Tiny glowing tip bulb on midground kelp
            if (!isFar && s === pts.length - 2) {
              ctx.fillStyle = rgba(tipCol, alphaScale * 0.85);
              ctx.beginPath();
              ctx.arc(kx + side * len, ky - len * 0.08, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else if (p.kind === "fern") {
        // Graceful glowing sea-fern frond
        const swayTop = Math.sin(time * 1.1 + p.phase) * 18;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + swayTop * 0.45, p.y - p.h * 0.55, p.x + swayTop, p.y - p.h);
        ctx.stroke();
        const pairs = 7;
        for (let k = 1; k <= pairs; k++) {
          const st = k / (pairs + 1);
          const fx = p.x + swayTop * st * st + swayTop * 0.45 * st * (1 - st);
          const fy = p.y - st * p.h;
          const span = (1 - Math.abs(st - 0.45) * 1.15) * 24;
          ctx.strokeStyle = rgba(lerpRGB(baseCol, col, 0.72), alphaScale * 0.75);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(fx - span, fy - 5);
          ctx.quadraticCurveTo(fx, fy + 2, fx + span, fy - 5);
          ctx.stroke();
        }
        drawGlow(ctx, p.x + swayTop, p.y - p.h, 24, col, alphaScale * 0.22 * activeMood.glowBoost);
      } else if (p.kind === "spiral") {
        // Helical luminous sea-whip coil
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const st = s / 18;
          const coil = Math.sin(st * 11.5 - time * 1.5 + p.phase) * (7 + st * 7);
          const sx = p.x + coil + Math.sin(time * 0.9 + p.phase) * st * 14;
          const sy = p.y - st * p.h;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        const tipX = p.x + Math.sin(11.5 - time * 1.5 + p.phase) * 14 + Math.sin(time * 0.9 + p.phase) * 14;
        const tipY = p.y - p.h;
        drawGlow(ctx, tipX, tipY, 20, col, alphaScale * 0.34 * activeMood.glowBoost);
        ctx.fillStyle = rgba(tipCol, alphaScale * 0.92);
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // Glowing crystal spires nestled along sanctuary steps & ancient ledges
  const glowCrystals = [
    { x: 642, y: 690, count: 4, scale: 1.0, paletteIdx: 0, phase: 0.4 },
    { x: 962, y: 688, count: 4, scale: 1.05, paletteIdx: 1, phase: 1.6 },
    { x: 525, y: 745, count: 3, scale: 0.9, paletteIdx: 3, phase: 2.3 },
    { x: 1085, y: 735, count: 3, scale: 0.95, paletteIdx: 4, phase: 3.1 },
    { x: 740, y: 760, count: 3, scale: 0.72, paletteIdx: 0, phase: 4.0 },
    { x: 868, y: 760, count: 3, scale: 0.75, paletteIdx: 5, phase: 4.8 },
  ];

  // Tethered bioluminescent pearl lanterns / sea-orbs framing the sanctuary
  const seaLanterns = [
    { ax: 678, ay: 256, len: 92, r: 9.5, paletteIdx: 0, phase: 0.2 },
    { ax: 922, ay: 250, len: 104, r: 9.5, paletteIdx: 1, phase: 1.7 },
    { ax: 742, ay: 295, len: 56, r: 6.5, paletteIdx: 2, phase: 2.9 },
    { ax: 862, ay: 290, len: 62, r: 6.5, paletteIdx: 0, phase: 4.1 },
  ];

  // Hanging luminous vine garlands draping beneath the sanctuary arch & walls
  const garlands = [
    { x0: 598, y0: 256, x1: 718, y1: 252, sag: 46, beads: 9, paletteIdx: 0, phase: 0.5 },
    { x0: 882, y0: 248, x1: 1004, y1: 244, sag: 44, beads: 9, paletteIdx: 5, phase: 1.9 },
    { x0: 710, y0: 330, x1: 890, y1: 326, sag: 34, beads: 11, paletteIdx: 2, phase: 3.2 },
  ];

  // Glowing sea stars resting on steps & ancient stone ledges
  const seaStars = [
    { x: 762, y: 690, r: 9, rot: 0.3, paletteIdx: 2, phase: 0.6 },
    { x: 855, y: 716, r: 10, rot: -0.5, paletteIdx: 1, phase: 1.8 },
    { x: 696, y: 738, r: 8.5, rot: 0.8, paletteIdx: 0, phase: 2.7 },
  ];

  function renderOceanDecorations(time, px, py) {
    ctx.save();
    ctx.translate(px, py);

    // 1. Hanging bioluminescent pearl vine garlands across the sanctuary arch
    for (const gar of garlands) {
      const col = activeMood.coralPalette[gar.paletteIdx];
      const sway = Math.sin(time * 0.9 + gar.phase) * 7;
      const cx = (gar.x0 + gar.x1) * 0.5 + sway;
      const cy = (gar.y0 + gar.y1) * 0.5 + gar.sag;

      ctx.strokeStyle = rgba(lerpRGB(col, [40, 110, 130], 0.55), 0.42);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(gar.x0, gar.y0);
      ctx.quadraticCurveTo(cx, cy, gar.x1, gar.y1);
      ctx.stroke();

      for (let i = 1; i < gar.beads; i++) {
        const t = i / gar.beads;
        const bx = (1 - t) * (1 - t) * gar.x0 + 2 * (1 - t) * t * cx + t * t * gar.x1;
        const by = (1 - t) * (1 - t) * gar.y0 + 2 * (1 - t) * t * cy + t * t * gar.y1;
        const pulse = 0.58 + 0.38 * Math.sin(time * 1.9 + gar.phase + i * 0.7);
        const wake = pulseEnergyAt(bx, by);
        const gA = clamp((pulse + wake * 0.8) * activeMood.glowBoost, 0.3, 1.35);
        const br = i % 2 === 0 ? 3.2 : 2.1;
        drawGlow(ctx, bx, by + 3, br * 6.5, col, gA * 0.3);
        ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.6), clamp(gA * 0.9, 0.4, 1));
        ctx.beginPath();
        ctx.arc(bx, by + 3, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Floating tethered bioluminescent sea lanterns / pearl orbs
    for (const l of seaLanterns) {
      const col = activeMood.coralPalette[l.paletteIdx];
      const sway = Math.sin(time * 0.85 + l.phase) * 14;
      const bob = Math.cos(time * 1.2 + l.phase) * 5;
      const ox = l.ax + sway;
      const oy = l.ay + l.len + bob;
      const wake = pulseEnergyAt(ox, oy);
      const glow = clamp((0.68 + 0.25 * Math.sin(time * 1.7 + l.phase) + wake * 0.7) * activeMood.glowBoost, 0.3, 1.45);

      // Delicate glowing tether filament
      ctx.strokeStyle = rgba(col, 0.34);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(l.ax, l.ay);
      ctx.quadraticCurveTo(l.ax + sway * 0.35, l.ay + l.len * 0.5, ox, oy - l.r * 0.6);
      ctx.stroke();

      drawGlow(ctx, ox, oy, l.r * 6.2, col, glow * 0.42);

      // Outer translucent orb halo
      ctx.fillStyle = rgba(col, 0.32);
      ctx.beginPath();
      ctx.arc(ox, oy, l.r * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Inner luminous pearl core
      const pGrad = ctx.createRadialGradient(ox - l.r * 0.25, oy - l.r * 0.25, 1, ox, oy, l.r);
      pGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      pGrad.addColorStop(0.55, rgba(col, 0.92));
      pGrad.addColorStop(1, rgba(lerpRGB(col, [12, 42, 72], 0.4), 0.78));
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(ox, oy, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Glowing deep-sea crystal clusters
    for (const c of glowCrystals) {
      const col = activeMood.coralPalette[c.paletteIdx];
      const wake = pulseEnergyAt(c.x, c.y);
      const glow = clamp((0.62 + 0.22 * Math.sin(time * 1.4 + c.phase) + wake * 0.8) * activeMood.glowBoost, 0.3, 1.45);
      drawGlow(ctx, c.x, c.y - 16 * c.scale, 54 * c.scale, col, glow * 0.34);

      const shards = [
        { dx: -11, h: 24, w: 6.5, tilt: -0.34 },
        { dx: -2, h: 38, w: 8.5, tilt: -0.06 },
        { dx: 9, h: 28, w: 7, tilt: 0.24 },
        { dx: 17, h: 17, w: 5, tilt: 0.48 },
      ];
      for (let i = 0; i < Math.min(c.count, shards.length); i++) {
        const s = shards[i];
        const sx = c.x + s.dx * c.scale;
        const sy = c.y;
        const sh = s.h * c.scale;
        const sw = s.w * c.scale;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.tilt);

        const crGrad = ctx.createLinearGradient(0, 0, 0, -sh);
        crGrad.addColorStop(0, rgba(lerpRGB([8, 28, 52], col, 0.42), 0.92));
        crGrad.addColorStop(0.62, rgba(col, 0.84));
        crGrad.addColorStop(1, rgba(lerpRGB(col, [255, 255, 255], 0.72), 0.96));
        ctx.fillStyle = crGrad;

        ctx.beginPath();
        ctx.moveTo(-sw * 0.5, 0);
        ctx.lineTo(-sw * 0.45, -sh * 0.72);
        ctx.lineTo(0, -sh);
        ctx.lineTo(sw * 0.48, -sh * 0.68);
        ctx.lineTo(sw * 0.5, 0);
        ctx.closePath();
        ctx.fill();

        // Crisp inner crystal facet glint
        ctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        ctx.beginPath();
        ctx.moveTo(-sw * 0.12, -sh * 0.12);
        ctx.lineTo(-sw * 0.32, -sh * 0.7);
        ctx.lineTo(0, -sh);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. Tiny glowing sea stars perched on sunken sanctuary steps
    for (const st of seaStars) {
      const col = activeMood.coralPalette[st.paletteIdx];
      const pulse = 0.58 + 0.3 * Math.sin(time * 1.6 + st.phase);
      drawGlow(ctx, st.x, st.y, st.r * 3.4, col, pulse * 0.28 * activeMood.glowBoost);
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rot);
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.3), 0.92);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? st.r : st.r * 0.42;
        const a = (Math.PI * i) / 5;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.62);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.62);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }


    ctx.restore();
  }

  // Marine snow, far bokeh motes & rising bioluminescent spores (3 depth planes!)
  const farMotes = [];
  const motes = [];
  const fgMotes = [];
  const burstSpores = [];
  (function initMotes() {
    const rng = mulberry32(7741);
    // Soft out-of-focus bokeh particles floating far in the blue abyss
    for (let i = 0; i < 42; i++) {
      farMotes.push({
        x: rng() * (WORLD_W + 200) - 100,
        y: rng() * WORLD_H,
        r: 4 + rng() * 9.5,
        vy: -(2 + rng() * 6),
        vx: (rng() - 0.5) * 8,
        phase: rng() * Math.PI * 2,
        paletteIdx: rng() > 0.45 ? 0 : rng() > 0.5 ? 3 : 1,
      });
    }
    // Midground marine snow & drifting bioluminescent plankton
    for (let i = 0; i < 175; i++) {
      const isSpore = rng() > 0.58;
      motes.push({
        x: rng() * (WORLD_W + 180) - 90,
        y: rng() * WORLD_H,
        r: isSpore ? 1.4 + rng() * 2.7 : 0.8 + rng() * 2.0,
        vy: isSpore ? -(8 + rng() * 19) : 5 + rng() * 13,
        drift: 8 + rng() * 24,
        phase: rng() * Math.PI * 2,
        depth: 0.32 + rng() * 0.55,
        isSpore,
        paletteIdx: Math.floor(rng() * 6),
      });
    }
    // Crisp foreground sparks reacting subtly to cursor movement
    for (let i = 0; i < 38; i++) {
      fgMotes.push({
        x: rng() * (WORLD_W + 140) - 70,
        y: rng() * WORLD_H,
        r: 1.8 + rng() * 2.6,
        vy: -(10 + rng() * 18),
        vx: 0,
        drift: 14 + rng() * 26,
        phase: rng() * Math.PI * 2,
        paletteIdx: rng() > 0.5 ? 0 : rng() > 0.45 ? 2 : 1,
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
    for (const fm of farMotes) {
      fm.y += fm.vy * dt;
      fm.x += (fm.vx + Math.sin(time * 0.35 + fm.phase) * 5) * dt;
      if (fm.y < -30) fm.y = WORLD_H + 30;
      if (fm.y > WORLD_H + 30) fm.y = -30;
      if (fm.x < -120) fm.x = WORLD_W + 120;
      if (fm.x > WORLD_W + 120) fm.x = -120;
    }

    for (const m of motes) {
      m.y += m.vy * dt;
      m.x += Math.sin(time * 0.55 + m.phase) * m.drift * 0.35 * dt;
      if (m.y < -20) m.y = WORLD_H + 20;
      if (m.y > WORLD_H + 20) m.y = -20;
      if (m.x < -100) m.x = WORLD_W + 100;
      if (m.x > WORLD_W + 100) m.x = -100;
    }

    for (const fg of fgMotes) {
      fg.y += fg.vy * dt;
      fg.x += (fg.vx + Math.sin(time * 0.72 + fg.phase) * fg.drift * 0.42) * dt;
      fg.vx *= Math.pow(0.25, dt);
      if (pointer.active) {
        const dx = fg.x - pointer.wx;
        const dy = fg.y - pointer.wy;
        const d = Math.hypot(dx, dy);
        if (d < 110 && d > 1) {
          fg.vx += (dx / d) * (1 - d / 110) * 140 * dt;
        }
      }
      {
        const pdx = fg.x - player.x;
        const pdy = fg.y - player.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd < 120 && pd > 1) {
          fg.vx += (pdx / pd) * (1 - pd / 120) * 220 * dt;
        }
      }
      if (fg.y < -24) fg.y = WORLD_H + 24;
      if (fg.x < -100) fg.x = WORLD_W + 100;
      if (fg.x > WORLD_W + 100) fg.x = -100;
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

  function renderFarBokehMotes(time, px, py) {
    for (const fm of farMotes) {
      const x = fm.x + px * 0.16;
      const y = fm.y + py * 0.14;
      const twinkle = 0.42 + 0.34 * Math.sin(time * 0.9 + fm.phase);
      const col = activeMood.coralPalette[fm.paletteIdx];
      drawGlow(ctx, x, y, fm.r * 2.5, col, twinkle * 0.24 * activeMood.glowBoost);
    }
  }

  function renderAtmosphere(time, px, py) {
    // 1. Midground marine snow & floating bioluminescent spores
    for (const m of motes) {
      const x = m.x + px * m.depth * 1.15;
      const y = m.y + py * m.depth * 1.05;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2.2 + m.phase);
      if (m.isSpore) {
        const col = activeMood.coralPalette[m.paletteIdx];
        drawGlow(ctx, x, y, m.r * 4.5, col, twinkle * 0.28 * activeMood.glowBoost);
        ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.5), twinkle * 0.85);
      } else {
        ctx.fillStyle = rgba(activeMood.rayColor, twinkle * 0.36);
      }
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1b. Crisp glowing foreground plankton sparks
    for (const fg of fgMotes) {
      const x = fg.x + px * 1.08;
      const y = fg.y + py * 0.95;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2.7 + fg.phase);
      const col = activeMood.coralPalette[fg.paletteIdx];
      drawGlow(ctx, x, y, fg.r * 5.2, col, twinkle * 0.34 * activeMood.glowBoost);
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.65), twinkle * 0.94);
      ctx.beginPath();
      ctx.arc(x, y, fg.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Burst spores from pulse clicks & reactive corals
    for (const b of burstSpores) {
      const k = 1 - b.life / b.maxLife;
      const col = b.rgb || activeMood.coralPalette[b.paletteIdx];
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

  // =========================================================================
  // PLAYER CHARACTER: BIOLUMINESCENT DEEP-SEA EXPLORER & SANCTUARY ECHOES
  // =========================================================================

  const keys = new Set();
  const keyCodes = new Set();
  const btnStealth = document.getElementById("btn-stealth");
  let stealthToggle = false;

  function isStealthActive() {
    return (
      stealthToggle ||
      keys.has("control") ||
      keyCodes.has("ControlLeft") ||
      keyCodes.has("ControlRight")
    );
  }

  function toggleStealth() {
    stealthToggle = !stealthToggle;
    btnStealth?.classList.toggle("is-on", stealthToggle);
    btnStealth?.setAttribute("aria-pressed", String(stealthToggle));
  }
  btnStealth?.addEventListener("click", toggleStealth);
  const keycapEls = {
    up: document.querySelector('kbd[data-dir="up"]'),
    down: document.querySelector('kbd[data-dir="down"]'),
    left: document.querySelector('kbd[data-dir="left"]'),
    right: document.querySelector('kbd[data-dir="right"]'),
  };

  function getMoveInput() {
    const left = keys.has("arrowleft") || keys.has("a") || keyCodes.has("ArrowLeft") || keyCodes.has("KeyA");
    const right = keys.has("arrowright") || keys.has("d") || keyCodes.has("ArrowRight") || keyCodes.has("KeyD");
    const up = keys.has("arrowup") || keys.has("w") || keyCodes.has("ArrowUp") || keyCodes.has("KeyW");
    const down = keys.has("arrowdown") || keys.has("s") || keyCodes.has("ArrowDown") || keyCodes.has("KeyS");

    keycapEls.left?.classList.toggle("is-pressed", left);
    keycapEls.right?.classList.toggle("is-pressed", right);
    keycapEls.up?.classList.toggle("is-pressed", up);
    keycapEls.down?.classList.toggle("is-pressed", down);

    let dx = 0;
    let dy = 0;
    if (left) dx -= 1;
    if (right) dx += 1;
    if (up) dy -= 1;
    if (down) dy += 1;
    return { dx, dy };
  }

  function clearInputKeys() {
    keys.clear();
    keyCodes.clear();
    keycapEls.left?.classList.remove("is-pressed");
    keycapEls.right?.classList.remove("is-pressed");
    keycapEls.up?.classList.remove("is-pressed");
    keycapEls.down?.classList.remove("is-pressed");
  }

  const player = {
    x: 800,
    y: 486,
    vx: 0,
    vy: 0,
    facing: 1,        // smoothly eases between -1 (left) and 1 (right)
    targetFacing: 1,
    tilt: 0,          // body pitch angle in radians
    kickPhase: 0,     // leg/arm animation cycle
    breathPhase: 0,
    dashTimer: 0,
    dashCooldown: 0,
    pulsePose: 0,     // brief arm-reach flare when triggering a sonar pulse
    bubbleTimer: 0,
    targetX: null,    // optional click-to-swim waypoint
    targetY: null,
    targetRingAlpha: 0,
    cape: Array.from({ length: 7 }, (_, i) => ({ x: 800 - i * 8, y: 486 + i * 2 })),
  };

  // Discoverable glowing sanctuary echo rings tucked across the reef
  // Dedicated bioluminescent colors: Blue, Cyan, Purple, Green
  const echoes = [
    { id: 0, x: 432, y: 405, r: 22, found: false, pulse: 0, phase: 0.2, paletteIdx: 0, glowRgb: [58, 134, 255], rimRgb: [130, 206, 255], name: "BLUE" },
    { id: 1, x: 800, y: 402, r: 24, found: false, pulse: 0, phase: 1.7, paletteIdx: 2, glowRgb: [32, 240, 255], rimRgb: [168, 252, 255], name: "CYAN" },
    { id: 2, x: 1188, y: 368, r: 22, found: false, pulse: 0, phase: 3.1, paletteIdx: 1, glowRgb: [192, 92, 255], rimRgb: [232, 168, 255], name: "PURPLE" },
    { id: 3, x: 1002, y: 616, r: 21, found: false, pulse: 0, phase: 4.5, paletteIdx: 5, glowRgb: [52, 245, 162], rimRgb: [162, 255, 214], name: "GREEN" },
  ];

  // =========================================================================
  // SOUND-SENSITIVE UNDERWATER SENTRIES (Central Walkway Patrol)
  // =========================================================================

  // 3 sound-sensitive sentries with distinct continuous patrol paths
  const sentries = [
    {
      id: 0,
      pathType: "sweep", // horizontal central walkway sweep
      x: 635,
      y: 652,
      vx: 44,
      vy: 0,
      cx: 675,
      cy: 652,
      rx: 155,
      ry: 16,
      pathSpeed: 0.48,
      pathT: 0.2,
      facing: 1,
      tilt: 0,
      finPhase: 0,
      coreRot: 0,
      bubbleTimer: 0,
      tail: Array.from({ length: 4 }, (_, i) => ({ x: 635 - i * 8, y: 652 })),
      state: "patrol", // "patrol" | "curious" | "alert"
      alertLevel: 0,
      stateTimer: 0,
      investigateX: 635,
      investigateY: 652,
      phase: 0.4,
      eyeAngle: 0,
    },
    {
      id: 1,
      pathType: "orbit", // continuous elliptical archway patrol
      x: 800,
      y: 438,
      vx: 42,
      vy: 0,
      cx: 800,
      cy: 518,
      rx: 185,
      ry: 78,
      pathSpeed: 0.36,
      pathT: 1.5,
      facing: 1,
      tilt: 0,
      finPhase: 1.8,
      coreRot: 0.9,
      bubbleTimer: 0,
      tail: Array.from({ length: 4 }, (_, i) => ({ x: 800 - i * 8, y: 438 })),
      state: "patrol",
      alertLevel: 0,
      stateTimer: 0,
      investigateX: 800,
      investigateY: 438,
      phase: 2.2,
      eyeAngle: 0,
    },
    {
      id: 2,
      pathType: "figure8", // continuous diagonal figure-8 along right walkway
      x: 965,
      y: 625,
      vx: -40,
      vy: 0,
      cx: 968,
      cy: 624,
      rx: 122,
      ry: 46,
      pathSpeed: 0.42,
      pathT: 3.1,
      facing: -1,
      tilt: 0,
      finPhase: 3.4,
      coreRot: 2.1,
      bubbleTimer: 0,
      tail: Array.from({ length: 4 }, (_, i) => ({ x: 965 + i * 8, y: 625 })),
      state: "patrol",
      alertLevel: 0,
      stateTimer: 0,
      investigateX: 965,
      investigateY: 625,
      phase: 4.1,
      eyeAngle: Math.PI,
    },
  ];

  function sampleSentryPath(s) {
    if (s.pathType === "sweep") {
      return {
        x: s.cx + Math.sin(s.pathT) * s.rx,
        y: s.cy + Math.sin(s.pathT * 2) * s.ry,
      };
    }
    if (s.pathType === "orbit") {
      return {
        x: s.cx + Math.cos(s.pathT) * s.rx,
        y: s.cy + Math.sin(s.pathT) * s.ry,
      };
    }
    // figure8 (lemniscate curve)
    return {
      x: s.cx + Math.sin(s.pathT) * s.rx,
      y: s.cy + Math.sin(s.pathT * 2) * s.ry,
    };
  }

  // =========================================================================
  // DETECTION SYSTEM (Player Activity & Mechanical Disturbances)
  // =========================================================================

  const detectionEvents = [];
  let lastMechEmit = 0;
  let soundLevel = 0; // 0..1 continuous underwater noise level
  const soundBarFill = document.getElementById("sound-bar-fill");
  const soundLevelVal = document.getElementById("sound-level-val");

  function emitDetection(kind, label, x, y, radius = 380, strength = 0.8, throttleMs = 0) {
    const now = performance.now();
    if (throttleMs > 0 && now - lastMechEmit < throttleMs) return;
    if (throttleMs > 0) lastMechEmit = now;

    // Spike ambient underwater sound level (mechanical interactions weigh heavier; stealth muffles noise)
    const stealthMult = typeof isStealthActive === "function" && isStealthActive() ? 0.35 : 1.0;
    const effStrength = strength * stealthMult;
    const effRadius = radius * (stealthMult < 1 ? 0.55 : 1.0);
    const spike = kind === "MECH" ? effStrength * 0.44 : effStrength * 0.3;
    soundLevel = clamp(soundLevel + spike, 0, 1);

    detectionEvents.push({
      kind,       // "PLAYER" | "MECH"
      label: stealthMult < 1 ? `${label} (QUIET)` : label,
      x,
      y,
      radius: effRadius,
      strength: effStrength,
      age: 0,
      maxAge: 2.6,
    });
    if (detectionEvents.length > 10) detectionEvents.shift();

    // Forward disturbance straight to the sound-sensitive underwater sentries
    notifySentriesOfSound(x, y, effRadius, effStrength);
  }

  function updateDetectionSystem(dt) {
    // Gentle continuous swim hum if moving quickly (suppressed in Stealth mode)
    const pSpd = Math.hypot(player.vx, player.vy);
    const stealthOn = typeof isStealthActive === "function" && isStealthActive();
    if (pSpd > 140 && !stealthOn) {
      soundLevel = clamp(soundLevel + ((pSpd - 140) / 360) * dt * 0.28, 0, 1);
    }
    // Smooth exponential decay back to calm underwater silence
    soundLevel = Math.max(0, soundLevel - dt * (stealthOn ? 0.26 : 0.19));

    if (soundBarFill && soundLevelVal) {
      const pct = Math.round(soundLevel * 100);
      const status = pct >= 70 ? "LOUD" : pct >= 32 ? "ACTIVE" : "QUIET";
      soundBarFill.style.width = `${pct}%`;
      soundBarFill.classList.toggle("is-loud", pct >= 70);
      soundBarFill.classList.toggle("is-active", pct >= 32 && pct < 70);
      soundLevelVal.textContent = `${pct}% · ${status}`;
    }

    for (let i = detectionEvents.length - 1; i >= 0; i--) {
      detectionEvents[i].age += dt;
      if (detectionEvents[i].age >= detectionEvents[i].maxAge) {
        detectionEvents.splice(i, 1);
      }
    }
  }

  function renderDetectionSystem(time, px, py) {
    ctx.save();
    ctx.translate(px, py);
    ctx.globalCompositeOperation = "lighter";

    // 1. Acoustic disturbance pings with tiny type badges
    for (const ev of detectionEvents) {
      const k = 1 - ev.age / ev.maxAge;
      const col = ev.kind === "MECH" ? [255, 198, 92] : [64, 232, 255];
      const ringR = 14 + (ev.age / ev.maxAge) * Math.min(ev.radius * 0.24, 96);

      ctx.strokeStyle = rgba(col, k * 0.65);
      ctx.lineWidth = 1.6;
      ctx.setLineDash(ev.kind === "MECH" ? [6, 5] : [10, 6]);
      ctx.beginPath();
      ctx.arc(ev.x, ev.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny crosshair center marker + label
      ctx.fillStyle = rgba(col, k * 0.9);
      ctx.beginPath();
      ctx.arc(ev.x, ev.y, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.4), k * 0.92);
      ctx.fillText(ev.label, ev.x, ev.y - ringR * 0.35 - 10);
    }

    // 2. Dashed lock-on tracking vectors from active sentries to their target
    for (const s of sentries) {
      if (s.state === "patrol") continue;
      const col = s.state === "alert" ? [255, 84, 138] : [255, 198, 92];
      ctx.strokeStyle = rgba(col, s.state === "alert" ? 0.52 : 0.34);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.investigateX, s.investigateY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = rgba(col, 0.72);
      ctx.beginPath();
      ctx.arc(s.investigateX, s.investigateY, 8 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function notifySentriesOfSound(wx, wy, radius = 420, strength = 1.0) {
    for (const s of sentries) {
      const dist = Math.hypot(wx - s.x, wy - s.y);
      if (dist <= radius) {
        const loudness = clamp((1 - dist / radius) * strength, 0, 1.4);
        s.investigateX = clamp(wx, 480, 1120);
        s.investigateY = clamp(wy, 410, 710);
        s.alertLevel = clamp(s.alertLevel + loudness * 0.85, 0, 1);
        if (s.alertLevel >= 0.62 || (loudness > 0.72 && dist < 240)) {
          s.state = "alert";
          s.stateTimer = 4.2;
        } else {
          s.state = "curious";
          s.stateTimer = 3.6;
        }
      }
    }
  }

  function updateSentries(dt, time) {
    const pSpd = Math.hypot(player.vx, player.vy);
    for (const s of sentries) {
      // Passive listening: detect fast swimming or dashing diver nearby
      const pDist = Math.hypot(player.x - s.x, player.y - s.y);
      if (player.dashTimer > 0 && pDist < 310) {
        notifySentriesOfSound(player.x, player.y, 340, 0.9);
      } else if (pSpd > 195 && pDist < 210) {
        s.investigateX = clamp(player.x, 480, 1120);
        s.investigateY = clamp(player.y, 410, 710);
        s.alertLevel = clamp(s.alertLevel + dt * 0.45, 0, 1);
        if (s.state === "patrol") {
          s.state = "curious";
          s.stateTimer = 2.6;
        }
      }

      let targetX = s.x;
      let targetY = s.y;
      if (s.state === "curious" || s.state === "alert") {
        s.stateTimer -= dt;
        targetX = s.investigateX;
        targetY = clamp(s.investigateY - 8, 410, 695);
        const dx = targetX - s.x;
        const dy = targetY - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const moveSpd = s.state === "alert" ? 105 : 74;
        const desiredVx = d > 12 ? (dx / d) * moveSpd : 0;
        const desiredVy = d > 12 ? (dy / d) * moveSpd : 0;
        s.vx = lerp(s.vx, desiredVx, 1 - Math.exp(-dt * 4.5));
        s.vy = lerp(s.vy, desiredVy, 1 - Math.exp(-dt * 4.5));
        s.eyeAngle = lerp(s.eyeAngle, Math.atan2(dy, dx), 1 - Math.exp(-dt * 6.0));
        if (s.stateTimer <= 0) {
          s.state = "patrol";
        }
      } else {
        // Continuous smooth parametric patrol path (speeds up subtly on higher stages)
        const stageSpeedMult = Math.min(1 + (gameState.stage - 1) * 0.14, 1.75);
        s.alertLevel = Math.max(0, s.alertLevel - dt * 0.28);
        s.pathT += s.pathSpeed * stageSpeedMult * dt;
        const target = sampleSentryPath(s);
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        s.vx = lerp(s.vx, dx * 2.8, 1 - Math.exp(-dt * 4.0));
        s.vy = lerp(s.vy, dy * 2.8, 1 - Math.exp(-dt * 4.0));
        if (Math.hypot(s.vx, s.vy) > 4) {
          s.eyeAngle = lerp(s.eyeAngle, Math.atan2(s.vy, s.vx), 1 - Math.exp(-dt * 3.5));
        }
      }

      s.x = clamp(s.x + s.vx * dt, 470, 1130);
      s.y = clamp(s.y + s.vy * dt, 395, 705);
      if (Math.abs(s.vx) > 6) s.facing = s.vx >= 0 ? 1 : -1;

      // Dynamic animated sprite kinematics: pitch tilt, fin cycle, core spin
      const spd = Math.hypot(s.vx, s.vy);
      s.tilt = lerp(s.tilt, clamp(s.vy / 260, -0.32, 0.32), 1 - Math.exp(-dt * 6));
      s.finPhase += dt * (3.6 + (spd / 55) * 2.8 + (s.state === "alert" ? 3.5 : 0));
      s.coreRot += dt * (s.state === "alert" ? 4.2 : s.state === "curious" ? 2.1 : 0.9);

      // Update trailing multi-segment energy tail
      s.tail[0].x = s.x - s.facing * 12;
      s.tail[0].y = s.y + 4;
      for (let i = 1; i < s.tail.length; i++) {
        const prev = s.tail[i - 1];
        const cur = s.tail[i];
        cur.x -= s.facing * 24 * dt;
        cur.y += Math.sin(time * 5.4 - i * 1.1 + s.phase) * 18 * dt;
        const tdx = cur.x - prev.x;
        const tdy = cur.y - prev.y;
        const td = Math.hypot(tdx, tdy) || 0.001;
        cur.x = prev.x + (tdx / td) * 8.5;
        cur.y = prev.y + (tdy / td) * 8.5;
      }

      // Subtle thruster cavitation bubbles while patrolling
      s.bubbleTimer -= dt * (0.8 + (spd / 60));
      if (s.bubbleTimer <= 0) {
        s.bubbleTimer = 0.38 + Math.random() * 0.35;
        bubbles.push({
          x: s.x - s.facing * 16 + (Math.random() - 0.5) * 6,
          y: s.y + 6 + (Math.random() - 0.5) * 6,
          r: 1.4 + Math.random() * 2.4,
          vy: 28 + Math.random() * 28,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  function renderSentries(time, px, py) {
    ctx.save();
    ctx.translate(px, py);

    for (const s of sentries) {
      const col =
        s.state === "alert"
          ? [255, 84, 138]     // alert crimson-magenta
          : s.state === "curious"
            ? [255, 198, 92]   // listening amber-gold
            : [64, 214, 245];  // calm patrol cyan

      const bobY = Math.sin(time * 2.2 + s.phase) * 2.5;
      const sx = s.x;
      const sy = s.y + bobY;

      // 0. Trailing animated segmented energy-tail behind sentry
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = 1; i < s.tail.length; i++) {
        const k = 1 - i / s.tail.length;
        ctx.strokeStyle = rgba(col, k * 0.65);
        ctx.lineWidth = 4.2 * k + 1.2;
        ctx.beginPath();
        ctx.moveTo(s.tail[i - 1].x, s.tail[i - 1].y + bobY * (1 - i * 0.15));
        ctx.lineTo(s.tail[i].x, s.tail[i].y + bobY * (1 - i * 0.15));
        ctx.stroke();
      }
      ctx.restore();

      // 1. Expanding sound-listening ripple arcs around sentry
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const rippleSpeed = s.state === "alert" ? 1.9 : s.state === "curious" ? 1.25 : 0.7;
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const rp = (time * rippleSpeed + s.phase + rIdx * 0.5) % 1;
        const rr = 22 + rp * (s.state === "alert" ? 56 : s.state === "curious" ? 42 : 28);
        ctx.strokeStyle = rgba(col, (1 - rp) * (s.state === "alert" ? 0.45 : 0.24));
        ctx.lineWidth = s.state === "alert" ? 2 : 1.3;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Soft ambient status glow + sweeping scanner cone
      drawGlow(ctx, sx, sy, s.state === "alert" ? 72 : 54, col, 0.32 * activeMood.glowBoost);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const coneLen = s.state === "alert" ? 128 : 98;
      const coneSpread = s.state === "alert" ? 56 : 42;
      const coneAngle = s.eyeAngle + Math.sin(time * (s.state === "alert" ? 4.5 : 1.4) + s.phase) * 0.14;
      const tx = sx + Math.cos(coneAngle) * coneLen;
      const ty = sy + Math.sin(coneAngle) * coneLen;
      const nx = -Math.sin(coneAngle);
      const ny = Math.cos(coneAngle);

      const beamGrad = ctx.createLinearGradient(sx, sy, tx, ty);
      beamGrad.addColorStop(0, rgba(col, s.state === "alert" ? 0.28 : 0.16));
      beamGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx + nx * coneSpread, ty + ny * coneSpread);
      ctx.lineTo(tx - nx * coneSpread, ty - ny * coneSpread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3. Sculpted bronze-slate underwater sentry chassis with tilt & articulated fins
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(s.tilt);

      // Animated flapping side acoustic ear-fins
      const finWave = Math.sin(s.finPhase) * 0.28;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 16, -2);
        ctx.rotate(side * (0.24 + finWave));
        ctx.strokeStyle = rgba(col, 0.78);
        ctx.fillStyle = "rgba(18, 42, 66, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.quadraticCurveTo(side * 16, -5, side * 14, 9);
        ctx.quadraticCurveTo(side * 5, 11, 0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Main dome carapace
      const bodyGrad = ctx.createRadialGradient(-5, -7, 2, 0, 0, 20);
      bodyGrad.addColorStop(0, "rgb(62, 92, 118)");
      bodyGrad.addColorStop(0.65, "rgb(26, 48, 72)");
      bodyGrad.addColorStop(1, "rgb(10, 22, 38)");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = rgba(lerpRGB([160, 198, 220], col, 0.45), 0.78);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 16, Math.PI, 0, false);
      ctx.lineTo(14, 10);
      ctx.quadraticCurveTo(0, 15, -14, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rotating internal rune-core ring around visor
      ctx.save();
      ctx.translate(0, 1);
      ctx.rotate(s.coreRot);
      ctx.strokeStyle = rgba(col, 0.65);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Top acoustic listening antenna mast
      ctx.strokeStyle = rgba(col, 0.78);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(0, -24);
      ctx.stroke();
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.5), 0.95);
      ctx.beginPath();
      ctx.arc(0, -25, s.state === "alert" ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Tracking glowing cyclops sensor eye
      const ex = Math.cos(s.eyeAngle) * 5.2;
      const ey = Math.sin(s.eyeAngle) * 3.0 + 1;
      ctx.fillStyle = "rgba(4, 12, 24, 0.9)";
      ctx.beginPath();
      ctx.arc(0, 1, 7.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], 0.45), 0.96);
      ctx.beginPath();
      ctx.arc(ex, ey, s.state === "alert" ? 4.4 : 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Alert/curious tiny overhead glyph
      if (s.state !== "patrol") {
        ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = rgba(col, 0.95);
        ctx.fillText(s.state === "alert" ? "!" : "?", 0, -32);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // CALCIFYING TIDE BARRIERS (Periodic Pathway Gates)
  // =========================================================================

  const tideBarriers = [
    { id: 0, x: 565, yTop: 350, yBot: 575, width: 34, cycle: 18, phase: 0, calc: 0, state: "open", prevState: "open", sealFlash: 0, siltTimer: 0, warning: 0 },
    { id: 1, x: 800, yTop: 455, yBot: 680, width: 38, cycle: 22, phase: 6.5, calc: 0, state: "open", prevState: "open", sealFlash: 0, siltTimer: 0, warning: 0 },
    { id: 2, x: 1035, yTop: 345, yBot: 570, width: 34, cycle: 20, phase: 13, calc: 0, state: "open", prevState: "open", sealFlash: 0, siltTimer: 0, warning: 0 },
  ];

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // =========================================================================
  // SPRITE-BASED COLLISION DETECTION (Player, Sentries, Barriers, Mech & Walls)
  // =========================================================================

  const PLAYER_RADIUS = 18;
  const SENTRY_RADIUS = 18;
  const collisionPings = [];
  const feedbackFx = []; // floating success/error rings & labels
  const statusHubEl = document.getElementById("status-hub");
  let hubFlashTimer = null;

  function triggerFeedback(kind, x, y, message) {
    const isOk = kind === "success";
    const col = isOk ? [52, 245, 162] : [255, 84, 138];
    const rim = isOk ? [185, 255, 232] : [255, 182, 206];

    feedbackFx.push({
      x,
      y,
      col,
      rim,
      isOk,
      message,
      age: 0,
      maxAge: isOk ? 1.55 : 1.35,
    });
    if (feedbackFx.length > 8) feedbackFx.shift();

    // Burst glowing feedback particle sparks
    const count = isOk ? 16 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = (isOk ? 48 : 38) + Math.random() * 68;
      burstSpores.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isOk ? 18 : 6),
        r: 1.8 + Math.random() * 2.6,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.65,
        paletteIdx: 0,
        rgb: i % 2 === 0 ? col : rim,
      });
    }

    // Animate top-center Status HUD border flash / shake
    if (statusHubEl) {
      statusHubEl.classList.remove("is-success", "is-error");
      void statusHubEl.offsetWidth; // restart animation cleanly
      statusHubEl.classList.add(isOk ? "is-success" : "is-error");
      clearTimeout(hubFlashTimer);
      hubFlashTimer = setTimeout(() => {
        statusHubEl.classList.remove("is-success", "is-error");
      }, 620);
    }

    // Play matching synthesized Web Audio feedback (when sound is enabled)
    if (isOk) playMechSound("success");
    else playWarningSound();
  }

  // Solid environmental stone pylon & ledge obstacle hitboxes (matching painted masonry)
  const envObstacles = [
    { x: 595, y: 250, w: 83, h: 430, kind: "pylon" },   // Left sanctuary pylon
    { x: 922, y: 240, w: 86, h: 440, kind: "pylon" },   // Right sanctuary pylon
    { x: 560, y: 690, w: 480, h: 90, kind: "steps" },   // Lower sanctuary terrace floor
  ];

  function addCollisionPing(x, y, rgb) {
    if (collisionPings.length > 10) collisionPings.shift();
    collisionPings.push({ x, y, rgb, age: 0, maxAge: 0.45 });
  }

  function resolveCircleVsRect(entity, radius, rect, bounce = 0.25) {
    const closestX = clamp(entity.x, rect.x, rect.x + rect.w);
    const closestY = clamp(entity.y, rect.y, rect.y + rect.h);
    const dx = entity.x - closestX;
    const dy = entity.y - closestY;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) return null;
    const dist = Math.sqrt(d2) || 0.001;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = radius - dist;
    entity.x += nx * overlap;
    entity.y += ny * overlap;
    const vn = entity.vx * nx + entity.vy * ny;
    if (vn < 0) {
      entity.vx -= (1 + bounce) * vn * nx;
      entity.vy -= (1 + bounce) * vn * ny;
    }
    return { x: closestX, y: closestY };
  }

  function resolveCollisions(dt) {
    // Update subtle collision flash ripples & feedback fx
    for (let i = collisionPings.length - 1; i >= 0; i--) {
      collisionPings[i].age += dt;
      if (collisionPings[i].age >= collisionPings[i].maxAge) collisionPings.splice(i, 1);
    }
    for (let i = feedbackFx.length - 1; i >= 0; i--) {
      feedbackFx[i].age += dt;
      if (feedbackFx[i].age >= feedbackFx[i].maxAge) feedbackFx.splice(i, 1);
    }

    // 1. Player vs Environmental stone obstacles (pylons & terrace floor)
    for (const rect of envObstacles) {
      const hit = resolveCircleVsRect(player, PLAYER_RADIUS, rect, 0.2);
      if (hit && Math.hypot(player.vx, player.vy) > 95) {
        addCollisionPing(hit.x, hit.y, [120, 210, 245]);
      }
    }

    // 2. Player vs Mechanical pantograph hub nodes (when visible & not in Trace Pad)
    if (panto.visible && !tracer.active) {
      const hubSpecs = [
        { key: "left", r: 15 },
        { key: "center", r: 19 },
        { key: "right", r: 15 },
      ];
      for (const h of hubSpecs) {
        const node = panto.nodes[h.key];
        const dx = player.x - node.x;
        const dy = player.y - node.y;
        const minDist = PLAYER_RADIUS + h.r;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          player.x = node.x + nx * minDist;
          player.y = node.y + ny * minDist;
          const impactSpd = Math.hypot(player.vx, player.vy);
          player.vx += nx * 42;
          player.vy += ny * 42;
          addCollisionPing(node.x + nx * h.r, node.y + ny * h.r, [255, 198, 92]);
          if (impactSpd > 85) {
            emitDetection("MECH", "HUB BUMP", node.x, node.y, 400, 0.72, 420);
          }
        }
      }
    }

    // 3. Sentries vs Calcifying Tide Barriers (deflect cleanly when sealed)
    for (const tb of tideBarriers) {
      if (tb.calc < 0.74) continue;
      const barrierRect = {
        x: tb.x - tb.width * 0.5,
        y: tb.yTop,
        w: tb.width,
        h: tb.yBot - tb.yTop,
      };
      for (const s of sentries) {
        resolveCircleVsRect(s, SENTRY_RADIUS, barrierRect, 0.4);
      }
    }

    // 4. Player vs Sentries (sprite-to-sprite knockback & alert trigger)
    for (const s of sentries) {
      const dx = player.x - s.x;
      const dy = player.y - s.y;
      const minDist = PLAYER_RADIUS + SENTRY_RADIUS;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        player.x += nx * overlap * 0.75;
        player.y += ny * overlap * 0.75;
        s.x -= nx * overlap * 0.25;
        s.y -= ny * overlap * 0.25;
        player.vx = nx * 165;
        player.vy = ny * 145;
        s.state = "alert";
        s.stateTimer = 4.2;
        s.investigateX = player.x;
        s.investigateY = player.y;
        addCollisionPing(s.x + nx * SENTRY_RADIUS, s.y + ny * SENTRY_RADIUS, [255, 84, 138]);
        emitDetection("PLAYER", "CONTACT", s.x, s.y, 480, 1.1, 350);
        triggerFeedback("error", s.x, s.y - 18, "✕ DETECTED");
        if (appMode === "playing" && invulnTimer <= 0) {
          playerHull = Math.max(0, playerHull - 1);
          invulnTimer = 1.6;
          updateHullHud();
          if (playerHull <= 0) {
            triggerGameOver();
          }
        }
      }
    }
  }

  // =========================================================================
  // MECHANICAL SWITCHES (Activate Pantograph Components & Blueprint Links)
  // =========================================================================

  const mechSwitches = [
    { id: 0, key: "left", label: "L-RELAY", x: 432, y: 506, active: false, lever: 0, rgb: [32, 240, 255], targetNode: "left", flash: 0 },
    { id: 1, key: "top", label: "APEX-KEY", x: 800, y: 298, active: false, lever: 0, rgb: [255, 198, 92], targetNode: "center", flash: 0 },
    { id: 2, key: "right", label: "R-RELAY", x: 1168, y: 472, active: false, lever: 0, rgb: [192, 92, 255], targetNode: "right", flash: 0 },
  ];

  // Sequential geometric pattern connection puzzle: L-RELAY (1) → APEX-KEY (2) → R-RELAY (3)
  const patternSequence = ["left", "top", "right"];
  let seqProgress = 0;
  let seqComplete = false;
  let seqErrorFlash = 0;

  function resetSwitchSequence() {
    seqProgress = 0;
    seqComplete = false;
    for (const s of mechSwitches) {
      s.active = false;
      s.flash = 0;
    }
  }

  function toggleMechSwitch(sw) {
    if (seqComplete) return; // Completed geometric pattern stays locked & glowing!
    const expectedKey = patternSequence[seqProgress];
    if (sw.active) return;

    if (sw.key === expectedKey) {
      // Correct sequence step!
      sw.active = true;
      sw.flash = 1.0;
      seqProgress++;
      addCollisionPing(sw.x, sw.y, sw.rgb);
      emitDetection("MECH", `${sw.label} (${seqProgress}/3)`, sw.x, sw.y, 400, 0.65);
      triggerFeedback("success", sw.x, sw.y - 24, `✓ ${sw.label}`);
      playPulseChime(0.45 + seqProgress * 0.16);
      spawnPulse(sw.x, sw.y, 0.65);

      if (seqProgress >= patternSequence.length) {
        seqComplete = true;
        triggerFeedback("success", 800, 412, "✓ PATTERN LINKED");
        spawnPulse(800, 412, 1.55);
        playPulseChime(0.92);
        setTimeout(() => playPulseChime(0.72), 200);
        // Smoothly escalate to the next puzzle stage after a short celebration beat
        setTimeout(() => {
          resetSwitchSequence();
          advanceStage();
        }, 2800);
      }
    } else {
      // Out of sequence: brief amber/crimson reset flash
      seqErrorFlash = 1.0;
      addCollisionPing(sw.x, sw.y, [255, 84, 138]);
      emitDetection("MECH", "WRONG ORDER", sw.x, sw.y, 480, 0.95);
      triggerFeedback("error", sw.x, sw.y - 24, "✕ WRONG ORDER");
      resetSwitchSequence();
      playPulseChime(0.18);
    }
  }

  function updateMechSwitches(dt) {
    seqErrorFlash = Math.max(0, seqErrorFlash - dt * 2.0);
    for (const sw of mechSwitches) {
      sw.lever = lerp(sw.lever, sw.active ? 1 : 0, 1 - Math.exp(-dt * 8.5));
      sw.flash = Math.max(0, sw.flash - dt * 1.4);

      // Auto-activate when the player swims right up to the next expected switch
      if (!sw.active && !seqComplete && Math.hypot(player.x - sw.x, player.y - sw.y) < 58) {
        toggleMechSwitch(sw);
      }
    }
  }

  function getMechSwitchAt(wx, wy) {
    const px = pointer.x * 0.64;
    const py = pointer.y * 0.48;
    for (const sw of mechSwitches) {
      if (Math.hypot(wx - (sw.x + px), wy - (sw.y + py)) <= 30) {
        return sw;
      }
    }
    return null;
  }

  function renderMechSwitches(time, px, py) {
    ctx.save();
    ctx.translate(px, py);

    // Completed sacred geometric triangle connecting all 3 pantograph relay switches!
    if (seqComplete) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const pulse = 0.68 + 0.3 * Math.sin(time * 3.0);
      ctx.strokeStyle = rgba([96, 255, 224], pulse * 0.85);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(mechSwitches[0].x, mechSwitches[0].y);
      ctx.lineTo(mechSwitches[1].x, mechSwitches[1].y);
      ctx.lineTo(mechSwitches[2].x, mechSwitches[2].y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = rgba([32, 240, 255], 0.08 * pulse);
      ctx.fill();
      ctx.restore();
    }

    for (const sw of mechSwitches) {
      const seqIdx = patternSequence.indexOf(sw.key);
      const isNext = !seqComplete && seqIdx === seqProgress;
      const col = seqErrorFlash > 0.15 ? [255, 84, 138] : sw.active ? sw.rgb : [92, 134, 162];
      const glowA = sw.active ? 0.36 + 0.16 * Math.sin(time * 2.8 + sw.id) + sw.flash * 0.4 : isNext ? 0.24 + 0.12 * Math.sin(time * 4.0) : 0.12;
      const target = panto.nodes[sw.targetNode];

      // Luminous power conduit cable linking active switch to its pantograph hub
      if (panto.visible && target) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = rgba(col, sw.active ? 0.48 + sw.flash * 0.4 : 0.14);
        ctx.lineWidth = sw.active ? 2.2 : 1.2;
        ctx.setLineDash(sw.active ? [10, 6] : [5, 9]);
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y);
        ctx.quadraticCurveTo(
          (sw.x + target.x) * 0.5,
          Math.min(sw.y, target.y) - 34,
          target.x,
          target.y
        );
        ctx.stroke();
        ctx.restore();
      }

      drawGlow(ctx, sw.x, sw.y, sw.active ? 54 : 30, col, glowA * activeMood.glowBoost);

      ctx.save();
      ctx.translate(sw.x, sw.y);

      // Bronze-slate switch housing plate
      ctx.fillStyle = "rgb(20, 42, 66)";
      ctx.strokeStyle = rgba(col, sw.active ? 0.92 : 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Articulated pivoting toggle lever
      const leverAng = lerp(-0.62, 0.62, sw.lever);
      ctx.save();
      ctx.rotate(leverAng);
      ctx.strokeStyle = rgba(lerpRGB(col, [255, 255, 255], sw.active ? 0.45 : 0.1), 0.95);
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.fillStyle = rgba(sw.active ? [235, 255, 255] : col, 0.95);
      ctx.beginPath();
      ctx.arc(0, -15, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Tiny crisp sequence step label
      ctx.font = "600 9px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(sw.active ? lerpRGB(col, [255, 255, 255], 0.4) : isNext ? [255, 232, 168] : [164, 212, 236], 0.92);
      ctx.fillText(sw.active ? `${seqIdx + 1} · ${sw.label} ✓` : isNext ? `NEXT: ${seqIdx + 1} · ${sw.label}` : `${seqIdx + 1} · ${sw.label}`, 0, 29);

      ctx.restore();
    }

    ctx.restore();
  }

  function renderCollisionPings(px, py) {
    if (collisionPings.length === 0 && feedbackFx.length === 0) return;
    ctx.save();
    ctx.translate(px, py);
    ctx.globalCompositeOperation = "lighter";
    for (const cp of collisionPings) {
      const k = 1 - cp.age / cp.maxAge;
      ctx.strokeStyle = rgba(cp.rgb, k * 0.85);
      ctx.lineWidth = 2.0 * k;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 6 + (1 - k) * 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing success / error floating rings & labels
    for (const fx of feedbackFx) {
      const t = fx.age / fx.maxAge;
      const k = 1 - t;
      const floatY = fx.y - t * 34;
      const ringR = 14 + easeInOutCubic(Math.min(1, t * 1.4)) * (fx.isOk ? 68 : 48);

      drawGlow(ctx, fx.x, fx.y, ringR * 1.1, fx.col, k * 0.34);
      ctx.strokeStyle = rgba(fx.col, k * 0.9);
      ctx.lineWidth = (fx.isOk ? 2.6 : 2.2) * k;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = "700 11.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(fx.rim, clamp(k * 1.25, 0, 1));
      ctx.fillText(fx.message, fx.x, floatY);
    }
    ctx.restore();
  }

  function advanceStage() {
    gameState.stage = Math.min(gameState.stage + 1, 6);
    const nextPat = projPatternOrder[(gameState.stage - 1) % projPatternOrder.length];
    setProjectionPattern(nextPat);
    triggerFeedback("success", 800, 380, `★ STAGE ${gameState.stage}`);
    spawnPulse(800, 412, 1.45);
  }

  function updateTideBarriers(dt, time) {
    const barrierSpeedMult = Math.min(1 + (gameState.stage - 1) * 0.16, 1.85);
    for (const tb of tideBarriers) {
      const u = ((time * barrierSpeedMult + tb.phase) % tb.cycle) / tb.cycle;
      let target = 0;
      let dissolving = false;
      tb.warning = 0;

      if (u < 0.24) {
        target = 0; // open tide
      } else if (u < 0.32) {
        target = 0;
        tb.warning = (u - 0.24) / 0.08; // gentle pre-close shimmer
      } else if (u < 0.5) {
        target = easeInOutCubic((u - 0.32) / 0.18); // silky closing animation
      } else if (u < 0.76) {
        target = 1; // sealed solid
      } else if (u < 0.94) {
        target = 1 - easeInOutCubic((u - 0.76) / 0.18); // silky dissolving/opening animation
        dissolving = true;
      } else {
        target = 0;
      }

      tb.prevState = tb.state;
      tb.calc = lerp(tb.calc, target, 1 - Math.exp(-dt * 5.2));
      tb.state = tb.calc >= 0.76 ? "sealed" : tb.calc >= 0.14 ? (dissolving ? "dissolving" : "forming") : "open";
      tb.sealFlash = Math.max(0, tb.sealFlash - dt * 1.45);

      // Trigger crystalline flash ring the moment shards lock together
      if (tb.state === "sealed" && tb.prevState !== "sealed") {
        tb.sealFlash = 1.0;
      }

      // Emit drifting mineral silt particles while closing or dissolving
      if (tb.state === "dissolving" || tb.state === "forming") {
        tb.siltTimer -= dt;
        if (tb.siltTimer <= 0) {
          tb.siltTimer = tb.state === "dissolving" ? 0.07 : 0.14;
          const spanH = tb.yBot - tb.yTop;
          const py = tb.yTop + Math.random() * spanH;
          burstSpores.push({
            x: tb.x + (Math.random() - 0.5) * tb.width * 1.1,
            y: py,
            vx: (Math.random() - 0.5) * (tb.state === "dissolving" ? 58 : 24),
            vy: -(18 + Math.random() * 34),
            r: 1.5 + Math.random() * 2.4,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.75,
            paletteIdx: 0,
            rgb: tb.state === "dissolving" ? [178, 250, 255] : [78, 218, 255],
          });
        }
      }

      // Soft physical barrier collision when heavily calcified
      if (tb.calc >= 0.74) {
        const halfW = tb.width * 0.5 + 16;
        if (player.y >= tb.yTop && player.y <= tb.yBot && Math.abs(player.x - tb.x) < halfW) {
          const pushDir = player.x < tb.x ? -1 : 1;
          player.x = tb.x + pushDir * halfW;
          if (Math.sign(player.vx) !== pushDir) player.vx = pushDir * 60;
        }
      }
    }
  }

  function renderTideBarriers(time, px, py) {
    ctx.save();
    ctx.translate(px, py);

    for (const tb of tideBarriers) {
      const spanH = tb.yBot - tb.yTop;
      const halfSpan = spanH * 0.5;
      const growH = halfSpan * tb.calc;
      const isDissolving = tb.state === "dissolving";
      const col = tb.state === "sealed" ? [196, 250, 255] : isDissolving ? [120, 255, 224] : [78, 224, 245];
      const veinCol = tb.state === "sealed" ? [32, 240, 255] : isDissolving ? [52, 245, 192] : [58, 178, 255];

      // Subtle guide mist line showing where the tide barrier forms (shimmers before closing)
      ctx.save();
      const warnAlpha = tb.warning > 0 ? (0.25 + 0.45 * Math.abs(Math.sin(time * 9))) * tb.warning : 0;
      ctx.strokeStyle = rgba(tb.warning > 0 ? [255, 198, 92] : col, 0.14 + tb.calc * 0.24 + warnAlpha);
      ctx.lineWidth = tb.warning > 0 ? 2.2 : 1.4;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(tb.x, tb.yTop);
      ctx.lineTo(tb.x, tb.yBot);
      ctx.stroke();
      ctx.restore();

      if (tb.calc > 0.03) {
        const pulseGlow = 0.78 + 0.22 * Math.sin(time * 3.4 + tb.id);
        drawGlow(ctx, tb.x, tb.yTop + halfSpan, 52 + tb.calc * 42, veinCol, tb.calc * 0.34 * pulseGlow * activeMood.glowBoost);

        // Draw smooth crystalline calcified column growing downward from top & upward from bottom
        const drawShardHalf = (anchorY, dir) => {
          const tipY = anchorY + dir * growH;
          const hw = tb.width * (0.38 + tb.calc * 0.26);
          const alpha = clamp(tb.calc * 1.05, 0, 0.96);
          const grad = ctx.createLinearGradient(tb.x - hw, anchorY, tb.x + hw, anchorY);
          grad.addColorStop(0, rgba([124, 198, 224], 0.8 * alpha));
          grad.addColorStop(0.5, rgba(isDissolving ? [210, 255, 245] : [232, 250, 255], 0.92 * alpha));
          grad.addColorStop(1, rgba([110, 182, 212], 0.8 * alpha));

          ctx.fillStyle = grad;
          ctx.strokeStyle = rgba(veinCol, 0.78 * alpha);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(tb.x - hw, anchorY);
          ctx.lineTo(tb.x - hw * 0.74, anchorY + dir * (growH * 0.52));
          ctx.lineTo(tb.x - hw * 0.22, tipY - dir * 8);
          ctx.lineTo(tb.x, tipY);
          ctx.lineTo(tb.x + hw * 0.28, tipY - dir * 10);
          ctx.lineTo(tb.x + hw * 0.78, anchorY + dir * (growH * 0.48));
          ctx.lineTo(tb.x + hw, anchorY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Luminous inner mineral fracture vein pulsing smoothly
          ctx.strokeStyle = rgba([235, 255, 255], (0.55 + 0.3 * pulseGlow) * alpha);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(tb.x, anchorY);
          ctx.lineTo(tb.x + Math.sin(time * 2.2 + tb.id) * 3.5, anchorY + dir * (growH * 0.55));
          ctx.lineTo(tb.x, tipY);
          ctx.stroke();
        };

        drawShardHalf(tb.yTop, 1);
        drawShardHalf(tb.yBot, -1);

        // Glowing seal flare & expanding crystalline lock ring at midpoint
        if (tb.state === "sealed") {
          drawGlow(ctx, tb.x, tb.yTop + halfSpan, 48, [180, 252, 255], 0.42 + Math.sin(time * 4 + tb.id) * 0.14);
        }
        if (tb.sealFlash > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const fr = 14 + (1 - tb.sealFlash) * 78;
          ctx.strokeStyle = rgba([188, 252, 255], tb.sealFlash * 0.85);
          ctx.lineWidth = 3.2 * tb.sealFlash;
          ctx.beginPath();
          ctx.arc(tb.x, tb.yTop + halfSpan, fr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Timed tide-cycle countdown ring & phase readout at the barrier crown
      const u = ((time + tb.phase) % tb.cycle) / tb.cycle;
      let secsLeft = 0;
      let labelText = "OPEN";
      let ringCol = [52, 245, 162];
      if (u < 0.24) {
        secsLeft = (0.32 - u) * tb.cycle;
        labelText = `OPEN ${Math.ceil(secsLeft)}s`;
        ringCol = [52, 245, 162];
      } else if (u < 0.32) {
        secsLeft = (0.32 - u) * tb.cycle;
        labelText = `WARN ${Math.ceil(secsLeft)}s`;
        ringCol = [255, 198, 92];
      } else if (u < 0.5) {
        secsLeft = (0.5 - u) * tb.cycle;
        labelText = `CLOSING ${Math.ceil(secsLeft)}s`;
        ringCol = [255, 138, 108];
      } else if (u < 0.76) {
        secsLeft = (0.76 - u) * tb.cycle;
        labelText = `SEAL ${Math.ceil(secsLeft)}s`;
        ringCol = [255, 102, 138];
      } else {
        secsLeft = (1 - u) * tb.cycle;
        labelText = `OPENING ${Math.ceil(secsLeft)}s`;
        ringCol = [64, 232, 255];
      }

      ctx.save();
      ctx.translate(tb.x, tb.yTop - 12);
      ctx.strokeStyle = "rgba(120, 210, 240, 0.24)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(ringCol, 0.94);
      ctx.beginPath();
      ctx.arc(0, 0, 8, -Math.PI * 0.5, -Math.PI * 0.5 + u * Math.PI * 2);
      ctx.stroke();

      ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(lerpRGB(ringCol, [255, 255, 255], 0.35), 0.92);
      ctx.fillText(labelText, 0, -13);
      ctx.restore();
    }

    ctx.restore();
  }

  // Interactive coral structures along the reef that bloom & glow when the player approaches
  const reactiveCorals = [
    { x: 486, y: 506, size: 32, kind: "lotus", activation: 0, phase: 0.4, sparkTimer: 0, rgb: [58, 134, 255], rimRgb: [130, 210, 255] },     // Blue
    { x: 562, y: 668, size: 28, kind: "fan", activation: 0, phase: 1.3, sparkTimer: 0, rgb: [52, 245, 162], rimRgb: [165, 255, 215] },       // Green
    { x: 654, y: 664, size: 30, kind: "lotus", activation: 0, phase: 2.1, sparkTimer: 0, rgb: [32, 240, 255], rimRgb: [175, 252, 255] },     // Cyan
    { x: 944, y: 662, size: 30, kind: "lotus", activation: 0, phase: 3.0, sparkTimer: 0, rgb: [192, 92, 255], rimRgb: [235, 175, 255] },     // Purple
    { x: 1044, y: 654, size: 27, kind: "fan", activation: 0, phase: 3.8, sparkTimer: 0, rgb: [58, 134, 255], rimRgb: [140, 215, 255] },      // Blue
    { x: 1126, y: 472, size: 32, kind: "lotus", activation: 0, phase: 4.7, sparkTimer: 0, rgb: [52, 245, 162], rimRgb: [168, 255, 218] },    // Green
  ];

  function updateReactiveCorals(dt, time) {
    for (const rc of reactiveCorals) {
      const dist = Math.hypot(player.x - rc.x, player.y - rc.y);
      const wave = pulseEnergyAt(rc.x, rc.y);
      const prox = dist < 175 ? clamp(1 - dist / 175, 0, 1) : 0;
      const target = clamp(Math.max(prox * 1.15, wave * 0.9), 0, 1);
      const rate = target > rc.activation ? 5.2 : 1.9;
      rc.activation = lerp(rc.activation, target, 1 - Math.exp(-dt * rate));

      // Emit rising glowing bioluminescent spores when awakened by the player
      if (rc.activation > 0.28) {
        rc.sparkTimer -= dt * (0.8 + rc.activation * 1.8);
        if (rc.sparkTimer <= 0) {
          rc.sparkTimer = 0.22 + Math.random() * 0.2;
          burstSpores.push({
            x: rc.x + (Math.random() - 0.5) * rc.size * 1.2,
            y: rc.y - 6 - Math.random() * 14,
            vx: (Math.random() - 0.5) * 26,
            vy: -(24 + Math.random() * 34),
            r: 1.6 + Math.random() * 2.2,
            life: 0,
            maxLife: 1.1 + Math.random() * 0.9,
            paletteIdx: 0,
            rgb: rc.rimRgb,
          });
        }
      }
    }
  }

  function renderReactiveCorals(time, px, py) {
    ctx.save();
    ctx.translate(px, py);
    for (const rc of reactiveCorals) {
      const act = rc.activation;
      const breath = 0.55 + 0.45 * Math.sin(time * (1.8 + act * 2.8) + rc.phase);
      const glowRadius = rc.size * (2.5 + act * 2.8);
      const glowAlpha = clamp((0.18 + act * 0.52) * (0.75 + 0.25 * breath) * activeMood.glowBoost, 0.12, 0.85);

      // Soft multi-layered color aura
      drawGlow(ctx, rc.x, rc.y - rc.size * 0.45, glowRadius, rc.rgb, glowAlpha * 0.72);
      if (act > 0.15) {
        drawGlow(ctx, rc.x, rc.y - rc.size * 0.55, rc.size * (1.4 + act * 1.2), rc.rimRgb, act * 0.42);
      }

      // Subtle expanding activation ring right above the coral when close
      if (act > 0.18) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const ringR = rc.size * (0.65 + ((time * 0.85 + rc.phase) % 1) * (1.1 + act * 0.9));
        ctx.strokeStyle = rgba(rc.rimRgb, act * 0.34 * (1 - ((time * 0.85 + rc.phase) % 1)));
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rc.x, rc.y - rc.size * 0.45, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(rc.x, rc.y);

      const petals = rc.kind === "lotus" ? 7 : 6;
      const openSpread = 0.48 + act * 0.62; // Petals unfurl outward as player approaches!
      const lenScale = 0.82 + act * 0.32 + Math.sin(time * 2.2 + rc.phase) * 0.04;

      for (let i = 0; i < petals; i++) {
        const frac = i / (petals - 1) - 0.5;
        const sway = Math.sin(time * 1.6 + rc.phase + i * 0.55) * 0.08;
        const ang = frac * Math.PI * openSpread + sway;
        const pLen = rc.size * lenScale * (1 - Math.abs(frac) * 0.28);

        ctx.save();
        ctx.rotate(ang);
        const grad = ctx.createLinearGradient(0, 0, 0, -pLen);
        grad.addColorStop(0, rgba(lerpRGB([8, 26, 48], rc.rgb, 0.45 + act * 0.45), 0.92));
        grad.addColorStop(0.6, rgba(rc.rgb, 0.72 + act * 0.25));
        grad.addColorStop(1, rgba(rc.rimRgb, 0.88 + act * 0.12));

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        if (rc.kind === "lotus") {
          ctx.quadraticCurveTo(-8.5 - act * 2.5, -pLen * 0.45, 0, -pLen);
          ctx.quadraticCurveTo(8.5 + act * 2.5, -pLen * 0.45, 0, 2);
        } else {
          ctx.quadraticCurveTo(-4.5, -pLen * 0.65, 0, -pLen);
          ctx.quadraticCurveTo(4.5, -pLen * 0.65, 0, 2);
        }
        ctx.fill();

        // Luminous glowing tip bead
        ctx.fillStyle = rgba([245, 255, 255], 0.55 + act * 0.45);
        ctx.beginPath();
        ctx.arc(0, -pLen, 2.0 + act * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Glowing heart core at base of coral
      ctx.fillStyle = rgba(lerpRGB(rc.rgb, [255, 255, 255], 0.45 + act * 0.45), 0.72 + act * 0.28);
      ctx.beginPath();
      ctx.arc(0, -6, 5.5 + act * 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }
  const echoDots = Array.from(document.querySelectorAll(".echo-dot"));
  const echoLabel = document.getElementById("echo-label");
  const echoContainer = document.getElementById("echo-dots");

  function refreshEchoHud() {
    let foundCount = 0;
    for (let i = 0; i < echoes.length; i++) {
      if (echoes[i].found) foundCount++;
      echoDots[i]?.classList.toggle("is-found", echoes[i].found);
    }
    if (echoLabel) {
      echoLabel.textContent =
        foundCount === echoes.length ? "Sanctum Awakened" : `${foundCount} / ${echoes.length} echoes`;
    }
    if (echoContainer) {
      echoContainer.setAttribute(
        "aria-label",
        `Sanctuary echoes discovered: ${foundCount} of ${echoes.length}`
      );
    }
  }

  // Smooth canyon wall corridor bounds so the diver slides naturally beside stone walls
  function getCorridorBounds(y) {
    const t = clamp((y - 100) / 680, 0, 1);
    const minX = lerp(290, 560, Math.pow(t, 1.35)) - (y > 320 && y < 560 ? 55 : 0);
    const maxX = lerp(1310, 1040, Math.pow(t, 1.35)) + (y > 280 && y < 540 ? 55 : 0);
    return { minX, maxX };
  }

  function triggerDash() {
    if (player.dashCooldown > 0 || paused) return;
    let { dx, dy } = getMoveInput();

    if (dx === 0 && dy === 0) {
      if (player.targetX !== null && player.targetY !== null) {
        dx = player.targetX - player.x;
        dy = player.targetY - player.y;
      } else {
        dx = player.targetFacing;
        dy = -0.06;
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    player.vx = dx * 520;
    player.vy = dy * 460;
    player.dashTimer = 0.28;
    player.dashCooldown = 1.1;
    if (Math.abs(dx) > 0.12) player.targetFacing = dx >= 0 ? 1 : -1;

    // Emit crisp water dash burst + bubbles + spore trail
    spawnPulse(player.x, player.y, 0.55);
    playPulseChime(clamp(player.x / WORLD_W, 0.15, 0.85));
    for (let i = 0; i < 12; i++) {
      bubbles.push({
        x: player.x - dx * 18 + (Math.random() - 0.5) * 20,
        y: player.y - dy * 12 + (Math.random() - 0.5) * 18,
        r: 2 + Math.random() * 4.5,
        vy: 35 + Math.random() * 55,
        phase: Math.random() * Math.PI * 2,
      });
    }
    emitDetection("PLAYER", "DASH WAKE", player.x, player.y, 400, 0.9);
  }

  function triggerPlayerPulse() {
    player.pulsePose = 1.0;
    spawnPulse(player.x, player.y, 1.18);
    emitDetection("PLAYER", "SONAR PULSE", player.x, player.y, 520, 1.1);
    playPulseChime(clamp(player.x / WORLD_W, 0.05, 0.95));
  }

  function updatePlayer(dt, time) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.pulsePose = Math.max(0, player.pulsePose - dt * 1.9);
    player.targetRingAlpha = Math.max(0, player.targetRingAlpha - dt * 0.65);

    // Direct keyboard swim input (Arrow keys + WASD via both key and physical code)
    const move = getMoveInput();
    let ix = move.dx;
    let iy = move.dy;

    const usingKeys = ix !== 0 || iy !== 0;
    if (usingKeys) {
      player.targetX = null;
      player.targetY = null;
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    } else if (player.targetX !== null && player.targetY !== null) {
      // Smooth click-to-swim waypoint steering
      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 22) {
        const arrive = clamp(d / 110, 0.25, 1.0);
        ix = (dx / d) * arrive;
        iy = (dy / d) * arrive;
      } else {
        player.targetX = null;
        player.targetY = null;
      }
    }

    const thrust = player.dashTimer > 0 ? 115 : isStealthActive() ? 420 : 820;
    player.vx += ix * thrust * dt;
    player.vy += iy * thrust * dt;

    // Quadratic-feel water drag for silky glide
    const drag = player.dashTimer > 0 ? 1.85 : isStealthActive() ? 4.2 : 3.25;
    const damp = Math.exp(-drag * dt);
    player.vx *= damp;
    player.vy *= damp;

    // Soft speed limit when not dashing
    const spd = Math.hypot(player.vx, player.vy);
    const maxSpd = player.dashTimer > 0 ? 540 : isStealthActive() ? 128 : 285;
    if (spd > maxSpd) {
      player.vx = (player.vx / spd) * maxSpd;
      player.vy = (player.vy / spd) * maxSpd;
    }

    // Subtle idle buoyancy bob
    player.breathPhase += dt * 1.9;
    const bobVy = spd < 24 ? Math.sin(player.breathPhase) * 14 : 0;

    player.x += player.vx * dt;
    player.y += (player.vy + bobVy) * dt;

    // Smooth corridor clamping so diver slides naturally beside ruins & coral walls
    player.y = clamp(player.y, 76, 742);
    const bounds = getCorridorBounds(player.y);
    if (player.x < bounds.minX) {
      player.x = bounds.minX;
      player.vx = Math.max(0, player.vx);
    } else if (player.x > bounds.maxX) {
      player.x = bounds.maxX;
      player.vx = Math.min(0, player.vx);
    }

    // Smooth horizontal facing turn & dynamic velocity tilt
    if (Math.abs(ix) > 0.14) {
      player.targetFacing = ix >= 0 ? 1 : -1;
    } else if (Math.abs(player.vx) > 28) {
      player.targetFacing = player.vx >= 0 ? 1 : -1;
    }
    player.facing = lerp(player.facing, player.targetFacing, 1 - Math.exp(-dt * 9.5));

    const speedNorm = clamp(spd / 270, 0, 1.35);
    const desiredTilt =
      clamp(player.vy / 340, -0.52, 0.52) * player.targetFacing +
      clamp(player.vx / 480, -0.22, 0.22) * player.targetFacing * 0.45;
    player.tilt = lerp(player.tilt, desiredTilt, 1 - Math.exp(-dt * 7.2));

    // Swim kick cycle accelerates smoothly with speed
    player.kickPhase += dt * (3.1 + speedNorm * 9.6);

    // Update flowing bioluminescent cape chain
    const anchorX = player.x - Math.sign(player.facing || 1) * 10;
    const anchorY = player.y - 8;
    player.cape[0].x = anchorX;
    player.cape[0].y = anchorY;
    const segLen = 9.5;
    for (let i = 1; i < player.cape.length; i++) {
      const prev = player.cape[i - 1];
      const cur = player.cape[i];
      // Trailing drift opposite swim direction + water flutter
      cur.x -= (Math.sign(player.facing || 1) * 42 + player.vx * 0.22) * dt;
      cur.y += (Math.sin(time * 5.2 - i * 0.9) * (18 + speedNorm * 32) - player.vy * 0.18) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.001;
      cur.x = prev.x + (dx / d) * segLen;
      cur.y = prev.y + (dy / d) * segLen;
    }

    // Gentle helmet exhaust bubbles
    player.bubbleTimer -= dt * (player.dashTimer > 0 ? 3.2 : 1 + speedNorm * 0.9);
    if (player.bubbleTimer <= 0) {
      player.bubbleTimer = 0.26 + Math.random() * 0.28;
      bubbles.push({
        x: player.x + (player.facing >= 0 ? 4 : -4) + (Math.random() - 0.5) * 6,
        y: player.y - 26,
        r: 1.6 + Math.random() * 3.1,
        vy: 36 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Discoverable Sanctuary Echo proximity check
    for (const ec of echoes) {
      ec.pulse = Math.max(0, ec.pulse - dt * 0.8);
      if (!ec.found) {
        const d = Math.hypot(player.x - ec.x, player.y - ec.y);
        if (d < ec.r + 34) {
          ec.found = true;
          ec.pulse = 1.4;
          spawnPulse(ec.x, ec.y, 1.25);
          playPulseChime(0.2 + ec.id * 0.2);
          refreshEchoHud();
          // Celebrate awakening all 4 echoes with a grand sanctuary bloom wave!
          if (echoes.every((item) => item.found)) {
            setTimeout(() => {
              spawnPulse(800, 412, 1.7);
              playPulseChime(0.85);
            }, 340);
          }
        }
      }
    }
  }

  function renderEchoes(time, px, py) {
    ctx.save();
    ctx.translate(px, py);
    for (const ec of echoes) {
      const col = ec.glowRgb || activeMood.coralPalette[ec.paletteIdx];
      const rim = ec.rimRgb || lerpRGB(col, [255, 255, 255], 0.65);
      const bob = Math.sin(time * 1.4 + ec.phase) * 6;
      const ex = ec.x;
      const ey = ec.y + bob;
      const spin = time * (ec.found ? 0.95 : 0.48) + ec.phase;
      const proxDist = Math.hypot(player.x - ec.x, player.y - ec.y);
      const prox = proxDist < 190 ? clamp(1 - proxDist / 190, 0, 1) : 0;

      const glowStrength = ec.found
        ? 0.34 + ec.pulse * 0.42 + prox * 0.22
        : 0.46 + 0.18 * Math.sin(time * 2.2 + ec.phase) + prox * 0.38;

      // Multi-layered glowing blue / cyan / purple / green objective aura
      drawGlow(ctx, ex, ey, ec.r * (ec.found ? 4.4 : 5.2 + prox * 1.4), col, glowStrength * 0.68 * activeMood.glowBoost);
      drawGlow(ctx, ex, ey, ec.r * 2.1, rim, glowStrength * 0.55 * activeMood.glowBoost);

      ctx.save();
      ctx.translate(ex, ey);
      ctx.globalCompositeOperation = "lighter";

      // Rotating arcane outer ring
      ctx.save();
      ctx.rotate(spin);
      ctx.strokeStyle = rgba(col, ec.found ? 0.58 : 0.92);
      ctx.lineWidth = ec.found ? 1.8 : 2.5;
      ctx.setLineDash(ec.found ? [10, 7] : [14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ec.r + prox * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Counter-rotating inner rim ring
      ctx.save();
      ctx.rotate(-spin * 1.4);
      ctx.strokeStyle = rgba(rim, ec.found ? 0.42 : 0.72);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ec.r * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Orbiting tiny bioluminescent sparks around the objective
      const orbCount = 3;
      for (let i = 0; i < orbCount; i++) {
        const a = spin * 1.8 + (Math.PI * 2 * i) / orbCount;
        const ox = Math.cos(a) * (ec.r + 7 + prox * 5);
        const oy = Math.sin(a) * (ec.r + 7 + prox * 5);
        ctx.fillStyle = rgba(rim, ec.found ? 0.65 : 0.92);
        ctx.beginPath();
        ctx.arc(ox, oy, ec.found ? 2.0 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner diamond echo core
      const coreR = ec.found ? 6.5 : 9 + Math.sin(time * 3 + ec.phase) * 1.8;
      ctx.fillStyle = rgba(lerpRGB(col, [255, 255, 255], ec.found ? 0.45 : 0.76), ec.found ? 0.68 : 0.96);
      ctx.beginPath();
      ctx.moveTo(0, -coreR);
      ctx.lineTo(coreR * 0.72, 0);
      ctx.lineTo(0, coreR);
      ctx.lineTo(-coreR * 0.72, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  function renderPlayer(time, px, py) {
    const drawX = player.x + px * 0.72;
    const drawY = player.y + py * 0.56;
    const spd = Math.hypot(player.vx, player.vy);
    const speedNorm = clamp(spd / 270, 0, 1.3);
    const suitBase = [12, 26, 48];
    const suitLit = lerpRGB([28, 72, 112], activeMood.runePrimary, 0.35);
    const trim = activeMood.runePrimary;
    const warmAccent = activeMood.runeSecondary;

    // 0. Subtle click-to-swim waypoint marker ring
    if (player.targetX !== null && player.targetY !== null && player.targetRingAlpha > 0.02) {
      const tx = player.targetX + px * 0.72;
      const ty = player.targetY + py * 0.56;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = rgba(trim, player.targetRingAlpha * 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 12 + (1 - player.targetRingAlpha) * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Flowing physics-driven bioluminescent cape/scarf (drawn in world space behind diver)
    ctx.save();
    ctx.translate(px * 0.72, py * 0.56);
    const capeGrad = ctx.createLinearGradient(
      player.cape[0].x,
      player.cape[0].y,
      player.cape[player.cape.length - 1].x,
      player.cape[player.cape.length - 1].y
    );
    capeGrad.addColorStop(0, rgba(trim, 0.86));
    capeGrad.addColorStop(0.5, rgba(activeMood.coralPalette[3], 0.58));
    capeGrad.addColorStop(1, rgba(trim, 0.04));

    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(player.cape[0].x, player.cape[0].y - 5);
    for (let i = 1; i < player.cape.length; i++) {
      const w = lerp(6, 1.2, i / (player.cape.length - 1));
      ctx.lineTo(player.cape[i].x, player.cape[i].y - w);
    }
    for (let i = player.cape.length - 1; i >= 0; i--) {
      const w = lerp(6, 1.2, i / (player.cape.length - 1));
      ctx.lineTo(player.cape[i].x, player.cape[i].y + w);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Soft ambient glow halo around diver for crisp silhouette readability
    const stealthGlow = isStealthActive() ? 0.52 : 1.0;
    drawGlow(ctx, drawX, drawY - 4, 88 + speedNorm * 28, trim, (0.24 + player.pulsePose * 0.35) * activeMood.glowBoost * stealthGlow);
    if (isStealthActive()) {
      ctx.save();
      ctx.strokeStyle = rgba([52, 245, 162], 0.55);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(drawX, drawY - 2, 34 + Math.sin(time * 2.5) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Articulated deep-sea explorer body
    ctx.save();
    ctx.translate(drawX, drawY);
    const scaleX = Math.abs(player.facing) < 0.08 ? 0.08 * (player.facing >= 0 ? 1 : -1) : player.facing;
    ctx.scale(scaleX, 1);
    ctx.rotate(player.tilt);

    // Soft forward volumetric helmet headlamp beam illuminating nearby ruins & reefs
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const beamLen = 215 + speedNorm * 45;
    const beamGrad = ctx.createLinearGradient(12, -18, 12 + beamLen, -14);
    beamGrad.addColorStop(0, rgba(lerpRGB(trim, [255, 250, 232], 0.52), 0.24 * activeMood.glowBoost));
    beamGrad.addColorStop(0.55, rgba(trim, 0.09 * activeMood.glowBoost));
    beamGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(10, -21);
    ctx.lineTo(12 + beamLen, -72);
    ctx.lineTo(12 + beamLen, 42);
    ctx.lineTo(10, -13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Helper for articulated swim leg + flipper
    const drawLeg = (phaseOffset, isBack) => {
      const swingAmp = 0.24 + speedNorm * 0.44;
      const hipAng = 0.32 + speedNorm * 0.85 + Math.sin(player.kickPhase + phaseOffset) * swingAmp;
      const kneeAng = Math.sin(player.kickPhase + phaseOffset - 0.85) * (0.28 + speedNorm * 0.38);

      ctx.save();
      ctx.translate(-3, 8);
      ctx.rotate(hipAng);
      ctx.strokeStyle = rgbStr(isBack ? suitBase : suitLit);
      ctx.lineWidth = isBack ? 6.2 : 6.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 14);
      ctx.stroke();

      ctx.translate(0, 14);
      ctx.rotate(kneeAng);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 13);
      ctx.stroke();

      // Luminous flipper blade
      ctx.fillStyle = rgba(isBack ? lerpRGB(suitBase, trim, 0.35) : lerpRGB(suitLit, trim, 0.58), 0.94);
      ctx.beginPath();
      ctx.moveTo(-2, 12);
      ctx.lineTo(12, 18);
      ctx.lineTo(10, 23);
      ctx.lineTo(-4, 17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Rear leg
    drawLeg(Math.PI, true);

    // Rear arm
    const armSwim = -0.35 - speedNorm * 0.72 + Math.sin(player.kickPhase * 0.5) * 0.22;
    const armReach = player.pulsePose * 0.95;
    ctx.save();
    ctx.translate(2, -11);
    ctx.rotate(armSwim - armReach);
    ctx.strokeStyle = rgbStr(suitBase);
    ctx.lineWidth = 5.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(4, 21);
    ctx.stroke();
    ctx.restore();

    // Back-mounted aether / air tank with tiny glowing gauge strip
    ctx.save();
    ctx.translate(-10, -14);
    ctx.rotate(0.14 + speedNorm * 0.22);
    ctx.fillStyle = "rgb(20, 48, 76)";
    ctx.strokeStyle = rgba(warmAccent, 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-5.5, 0, 11, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(trim, player.dashCooldown > 0 ? 0.4 : 0.92);
    ctx.fillRect(-2, 6, 4, 11);
    ctx.restore();

    // Sleek torso tunic with gentle forward swim pitch
    ctx.save();
    ctx.rotate(0.14 + speedNorm * 0.42);
    const torsoGrad = ctx.createLinearGradient(-7, -14, 9, 10);
    torsoGrad.addColorStop(0, rgbStr(suitLit));
    torsoGrad.addColorStop(1, rgbStr(suitBase));
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.roundRect(-7.5, -14, 15, 25, 6.5);
    ctx.fill();
    // Glowing chest seam & emblem
    ctx.strokeStyle = rgba(trim, 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(2, -11);
    ctx.lineTo(2, 7);
    ctx.stroke();
    ctx.fillStyle = rgba(lerpRGB(trim, [255, 255, 255], 0.55), 0.96);
    ctx.beginPath();
    ctx.arc(2.5, -5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    // Belt strap
    ctx.fillStyle = rgba(warmAccent, 0.72);
    ctx.fillRect(-7.5, 4, 15, 2.6);
    ctx.restore();

    // Front leg
    drawLeg(0, false);

    // Front arm
    ctx.save();
    ctx.translate(4, -10);
    ctx.rotate(armSwim + 0.35 - armReach * 1.15);
    ctx.strokeStyle = rgbStr(suitLit);
    ctx.lineWidth = 5.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 13);
    ctx.lineTo(5, 21);
    ctx.stroke();
    // Glowing wrist lantern cuff
    ctx.fillStyle = rgba(trim, 0.92);
    ctx.beginPath();
    ctx.arc(4.5, 19.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Round illuminated diving helmet
    ctx.save();
    ctx.translate(3 + speedNorm * 3.5, -21);
    ctx.rotate(0.08 + speedNorm * 0.14);
    ctx.fillStyle = "rgb(18, 42, 68)";
    ctx.strokeStyle = rgba(lerpRGB(warmAccent, [220, 245, 255], 0.35), 0.75);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing curved visor glass facing forward
    const visorGrad = ctx.createRadialGradient(4.5, -2, 1, 4, 0, 7.5);
    visorGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    visorGrad.addColorStop(0.45, rgba(trim, 0.92));
    visorGrad.addColorStop(1, rgba(activeMood.coralPalette[3], 0.72));
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.ellipse(4.4, -0.4, 5.6, 4.8, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // tiny helmet specular glint
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(6.2, -2.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();


    ctx.restore();
  }

  // =========================================================================
  // INTERACTIVE PANTOGRAPH NETWORK (Arms, Connecting Joints & Tracking Nodes)
  // =========================================================================

  const stageEl = document.querySelector(".stage");
  const pantoPanel = document.getElementById("panto-panel");
  const btnPantoToggle = document.getElementById("btn-panto-toggle");
  const pantoModeBtns = Array.from(document.querySelectorAll(".panto-mode"));
  const pantoRatioSlider = document.getElementById("panto-ratio");
  const pantoRatioVal = document.getElementById("panto-ratio-val");
  const pantoDampSlider = document.getElementById("panto-damp");
  const pantoDampVal = document.getElementById("panto-damp-val");
  const pantoAngleSlider = document.getElementById("panto-angle");
  const pantoAngleVal = document.getElementById("panto-angle-val");
  const btnPantoTrace = document.getElementById("btn-panto-trace");
  const btnPantoVis = document.getElementById("btn-panto-vis");
  const btnPantoReset = document.getElementById("btn-panto-reset");
  const pantoReadout = document.getElementById("panto-readout");

  const panto = {
    visible: true,
    showTrace: true,
    mode: "player", // "player" | "manual" | "orbit"
    ratio: 0.85,
    damping: 0.55,
    angle: 0,         // degrees (-45..45) rotating blueprint & pantograph arm alignment
    hoveredNode: null,
    draggingNode: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    // Wall & sanctuary keystone anchor mounts (fixed to ancient stonework)
    anchors: {
      left: { x: 334, y: 336, label: "L-MOUNT" },
      right: { x: 1266, y: 306, label: "R-MOUNT" },
      top: { x: 800, y: 226, label: "APEX" },
    },
    // Draggable / trackable connecting hub nodes
    nodes: {
      left: { x: 582, y: 448, tx: 582, ty: 448, label: "L-HUB", baseDx: -218, baseDy: 6 },
      center: { x: 800, y: 442, tx: 800, ty: 442, label: "MASTER", baseDx: 0, baseDy: 0 },
      right: { x: 1018, y: 432, tx: 1018, ty: 432, label: "R-HUB", baseDx: 218, baseDy: -8 },
    },
    // Fading luminous motion-transfer trace paths
    traceCenter: [],
    traceLeft: [],
    traceRight: [],
    traceTimer: 0,
    readoutTimer: 0,
    pulsePhase: 0,
  };

  function setPantoMode(mode) {
    panto.mode = mode;
    for (const btn of pantoModeBtns) {
      btn.classList.toggle("is-active", btn.dataset.track === mode);
    }
    if (mode === "manual") {
      // Lock current positions as manual targets so arms stay gracefully where left
      for (const key of ["left", "center", "right"]) {
        panto.nodes[key].tx = panto.nodes[key].x;
        panto.nodes[key].ty = panto.nodes[key].y;
      }
    }
  }

  function resetPantograph() {
    panto.nodes.center.tx = 800;
    panto.nodes.center.ty = 442;
    panto.nodes.left.tx = 582;
    panto.nodes.left.ty = 448;
    panto.nodes.right.tx = 1018;
    panto.nodes.right.ty = 432;
    panto.traceCenter.length = 0;
    panto.traceLeft.length = 0;
    panto.traceRight.length = 0;
    spawnPulse(800, 442, 0.72);
    playPulseChime(0.5);
  }

  // Exact 2-bone law-of-cosines inverse kinematics solver (NaN-safe)
  function solveIK(ax, ay, tx, ty, l1, l2, bendDir = 1) {
    const dx = tx - ax;
    const dy = ty - ay;
    const rawDist = Math.hypot(dx, dy) || 0.001;
    const maxReach = l1 + l2 - 2;
    const minReach = Math.abs(l1 - l2) + 8;
    const dist = clamp(rawDist, minReach, maxReach);
    const cosA = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const baseAngle = Math.atan2(dy, dx);
    const jointAngle = baseAngle + bendDir * Math.acos(cosA);
    return {
      x: ax + Math.cos(jointAngle) * l1,
      y: ay + Math.sin(jointAngle) * l1,
      endX: ax + (dx / rawDist) * dist,
      endY: ay + (dy / rawDist) * dist,
    };
  }

  function getPantographNodeAt(wx, wy) {
    if (!panto.visible) return null;
    const px = pointer.x * 0.64;
    const py = pointer.y * 0.48;
    const hitR = 32;
    // Check master hub first so center is easiest to grab
    for (const key of ["center", "left", "right"]) {
      const n = panto.nodes[key];
      if (Math.hypot(wx - (n.x + px), wy - (n.y + py)) <= hitR) {
        return key;
      }
    }
    return null;
  }

  function updatePantograph(dt, time) {
    panto.pulsePhase += dt * 0.9;

    const c = panto.nodes.center;
    const l = panto.nodes.left;
    const r = panto.nodes.right;

    // Update target coordinates from tracking mode unless a node is actively dragged
    if (panto.mode === "player" && panto.draggingNode !== "center") {
      c.tx = clamp(player.x, 420, 1180);
      c.ty = clamp(player.y - 8, 220, 665);
    } else if (panto.mode === "orbit" && panto.draggingNode !== "center") {
      c.tx = 800 + Math.sin(time * 0.55) * 235;
      c.ty = 438 + Math.sin(time * 1.1) * 108;
    }

    // Flanking relay nodes scale motion from center using adjustable Pantograph Ratio
    if (panto.mode !== "manual") {
      // Flanking relay nodes scale & rotate around center using Arm Ratio + Arm Angle
      const angRad = (panto.angle * Math.PI) / 180;
      const cosA = Math.cos(angRad);
      const sinA = Math.sin(angRad);
      const dxC = c.tx - 800;
      const dyC = c.ty - 442;
      const span = lerp(155, 295, clamp((panto.ratio - 0.4) / 1.0, 0, 1));
      if (panto.draggingNode !== "left") {
        l.tx = clamp(800 - span * cosA + dxC * (0.45 * panto.ratio), 355, c.tx - 78);
        l.ty = clamp(448 - span * sinA + dyC * (0.72 * panto.ratio), 255, 650);
      }
      if (panto.draggingNode !== "right") {
        r.tx = clamp(800 + span * cosA + dxC * (0.45 * panto.ratio), c.tx + 78, 1245);
        r.ty = clamp(432 + span * sinA + dyC * (0.72 * panto.ratio), 245, 645);
      }
    }

    // Damping slider maps smoothly from snappy (0.15) to dreamy hydraulic glide (0.95)
    const followSpeed = lerp(15, 2.4, panto.damping);
    const k = 1 - Math.exp(-dt * followSpeed);

    for (const key of ["left", "center", "right"]) {
      const n = panto.nodes[key];
      if (panto.draggingNode === key) {
        n.x = n.tx;
        n.y = n.ty;
      } else {
        n.x = lerp(n.x, n.tx, k);
        n.y = lerp(n.y, n.ty, k);
      }
    }

    // Record fading motion-transfer trace ribbons
    if (panto.showTrace && panto.visible) {
      panto.traceTimer -= dt;
      if (panto.traceTimer <= 0) {
        panto.traceTimer = 0.045;
        panto.traceCenter.push({ x: c.x, y: c.y });
        panto.traceLeft.push({ x: l.x, y: l.y });
        panto.traceRight.push({ x: r.x, y: r.y });
        if (panto.traceCenter.length > 52) panto.traceCenter.shift();
        if (panto.traceLeft.length > 42) panto.traceLeft.shift();
        if (panto.traceRight.length > 42) panto.traceRight.shift();
      }
    }

    // Update crisp subtle coordinate readout (~10 Hz to avoid DOM thrash)
    panto.readoutTimer -= dt;
    if (panto.readoutTimer <= 0 && pantoReadout) {
      panto.readoutTimer = 0.1;
      const modeTag = panto.draggingNode
        ? `DRAG ${panto.draggingNode.toUpperCase()}`
        : `${panto.mode.toUpperCase()} · ${panto.ratio.toFixed(2)}×`;
      pantoReadout.children[0].textContent = `HUB ${Math.round(c.x)}, ${Math.round(c.y)}`;
      pantoReadout.children[1].textContent = modeTag;
    }
  }

  // Visual helper: submerged bronze-slate mechanical pantograph arm with glowing conduit
  function drawPantoArm(ax, ay, bx, by, width, col, time, phase, parallelOffset = 0) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const x1 = ax + nx * parallelOffset;
    const y1 = ay + ny * parallelOffset;
    const x2 = bx + nx * parallelOffset;
    const y2 = by + ny * parallelOffset;

    ctx.save();
    ctx.lineCap = "round";

    // Dark recessed shadow stroke for crisp depth separation
    ctx.strokeStyle = "rgba(1, 8, 20, 0.72)";
    ctx.lineWidth = width + 4.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 2.5);
    ctx.lineTo(x2, y2 + 2.5);
    ctx.stroke();

    // Machined submerged bronze-slate strut body
    const armGrad = ctx.createLinearGradient(x1, y1 - nx * 4, x2, y2 + nx * 4);
    armGrad.addColorStop(0, "rgb(38, 62, 86)");
    armGrad.addColorStop(0.5, "rgb(56, 86, 108)");
    armGrad.addColorStop(1, "rgb(32, 54, 78)");
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Warm antique bronze rim glint
    ctx.strokeStyle = rgba(lerpRGB([165, 196, 212], activeMood.runeSecondary, 0.3), 0.38);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * (width * 0.32), y1 + ny * (width * 0.32));
    ctx.lineTo(x2 + nx * (width * 0.32), y2 + ny * (width * 0.32));
    ctx.stroke();

    // Inner glowing bioluminescent energy conduit
    const wake = pulseEnergyAt((x1 + x2) * 0.5, (y1 + y2) * 0.5);
    ctx.strokeStyle = rgba(col, clamp((0.52 + wake * 0.5) * activeMood.glowBoost, 0.3, 1));
    ctx.lineWidth = Math.max(1.5, width * 0.24);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Travelling glowing energy pulse bead gliding along the linkage arm
    const tBead = (panto.pulsePhase * 0.55 + phase) % 1;
    const px = lerp(x1, x2, tBead);
    const py = lerp(y1, y2, tBead);
    drawGlow(ctx, px, py, width * 2.2, col, 0.38 * activeMood.glowBoost);
    ctx.fillStyle = "rgba(236, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.7, width * 0.22), 0, Math.PI * 2);
    ctx.fill();


    ctx.restore();
  }

  // Visual helper: true expanding diamond scissor pantograph connecting two nodes
  function drawScissorBridge(x1, y1, x2, y2, stages, col, time, phaseBase) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const segSpan = dist / stages;
    // Height of each scissor diamond opens wider as endpoints move closer!
    const armLen = Math.max(segSpan * 0.62, 62);
    const halfH = Math.sqrt(Math.max(25, armLen * armLen - (segSpan * 0.5) * (segSpan * 0.5)));
    const clampedH = Math.min(halfH, 54);

    const joints = [];
    for (let i = 0; i < stages; i++) {
      const t0 = i / stages;
      const tMid = (i + 0.5) / stages;
      const t1 = (i + 1) / stages;
      const ax = lerp(x1, x2, t0);
      const ay = lerp(y1, y2, t0);
      const bx = lerp(x1, x2, t1);
      const by = lerp(y1, y2, t1);
      const tx = lerp(x1, x2, tMid) + nx * clampedH;
      const ty = lerp(y1, y2, tMid) + ny * clampedH;
      const kx = lerp(x1, x2, tMid) - nx * clampedH;
      const ky = lerp(y1, y2, tMid) - ny * clampedH;

      // Crossed diagonal scissor arms
      drawPantoArm(ax, ay, tx, ty, 5.2, col, time, phaseBase + i * 0.2);
      drawPantoArm(tx, ty, bx, by, 5.2, col, time, phaseBase + i * 0.2 + 0.1);
      drawPantoArm(ax, ay, kx, ky, 5.2, col, time, phaseBase + i * 0.2 + 0.3);
      drawPantoArm(kx, ky, bx, by, 5.2, col, time, phaseBase + i * 0.2 + 0.4);

      joints.push({ x: tx, y: ty, r: 5.5, rot: tMid * 3 + clampedH * 0.04 });
      joints.push({ x: kx, y: ky, r: 5.5, rot: -tMid * 3 - clampedH * 0.04 });
      if (i > 0) joints.push({ x: ax, y: ay, r: 6.2, rot: clampedH * 0.05 });
    }
    return joints;
  }

  // Visual helper: machined rotating connecting point / hub joint
  function drawPantoJoint(x, y, radius, col, rotAngle, interactiveKey, time) {
    const isHovered = interactiveKey && panto.hoveredNode === interactiveKey;
    const isDragged = interactiveKey && panto.draggingNode === interactiveKey;
    const isMaster = interactiveKey === "center";
    const wake = pulseEnergyAt(x, y);
    const prox = Math.hypot(x - player.x, y - player.y) < 120 ? 0.45 : 0;
    const glowA = clamp(
      (0.32 + (isHovered || isDragged ? 0.48 : 0) + wake * 0.65 + prox) * activeMood.glowBoost,
      0.22,
      1.2
    );

    drawGlow(ctx, x, y, radius * (isMaster ? 4.4 : 3.2), isDragged ? activeMood.runeSecondary : col, glowA * 0.38);

    ctx.save();
    ctx.translate(x, y);

    // Subtle outer targeting reticle on interactive draggable nodes
    if (interactiveKey) {
      ctx.save();
      ctx.rotate(time * (isDragged ? 1.8 : 0.45));
      ctx.strokeStyle = rgba(
        isDragged || isHovered ? activeMood.runeSecondary : col,
        isDragged ? 0.95 : isHovered ? 0.78 : 0.36
      );
      ctx.lineWidth = isDragged || isHovered ? 2.1 : 1.4;
      ctx.setLineDash(isMaster ? [10, 6] : [6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, radius + (isHovered || isDragged ? 11 : 7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Drop shadow
    ctx.fillStyle = "rgba(1, 8, 20, 0.72)";
    ctx.beginPath();
    ctx.arc(0, 2, radius + 2, 0, Math.PI * 2);
    ctx.fill();

    // Outer bronze-slate bearing housing
    ctx.fillStyle = "rgb(26, 48, 72)";
    ctx.strokeStyle = rgba(lerpRGB([175, 202, 220], activeMood.runeSecondary, isDragged ? 0.8 : 0.35), 0.78);
    ctx.lineWidth = interactiveKey ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating internal tick ring
    ctx.save();
    ctx.rotate(rotAngle);
    ctx.strokeStyle = rgba(col, 0.6);
    ctx.lineWidth = 1.4;
    const ticks = isMaster ? 6 : 4;
    for (let i = 0; i < ticks; i++) {
      const a = (Math.PI * 2 * i) / ticks;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius * 0.48), Math.sin(a) * (radius * 0.48));
      ctx.lineTo(Math.cos(a) * (radius * 0.82), Math.sin(a) * (radius * 0.82));
      ctx.stroke();
    }
    ctx.restore();

    // Glowing core eye / pivot rivet
    const coreCol = isDragged ? activeMood.runeSecondary : col;
    ctx.fillStyle = rgba(lerpRGB(coreCol, [255, 255, 255], 0.55), 0.96);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.3, radius * 0.38), 0, Math.PI * 2);
    ctx.fill();

    // Tiny crisp node badge when hovered/dragged
    if (interactiveKey && (isHovered || isDragged)) {
      ctx.font = "600 9px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(232, 250, 255, 0.92)";
      ctx.fillText(panto.nodes[interactiveKey].label, 0, -radius - 16);
    }


    ctx.restore();
  }

  function renderTraceCurve(pts, col, alphaScale) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < pts.length; i++) {
      const k = i / pts.length;
      ctx.strokeStyle = rgba(col, k * k * alphaScale);
      ctx.lineWidth = 1.2 + k * 2.4;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderPantograph(time, px, py) {
    if (!panto.visible) return;
    const ox = px * 0.64;
    const oy = py * 0.48;
    const colPrimary = activeMood.runePrimary;
    const colSecondary = activeMood.runeSecondary;
    const aL = panto.anchors.left;
    const aR = panto.anchors.right;
    const aT = panto.anchors.top;
    const nL = panto.nodes.left;
    const nC = panto.nodes.center;
    const nR = panto.nodes.right;

    ctx.save();
    ctx.translate(ox, oy);

    // 1. Fading bioluminescent pantograph motion-transfer trace ribbons
    if (panto.showTrace) {
      renderTraceCurve(panto.traceLeft, activeMood.coralPalette[0], 0.36);
      renderTraceCurve(panto.traceRight, activeMood.coralPalette[1], 0.36);
      renderTraceCurve(panto.traceCenter, colSecondary, 0.56);
    }

    // 2. Upper keystone vertical collapsible pantograph scissor strut
    const topJoints = drawScissorBridge(aT.x, aT.y, nC.x, nC.y, 2, colSecondary, time, 0.05);

    // 3. Left & Right 2-bone IK wall-anchored arms + parallel pantograph guide rods
    const ikL = solveIK(aL.x, aL.y, nL.x, nL.y, 245, 240, -1);
    const ikR = solveIK(aR.x, aR.y, nR.x, nR.y, 245, 240, 1);

    drawPantoArm(aL.x, aL.y, ikL.x, ikL.y, 8.5, colPrimary, time, 0.1, 0);
    drawPantoArm(aL.x, aL.y, ikL.x, ikL.y, 3.6, colSecondary, time, 0.6, -12);
    drawPantoArm(ikL.x, ikL.y, nL.x, nL.y, 7.6, colPrimary, time, 0.35, 0);
    drawPantoArm(ikL.x, ikL.y, nL.x, nL.y, 3.2, colSecondary, time, 0.85, -10);

    drawPantoArm(aR.x, aR.y, ikR.x, ikR.y, 8.5, colPrimary, time, 0.15, 0);
    drawPantoArm(aR.x, aR.y, ikR.x, ikR.y, 3.6, colSecondary, time, 0.65, 12);
    drawPantoArm(ikR.x, ikR.y, nR.x, nR.y, 7.6, colPrimary, time, 0.4, 0);
    drawPantoArm(ikR.x, ikR.y, nR.x, nR.y, 3.2, colSecondary, time, 0.9, 10);

    // 4. Central diamond scissor pantograph bridges linking Left ↔ Master ↔ Right
    const leftBridgeJoints = drawScissorBridge(nL.x, nL.y, nC.x, nC.y, 2, colPrimary, time, 0.25);
    const rightBridgeJoints = drawScissorBridge(nC.x, nC.y, nR.x, nR.y, 2, colPrimary, time, 0.5);

    // 5. Render secondary rotating hinge joints
    for (const j of [...topJoints, ...leftBridgeJoints, ...rightBridgeJoints]) {
      drawPantoJoint(j.x, j.y, j.r, colPrimary, j.rot, null, time);
    }

    // 6. Anchor wall brackets & IK elbows
    drawPantoJoint(aL.x, aL.y, 13, colSecondary, Math.atan2(ikL.y - aL.y, ikL.x - aL.x), null, time);
    drawPantoJoint(aR.x, aR.y, 13, colSecondary, Math.atan2(ikR.y - aR.y, ikR.x - aR.x), null, time);
    drawPantoJoint(aT.x, aT.y, 12, colSecondary, Math.atan2(nC.y - aT.y, nC.x - aT.x), null, time);
    drawPantoJoint(ikL.x, ikL.y, 9.5, colPrimary, Math.atan2(nL.y - ikL.y, nL.x - ikL.x), null, time);
    drawPantoJoint(ikR.x, ikR.y, 9.5, colPrimary, Math.atan2(nR.y - ikR.y, nR.x - ikR.x), null, time);

    // 7. Interactive draggable tracking hub nodes (drawn crisp on top!)
    drawPantoJoint(nL.x, nL.y, 12.5, colPrimary, time * 0.4, "left", time);
    drawPantoJoint(nR.x, nR.y, 12.5, colPrimary, -time * 0.4, "right", time);
    drawPantoJoint(nC.x, nC.y, 16, colSecondary, Math.atan2(nC.y - aT.y, nC.x - aT.x), "center", time);


    ctx.restore();
  }

  // =========================================================================
  // MINIATURE GEOMETRIC BLUEPRINT (Live Wireframe Schematic)
  // =========================================================================

  const bpCard = document.getElementById("blueprint-card");
  const btnBpToggle = document.getElementById("btn-bp-toggle");
  const bpCanvas = document.getElementById("blueprint-canvas");
  const bpCtx = bpCanvas ? bpCanvas.getContext("2d") : null;
  const bpLinksEl = document.getElementById("bp-links");
  const BP_W = 448;
  const BP_H = 252;
  const BP_SX = BP_W / WORLD_W;
  const BP_SY = BP_H / WORLD_H;

  function renderBlueprint(time) {
    if (!bpCtx || bpCard?.classList.contains("is-collapsed")) return;
    const g = bpCtx;
    const primary = activeMood.runePrimary;
    const secondary = activeMood.runeSecondary;
    const gridCol = "rgba(96, 210, 248, 0.11)";
    const fineGridCol = "rgba(96, 210, 248, 0.05)";
    const wireDim = rgba(activeMood.causticColor, 0.3);
    const wireMid = rgba(primary, 0.62);
    const wireBright = rgba(lerpRGB(primary, [255, 255, 255], 0.45), 0.94);

    // 1. Deep cyanotype blueprint background
    const bg = g.createRadialGradient(BP_W * 0.5, BP_H * 0.45, 20, BP_W * 0.5, BP_H * 0.5, BP_W * 0.68);
    bg.addColorStop(0, "rgb(7, 38, 72)");
    bg.addColorStop(1, "rgb(2, 16, 36)");
    g.fillStyle = bg;
    g.fillRect(0, 0, BP_W, BP_H);

    // 2. Crisp architectural drafting grid + ticks
    g.lineWidth = 1;
    g.strokeStyle = fineGridCol;
    g.beginPath();
    for (let x = 16; x < BP_W; x += 16) {
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, BP_H);
    }
    for (let y = 16; y < BP_H; y += 16) {
      g.moveTo(0, y + 0.5);
      g.lineTo(BP_W, y + 0.5);
    }
    g.stroke();

    g.strokeStyle = gridCol;
    g.beginPath();
    for (let x = 64; x < BP_W; x += 64) {
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, BP_H);
    }
    for (let y = 64; y < BP_H; y += 64) {
      g.moveTo(0, y + 0.5);
      g.lineTo(BP_W, y + 0.5);
    }
    g.stroke();

    // Central schematic datum axes (dashed crosshair)
    g.save();
    g.strokeStyle = "rgba(116, 224, 250, 0.2)";
    g.setLineDash([6, 5]);
    g.beginPath();
    g.moveTo(BP_W * 0.5, 8);
    g.lineTo(BP_W * 0.5, BP_H - 8);
    g.moveTo(8, BP_H * 0.5);
    g.lineTo(BP_W - 8, BP_H * 0.5);
    g.stroke();
    g.restore();

    // Sweeping gentle sonar scan line
    const scanX = ((time * 54) % (BP_W + 60)) - 30;
    const scanGrad = g.createLinearGradient(scanX - 28, 0, scanX + 4, 0);
    scanGrad.addColorStop(0, "rgba(0,0,0,0)");
    scanGrad.addColorStop(1, rgba(primary, 0.14));
    g.fillStyle = scanGrad;
    g.fillRect(scanX - 28, 0, 32, BP_H);

    // 3. Geometric ancient wall & sanctuary arch wireframe shapes
    g.save();
    g.scale(BP_SX, BP_SY);

    g.strokeStyle = wireDim;
    g.lineWidth = 3.2;

    // Left wall silhouette outline
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(176, 86);
    g.lineTo(258, 220);
    g.lineTo(342, 330);
    g.lineTo(452, 505);
    g.lineTo(548, 705);
    g.lineTo(650, 900);
    g.stroke();

    // Right wall silhouette outline
    g.beginPath();
    g.moveTo(1600, 0);
    g.lineTo(1358, 112);
    g.lineTo(1262, 280);
    g.lineTo(1168, 485);
    g.lineTo(1066, 680);
    g.lineTo(956, 900);
    g.stroke();

    // Central Sanctuary Arch shape & concentric seal geometry
    g.strokeStyle = rgba(activeMood.causticColor, 0.42);
    g.lineWidth = 3.4;
    g.beginPath();
    g.arc(800, 372, 120, Math.PI, 0, false);
    g.lineTo(920, 680);
    g.moveTo(680, 372);
    g.lineTo(680, 680);
    g.stroke();

    // Sanctuary pylons rectangles
    g.strokeStyle = "rgba(116, 222, 248, 0.25)";
    g.lineWidth = 2.6;
    g.strokeRect(595, 250, 83, 430);
    g.strokeRect(922, 240, 86, 440);

    // Inner concentric geometric seal circle + radial cross
    g.beginPath();
    g.arc(800, 398, 52, 0, Math.PI * 2);
    g.moveTo(826, 398);
    g.arc(800, 398, 26, 0, Math.PI * 2);
    g.stroke();

    // Coral shelf schematic arc shapes
    g.strokeStyle = rgba(activeMood.coralPalette[1], 0.36);
    g.lineWidth = 2.6;
    for (const s of shelves) {
      if (s.layer === "fg") continue;
      const sx = s.side === 1 ? s.x + s.w * 0.32 : s.x - s.w * 0.32;
      g.beginPath();
      g.ellipse(sx, s.y + 8, s.w * 0.42, 14, 0, 0, Math.PI * 2);
      g.stroke();
    }

    // 4. Discoverable Echo relic markers (dashed circle or lit diamond)
    for (const ec of echoes) {
      const col = activeMood.coralPalette[ec.paletteIdx];
      g.save();
      g.translate(ec.x, ec.y);
      if (ec.found) {
        g.fillStyle = rgba(col, 0.85);
        g.beginPath();
        g.moveTo(0, -14);
        g.lineTo(14, 0);
        g.lineTo(0, 14);
        g.lineTo(-14, 0);
        g.closePath();
        g.fill();
      } else {
        g.strokeStyle = rgba(col, 0.65);
        g.lineWidth = 3;
        g.setLineDash([8, 6]);
        g.beginPath();
        g.arc(0, 0, 20, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }

    // Active click/sonar pulse rings mirrored on blueprint
    for (const p of pulses) {
      g.strokeStyle = rgba(primary, p.alpha * 0.55);
      g.lineWidth = 3.2;
      g.beginPath();
      g.arc(p.x, p.y, p.radius * 0.9, 0, Math.PI * 2);
      g.stroke();
    }

    // 5. Live Pantograph Network Geometric Wireframe (lines, diamonds & connection points!)
    if (panto.visible) {
      const aL = panto.anchors.left;
      const aR = panto.anchors.right;
      const aT = panto.anchors.top;
      const nL = panto.nodes.left;
      const nC = panto.nodes.center;
      const nR = panto.nodes.right;
      const ikL = solveIK(aL.x, aL.y, nL.x, nL.y, 245, 240, -1);
      const ikR = solveIK(aR.x, aR.y, nR.x, nR.y, 245, 240, 1);

      // Fading trace path lines
      if (panto.showTrace && panto.traceCenter.length > 1) {
        g.strokeStyle = rgba(secondary, 0.48);
        g.lineWidth = 2.8;
        g.beginPath();
        panto.traceCenter.forEach((pt, idx) => {
          if (idx === 0) g.moveTo(pt.x, pt.y);
          else g.lineTo(pt.x, pt.y);
        });
        g.stroke();
      }

      // Wireframe helper for scissor diamond geometry
      const drawBpScissor = (x1, y1, x2, y2, stages, strokeCol) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const segSpan = dist / stages;
        const armLen = Math.max(segSpan * 0.62, 62);
        const h = Math.min(Math.sqrt(Math.max(25, armLen * armLen - (segSpan * 0.5) * (segSpan * 0.5))), 54);
        const pts = [];
        g.strokeStyle = strokeCol;
        g.lineWidth = 3.2;
        for (let i = 0; i < stages; i++) {
          const ax = lerp(x1, x2, i / stages);
          const ay = lerp(y1, y2, i / stages);
          const bx = lerp(x1, x2, (i + 1) / stages);
          const by = lerp(y1, y2, (i + 1) / stages);
          const mx = lerp(x1, x2, (i + 0.5) / stages);
          const my = lerp(y1, y2, (i + 0.5) / stages);
          const tx = mx + nx * h;
          const ty = my + ny * h;
          const kx = mx - nx * h;
          const ky = my - ny * h;
          g.beginPath();
          g.moveTo(ax, ay);
          g.lineTo(tx, ty);
          g.lineTo(bx, by);
          g.lineTo(kx, ky);
          g.closePath();
          g.stroke();
          pts.push([tx, ty], [kx, ky]);
          if (i > 0) pts.push([ax, ay]);
        }
        return pts;
      };

      const topPts = drawBpScissor(aT.x, aT.y, nC.x, nC.y, 2, rgba(secondary, 0.72));
      const leftPts = drawBpScissor(nL.x, nL.y, nC.x, nC.y, 2, wireMid);
      const rightPts = drawBpScissor(nC.x, nC.y, nR.x, nR.y, 2, wireMid);

      // Primary 2-bone IK arm lines
      g.strokeStyle = wireBright;
      g.lineWidth = 4.6;
      g.beginPath();
      g.moveTo(aL.x, aL.y);
      g.lineTo(ikL.x, ikL.y);
      g.lineTo(nL.x, nL.y);
      g.moveTo(aR.x, aR.y);
      g.lineTo(ikR.x, ikR.y);
      g.lineTo(nR.x, nR.y);
      g.stroke();

      // Dashed geometric datum baseline connecting L-HUB -> MASTER -> R-HUB
      g.save();
      g.strokeStyle = rgba(secondary, 0.45);
      g.lineWidth = 2.6;
      g.setLineDash([12, 8]);
      g.beginPath();
      g.moveTo(nL.x, nL.y);
      g.lineTo(nC.x, nC.y);
      g.lineTo(nR.x, nR.y);
      g.stroke();
      g.restore();

      // Small scissor connection dots
      g.fillStyle = wireBright;
      for (const [jx, jy] of [...topPts, ...leftPts, ...rightPts]) {
        g.beginPath();
        g.arc(jx, jy, 6.5, 0, Math.PI * 2);
        g.fill();
      }

      // Square wall anchor mounts
      for (const a of [aL, aR, aT]) {
        g.fillStyle = "#03152c";
        g.strokeStyle = rgba(secondary, 0.92);
        g.lineWidth = 4;
        g.fillRect(a.x - 12, a.y - 12, 24, 24);
        g.strokeRect(a.x - 12, a.y - 12, 24, 24);
      }

      // Elbow pivot circles
      for (const el of [ikL, ikR]) {
        g.fillStyle = "#03152c";
        g.strokeStyle = wireBright;
        g.lineWidth = 3.8;
        g.beginPath();
        g.arc(el.x, el.y, 11, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }

      // Left & Right relay node diamonds
      for (const n of [nL, nR]) {
        g.save();
        g.translate(n.x, n.y);
        g.fillStyle = rgba(primary, 0.28);
        g.strokeStyle = wireBright;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(0, -18);
        g.lineTo(18, 0);
        g.lineTo(0, 18);
        g.lineTo(-18, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }

      // Master Hub double-ring targeting circle
      g.save();
      g.translate(nC.x, nC.y);
      g.fillStyle = rgba(secondary, 0.32);
      g.strokeStyle = rgba(secondary, 0.98);
      g.lineWidth = 4.5;
      g.beginPath();
      g.arc(0, 0, 22, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-32, 0);
      g.lineTo(32, 0);
      g.moveTo(0, -32);
      g.lineTo(0, 32);
      g.stroke();
      g.restore();
    }

    // 6. Live Player Diver directional chevron marker
    g.save();
    g.translate(player.x, player.y);
    const pAngle =
      Math.hypot(player.vx, player.vy) > 14
        ? Math.atan2(player.vy, player.vx)
        : player.facing >= 0
          ? 0
          : Math.PI;
    g.rotate(pAngle);
    g.fillStyle = "#ffffff";
    g.strokeStyle = rgba(primary, 0.96);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(22, 0);
    g.lineTo(-16, -13);
    g.lineTo(-8, 0);
    g.lineTo(-16, 13);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();

    g.restore();

    // 7. Crisp blueprint corner registration brackets & micro annotations
    g.strokeStyle = rgba(primary, 0.72);
    g.lineWidth = 2;
    const cLen = 14;
    g.beginPath();
    g.moveTo(8, 8 + cLen); g.lineTo(8, 8); g.lineTo(8 + cLen, 8);
    g.moveTo(BP_W - 8 - cLen, 8); g.lineTo(BP_W - 8, 8); g.lineTo(BP_W - 8, 8 + cLen);
    g.moveTo(8, BP_H - 8 - cLen); g.lineTo(8, BP_H - 8); g.lineTo(8 + cLen, BP_H - 8);
    g.moveTo(BP_W - 8 - cLen, BP_H - 8); g.lineTo(BP_W - 8, BP_H - 8); g.lineTo(BP_W - 8, BP_H - 8 - cLen);
    g.stroke();

    g.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    g.fillStyle = rgba(activeMood.causticColor, 0.78);
    g.fillText(`R ${panto.ratio.toFixed(2)}×`, 18, 28);
    g.textAlign = "right";
    g.fillText(`DIV ${Math.round(player.x)}, ${Math.round(player.y)}`, BP_W - 18, BP_H - 16);
    g.textAlign = "left";

    if (bpLinksEl) {
      bpLinksEl.textContent = tracer.active
        ? `TRACE · ${projection.pattern.toUpperCase()}`
        : panto.visible
          ? `LINKS 19 · ${panto.mode.toUpperCase()}`
          : "LINKS OFF";
    }

    // 8. Interactive Tracing Pointer Mode overlay (target guide, color-coded ink & stylus crosshair)
    if (tracer.active || tracer.strokes.length > 0) {
      const cx = BP_W * 0.5;
      const cy = BP_H * 0.5;
      const half = BP_H * 0.44;

      // Dashed target pattern guide outline
      if (tracer.active && tracer.targetPts.length > 1) {
        g.save();
        g.fillStyle = rgba(secondary, 0.55);
        for (let i = 0; i < tracer.targetPts.length; i++) {
          const [tx, ty] = tracer.targetPts[i];
          g.beginPath();
          g.arc(cx + tx * half, cy + ty * half, i === 0 ? 4.2 : 1.7, 0, Math.PI * 2);
          g.fill();
        }
        // Soft start ring pulse at first template point
        const [sx, sy] = tracer.targetPts[0];
        g.strokeStyle = rgba(secondary, 0.65 + 0.3 * Math.sin(time * 4));
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(cx + sx * half, cy + sy * half, 8 + Math.sin(time * 3.5) * 2.5, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      // Live accuracy color-coded traced ink strokes
      drawTracedStrokes(g, cx, cy, half, 3.2, 0.95);

      // Precision glowing tracing stylus crosshair pointer
      if (tracer.active && tracer.hovering) {
        const px = cx + tracer.nx * half;
        const py = cy + tracer.ny * half;
        const onPath = nearestTargetDist(tracer.nx, tracer.ny) <= 0.16;
        const pCol = tracer.drawing
          ? onPath
            ? [96, 255, 224]
            : [255, 168, 108]
          : [224, 248, 255];

        g.save();
        g.strokeStyle = rgba(pCol, 0.95);
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(px, py, tracer.drawing ? 6 : 8.5, 0, Math.PI * 2);
        g.moveTo(px - 14, py); g.lineTo(px - 4, py);
        g.moveTo(px + 4, py); g.lineTo(px + 14, py);
        g.moveTo(px, py - 14); g.lineTo(px, py - 4);
        g.moveTo(px, py + 4); g.lineTo(px, py + 14);
        g.stroke();
        g.fillStyle = rgba(pCol, 0.98);
        g.beginPath();
        g.arc(px, py, 2.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }

  function toggleBlueprint() {
    if (!bpCard || !btnBpToggle) return;
    const collapsed = bpCard.classList.toggle("is-collapsed");
    btnBpToggle.setAttribute("aria-expanded", String(!collapsed));
  }
  btnBpToggle?.addEventListener("click", toggleBlueprint);

  // =========================================================================
  // INTERACTIVE TRACING POINTER & BLUEPRINT ACCURACY SCORING
  // =========================================================================

  const btnTraceMode = document.getElementById("btn-trace-mode");
  const btnTraceClear = document.getElementById("btn-trace-clear");
  const bpScoreEl = document.getElementById("bp-score");

  const tracer = {
    active: false,
    drawing: false,
    hovering: false,
    nx: 0,           // normalized pointer inside blueprint pattern (-1..1)
    ny: 0,
    strokes: [],     // array of strokes; each point: { x, y, err, good }
    activeStroke: null,
    targetPts: [],   // dense sampled target template points in (-1..1)
    accuracy: 0,
    coverage: 0,
    celebrated: false,
    lastHitDist: 0,
  };

  // Sample crisp geometric target templates in normalized (-1..1) space
  function samplePolyline(pts, perSeg = 14) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      for (let s = 0; s < perSeg; s++) {
        const t = s / perSeg;
        out.push([lerp(x1, x2, t), lerp(y1, y2, t)]);
      }
    }
    out.push([...pts[pts.length - 1]]);
    return out;
  }

  function buildTargetTemplate(pattern) {
    const pts = [];
    if (pattern === "live") {
      // Sanctuary Arch + concentric keystone circle
      const arch = [];
      arch.push([-0.62, 0.72]);
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI + (Math.PI * i) / 24;
        arch.push([Math.cos(a) * 0.62, -0.08 + Math.sin(a) * 0.64]);
      }
      arch.push([0.62, 0.72]);
      pts.push(...samplePolyline(arch, 3));
      for (let i = 0; i <= 32; i++) {
        const a = (Math.PI * 2 * i) / 32;
        pts.push([Math.cos(a) * 0.28, -0.08 + Math.sin(a) * 0.28]);
      }
    } else if (pattern === "astrolabe") {
      // Celestial outer ring + inscribed triangle
      for (let i = 0; i <= 48; i++) {
        const a = (Math.PI * 2 * i) / 48;
        pts.push([Math.cos(a) * 0.76, Math.sin(a) * 0.76]);
      }
      const tri = [];
      for (let k = 0; k <= 3; k++) {
        const a = -Math.PI * 0.5 + (Math.PI * 2 * k) / 3;
        tri.push([Math.cos(a) * 0.76, Math.sin(a) * 0.76]);
      }
      pts.push(...samplePolyline(tri, 16));
    } else if (pattern === "lattice") {
      // Sacred hexagon + horizontal/vertical axes
      const hex = [];
      for (let k = 0; k <= 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        hex.push([Math.cos(a) * 0.76, Math.sin(a) * 0.76]);
      }
      pts.push(...samplePolyline(hex, 11));
      pts.push(...samplePolyline([[-0.76, 0], [0.76, 0]], 16));
      pts.push(...samplePolyline([[0, -0.66], [0, 0.66]], 14));
    } else {
      // Undulating sonar bathymetry double loop
      for (let i = 0; i <= 54; i++) {
        const a = (Math.PI * 2 * i) / 54;
        const wob = 0.72 + 0.14 * Math.sin(a * 3);
        pts.push([Math.cos(a) * wob, Math.sin(a) * wob]);
      }
      for (let i = 0; i <= 32; i++) {
        const a = (Math.PI * 2 * i) / 32;
        pts.push([Math.cos(a) * 0.34, Math.sin(a) * 0.34]);
      }
    }
    return pts;
  }

  function nearestTargetDist(nx, ny) {
    let best = Infinity;
    for (let i = 0; i < tracer.targetPts.length; i++) {
      const d = Math.hypot(nx - tracer.targetPts[i][0], ny - tracer.targetPts[i][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function updateTraceScore() {
    const tol = 0.16; // forgiving yet rewarding tolerance in normalized units
    const allPts = [];
    for (const st of tracer.strokes) {
      for (const p of st) allPts.push(p);
    }
    if (allPts.length === 0 || tracer.targetPts.length === 0) {
      tracer.accuracy = 0;
      tracer.coverage = 0;
      if (bpScoreEl) {
        bpScoreEl.textContent = tracer.active ? "READY TO TRACE" : "ACC —";
        bpScoreEl.classList.remove("is-great");
      }
      return;
    }

    // Precision: how tightly drawn points hug the target template
    let precSum = 0;
    for (const p of allPts) {
      precSum += clamp(1 - Math.max(0, p.err - 0.03) / (tol * 1.45), 0, 1);
    }
    const precision = precSum / allPts.length;

    // Coverage: how much of the target template has been traced close enough
    let covered = 0;
    const step = 1;
    for (let i = 0; i < tracer.targetPts.length; i += step) {
      const [tx, ty] = tracer.targetPts[i];
      let hit = false;
      for (let j = 0; j < allPts.length; j += 1) {
        if (Math.hypot(allPts[j].x - tx, allPts[j].y - ty) <= tol) {
          hit = true;
          break;
        }
      }
      if (hit) covered++;
    }
    const coverage = covered / Math.ceil(tracer.targetPts.length / step);

    tracer.accuracy = Math.round(precision * 100);
    tracer.coverage = Math.round(coverage * 100);

    if (bpScoreEl) {
      const rank =
        coverage >= 0.84 && precision >= 0.78
          ? "MASTER"
          : coverage >= 0.68
            ? "ALIGNED"
            : `${tracer.coverage}% COV`;
      bpScoreEl.textContent = `ACC ${tracer.accuracy}% · ${rank}`;
      bpScoreEl.classList.toggle("is-great", coverage >= 0.82 && precision >= 0.72);
    }

    // Celebratory bioluminescent bloom & Level Complete modal when pattern reaches 82% coverage!
    if (!tracer.celebrated && coverage >= 0.82) {
      tracer.celebrated = true;
      spawnPulse(panto.nodes.center.x, panto.nodes.center.y, 1.45);
      triggerFeedback("success", panto.nodes.center.x, panto.nodes.center.y - 24, "✓ BLUEPRINT COMPLETE");
      playPulseChime(0.8);
      setTimeout(() => playPulseChime(0.55), 180);
      showLevelComplete();
    }
  }

  const lcModal = document.getElementById("level-complete");
  const lcStageEl = document.getElementById("lc-stage");
  const lcAccEl = document.getElementById("lc-acc");
  const lcCovEl = document.getElementById("lc-cov");
  const lcEchoesEl = document.getElementById("lc-echoes");
  const btnLcNext = document.getElementById("btn-lc-next");
  const btnLcReplay = document.getElementById("btn-lc-replay");
  const btnLcRestart = document.getElementById("btn-lc-restart");

  const startScreen = document.getElementById("start-screen");
  const pauseScreen = document.getElementById("pause-screen");
  const gameoverScreen = document.getElementById("gameover-screen");
  const btnStartPlay = document.getElementById("btn-start-play");
  const btnPauseResume = document.getElementById("btn-pause-resume");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnPauseTitle = document.getElementById("btn-pause-title");
  const btnGoRestart = document.getElementById("btn-go-restart");
  const btnGoTitle = document.getElementById("btn-go-title");
  const goStageEl = document.getElementById("go-stage");
  const goEchoesEl = document.getElementById("go-echoes");
  const goProgressEl = document.getElementById("go-progress");
  const hubHullEl = document.getElementById("hub-hull-val");

  let appMode = "start"; // "start" | "playing" | "paused" | "complete" | "gameover"
  let playerHull = 3;
  const MAX_HULL = 3;
  let invulnTimer = 0;

  function updateHullHud() {
    if (!hubHullEl) return;
    hubHullEl.textContent = "●".repeat(playerHull) + "○".repeat(MAX_HULL - playerHull);
    hubHullEl.classList.toggle("is-low", playerHull <= 1);
    hubHullEl.setAttribute("aria-label", `Hull integrity ${playerHull} of ${MAX_HULL}`);
  }

  function showScreen(mode) {
    appMode = mode;
    if (startScreen) startScreen.hidden = mode !== "start";
    if (pauseScreen) pauseScreen.hidden = mode !== "paused";
    if (gameoverScreen) gameoverScreen.hidden = mode !== "gameover";
    if (lcModal) lcModal.hidden = mode !== "complete";
    paused = mode === "paused" || mode === "complete" || mode === "gameover";
    btnPause?.setAttribute("aria-pressed", String(mode === "paused"));
    btnPause?.setAttribute("aria-label", mode === "paused" ? "Resume animation" : "Pause animation");
  }

  function resetGame(targetMode = "playing") {
    playerHull = MAX_HULL;
    invulnTimer = 0;
    updateHullHud();
    gameState.stage = 1;
    player.x = 800;
    player.y = 486;
    player.vx = 0;
    player.vy = 0;
    player.targetX = null;
    player.targetY = null;
    for (const ec of echoes) {
      ec.found = false;
      ec.pulse = 0;
    }
    refreshEchoHud();
    resetSwitchSequence();
    clearTraces();
    setProjectionPattern("live");
    for (const s of sentries) {
      s.state = "patrol";
      s.alertLevel = 0;
      s.stateTimer = 0;
    }
    soundLevel = 0;
    showScreen(targetMode);
  }

  function triggerGameOver() {
    if (appMode === "gameover") return;
    const echoesFound = echoes.reduce((acc, e) => acc + (e.found ? 1 : 0), 0);
    if (goStageEl) goStageEl.textContent = String(gameState.stage);
    if (goEchoesEl) goEchoesEl.textContent = `${echoesFound}/${echoes.length}`;
    if (goProgressEl) goProgressEl.textContent = `${gameState.puzzleCompletion.overallPct}%`;
    playWarningSound();
    showScreen("gameover");
  }

  function showLevelComplete() {
    if (!lcModal) return;
    const echoesFound = echoes.reduce((acc, e) => acc + (e.found ? 1 : 0), 0);
    if (lcStageEl) lcStageEl.textContent = `Stage ${gameState.stage}`;
    if (lcAccEl) lcAccEl.textContent = `${tracer.accuracy}%`;
    if (lcCovEl) lcCovEl.textContent = `${tracer.coverage}%`;
    if (lcEchoesEl) lcEchoesEl.textContent = `${echoesFound}/${echoes.length}`;
    showScreen("complete");
  }

  function hideLevelComplete() {
    if (appMode === "complete") showScreen("playing");
  }

  btnStartPlay?.addEventListener("click", () => {
    showScreen("playing");
    spawnPulse(player.x, player.y, 0.9);
    playPulseChime(0.5);
  });
  btnPauseResume?.addEventListener("click", () => showScreen("playing"));
  btnPauseRestart?.addEventListener("click", () => resetGame("playing"));
  btnPauseTitle?.addEventListener("click", () => resetGame("start"));
  btnGoRestart?.addEventListener("click", () => resetGame("playing"));
  btnGoTitle?.addEventListener("click", () => resetGame("start"));
  btnLcRestart?.addEventListener("click", () => resetGame("playing"));

  btnLcReplay?.addEventListener("click", () => {
    hideLevelComplete();
    clearTraces();
  });

  btnLcNext?.addEventListener("click", () => {
    hideLevelComplete();
    clearTraces();
    resetSwitchSequence();
    advanceStage();
  });

  function clearTraces() {
    tracer.strokes = [];
    tracer.activeStroke = null;
    tracer.celebrated = false;
    updateTraceScore();
  }

  function toggleTraceMode() {
    tracer.active = !tracer.active;
    bpCard?.classList.toggle("is-tracing", tracer.active);
    btnTraceMode?.classList.toggle("is-on", tracer.active);
    btnTraceMode?.setAttribute("aria-pressed", String(tracer.active));
    if (tracer.active) {
      tracer.targetPts = buildTargetTemplate(projection.pattern);
      // Expand blueprint if collapsed
      if (bpCard?.classList.contains("is-collapsed")) toggleBlueprint();
      setPantoMode("manual");
    } else {
      tracer.drawing = false;
      tracer.activeStroke = null;
    }
    updateTraceScore();
  }

  btnTraceMode?.addEventListener("click", toggleTraceMode);
  btnTraceClear?.addEventListener("click", clearTraces);

  // Convert client pointer event to normalized (-1..1) centered inside blueprint square
  function bpEventToNorm(e) {
    const rect = bpCanvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * BP_W;
    const py = ((e.clientY - rect.top) / rect.height) * BP_H;
    const cx = BP_W * 0.5;
    const cy = BP_H * 0.5;
    const half = BP_H * 0.44;
    return {
      nx: clamp((px - cx) / half, -1.2, 1.2),
      ny: clamp((py - cy) / half, -1.05, 1.05),
      px,
      py,
    };
  }

  function recordTracePoint(nx, ny) {
    if (!tracer.activeStroke) return;
    const prev = tracer.activeStroke[tracer.activeStroke.length - 1];
    if (prev && Math.hypot(nx - prev.x, ny - prev.y) < 0.025) return;
    const err = nearestTargetDist(nx, ny);
    tracer.lastHitDist = err;
    tracer.activeStroke.push({ x: nx, y: ny, err, good: err <= 0.16 });
    updateTraceScore();
  }

  // Draw traced strokes inside either the miniature blueprint or giant wall projections!
  function drawTracedStrokes(g, cx, cy, half, lwScale, alpha) {
    if (tracer.strokes.length === 0) return;
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const st of tracer.strokes) {
      if (st.length < 2) continue;
      for (let i = 1; i < st.length; i++) {
        const a = st[i - 1];
        const b = st[i];
        const col = b.good ? [92, 255, 224] : [255, 168, 108];
        g.strokeStyle = rgba(col, alpha * 0.92);
        g.lineWidth = lwScale * (b.good ? 1.0 : 0.85);
        g.beginPath();
        g.moveTo(cx + a.x * half, cy + a.y * half);
        g.lineTo(cx + b.x * half, cy + b.y * half);
        g.stroke();
      }
    }
    g.restore();
  }

  // Initialize default target template right away
  tracer.targetPts = buildTargetTemplate("live");

  // Blueprint pointer controls (Trace Mode draws accurately; normal mode navigates diver!)
  bpCanvas?.addEventListener("pointermove", (e) => {
    const pos = bpEventToNorm(e);
    tracer.nx = pos.nx;
    tracer.ny = pos.ny;
    tracer.hovering = true;

    if (tracer.active) {
      // Gently steer the real pantograph MASTER hub live to follow the tracing stylus!
      panto.nodes.center.tx = clamp(800 + pos.nx * 240, 460, 1140);
      panto.nodes.center.ty = clamp(442 + pos.ny * 160, 220, 650);
      if (tracer.drawing) {
        recordTracePoint(pos.nx, pos.ny);
      }
    }
  });

  bpCanvas?.addEventListener("pointerleave", () => {
    tracer.hovering = false;
    tracer.drawing = false;
    tracer.activeStroke = null;
  });

  bpCanvas?.addEventListener("pointerup", () => {
    tracer.drawing = false;
    tracer.activeStroke = null;
  });

  bpCanvas?.addEventListener("pointercancel", () => {
    tracer.drawing = false;
    tracer.activeStroke = null;
  });

  bpCanvas?.addEventListener("pointerdown", (e) => {
    if (tracer.active) {
      const pos = bpEventToNorm(e);
      tracer.nx = pos.nx;
      tracer.ny = pos.ny;
      tracer.drawing = true;
      tracer.activeStroke = [];
      tracer.strokes.push(tracer.activeStroke);
      recordTracePoint(pos.nx, pos.ny);
      bpCanvas.setPointerCapture?.(e.pointerId);
      playPulseChime(clamp((pos.nx + 1) * 0.5, 0.1, 0.9));
      return;
    }

    const rect = bpCanvas.getBoundingClientRect();
    const wx = clamp(((e.clientX - rect.left) / rect.width) * WORLD_W, 180, WORLD_W - 180);
    const wy = clamp(((e.clientY - rect.top) / rect.height) * WORLD_H, 90, 740);
    if (panto.mode === "manual") {
      panto.nodes.center.tx = clamp(wx, 420, 1180);
      panto.nodes.center.ty = clamp(wy, 200, 665);
    } else {
      player.targetX = wx;
      player.targetY = wy;
      player.targetRingAlpha = 1.0;
    }
    spawnPulse(wx, wy, 0.85);
    playPulseChime(wx / WORLD_W);
  });

  // =========================================================================
  // BLUEPRINT-TO-WALL PROJECTION SYSTEM (Volumetric Beams & Giant Wall Murals)
  // =========================================================================

  const btnProjToggle = document.getElementById("btn-proj-toggle");
  const projPatternBtns = Array.from(document.querySelectorAll(".bp-pat"));
  const projPowerSlider = document.getElementById("proj-power");
  const projPowerVal = document.getElementById("proj-power-val");
  const projPatternOrder = ["live", "astrolabe", "lattice", "topo"];

  const projection = {
    enabled: true,
    pattern: "live", // "live" | "astrolabe" | "lattice" | "topo"
    power: 0.75,
    // Three giant ancient wall surfaces targeted by the pantograph projection hubs
    targets: {
      left: { x: 185, y: 392, w: 300, h: 300, skewY: -0.09, scaleBase: 0.92 },
      right: { x: 1412, y: 368, w: 300, h: 300, skewY: 0.09, scaleBase: 0.92 },
      arch: { x: 800, y: 468, w: 280, h: 280, skewY: 0, scaleBase: 0.88 },
    },
  };

  function setProjectionPattern(pat) {
    if (!projPatternOrder.includes(pat)) return;
    projection.pattern = pat;
    for (const btn of projPatternBtns) {
      btn.classList.toggle("is-active", btn.dataset.pattern === pat);
    }
    tracer.targetPts = buildTargetTemplate(pat);
    clearTraces();
    spawnPulse(panto.nodes.center.x, panto.nodes.center.y, 0.65);
    playPulseChime(0.5);
  }

  function toggleProjection() {
    projection.enabled = !projection.enabled;
    btnProjToggle?.classList.toggle("is-on", projection.enabled);
    btnProjToggle?.setAttribute("aria-pressed", String(projection.enabled));
  }

  btnProjToggle?.addEventListener("click", toggleProjection);
  for (const btn of projPatternBtns) {
    btn.addEventListener("click", () => setProjectionPattern(btn.dataset.pattern));
  }
  projPowerSlider?.addEventListener("input", () => {
    projection.power = parseFloat(projPowerSlider.value);
    if (projPowerVal) projPowerVal.textContent = `${Math.round(projection.power * 100)}%`;
  });

  // Shared geometric pattern renderer projected at large scale onto ancient walls
  function drawProjectedPattern(g, pattern, size, time, colA, colB, intensity) {
    const r = size * 0.44;
    const scanSweep = ((time * 0.42) % 1) * 2 - 1; // -1..1

    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    g.lineJoin = "round";

    // Soft circular projection field edge halo (rotated by live pantograph Arm Angle)
    g.rotate((panto.angle * Math.PI) / 180);
    const fieldGrad = g.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.15);
    fieldGrad.addColorStop(0, rgba(colA, intensity * 0.18));
    fieldGrad.addColorStop(0.65, rgba(colA, intensity * 0.08));
    fieldGrad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fieldGrad;
    g.beginPath();
    g.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    g.fill();

    // Subtle registration frame & corner ticks common to all blueprint transfers
    g.strokeStyle = rgba(colA, intensity * 0.45);
    g.lineWidth = 1.6;
    const f = r * 0.96;
    const t = r * 0.18;
    g.beginPath();
    g.moveTo(-f, -f + t); g.lineTo(-f, -f); g.lineTo(-f + t, -f);
    g.moveTo(f - t, -f); g.lineTo(f, -f); g.lineTo(f, -f + t);
    g.moveTo(-f, f - t); g.lineTo(-f, f); g.lineTo(-f + t, f);
    g.moveTo(f - t, f); g.lineTo(f, f); g.lineTo(f, f - t);
    g.stroke();

    if (pattern === "live") {
      // Live transfer of the miniature blueprint geometry directly onto giant stone walls!
      const s = size / 280;
      g.save();
      g.scale(s, s);

      // Outer blueprint schematic circle & crosshairs
      g.strokeStyle = rgba(colA, intensity * 0.56);
      g.lineWidth = 1.8;
      g.setLineDash([8, 6]);
      g.beginPath();
      g.arc(0, 0, 108, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);

      g.strokeStyle = rgba(colA, intensity * 0.34);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-124, 0); g.lineTo(124, 0);
      g.moveTo(0, -124); g.lineTo(0, 124);
      g.stroke();

      // Normalized live pantograph node offsets mirrored from the real mechanism!
      const cOffX = clamp((panto.nodes.center.x - 800) * 0.18, -42, 42);
      const cOffY = clamp((panto.nodes.center.y - 442) * 0.18, -36, 36);
      const lOffX = -78 + (panto.nodes.left.x - 582) * 0.16;
      const lOffY = (panto.nodes.left.y - 448) * 0.16;
      const rOffX = 78 + (panto.nodes.right.x - 1018) * 0.16;
      const rOffY = (panto.nodes.right.y - 432) * 0.16;

      // Miniature arch silhouette inside projection
      g.strokeStyle = rgba(colA, intensity * 0.5);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, -10, 48, Math.PI, 0, false);
      g.lineTo(48, 72);
      g.moveTo(-48, -10);
      g.lineTo(-48, 72);
      g.stroke();

      // Projected scaled pantograph linkage diamonds
      g.strokeStyle = rgba(lerpRGB(colA, [255, 255, 255], 0.38), intensity * 0.85);
      g.lineWidth = 2.2;
      g.beginPath();
      // Left arm to L-hub & diamond to center
      g.moveTo(-104, -56); g.lineTo(-86, -10); g.lineTo(lOffX, lOffY);
      g.moveTo(104, -56); g.lineTo(86, -10); g.lineTo(rOffX, rOffY);
      // Diamond between L-hub, Center, R-hub
      g.moveTo(lOffX, lOffY);
      g.lineTo((lOffX + cOffX) * 0.5, (lOffY + cOffY) * 0.5 - 24);
      g.lineTo(cOffX, cOffY);
      g.lineTo((lOffX + cOffX) * 0.5, (lOffY + cOffY) * 0.5 + 24);
      g.closePath();

      g.moveTo(cOffX, cOffY);
      g.lineTo((cOffX + rOffX) * 0.5, (cOffY + rOffY) * 0.5 - 24);
      g.lineTo(rOffX, rOffY);
      g.lineTo((cOffX + rOffX) * 0.5, (cOffY + rOffY) * 0.5 + 24);
      g.closePath();
      // Top strut to center
      g.moveTo(0, -96);
      g.lineTo(cOffX * 0.5 - 16, (-96 + cOffY) * 0.5);
      g.lineTo(cOffX, cOffY);
      g.lineTo(cOffX * 0.5 + 16, (-96 + cOffY) * 0.5);
      g.closePath();
      g.stroke();

      // Connection point circles projected cleanly onto stone
      const pts = [
        { x: -104, y: -56, rad: 4.5, col: colB },
        { x: 104, y: -56, rad: 4.5, col: colB },
        { x: 0, y: -96, rad: 4.5, col: colB },
        { x: lOffX, y: lOffY, rad: 6, col: colA },
        { x: rOffX, y: rOffY, rad: 6, col: colA },
        { x: cOffX, y: cOffY, rad: 8.5, col: colB },
      ];
      for (const pt of pts) {
        g.fillStyle = rgba(lerpRGB(pt.col, [255, 255, 255], 0.5), intensity * 0.92);
        g.beginPath();
        g.arc(pt.x, pt.y, pt.rad, 0, Math.PI * 2);
        g.fill();
      }

      // Live rotating master reticle
      g.strokeStyle = rgba(colB, intensity * 0.8);
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cOffX, cOffY, 16 + Math.sin(time * 2.4) * 2.5, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    } else if (pattern === "astrolabe") {
      // Rotating ancient concentric navigation astrolabe
      g.strokeStyle = rgba(colA, intensity * 0.72);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      g.moveTo(r * 0.62, 0);
      g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      g.moveTo(r * 0.34, 0);
      g.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      g.stroke();

      // Rotating degree ticks
      g.save();
      g.rotate(time * 0.16);
      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2 * i) / 24;
        const inner = i % 3 === 0 ? r * 0.74 : r * 0.82;
        g.strokeStyle = rgba(i % 6 === 0 ? colB : colA, intensity * (i % 3 === 0 ? 0.85 : 0.45));
        g.lineWidth = i % 6 === 0 ? 2.4 : 1.3;
        g.beginPath();
        g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        g.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
        g.stroke();
      }
      g.restore();

      // Counter-rotating inner orbital triangles & glowing planet dots
      g.save();
      g.rotate(-time * 0.24);
      g.strokeStyle = rgba(colB, intensity * 0.65);
      g.lineWidth = 1.8;
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 * k) / 3;
        const px = Math.cos(a) * r * 0.62;
        const py = Math.sin(a) * r * 0.62;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 * k) / 3;
        g.fillStyle = rgba(lerpRGB(colB, [255, 255, 255], 0.5), intensity * 0.95);
        g.beginPath();
        g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 4.5, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    } else if (pattern === "lattice") {
      // Sacred hexagonal geometric lattice with glowing vertex nodes
      const hexR = r * 0.34;
      const centers = [[0, 0]];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        centers.push([Math.cos(a) * hexR * 1.72, Math.sin(a) * hexR * 1.72]);
      }
      g.strokeStyle = rgba(colA, intensity * 0.62);
      g.lineWidth = 1.8;
      for (const [cx, cy] of centers) {
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6 + time * 0.08;
          const px = cx + Math.cos(a) * hexR;
          const py = cy + Math.sin(a) * hexR;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
        g.fillStyle = rgba(colB, intensity * (0.55 + 0.35 * Math.sin(time * 2 + cx * 0.04)));
        g.beginPath();
        g.arc(cx, cy, 4, 0, Math.PI * 2);
        g.fill();
      }
    } else if (pattern === "topo") {
      // Concentric undulating sonar bathymetry contours
      for (let ring = 1; ring <= 5; ring++) {
        const baseR = (r * 0.94 * ring) / 5;
        g.strokeStyle = rgba(ring % 2 === 0 ? colB : colA, intensity * (0.76 - ring * 0.08));
        g.lineWidth = ring % 2 === 0 ? 2.1 : 1.5;
        g.beginPath();
        const segs = 36;
        for (let s = 0; s <= segs; s++) {
          const a = (Math.PI * 2 * s) / segs;
          const wob = 1 + 0.14 * Math.sin(a * 3 + time * 0.9 + ring) + 0.08 * Math.cos(a * 5 - time * 0.6);
          const px = Math.cos(a) * baseR * wob;
          const py = Math.sin(a) * baseR * wob;
          if (s === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
      g.fillStyle = rgba(colB, intensity * 0.9);
      g.beginPath();
      g.arc(0, 0, 5, 0, Math.PI * 2);
      g.fill();
    }

    // Live transfer of the player's traced blueprint strokes straight onto the giant walls!
    if (tracer.strokes.length > 0) {
      drawTracedStrokes(g, 0, 0, r * 0.92, 3.6, intensity * 0.95);
    }

    // Subtle traveling optical scan bar sweeping across the projected wall mural
    const scanY = scanSweep * r * 0.95;
    g.strokeStyle = rgba(lerpRGB(colA, [255, 255, 255], 0.6), intensity * 0.42);
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-r * 0.9, scanY);
    g.lineTo(r * 0.9, scanY);
    g.stroke();

    g.restore();
  }

  // Pass 1: Giant projected murals mapped cleanly onto the wet carved masonry walls
  function renderWallProjections(time, px, py) {
    if (!projection.enabled || !panto.visible) return;
    const colA = activeMood.runePrimary;
    const colB = activeMood.runeSecondary;
    const ratioScale = lerp(0.76, 1.24, clamp((panto.ratio - 0.4) / 1.0, 0, 1));
    const flicker = 0.9 + 0.1 * Math.sin(time * 4.3);
    const baseIntensity = projection.power * flicker * activeMood.glowBoost;

    // 1. Left giant ancient wall projection (follows L-HUB gently + skewed onto cliff!)
    {
      const t = projection.targets.left;
      const shiftY = (panto.nodes.left.y - 448) * 0.28;
      const mx = t.x + px * 0.58;
      const my = t.y + shiftY + py * 0.42;
      ctx.save();
      ctx.translate(mx, my);
      ctx.transform(0.84, t.skewY, 0, 1, 0, 0);
      drawProjectedPattern(ctx, projection.pattern, t.w * t.scaleBase * ratioScale, time, colA, colB, baseIntensity * 0.72);
      ctx.restore();
    }

    // 2. Right giant ancient wall projection (follows R-HUB gently + mirrored skew!)
    {
      const t = projection.targets.right;
      const shiftY = (panto.nodes.right.y - 432) * 0.28;
      const mx = t.x + px * 0.58;
      const my = t.y + shiftY + py * 0.42;
      ctx.save();
      ctx.translate(mx, my);
      ctx.transform(0.84, t.skewY, 0, 1, 0, 0);
      drawProjectedPattern(ctx, projection.pattern, t.w * t.scaleBase * ratioScale, time + 0.8, colA, colB, baseIntensity * 0.72);
      ctx.restore();
    }

    // 3. Central sanctuary archway holographic projection (scaled directly by MASTER hub!)
    {
      const t = projection.targets.arch;
      const shiftX = (panto.nodes.center.x - 800) * 0.22;
      const shiftY = (panto.nodes.center.y - 442) * 0.2;
      const mx = t.x + shiftX + px * 0.36;
      const my = t.y + shiftY + py * 0.28;
      ctx.save();
      ctx.translate(mx, my);
      drawProjectedPattern(ctx, projection.pattern, t.w * t.scaleBase * ratioScale, time * 0.85, colB, colA, baseIntensity * 0.48);
      ctx.restore();
    }
  }

  // Pass 2: Volumetric optical projection beams pouring from pantograph hubs to giant walls
  function renderProjectionBeams(time, px, py) {
    if (!projection.enabled || !panto.visible) return;
    const ox = px * 0.64;
    const oy = py * 0.48;
    const colA = activeMood.runePrimary;
    const colB = activeMood.runeSecondary;
    const power = projection.power * activeMood.glowBoost;

    const beamPairs = [
      {
        sx: panto.nodes.left.x + ox,
        sy: panto.nodes.left.y + oy,
        tx: projection.targets.left.x + px * 0.58,
        ty: projection.targets.left.y + (panto.nodes.left.y - 448) * 0.28 + py * 0.42,
        spread: 112 * lerp(0.76, 1.24, clamp((panto.ratio - 0.4) / 1.0, 0, 1)),
        col: colA,
      },
      {
        sx: panto.nodes.right.x + ox,
        sy: panto.nodes.right.y + oy,
        tx: projection.targets.right.x + px * 0.58,
        ty: projection.targets.right.y + (panto.nodes.right.y - 432) * 0.28 + py * 0.42,
        spread: 112 * lerp(0.76, 1.24, clamp((panto.ratio - 0.4) / 1.0, 0, 1)),
        col: colA,
      },
      {
        sx: panto.nodes.center.x + ox,
        sy: panto.nodes.center.y + oy,
        tx: projection.targets.arch.x + (panto.nodes.center.x - 800) * 0.22 + px * 0.36,
        ty: projection.targets.arch.y + (panto.nodes.center.y - 442) * 0.2 + py * 0.28,
        spread: 98 * lerp(0.76, 1.24, clamp((panto.ratio - 0.4) / 1.0, 0, 1)),
        col: colB,
      },
    ];

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < beamPairs.length; i++) {
      const b = beamPairs[i];
      const dx = b.tx - b.sx;
      const dy = b.ty - b.sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const beamAlpha = clamp(power * (i === 2 ? 0.14 : 0.22), 0.04, 0.36);

      const grad = ctx.createLinearGradient(b.sx, b.sy, b.tx, b.ty);
      grad.addColorStop(0, rgba(lerpRGB(b.col, [255, 255, 255], 0.55), beamAlpha * 1.45));
      grad.addColorStop(0.55, rgba(b.col, beamAlpha * 0.65));
      grad.addColorStop(1, rgba(b.col, beamAlpha * 0.22));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.sx + nx * 6, b.sy + ny * 6);
      ctx.lineTo(b.tx + nx * b.spread, b.ty + ny * b.spread);
      ctx.lineTo(b.tx - nx * b.spread, b.ty - ny * b.spread);
      ctx.lineTo(b.sx - nx * 6, b.sy - ny * 6);
      ctx.closePath();
      ctx.fill();

      // Thin crisp optical guide filaments drifting inside the cone
      ctx.strokeStyle = rgba(b.col, beamAlpha * 0.85);
      ctx.lineWidth = 1.2;
      for (const frac of [-0.65, 0, 0.65]) {
        ctx.beginPath();
        ctx.moveTo(b.sx, b.sy);
        ctx.lineTo(b.tx + nx * b.spread * frac, b.ty + ny * b.spread * frac);
        ctx.stroke();
      }

      // Travelling light packet zipping from pantograph lens to giant wall mural
      const pktT = (time * 0.65 + i * 0.33) % 1;
      const px0 = lerp(b.sx, b.tx, pktT);
      const py0 = lerp(b.sy, b.ty, pktT);
      drawGlow(ctx, px0, py0, 26, b.col, beamAlpha * 1.6);
    }
    ctx.restore();
  }

  // =========================================================================
  // CENTRALIZED GAME STATE (Tracking Accuracy, Puzzle Completion, Player, Sentry)
  // =========================================================================

  const gameState = {
    stage: 1,
    trackingAccuracy: 0,
    trackingCoverage: 0,
    puzzleCompletion: {
      echoesFound: 0,
      echoesTotal: echoes.length,
      switchSteps: 0,
      switchTotal: patternSequence.length,
      switchComplete: false,
      traceMastered: false,
      overallPct: 0,
    },
    playerMovement: {
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      speed: 0,
      distanceTraveled: 0,
      stealth: false,
      dashing: false,
    },
    sentryAlert: {
      maxAlertLevel: 0,
      state: "patrol", // "patrol" | "curious" | "alert"
      soundLevel: 0,
      alertedCount: 0,
    },
  };
  window.gameState = gameState;

  function updateGameState(dt) {
    // 1. Tracking accuracy & coverage
    gameState.trackingAccuracy = tracer.accuracy;
    gameState.trackingCoverage = tracer.coverage;

    // 2. Puzzle completion summary
    const echoesFound = echoes.reduce((acc, e) => acc + (e.found ? 1 : 0), 0);
    const traceMastered = tracer.celebrated;
    const totalParts = echoes.length + patternSequence.length + 1;
    const doneParts = echoesFound + seqProgress + (traceMastered ? 1 : 0);
    gameState.puzzleCompletion.echoesFound = echoesFound;
    gameState.puzzleCompletion.switchSteps = seqProgress;
    gameState.puzzleCompletion.switchComplete = seqComplete;
    gameState.puzzleCompletion.traceMastered = traceMastered;
    gameState.puzzleCompletion.overallPct = Math.round((doneParts / totalParts) * 100);

    // 3. Player movement telemetry
    const speed = Math.hypot(player.vx, player.vy);
    gameState.playerMovement.x = Math.round(player.x);
    gameState.playerMovement.y = Math.round(player.y);
    gameState.playerMovement.vx = Math.round(player.vx);
    gameState.playerMovement.vy = Math.round(player.vy);
    gameState.playerMovement.speed = Math.round(speed);
    gameState.playerMovement.distanceTraveled += speed * dt;
    gameState.playerMovement.stealth = isStealthActive();
    gameState.playerMovement.dashing = player.dashTimer > 0;

    // 4. Sentry alert level & sound level summary
    let maxAlert = 0;
    let alertedCount = 0;
    let topState = "patrol";
    for (const s of sentries) {
      if (s.alertLevel > maxAlert) maxAlert = s.alertLevel;
      if (s.state === "alert") {
        alertedCount++;
        topState = "alert";
      } else if (s.state === "curious" && topState !== "alert") {
        topState = "curious";
      }
    }
    gameState.sentryAlert.maxAlertLevel = Number(maxAlert.toFixed(2));
    gameState.sentryAlert.state = topState;
    gameState.sentryAlert.soundLevel = Number(soundLevel.toFixed(2));
    gameState.sentryAlert.alertedCount = alertedCount;

    // 5. Sync live Top-Center Mission Status HUD
    const hubBpVal = document.getElementById("hub-bp-val");
    const hubObjVal = document.getElementById("hub-obj-val");
    const hubActVal = document.getElementById("hub-act-val");
    const hubSentryVal = document.getElementById("hub-sentry-val");
    const hubSentryDot = document.getElementById("hub-sentry-dot");

    if (hubBpVal) {
      hubBpVal.textContent = `${gameState.puzzleCompletion.overallPct}%`;
    }
    if (hubObjVal) {
      hubObjVal.textContent = `Echo ${echoesFound}/${echoes.length} · Relay ${seqProgress}/${patternSequence.length}`;
    }
    if (hubActVal) {
      let statusLabel = "Idle";
      if (panto.draggingNode) statusLabel = "Dragging Hub";
      else if (tracer.active && tracer.drawing) statusLabel = "Tracing";
      else if (tracer.active) statusLabel = "Trace Mode";
      else if (player.dashTimer > 0) statusLabel = "Dashing";
      else if (isStealthActive()) statusLabel = "Stealth";
      else if (seqComplete) statusLabel = "Sequence Done";
      else if (speed > 28) statusLabel = "Swimming";
      hubActVal.textContent = statusLabel;
    }
    if (hubSentryVal && hubSentryDot) {
      hubSentryVal.textContent =
        topState === "alert"
          ? `Alert (${alertedCount})`
          : topState === "curious"
            ? "Curious"
            : "Patrol";
      hubSentryDot.classList.toggle("is-alert", topState === "alert");
      hubSentryDot.classList.toggle("is-curious", topState === "curious");
    }
  }

  let paused = false;
  let simTime = 0;
  let lastTs = performance.now();

  function renderFrame(dt) {
    updateMood(dt);

    if (!paused) {
      const motionDt = reducedMotion ? dt * 0.22 : dt;
      simTime += motionDt;
      invulnTimer = Math.max(0, invulnTimer - motionDt);
      updatePlayer(motionDt, simTime);
      updateReactiveCorals(motionDt, simTime);
      updateDetectionSystem(motionDt);
      updateSentries(motionDt, simTime);
      updateTideBarriers(motionDt, simTime);
      resolveCollisions(motionDt);
      updateMechSwitches(motionDt);
      updatePantograph(motionDt, simTime);
      updateFish(motionDt, simTime);
      updateAtmosphere(motionDt, simTime);
      updateGameState(motionDt);
    }

    // Blend subtle camera parallax with diver exploration position + gentle mouse look
    const idleX = reducedMotion ? 0 : Math.sin(simTime * 0.22) * 8;
    const idleY = reducedMotion ? 0 : Math.cos(simTime * 0.19) * 4;
    const camTrackX = clamp((800 - player.x) * 0.085, -36, 36);
    const camTrackY = clamp((450 - player.y) * 0.065, -22, 22);
    pointer.x = lerp(pointer.x, pointer.tx * 0.55 + camTrackX + idleX, 1 - Math.exp(-dt * 4.0));
    pointer.y = lerp(pointer.y, pointer.ty * 0.55 + camTrackY + idleY, 1 - Math.exp(-dt * 4.0));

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

    // 1b. Deepest ocean horizon reef ridge & misty sea spires
    ctx.drawImage(
      deepHorizonReefCanvas,
      -BLEED_X + pointer.x * 0.09,
      -BLEED_Y + pointer.y * 0.07
    );

    // 1c. Far out-of-focus bokeh floating particles drifting in the deep blue haze
    renderFarBokehMotes(simTime, pointer.x, pointer.y);

    // 2. Distant submerged ruins & aqueduct silhouette
    ctx.drawImage(
      farRuinsCanvas,
      -BLEED_X + pointer.x * 0.18,
      -BLEED_Y + pointer.y * 0.14
    );
    renderDepthFog(0.24, activeMood.fogFar);

    // 2b. Distant swaying kelp forest & ribbon sea grass
    renderSeaPlantGroup(farSeaPlants, simTime, pointer.x * 0.24, pointer.y * 0.18, 0.58, true);

    // 2c. Secondary distant reefs with glowing polyp lights
    ctx.drawImage(
      distantReefsCanvas,
      -BLEED_X + pointer.x * 0.26,
      -BLEED_Y + pointer.y * 0.2
    );
    renderDistantReefLights(simTime, pointer.x * 0.26, pointer.y * 0.2);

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

    // 5b. Glowing ocean decorations (pearl garlands, tethered sea lanterns, crystal clusters, sea stars)
    renderOceanDecorations(simTime, pointer.x * 0.36, pointer.y * 0.28);

    // 5c. Midground swaying sea plants (kelp, sea ferns, helical sea-whips)
    renderSeaPlantGroup(midSeaPlants, simTime, pointer.x * 0.44, pointer.y * 0.34, 0.88, false);

    // Warm abyssal blue haze separating midground ruins from foreground walls
    renderDepthFog(0.12, activeMood.fogMid);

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

    // 7b. Giant blueprint projections cast directly onto the wet ancient stone walls
    renderWallProjections(simTime, pointer.x, pointer.y);

    // 8. Main cascading glowing coral shelves
    for (const shelf of shelves) {
      if (shelf.layer === "wall") {
        renderCoralShelf(shelf, simTime, pointer.x * 0.64, pointer.y * 0.48);
      }
    }

    // 8b. Discoverable glowing Sanctuary Echo rings (blue, cyan, purple, green)
    renderEchoes(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8b2. Interactive coral structures that bloom & glow when the player approaches
    renderReactiveCorals(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8b3. Sound-sensitive underwater sentries patrolling the central walkway
    renderSentries(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8b4. Live detection pings & sentry lock-on tracking vectors
    renderDetectionSystem(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8b5. Periodic calcifying tide barriers blocking key underwater pathways
    renderTideBarriers(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8b6. Subtle sprite collision contact ripples
    renderCollisionPings(pointer.x * 0.64, pointer.y * 0.48);

    // 8b7. Interactive mechanical switches unlocking pantograph & blueprint connections
    renderMechSwitches(simTime, pointer.x * 0.64, pointer.y * 0.48);

    // 8c. Interactive submerged pantograph network (arms, scissor bridges & tracking hubs)
    renderPantograph(simTime, pointer.x, pointer.y);

    // 8d. Volumetric optical projection beams linking pantograph hubs to giant wall murals
    renderProjectionBeams(simTime, pointer.x, pointer.y);

    // 9. Closer school of glowing reef fish weaving across the shelves
    renderFish(1, simTime, pointer.x * 0.78, pointer.y * 0.55, 0.88);

    // 9b. Player deep-sea explorer character (swimming smoothly with glowing beam & cape)
    renderPlayer(simTime, pointer.x, pointer.y);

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
    renderBlueprint(simTime);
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

    if (panto.draggingNode) {
      const px = pointer.x * 0.64;
      const py = pointer.y * 0.48;
      const n = panto.nodes[panto.draggingNode];
      const nextX = clamp(w.x - px + panto.dragOffsetX, 240, WORLD_W - 240);
      const nextY = clamp(w.y - py + panto.dragOffsetY, 150, 720);
      n.tx = nextX;
      n.ty = nextY;
      n.x = nextX;
      n.y = nextY;
      emitDetection("MECH", "HUB DRAG", nextX, nextY, 440, 0.65, 380);
      return;
    }

    panto.hoveredNode = getPantographNodeAt(w.x, w.y);
    stageEl?.classList.toggle("is-hover-node", Boolean(panto.hoveredNode));
  });

  canvas.addEventListener("pointerup", () => {
    if (panto.draggingNode) {
      panto.draggingNode = null;
      stageEl?.classList.remove("is-drag-node");
    }
  });

  canvas.addEventListener("pointercancel", () => {
    if (panto.draggingNode) {
      panto.draggingNode = null;
      stageEl?.classList.remove("is-drag-node");
    }
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.tx = 0;
    pointer.ty = 0;
    pointer.active = false;
    panto.hoveredNode = null;
    stageEl?.classList.remove("is-hover-node");
  });

  canvas.addEventListener("pointerdown", (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    const hitSwitch = getMechSwitchAt(w.x, w.y);
    if (hitSwitch) {
      toggleMechSwitch(hitSwitch);
      return;
    }
    const hitNode = getPantographNodeAt(w.x, w.y);
    if (hitNode) {
      // Begin dragging this pantograph connecting hub node
      const px = pointer.x * 0.64;
      const py = pointer.y * 0.48;
      const n = panto.nodes[hitNode];
      panto.draggingNode = hitNode;
      panto.dragOffsetX = n.x - (w.x - px);
      panto.dragOffsetY = n.y - (w.y - py);
      setPantoMode("manual");
      stageEl?.classList.add("is-drag-node");
      canvas.setPointerCapture?.(e.pointerId);
      playPulseChime(clamp(n.x / WORLD_W, 0.1, 0.9));
      return;
    }
    player.targetX = clamp(w.x, 120, WORLD_W - 120);
    player.targetY = clamp(w.y, 76, 742);
    player.targetRingAlpha = 1.0;
    spawnPulse(w.x, w.y, 0.85);
    playPulseChime(w.x / WORLD_W);
  });

  // Wire Pantograph Control Panel controls
  function togglePantoPanel() {
    if (!pantoPanel || !btnPantoToggle) return;
    const collapsed = pantoPanel.classList.toggle("is-collapsed");
    btnPantoToggle.setAttribute("aria-expanded", String(!collapsed));
  }
  btnPantoToggle?.addEventListener("click", togglePantoPanel);

  for (const btn of pantoModeBtns) {
    btn.addEventListener("click", () => setPantoMode(btn.dataset.track));
  }

  pantoRatioSlider?.addEventListener("input", () => {
    panto.ratio = parseFloat(pantoRatioSlider.value);
    if (pantoRatioVal) pantoRatioVal.textContent = `${panto.ratio.toFixed(2)}×`;
    emitDetection("MECH", "RATIO SHIFT", panto.nodes.center.x, panto.nodes.center.y, 440, 0.65, 420);
  });

  pantoDampSlider?.addEventListener("input", () => {
    panto.damping = parseFloat(pantoDampSlider.value);
    if (pantoDampVal) pantoDampVal.textContent = panto.damping.toFixed(2);
  });

  pantoAngleSlider?.addEventListener("input", () => {
    panto.angle = parseFloat(pantoAngleSlider.value);
    if (pantoAngleVal) pantoAngleVal.textContent = `${Math.round(panto.angle)}°`;
    emitDetection("MECH", "ANGLE SHIFT", panto.nodes.center.x, panto.nodes.center.y, 410, 0.6, 380);
  });

  btnPantoTrace?.addEventListener("click", () => {
    panto.showTrace = !panto.showTrace;
    btnPantoTrace.classList.toggle("is-on", panto.showTrace);
    btnPantoTrace.setAttribute("aria-pressed", String(panto.showTrace));
    if (!panto.showTrace) {
      panto.traceCenter.length = 0;
      panto.traceLeft.length = 0;
      panto.traceRight.length = 0;
    }
  });

  function togglePantoVisibility() {
    panto.visible = !panto.visible;
    btnPantoVis?.classList.toggle("is-on", panto.visible);
    btnPantoVis?.setAttribute("aria-pressed", String(panto.visible));
  }
  btnPantoVis?.addEventListener("click", togglePantoVisibility);
  btnPantoReset?.addEventListener("click", resetPantograph);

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
    triggerPlayerPulse();
  });

  // Pause button
  const btnPause = document.getElementById("btn-pause");
  function togglePause() {
    if (appMode === "start" || appMode === "gameover" || appMode === "complete") return;
    showScreen(appMode === "paused" ? "playing" : "paused");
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

  function playMechSound(kind = "lock") {
    if (!audioEnabled || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = kind === "tick" ? "triangle" : "sine";
    if (kind === "success") {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.14);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    } else {
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.09);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    }
    osc.connect(g);
    g.connect(audioGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  function playWarningSound() {
    if (!audioEnabled || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = audioCtx.createOscillator();
      osc.type = "sawtooth";
      const lpf = audioCtx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = 680;
      const g = audioCtx.createGain();
      osc.frequency.setValueAtTime(260 - i * 48, t);
      osc.frequency.exponentialRampToValueAtTime(160 - i * 32, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(audioGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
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

  // Keyboard movement (WASD + Arrow keys) & shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    const code = e.code;

    if (
      ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k) ||
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)
    ) {
      e.preventDefault();
    }

    if (k === "shift" || code === "ShiftLeft" || code === "ShiftRight") {
      if (!e.repeat) triggerDash();
      return;
    }

    keys.add(k);
    keyCodes.add(code);
    getMoveInput(); // Immediate keycap feedback even on first frame

    if (e.repeat) return;
    if (k === " " || code === "Space") {
      togglePause();
    } else if (k === "p" || k === "e" || code === "KeyP" || code === "KeyE") {
      triggerPlayerPulse();
    } else if (k === "m" || code === "KeyM") {
      const next = moodOrder[(moodOrder.indexOf(targetMoodKey) + 1) % moodOrder.length];
      setMood(next);
    } else if (k === "v" || code === "KeyV") {
      toggleAudio();
    } else if (k === "h" || code === "KeyH") {
      toggleHud();
    } else if (k === "t" || code === "KeyT") {
      togglePantoPanel();
    } else if (k === "n" || code === "KeyN") {
      togglePantoVisibility();
    } else if (k === "b" || code === "KeyB") {
      toggleBlueprint();
    } else if (k === "j" || code === "KeyJ") {
      toggleProjection();
    } else if (k === "q" || code === "KeyQ") {
      const next = projPatternOrder[(projPatternOrder.indexOf(projection.pattern) + 1) % projPatternOrder.length];
      setProjectionPattern(next);
    } else if (k === "r" || code === "KeyR") {
      toggleTraceMode();
    } else if (k === "c" || code === "KeyC") {
      clearTraces();
    } else if (k === "x" || code === "KeyX") {
      toggleStealth();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
    keyCodes.delete(e.code);
    getMoveInput();
  });

  window.addEventListener("blur", clearInputKeys);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearInputKeys();
  });

  // Return focus cleanly after mouse clicks on HUD buttons so Space/Arrows always control the game
  document.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (e.detail > 0) btn.blur();
    });
  });
})();
