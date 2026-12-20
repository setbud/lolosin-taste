/*!
 * Lolosin Horizon 2035 — Spatial Optical Canvas, Orbital Passing Grade Astrolabe
 * & RK4 Sub-Stepped Spring-Physics Engine (`window.LolosinSpatial`)
 * Zero dependencies · High-DPI · Reduced-motion & visibility-aware · Zero leaks
 */
(function (global) {
  "use strict";

  /* -------------------------------------------------------------------------
   * 0. Utilities, Media Queries & Escaping
   * ------------------------------------------------------------------------- */
  var clamp = function (x, a, b) {
    return x < a ? a : x > b ? b : x;
  };

  var mix = function (a, b, p) {
    return a + (b - a) * p;
  };

  var esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  var mqReduced =
    typeof global.matchMedia === "function"
      ? global.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  var mqFine =
    typeof global.matchMedia === "function"
      ? global.matchMedia("(pointer: fine)")
      : null;

  var isReducedMotion = function () {
    return !!(mqReduced && mqReduced.matches);
  };

  var isFinePointer = function () {
    return !!(mqFine && mqFine.matches);
  };

  var nowMs = function () {
    return typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
  };

  /* -------------------------------------------------------------------------
   * 1. RK4 Sub-Stepped Spring Physics Solver
   * ------------------------------------------------------------------------- */
  var SPRING_PRESETS = {
    follow: { stiffness: 900, damping: 50 },
    settle: { stiffness: 280, damping: 22 },
    soft: { stiffness: 260, damping: 24 },
    lead: { stiffness: 620, damping: 36 },
    trail: { stiffness: 190, damping: 19 },
    pop: { stiffness: 520, damping: 16 },
    fade: { stiffness: 420, damping: 32 },
    recoil: { stiffness: 860, damping: 15 },
  };

  function resolvePreset(preset) {
    if (typeof preset === "string") {
      var p = SPRING_PRESETS[preset] || SPRING_PRESETS.settle;
      return { stiffness: p.stiffness, damping: p.damping };
    }
    if (preset && typeof preset === "object") {
      return {
        stiffness: typeof preset.stiffness === "number" ? preset.stiffness : 280,
        damping: typeof preset.damping === "number" ? preset.damping : 22,
      };
    }
    return { stiffness: 280, damping: 22 };
  }

  function createSpring(initial, preset) {
    var cfg = resolvePreset(preset);
    var x = typeof initial === "number" && isFinite(initial) ? initial : 0;
    var v = 0;
    var target = x;

    return {
      get value() {
        return x;
      },
      get velocity() {
        return v;
      },
      get target() {
        return target;
      },
      setTarget: function (next, overridePreset) {
        if (typeof next === "number" && isFinite(next)) {
          target = next;
        }
        if (overridePreset) {
          var c = resolvePreset(overridePreset);
          cfg.stiffness = c.stiffness;
          cfg.damping = c.damping;
        }
      },
      setVelocity: function (vel) {
        if (typeof vel === "number" && isFinite(vel)) v = vel;
      },
      snap: function (next) {
        if (typeof next === "number" && isFinite(next)) {
          x = next;
          target = next;
          v = 0;
        }
      },
      step: function (dt) {
        var stepDt = typeof dt === "number" && isFinite(dt) ? dt : 1 / 60;
        if (stepDt <= 0) return x;
        if (stepDt > 0.05) stepDt = 0.05;
        var k = cfg.stiffness;
        var c = cfg.damping;
        var steps = Math.max(1, Math.ceil(stepDt / (1 / 120)));
        var h = stepDt / steps;

        for (var i = 0; i < steps; i++) {
          var k1x = v;
          var k1v = -k * (x - target) - c * v;

          var x2 = x + 0.5 * h * k1x;
          var v2 = v + 0.5 * h * k1v;
          var k2x = v2;
          var k2v = -k * (x2 - target) - c * v2;

          var x3 = x + 0.5 * h * k2x;
          var v3 = v + 0.5 * h * k2v;
          var k3x = v3;
          var k3v = -k * (x3 - target) - c * v3;

          var x4 = x + h * k3x;
          var v4 = v + h * k3v;
          var k4x = v4;
          var k4v = -k * (x4 - target) - c * v4;

          x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
          v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        }
        return x;
      },
      isSettled: function (eps) {
        var tol = typeof eps === "number" ? eps : 0.001;
        return Math.abs(x - target) <= tol && Math.abs(v) <= tol * 4;
      },
    };
  }

  /* -------------------------------------------------------------------------
   * 2. Color Parsing & Theme Palette Reader for Optical Field
   * ------------------------------------------------------------------------- */
  function parseColor(str, fallback) {
    if (!str || typeof str !== "string") return fallback;
    var s = str.trim();
    if (!s) return fallback;

    if (s.charAt(0) === "#") {
      var hex = s.slice(1);
      if (hex.length === 3) {
        return {
          r: parseInt(hex.charAt(0) + hex.charAt(0), 16),
          g: parseInt(hex.charAt(1) + hex.charAt(1), 16),
          b: parseInt(hex.charAt(2) + hex.charAt(2), 16),
          a: 1,
        };
      }
      if (hex.length === 6 || hex.length === 8) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
        };
      }
      return fallback;
    }

    var m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/i);
    if (m) {
      var alpha = 1;
      if (m[4] !== undefined) {
        alpha = m[4].indexOf("%") !== -1 ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return {
        r: clamp(parseFloat(m[1]), 0, 255),
        g: clamp(parseFloat(m[2]), 0, 255),
        b: clamp(parseFloat(m[3]), 0, 255),
        a: clamp(isNaN(alpha) ? 1 : alpha, 0, 1),
      };
    }
    return fallback;
  }

  function rgbaStr(c, alphaMul) {
    var a = clamp(c.a * (alphaMul === undefined ? 1 : alphaMul), 0, 1);
    return (
      "rgba(" +
      Math.round(c.r) +
      "," +
      Math.round(c.g) +
      "," +
      Math.round(c.b) +
      "," +
      a.toFixed(4) +
      ")"
    );
  }

  function lerpColor(cur, dst, t) {
    cur.r = mix(cur.r, dst.r, t);
    cur.g = mix(cur.g, dst.g, t);
    cur.b = mix(cur.b, dst.b, t);
    cur.a = mix(cur.a, dst.a, t);
  }

  function cloneColor(c) {
    return { r: c.r, g: c.g, b: c.b, a: c.a };
  }

  function readThemePalette() {
    var root = document.documentElement;
    var theme = root.getAttribute("data-theme") || "terang";
    var cs = typeof global.getComputedStyle === "function" ? global.getComputedStyle(root) : null;
    var get = function (name) {
      return cs ? cs.getPropertyValue(name).trim() : "";
    };

    var defaults =
      theme === "gelap"
        ? {
            stroke: { r: 242, g: 244, b: 241, a: 0.065 },
            accent: { r: 46, g: 229, b: 157, a: 0.14 },
            amber: { r: 245, g: 179, b: 53, a: 0.16 },
            signal: { r: 46, g: 229, b: 157, a: 1 },
            danger: { r: 255, g: 142, b: 130, a: 1 },
            tkp: { r: 56, g: 211, b: 199, a: 1 },
            isDark: true,
          }
        : theme === "sepia"
          ? {
              stroke: { r: 35, g: 27, b: 16, a: 0.08 },
              accent: { r: 53, g: 93, b: 19, a: 0.14 },
              amber: { r: 166, g: 93, b: 8, a: 0.16 },
              signal: { r: 44, g: 79, b: 15, a: 1 },
              danger: { r: 150, g: 35, b: 25, a: 1 },
              tkp: { r: 39, g: 106, b: 84, a: 1 },
              isDark: false,
            }
          : {
              stroke: { r: 17, g: 22, b: 19, a: 0.065 },
              accent: { r: 10, g: 110, b: 75, a: 0.14 },
              amber: { r: 196, g: 101, b: 6, a: 0.14 },
              signal: { r: 8, g: 104, b: 70, a: 1 },
              danger: { r: 168, g: 33, b: 23, a: 1 },
              tkp: { r: 15, g: 122, b: 128, a: 1 },
              isDark: false,
            };

    return {
      theme: theme,
      isDark: theme === "gelap",
      stroke: parseColor(get("--field-stroke"), defaults.stroke),
      accent: parseColor(get("--field-accent"), defaults.accent),
      amber: parseColor(get("--field-amber"), defaults.amber),
      signal: parseColor(get("--signal"), defaults.signal),
      danger: parseColor(get("--bad"), defaults.danger),
      tkp: parseColor(get("--tkp-bar"), defaults.tkp),
    };
  }

  /* -------------------------------------------------------------------------
   * 3. Ambient Spatial Optical Field Canvas (`#opticalField`)
   * ------------------------------------------------------------------------- */
  var field = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    rafId: 0,
    running: false,
    lastTs: 0,
    phase: 0,
    mode: "idle",
    route: "home",
    progress: 0,
    progressSpring: createSpring(0, "soft"),
    intensitySpring: createSpring(1, "soft"),
    warnMixSpring: createSpring(0, "soft"),
    dangerMixSpring: createSpring(0, "soft"),
    celebrateMixSpring: createSpring(0, "soft"),
    pxSpring: createSpring(0, "follow"),
    pySpring: createSpring(0, "follow"),
    pointerAlphaSpring: createSpring(0, "fade"),
    pointerX: 0,
    pointerY: 0,
    pointerVx: 0,
    pointerVy: 0,
    lastPointerTs: 0,
    pointerActive: false,
    palCur: null,
    palDst: null,
    ripples: [],
    nodes: [],
    bound: false,
    resizeTimer: 0,
  };

  function seedFieldNodes() {
    /* Deterministic golden-angle spatial calibration nodes (zero randomness jitter) */
    var list = [];
    var count = 12;
    for (var i = 0; i < count; i++) {
      var u = (i + 0.5) / count;
      var angle = i * 2.399963229728653;
      list.push({
        nx: 0.08 + ((i * 0.371 + 0.13) % 0.84),
        ny: 0.1 + ((i * 0.618 + 0.07) % 0.78),
        r: 1.1 + (i % 3) * 0.55,
        depth: 0.35 + u * 0.65,
        angle: angle,
        cross: i % 3 === 0,
        speed: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.05),
      });
    }
    field.nodes = list;
  }

  function addFieldRipple(x, y, kind) {
    if (!field.canvas || !field.ctx) return;
    if (isReducedMotion()) return;
    var rx = typeof x === "number" && isFinite(x) ? x : field.width * 0.5;
    var ry = typeof y === "number" && isFinite(y) ? y : field.height * 0.42;
    field.ripples.push({
      x: rx,
      y: ry,
      age: 0,
      dur: kind === "wrong" ? 0.55 : kind === "celebrate" ? 1.35 : 0.9,
      maxR: kind === "wrong" ? 140 : kind === "celebrate" ? Math.max(field.width, field.height) * 0.48 : 260,
      kind: kind || "correct",
    });
    if (field.ripples.length > 6) {
      field.ripples.shift();
    }
    wakeField();
  }

  function sizeFieldCanvas() {
    if (!field.canvas) return;
    var w = Math.max(1, global.innerWidth || document.documentElement.clientWidth || 390);
    var h = Math.max(1, global.innerHeight || document.documentElement.clientHeight || 844);
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    field.width = w;
    field.height = h;
    field.dpr = dpr;
    field.canvas.width = Math.round(w * dpr);
    field.canvas.height = Math.round(h * dpr);
    field.canvas.style.width = w + "px";
    field.canvas.style.height = h + "px";
    if (field.ctx) {
      field.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function applyFieldModeTargets(mode) {
    if (mode === "focus") {
      field.intensitySpring.setTarget(0.46, "soft");
      field.warnMixSpring.setTarget(0, "soft");
      field.dangerMixSpring.setTarget(0, "soft");
      field.celebrateMixSpring.setTarget(0, "soft");
    } else if (mode === "exam") {
      field.intensitySpring.setTarget(0.55, "soft");
      field.warnMixSpring.setTarget(0.18, "soft");
      field.dangerMixSpring.setTarget(0, "soft");
      field.celebrateMixSpring.setTarget(0, "soft");
    } else if (mode === "warn") {
      field.intensitySpring.setTarget(0.75, "soft");
      field.warnMixSpring.setTarget(0.85, "soft");
      field.dangerMixSpring.setTarget(0, "soft");
      field.celebrateMixSpring.setTarget(0, "soft");
    } else if (mode === "danger") {
      field.intensitySpring.setTarget(0.92, "soft");
      field.warnMixSpring.setTarget(0.35, "soft");
      field.dangerMixSpring.setTarget(1, "soft");
      field.celebrateMixSpring.setTarget(0, "soft");
    } else if (mode === "celebrate") {
      field.intensitySpring.setTarget(1.15, "soft");
      field.warnMixSpring.setTarget(0.28, "soft");
      field.dangerMixSpring.setTarget(0, "soft");
      field.celebrateMixSpring.setTarget(1, "soft");
    } else {
      field.intensitySpring.setTarget(1, "soft");
      field.warnMixSpring.setTarget(0, "soft");
      field.dangerMixSpring.setTarget(0, "soft");
      field.celebrateMixSpring.setTarget(0, "soft");
    }
  }

  function drawFieldFrame(dt, staticFrame) {
    var ctx = field.ctx;
    if (!ctx || !field.palCur) return;

    var w = field.width;
    var h = field.height;
    if (w <= 0 || h <= 0) return;

    var pal = field.palCur;
    var intensity = clamp(field.intensitySpring.value, 0.25, 1.35);
    var warnMix = clamp(field.warnMixSpring.value, 0, 1);
    var dangerMix = clamp(field.dangerMixSpring.value, 0, 1);
    var celebMix = clamp(field.celebrateMixSpring.value, 0, 1);
    var prog = clamp(field.progressSpring.value, 0, 1);
    var isDesktop = w >= 928;

    ctx.clearRect(0, 0, w, h);

    /* Anchor center aligns architecturally with the Orbital PG Astrolabe on desktop */
    var baseCx = isDesktop ? w * 0.72 : w * 0.5;
    var baseCy = isDesktop ? Math.min(h * 0.42, 390) : Math.min(h * 0.26, 230);

    var pxOff = staticFrame ? 0 : field.pxSpring.value * (isDesktop ? 22 : 8);
    var pyOff = staticFrame ? 0 : field.pySpring.value * (isDesktop ? 16 : 6);
    var cx = baseCx + pxOff;
    var cy = baseCy + pyOff;
    var minDim = Math.min(w, h);
    var maxR = Math.max(w, h) * 0.62;

    /* 1. Soft Asymmetric Optical Refraction Wash (strictly low-alpha, zero neon mud) */
    var primaryGlow = cloneColor(pal.accent);
    if (warnMix > 0.01) lerpColor(primaryGlow, pal.amber, warnMix * 0.82);
    if (dangerMix > 0.01) {
      lerpColor(primaryGlow, { r: pal.danger.r, g: pal.danger.g, b: pal.danger.b, a: pal.amber.a * 1.05 }, dangerMix * 0.85);
    }

    var glowScale = pal.isDark ? 0.85 : 0.72;
    var g1R = Math.max(260, minDim * 0.68);
    var g1 = ctx.createRadialGradient(cx, cy, g1R * 0.04, cx, cy, g1R);
    g1.addColorStop(0, rgbaStr(primaryGlow, intensity * glowScale * (0.68 + celebMix * 0.28)));
    g1.addColorStop(0.55, rgbaStr(primaryGlow, intensity * glowScale * 0.24));
    g1.addColorStop(1, rgbaStr(primaryGlow, 0));
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    /* Quiet horizon counter-refraction (lower-left architectural warmth) */
    var g2Cx = isDesktop ? w * 0.14 - pxOff * 0.45 : w * 0.85;
    var g2Cy = h * 0.86 - pyOff * 0.35;
    var g2R = Math.max(220, minDim * 0.56);
    var secondaryGlow = celebMix > 0.2 || warnMix > 0.3 ? pal.amber : pal.tkp;
    var g2 = ctx.createRadialGradient(g2Cx, g2Cy, 0, g2Cx, g2Cy, g2R);
    g2.addColorStop(
      0,
      rgbaStr(
        { r: secondaryGlow.r, g: secondaryGlow.g, b: secondaryGlow.b, a: pal.accent.a },
        intensity * (pal.isDark ? 0.36 : 0.28)
      )
    );
    g2.addColorStop(1, rgbaStr(secondaryGlow, 0));
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    /* 2. Vast Spherical Horizon Equator Line */
    var horizonY = isDesktop ? Math.min(h * 0.42, 390) : Math.min(h * 0.26, 230);
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgbaStr(pal.stroke, intensity * 0.9);
    ctx.beginPath();
    ctx.moveTo(0, horizonY + pyOff * 0.25);
    ctx.quadraticCurveTo(w * 0.5, horizonY - 18 + pyOff * 0.5, w, horizonY + pyOff * 0.25);
    ctx.stroke();

    /* Subtle calibration ruler ticks along horizon equator */
    var tickSpan = isDesktop ? 64 : 48;
    var tickCount = Math.floor(w / tickSpan);
    ctx.beginPath();
    for (var ti = 1; ti < tickCount; ti++) {
      var tx = ti * tickSpan;
      var uT = tx / w;
      var curveY = horizonY + pyOff * 0.25 + 2 * uT * (1 - uT) * (-18 + pyOff * 0.25);
      var major = ti % 4 === 0;
      var half = major ? 4.5 : 2;
      ctx.moveTo(tx, curveY - half);
      ctx.lineTo(tx, curveY + half);
    }
    ctx.strokeStyle = rgbaStr(pal.stroke, intensity * 0.85);
    ctx.stroke();

    /* 3. Concentric Architectural Meridian Rings around Optical Anchor */
    var ringRadii = [
      Math.max(130, minDim * 0.24),
      Math.max(220, minDim * 0.41),
      Math.max(340, minDim * 0.62),
      Math.max(500, maxR * 0.88),
    ];

    var driftAngle = field.phase * 0.055 + prog * Math.PI * 0.5;
    var dangerPulse = dangerMix > 0.05 ? 0.5 + 0.5 * Math.sin(field.phase * 3.4) : 0;

    for (var ri = 0; ri < ringRadii.length; ri++) {
      var r = ringRadii[ri];
      var ringAlpha = intensity * (ri === 0 ? 1.05 : ri === 1 ? 0.88 : ri === 2 ? 0.68 : 0.42);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        dangerMix > 0.25 && ri === 1
          ? rgbaStr({ r: pal.danger.r, g: pal.danger.g, b: pal.danger.b, a: 0.16 + dangerPulse * 0.08 }, 1)
          : rgbaStr(pal.stroke, ringAlpha);
      ctx.stroke();

      /* Precision orbital arc segment riding each meridian */
      if (ri === 0 || ri === 1 || ri === 2) {
        var dir = ri % 2 === 0 ? 1 : -1;
        var a0 = driftAngle * dir * (1 - ri * 0.22) + ri * 1.15;
        var sweep = ri === 0 ? 0.95 : ri === 1 ? 0.62 : 0.42;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a0 + sweep);
        var arcCol =
          dangerMix > 0.35
            ? pal.danger
            : warnMix > 0.45
              ? pal.amber
              : pal.signal;
        ctx.strokeStyle = rgbaStr(
          { r: arcCol.r, g: arcCol.g, b: arcCol.b, a: pal.isDark ? 0.24 : 0.2 },
          intensity * (ri === 0 ? 1 : 0.65)
        );
        ctx.lineWidth = ri === 0 ? 1.4 : 1;
        ctx.stroke();
        ctx.lineWidth = 1;

        /* Terminal bead on meridian segment */
        var bx = cx + Math.cos(a0 + sweep) * r;
        var by = cy + Math.sin(a0 + sweep) * r;
        ctx.beginPath();
        ctx.arc(bx, by, ri === 0 ? 2.2 : 1.6, 0, Math.PI * 2);
        ctx.fillStyle = rgbaStr(
          { r: arcCol.r, g: arcCol.g, b: arcCol.b, a: pal.isDark ? 0.42 : 0.34 },
          intensity
        );
        ctx.fill();
      }
    }

    /* Cardinal optical crosshair notches on inner meridian */
    var r0 = ringRadii[0];
    ctx.beginPath();
    for (var ci = 0; ci < 8; ci++) {
      var ca = (ci * Math.PI) / 4 + driftAngle * 0.25;
      var len = ci % 2 === 0 ? 7 : 3.5;
      ctx.moveTo(cx + Math.cos(ca) * (r0 - len), cy + Math.sin(ca) * (r0 - len));
      ctx.lineTo(cx + Math.cos(ca) * (r0 + len), cy + Math.sin(ca) * (r0 + len));
    }
    ctx.strokeStyle = rgbaStr(pal.stroke, intensity * 1.25);
    ctx.stroke();

    /* 4. Calibrated Drift Coordinates (minimal geometric ticks, zero sci-fi spiderwebs) */
    var nodes = field.nodes;
    for (var ni = 0; ni < nodes.length; ni++) {
      var nd = nodes[ni];
      var driftX = staticFrame ? 0 : Math.cos(field.phase * nd.speed + nd.angle) * 14 * nd.depth;
      var driftY = staticFrame ? 0 : Math.sin(field.phase * nd.speed * 0.8 + nd.angle) * 10 * nd.depth;
      var nx = nd.nx * w + driftX + pxOff * nd.depth * 0.55;
      var ny = nd.ny * h + driftY + pyOff * nd.depth * 0.55;

      if (nd.cross) {
        var cs = 3.2;
        ctx.beginPath();
        ctx.moveTo(nx - cs, ny);
        ctx.lineTo(nx + cs, ny);
        ctx.moveTo(nx, ny - cs);
        ctx.lineTo(nx, ny + cs);
        ctx.strokeStyle = rgbaStr(pal.stroke, intensity * 1.45);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(nx, ny, nd.r, 0, Math.PI * 2);
        ctx.fillStyle = rgbaStr(pal.stroke, intensity * 1.6);
        ctx.fill();
      }
    }

    /* 5. Fine-Pointer Subtle Optical Reticle (idle mode only, fades out smoothly on rest) */
    var pAlpha = field.pointerAlphaSpring.value;
    if (!staticFrame && isFinePointer() && pAlpha > 0.015 && (field.mode === "idle" || field.mode === "celebrate")) {
      var speedMag = Math.min(1, Math.hypot(field.pointerVx, field.pointerVy) / 1400);
      var retR = 22 + speedMag * 10;
      ctx.beginPath();
      ctx.arc(field.pointerX, field.pointerY, retR, 0, Math.PI * 2);
      ctx.strokeStyle = rgbaStr(
        { r: pal.signal.r, g: pal.signal.g, b: pal.signal.b, a: pal.isDark ? 0.18 : 0.15 },
        pAlpha * intensity
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(field.pointerX - retR - 4, field.pointerY);
      ctx.lineTo(field.pointerX - retR + 3, field.pointerY);
      ctx.moveTo(field.pointerX + retR - 3, field.pointerY);
      ctx.lineTo(field.pointerX + retR + 4, field.pointerY);
      ctx.strokeStyle = rgbaStr(pal.stroke, pAlpha * 1.7);
      ctx.stroke();
    }

    /* 6. Transient Kinetic Ripples (from burstCorrect / recoilWrong / celebrate) */
    if (!staticFrame && field.ripples.length) {
      for (var k = field.ripples.length - 1; k >= 0; k--) {
        var rp = field.ripples[k];
        rp.age += dt;
        var p = rp.age / rp.dur;
        if (p >= 1) {
          field.ripples.splice(k, 1);
          continue;
        }
        var eased = 1 - Math.pow(1 - p, 3);
        var rad = 14 + eased * rp.maxR;
        var alpha = Math.pow(1 - p, 1.7);
        var rpCol =
          rp.kind === "wrong"
            ? pal.danger
            : rp.kind === "celebrate"
              ? pal.amber
              : pal.signal;

        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
        ctx.lineWidth = rp.kind === "wrong" ? 1.8 : 1.4;
        ctx.strokeStyle = rgbaStr({ r: rpCol.r, g: rpCol.g, b: rpCol.b, a: pal.isDark ? 0.42 : 0.34 }, alpha);
        ctx.stroke();

        /* Harmonic echo ring */
        if (rp.kind !== "wrong" && p > 0.12) {
          var p2 = clamp((p - 0.12) / 0.88, 0, 1);
          var rad2 = 10 + (1 - Math.pow(1 - p2, 3)) * rp.maxR * 0.72;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rad2, 0, Math.PI * 2);
          ctx.lineWidth = 1;
          ctx.strokeStyle = rgbaStr(
            { r: pal.signal.r, g: pal.signal.g, b: pal.signal.b, a: pal.isDark ? 0.24 : 0.2 },
            Math.pow(1 - p2, 1.8)
          );
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function stepField(ts) {
    field.rafId = 0;
    if (!field.canvas || !field.ctx || document.hidden || isReducedMotion()) {
      field.running = false;
      return;
    }

    var dt = field.lastTs ? clamp((ts - field.lastTs) / 1000, 0.001, 0.05) : 1 / 60;
    field.lastTs = ts;

    /* Advance gentle phase — slower during focus/exam for deep reading calm */
    var phaseRate =
      field.mode === "focus"
        ? 0.28
        : field.mode === "exam"
          ? 0.34
          : field.mode === "danger"
            ? 1.15
            : field.mode === "celebrate"
              ? 1.1
              : 0.72;
    field.phase += dt * phaseRate;

    /* Smooth theme color interpolation */
    var themeSwitching = document.documentElement.classList.contains("theme-switching");
    var colorAlpha = themeSwitching ? 1 : clamp(dt * 8.5, 0, 1);
    var colorSettled = true;
    if (field.palCur && field.palDst) {
      var keys = ["stroke", "accent", "amber", "signal", "danger", "tkp"];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var c = field.palCur[k];
        var d = field.palDst[k];
        lerpColor(c, d, colorAlpha);
        if (
          Math.abs(c.r - d.r) > 0.4 ||
          Math.abs(c.g - d.g) > 0.4 ||
          Math.abs(c.b - d.b) > 0.4 ||
          Math.abs(c.a - d.a) > 0.002
        ) {
          colorSettled = false;
        }
      }
      field.palCur.isDark = field.palDst.isDark;
      field.palCur.theme = field.palDst.theme;
    }

    /* Fade pointer reticle after 1.6s of inactivity */
    if (field.pointerActive && ts - field.lastPointerTs > 1600) {
      field.pointerActive = false;
      field.pointerAlphaSpring.setTarget(0, "fade");
    }
    field.pointerVx *= Math.pow(0.08, dt);
    field.pointerVy *= Math.pow(0.08, dt);

    field.progressSpring.step(dt);
    field.intensitySpring.step(dt);
    field.warnMixSpring.step(dt);
    field.dangerMixSpring.step(dt);
    field.celebrateMixSpring.step(dt);
    field.pxSpring.step(dt);
    field.pySpring.step(dt);
    field.pointerAlphaSpring.step(dt);

    drawFieldFrame(dt, false);

    /* Smart sleep discipline during calm focus/exam reading once everything settles */
    var quietSession = (field.mode === "focus" || field.mode === "exam") && !field.ripples.length;
    var springsSettled =
      colorSettled &&
      field.progressSpring.isSettled(0.002) &&
      field.intensitySpring.isSettled(0.004) &&
      field.warnMixSpring.isSettled(0.004) &&
      field.dangerMixSpring.isSettled(0.004) &&
      field.celebrateMixSpring.isSettled(0.004) &&
      field.pxSpring.isSettled(0.003) &&
      field.pySpring.isSettled(0.003) &&
      field.pointerAlphaSpring.isSettled(0.005);

    if (quietSession && springsSettled && ts - field.lastPointerTs > 2200) {
      field.running = false;
      return;
    }

    field.rafId = global.requestAnimationFrame(stepField);
  }

  function wakeField() {
    if (!field.canvas || !field.ctx) return;
    if (isReducedMotion()) {
      drawFieldFrame(0, true);
      return;
    }
    if (document.hidden) return;
    if (!field.running) {
      field.running = true;
      field.lastTs = nowMs();
      field.rafId = global.requestAnimationFrame(stepField);
    }
  }

  function stopField() {
    if (field.rafId) {
      global.cancelAnimationFrame(field.rafId);
      field.rafId = 0;
    }
    field.running = false;
  }

  function initField(canvasEl) {
    var el = canvasEl || document.getElementById("opticalField");
    if (!el || typeof el.getContext !== "function") return;
    var ctx = el.getContext("2d", { alpha: true });
    if (!ctx) return;

    field.canvas = el;
    field.ctx = ctx;
    if (!field.nodes.length) seedFieldNodes();

    var pal = readThemePalette();
    field.palCur = {
      theme: pal.theme,
      isDark: pal.isDark,
      stroke: cloneColor(pal.stroke),
      accent: cloneColor(pal.accent),
      amber: cloneColor(pal.amber),
      signal: cloneColor(pal.signal),
      danger: cloneColor(pal.danger),
      tkp: cloneColor(pal.tkp),
    };
    field.palDst = pal;

    sizeFieldCanvas();

    if (!field.bound) {
      field.bound = true;

      global.addEventListener(
        "resize",
        function () {
          if (field.resizeTimer) global.clearTimeout(field.resizeTimer);
          field.resizeTimer = global.setTimeout(function () {
            sizeFieldCanvas();
            if (isReducedMotion()) drawFieldFrame(0, true);
            else wakeField();
          }, 90);
        },
        { passive: true }
      );

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
          stopField();
        } else {
          field.lastTs = nowMs();
          wakeField();
        }
      });

      global.addEventListener(
        "pointermove",
        function (e) {
          if (isReducedMotion() || !isFinePointer()) return;
          var t = nowMs();
          var dt = Math.max(0.008, (t - (field.lastPointerTs || t - 16)) / 1000);
          field.pointerVx = (e.clientX - field.pointerX) / dt;
          field.pointerVy = (e.clientY - field.pointerY) / dt;
          field.pointerX = e.clientX;
          field.pointerY = e.clientY;
          field.lastPointerTs = t;

          var nx = field.width > 0 ? (e.clientX / field.width) * 2 - 1 : 0;
          var ny = field.height > 0 ? (e.clientY / field.height) * 2 - 1 : 0;
          field.pxSpring.setTarget(clamp(nx, -1, 1), "follow");
          field.pySpring.setTarget(clamp(ny, -1, 1), "follow");
          if (!field.pointerActive) {
            field.pointerActive = true;
            field.pointerAlphaSpring.setTarget(1, "fade");
          }
          wakeField();
        },
        { passive: true }
      );

      document.addEventListener(
        "pointerleave",
        function () {
          field.pointerActive = false;
          field.pxSpring.setTarget(0, "soft");
          field.pySpring.setTarget(0, "soft");
          field.pointerAlphaSpring.setTarget(0, "fade");
        },
        { passive: true }
      );

      if (mqReduced && typeof mqReduced.addEventListener === "function") {
        mqReduced.addEventListener("change", function () {
          if (isReducedMotion()) {
            stopField();
            drawFieldFrame(0, true);
          } else {
            wakeField();
          }
        });
      }
    }

    if (isReducedMotion()) {
      drawFieldFrame(0, true);
    } else {
      wakeField();
    }
  }

  function setAmbientMode(mode, opts) {
    var m = mode || "idle";
    if (m === "correct") {
      addFieldRipple(field.width * 0.5, field.height * 0.46, "correct");
      return;
    }
    if (m === "wrong") {
      addFieldRipple(field.width * 0.5, field.height * 0.46, "wrong");
      return;
    }

    field.mode = m;
    if (opts && typeof opts === "object") {
      if (typeof opts.route === "string") field.route = opts.route;
      if (typeof opts.progress === "number" && isFinite(opts.progress)) {
        field.progress = clamp(opts.progress, 0, 1);
        if (isReducedMotion()) field.progressSpring.snap(field.progress);
        else field.progressSpring.setTarget(field.progress, "soft");
      }
    }

    applyFieldModeTargets(m);
    if (m === "celebrate") {
      addFieldRipple(field.width * 0.5, field.height * 0.34, "celebrate");
    }

    if (isReducedMotion()) {
      field.intensitySpring.snap(field.intensitySpring.target);
      field.warnMixSpring.snap(field.warnMixSpring.target);
      field.dangerMixSpring.snap(field.dangerMixSpring.target);
      field.celebrateMixSpring.snap(field.celebrateMixSpring.target);
      drawFieldFrame(0, true);
    } else {
      wakeField();
    }
  }

  function refreshTheme() {
    var pal = readThemePalette();
    field.palDst = pal;
    if (!field.palCur || isReducedMotion() || document.documentElement.classList.contains("theme-switching")) {
      field.palCur = {
        theme: pal.theme,
        isDark: pal.isDark,
        stroke: cloneColor(pal.stroke),
        accent: cloneColor(pal.accent),
        amber: cloneColor(pal.amber),
        signal: cloneColor(pal.signal),
        danger: cloneColor(pal.danger),
        tkp: cloneColor(pal.tkp),
      };
    }
    if (isReducedMotion()) {
      drawFieldFrame(0, true);
    } else {
      wakeField();
    }
  }

  /* -------------------------------------------------------------------------
   * 4. Interactive Tri-Axis Orbital Passing Grade Astrolabe (`#orbitalPG`)
   * ------------------------------------------------------------------------- */
  var ORBIT_CFG = [
    { idx: 0, code: "TWK", bag: "twk", r: 78, colorVar: "var(--twk-bar)", fgVar: "var(--twk-fg)", bgVar: "var(--twk-bg)" },
    { idx: 1, code: "TIU", bag: "tiu", r: 112, colorVar: "var(--tiu-bar)", fgVar: "var(--tiu-fg)", bgVar: "var(--tiu-bg)" },
    { idx: 2, code: "TKP", bag: "tkp", r: 146, colorVar: "var(--tkp-bar)", fgVar: "var(--tkp-fg)", bgVar: "var(--tkp-bg)" },
  ];

  var ORBIT_START = 135; /* Lower-left 7:30 position */
  var ORBIT_SWEEP = 270; /* Sweeps 270 deg clockwise through 12:00 to 4:30 */
  var ORBIT_CX = 180;
  var ORBIT_CY = 180;

  function orbitPolar(r, deg) {
    var rad = (deg * Math.PI) / 180;
    return {
      x: ORBIT_CX + r * Math.cos(rad),
      y: ORBIT_CY + r * Math.sin(rad),
    };
  }

  function orbitArcPath(r, startDeg, sweepDeg) {
    var p0 = orbitPolar(r, startDeg);
    var p1 = orbitPolar(r, startDeg + sweepDeg);
    var large = sweepDeg > 180 ? 1 : 0;
    return (
      "M " +
      p0.x.toFixed(2) +
      " " +
      p0.y.toFixed(2) +
      " A " +
      r +
      " " +
      r +
      " 0 " +
      large +
      " 1 " +
      p1.x.toFixed(2) +
      " " +
      p1.y.toFixed(2)
    );
  }

  function mountOrbitalPG(containerEl, data, callbacks) {
    if (!containerEl) return;

    /* Dispose previous instance cleanly before rebuilding (zero leaks) */
    if (typeof containerEl.__orbitalDispose === "function") {
      containerEl.__orbitalDispose();
      containerEl.__orbitalDispose = null;
    }

    var safeData = data || {};
    var sections = Array.isArray(safeData.sections) && safeData.sections.length === 3
      ? safeData.sections
      : [
          { idx: 0, code: "TWK", full: "Wawasan Kebangsaan", score: null, pg: 65, max: 150, count: 1505, isDiag: false, weakTopic: null, weakMastery: null },
          { idx: 1, code: "TIU", full: "Intelegensia Umum", score: null, pg: 80, max: 175, count: 2780, isDiag: false, weakTopic: null, weakMastery: null },
          { idx: 2, code: "TKP", full: "Karakteristik Pribadi", score: null, pg: 166, max: 225, count: 1475, isDiag: false, weakTopic: null, weakMastery: null },
        ];

    var measured = typeof safeData.measured === "number" ? safeData.measured : 0;
    var passed = typeof safeData.passed === "number" ? safeData.passed : 0;
    var totalEst = typeof safeData.totalEst === "number" ? safeData.totalEst : 0;
    var cb = callbacks || {};

    /* Pick weakest measured section for aggregate action suggestion */
    var weakestSec = sections[0];
    var worstGap = Infinity;
    for (var wi = 0; wi < 3; wi++) {
      var ws = sections[wi];
      if (ws.score != null) {
        var gap = ws.score - ws.pg;
        if (gap < worstGap) {
          worstGap = gap;
          weakestSec = ws;
        }
      }
    }

    /* Build Outer Astrolabe Calibration Ticks (37 precision degree ticks) */
    var dialTicksSvg = "";
    var outerR = 166;
    for (var ti = 0; ti <= 36; ti++) {
      var deg = ORBIT_START + (ti / 36) * ORBIT_SWEEP;
      var isMajor = ti % 6 === 0;
      var innerTick = orbitPolar(outerR - (isMajor ? 6.5 : 3.2), deg);
      var outerTick = orbitPolar(outerR, deg);
      dialTicksSvg +=
        '<line x1="' +
        innerTick.x.toFixed(1) +
        '" y1="' +
        innerTick.y.toFixed(1) +
        '" x2="' +
        outerTick.x.toFixed(1) +
        '" y2="' +
        outerTick.y.toFixed(1) +
        '" stroke="var(--line-2)" stroke-width="' +
        (isMajor ? "1.3" : "0.85") +
        '" stroke-opacity="' +
        (isMajor ? "0.9" : "0.52") +
        '" />';
    }

    /* Build 3 Concentric Calibrated Tracks (outer TKP -> middle TIU -> inner TWK) */
    var ringsSvg = "";
    var ringMeta = [];
    for (var i = 2; i >= 0; i--) {
      var cfg = ORBIT_CFG[i];
      var sec = sections[i];
      var arcLen = 2 * Math.PI * cfg.r * (ORBIT_SWEEP / 360);
      var pgRatio = clamp(sec.pg / sec.max, 0, 1);
      var scoreRatio = sec.score != null ? clamp(sec.score / sec.max, 0, 1) : 0;
      var isPass = sec.score != null && sec.score >= sec.pg;
      var pgDeg = ORBIT_START + pgRatio * ORBIT_SWEEP;
      var pgIn = orbitPolar(cfg.r - 8.5, pgDeg);
      var pgOut = orbitPolar(cfg.r + 8.5, pgDeg);
      var pgDot = orbitPolar(cfg.r + 12.5, pgDeg);
      var startPt = orbitPolar(cfg.r, ORBIT_START);
      var lblPt = orbitPolar(cfg.r, ORBIT_START - 16);
      var trackD = orbitArcPath(cfg.r, ORBIT_START, ORBIT_SWEEP);

      ringMeta[i] = {
        cfg: cfg,
        sec: sec,
        arcLen: arcLen,
        pgRatio: pgRatio,
        scoreRatio: scoreRatio,
        isPass: isPass,
        pgDeg: pgDeg,
        targetRatio: scoreRatio,
      };

      ringsSvg +=
        '<g class="orbital-ring-group" data-ring-idx="' +
        i +
        '" style="transition:opacity 220ms cubic-bezier(0.16,1,0.3,1)">' +
        /* Recessed precision track */
        '<path class="orbital-track" d="' +
        trackD +
        '" fill="none" stroke="var(--surface-2)" stroke-width="10" stroke-linecap="round" />' +
        '<path d="' +
        trackD +
        '" fill="none" stroke="var(--line)" stroke-width="10" stroke-linecap="round" stroke-opacity="0.55" />' +
        /* Calibrated PG zone guide hair */
        '<path d="' +
        orbitArcPath(cfg.r, ORBIT_START, pgRatio * ORBIT_SWEEP) +
        '" fill="none" stroke="' +
        cfg.colorVar +
        '" stroke-width="1.65" stroke-opacity="0.44" stroke-dasharray="3 4.5" />' +
        /* Spring-interpolated score arc */
        '<path class="orbital-val-arc" data-val-arc="' +
        i +
        '" d="' +
        trackD +
        '" fill="none" stroke="' +
        cfg.colorVar +
        '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' +
        arcLen.toFixed(2) +
        '" stroke-dashoffset="' +
        arcLen.toFixed(2) +
        '" opacity="' +
        (sec.score != null ? "1" : "0.28") +
        '" />' +
        /* Origin calibration seed dot */
        '<circle cx="' +
        startPt.x.toFixed(2) +
        '" cy="' +
        startPt.y.toFixed(2) +
        '" r="2.6" fill="' +
        cfg.colorVar +
        '" opacity="' +
        (sec.score != null ? "0.9" : "0.48") +
        '" />' +
        /* Active tip beacon (moved live by RK4 spring) */
        '<circle class="orbital-tip-halo" data-tip-halo="' +
        i +
        '" cx="' +
        startPt.x.toFixed(2) +
        '" cy="' +
        startPt.y.toFixed(2) +
        '" r="9" fill="' +
        cfg.colorVar +
        '" opacity="0" />' +
        '<circle class="orbital-tip-dot" data-tip-dot="' +
        i +
        '" cx="' +
        startPt.x.toFixed(2) +
        '" cy="' +
        startPt.y.toFixed(2) +
        '" r="' +
        (sec.score != null ? "4.6" : "0") +
        '" fill="var(--surface)" stroke="' +
        cfg.colorVar +
        '" stroke-width="2.5" />' +
        /* Physical PG threshold tick notch */
        '<line x1="' +
        pgIn.x.toFixed(2) +
        '" y1="' +
        pgIn.y.toFixed(2) +
        '" x2="' +
        pgOut.x.toFixed(2) +
        '" y2="' +
        pgOut.y.toFixed(2) +
        '" stroke="' +
        (isPass ? cfg.colorVar : "var(--ink-2)") +
        '" stroke-width="2.2" stroke-linecap="round" />' +
        '<circle cx="' +
        pgDot.x.toFixed(2) +
        '" cy="' +
        pgDot.y.toFixed(2) +
        '" r="2.2" fill="' +
        (isPass ? cfg.colorVar : "var(--ink-2)") +
        '" />' +
        /* Subtle chronometer ring code label in open lower-left quadrant */
        '<text x="' +
        lblPt.x.toFixed(1) +
        '" y="' +
        (lblPt.y + 3).toFixed(1) +
        '" text-anchor="middle" font-size="9.5" font-weight="700" letter-spacing="0.06em" fill="var(--ink-2)" font-family="var(--font-mono)">' +
        esc(cfg.code) +
        "</text>" +
        /* Transparent 26px wide interactive hit arc */
        '<path class="orbital-hit" data-hit-idx="' +
        i +
        '" d="' +
        trackD +
        '" fill="none" stroke="transparent" stroke-width="26" stroke-linecap="round" style="cursor:pointer" />' +
        "</g>";
    }

    /* Sector Selector Buttons (TWK, TIU, TKP) */
    var sectorsHtml = "";
    for (var si = 0; si < 3; si++) {
      var s = sections[si];
      var sc = ORBIT_CFG[si];
      var hasScore = s.score != null;
      var diff = hasScore ? s.score - s.pg : null;
      var statusCls = !hasScore ? "is-idle" : diff >= 0 ? "is-ok" : "is-warn";
      var statusTxt = !hasScore
        ? "PG " + s.pg
        : diff >= 0
          ? "+" + diff + " aman"
          : diff + " ke PG";
      var scoreHtml = hasScore
        ? '<span class="orbital-sec-val num">' +
          s.score +
          '<small>/' +
          s.max +
          "</small></span>"
        : '<span class="orbital-sec-val num is-empty">&mdash;<small>/' +
          s.max +
          "</small></span>";

      sectorsHtml +=
        '<button type="button" class="orbital-sector ' +
        statusCls +
        '" data-orbital-idx="' +
        si +
        '" data-bag="' +
        sc.bag +
        '" aria-pressed="false">' +
        '<span class="orbital-sec-top">' +
        '<span class="orbital-sec-dot" style="background:' +
        sc.colorVar +
        '" aria-hidden="true"></span>' +
        '<span class="orbital-sec-code">' +
        esc(s.code) +
        "</span>" +
        "</span>" +
        scoreHtml +
        '<span class="orbital-sec-meta num">' +
        esc(statusTxt) +
        "</span>" +
        "</button>";
    }

    /* Mount Full Architectural Markup */
    containerEl.innerHTML =
      '<div class="orbital-head">' +
      '<div class="orbital-head-l">' +
      '<h2 class="orbital-title">Kalibrasi Passing Grade</h2>' +
      '<span class="orbital-sub num">' +
      (measured === 0
        ? "Belum terkalibrasi"
        : passed + "/3 lolos PG · " + totalEst + "/550") +
      "</span>" +
      "</div>" +
      '<button type="button" class="btn ghost xs orbital-stats-link" data-orbital-stats>Statistik</button>' +
      "</div>" +
      '<div class="orbital-stage orbital-canvas-wrap">' +
      '<svg class="orbital-svg" viewBox="0 0 360 360" width="360" height="360" aria-hidden="true">' +
      '<g class="orbital-dial-ring" style="transform-origin:180px 180px">' +
      '<path d="' +
      orbitArcPath(outerR, ORBIT_START, ORBIT_SWEEP) +
      '" fill="none" stroke="var(--line)" stroke-width="1" />' +
      dialTicksSvg +
      "</g>" +
      /* Inner aperture ring */
      '<circle cx="180" cy="180" r="56" fill="none" stroke="var(--line)" stroke-width="1" stroke-dasharray="2 3" />' +
      /* Dynamic sweeping calibration meridian needle */
      '<g class="orbital-needle" data-orbital-needle style="opacity:0.85">' +
      '<line data-needle-line x1="180" y1="180" x2="180" y2="180" stroke="var(--ink-3)" stroke-width="1.25" stroke-linecap="round" stroke-opacity="0.7" />' +
      '<circle data-needle-tip cx="180" cy="180" r="2.8" fill="var(--signal)" />' +
      "</g>" +
      ringsSvg +
      "</svg>" +
      '<button type="button" class="orbital-core" data-orbital-reset aria-label="Tampilkan ringkasan semua komponen SKD">' +
      '<span class="orbital-core-k" data-core-k></span>' +
      '<span class="orbital-core-v num" data-core-v></span>' +
      '<span class="orbital-core-s num" data-core-s></span>' +
      "</button>" +
      "</div>" +
      '<div class="orbital-sectors" role="group" aria-label="Pilih komponen SKD TWK, TIU, atau TKP">' +
      sectorsHtml +
      "</div>" +
      '<div class="orbital-foot orbital-detail-bar" aria-live="polite">' +
      '<div class="orbital-foot-info">' +
      '<strong class="orbital-foot-title" data-foot-title></strong>' +
      '<span class="orbital-foot-sub" data-foot-sub></span>' +
      "</div>" +
      '<button type="button" class="btn soft xs orbital-action-btn" data-orbital-action></button>' +
      "</div>";

    /* Query references for spring loop & interactivity */
    var statsBtn = containerEl.querySelector("[data-orbital-stats]");
    var resetBtn = containerEl.querySelector("[data-orbital-reset]");
    var dialRing = containerEl.querySelector(".orbital-dial-ring");
    var needleLine = containerEl.querySelector("[data-needle-line]");
    var needleTip = containerEl.querySelector("[data-needle-tip]");
    var coreK = containerEl.querySelector("[data-core-k]");
    var coreV = containerEl.querySelector("[data-core-v]");
    var coreS = containerEl.querySelector("[data-core-s]");
    var footTitle = containerEl.querySelector("[data-foot-title]");
    var footSub = containerEl.querySelector("[data-foot-sub]");
    var actionBtn = containerEl.querySelector("[data-orbital-action]");
    var sectorBtns = containerEl.querySelectorAll(".orbital-sector");
    var ringGroups = containerEl.querySelectorAll(".orbital-ring-group");
    var hitArcs = containerEl.querySelectorAll(".orbital-hit");
    var valArcs = [
      containerEl.querySelector('[data-val-arc="0"]'),
      containerEl.querySelector('[data-val-arc="1"]'),
      containerEl.querySelector('[data-val-arc="2"]'),
    ];
    var tipDots = [
      containerEl.querySelector('[data-tip-dot="0"]'),
      containerEl.querySelector('[data-tip-dot="1"]'),
      containerEl.querySelector('[data-tip-dot="2"]'),
    ];
    var tipHalos = [
      containerEl.querySelector('[data-tip-halo="0"]'),
      containerEl.querySelector('[data-tip-halo="1"]'),
      containerEl.querySelector('[data-tip-halo="2"]'),
    ];

    /* Orbital State */
    var pinnedIdx = null;
    var hoverIdx = null;
    var activeIdx = null;
    var rafId = 0;
    var lastTs = 0;
    var disposed = false;
    var mountTs = nowMs();

    var arcSprings = [
      createSpring(0, "settle"),
      createSpring(0, "settle"),
      createSpring(0, "settle"),
    ];
    var defaultNeedleDeg =
      measured > 0
        ? ORBIT_START + clamp(totalEst / 550, 0, 1) * ORBIT_SWEEP
        : ORBIT_START + (65 / 150) * ORBIT_SWEEP;
    var needleDegSpring = createSpring(ORBIT_START, "settle");
    var needleRadSpring = createSpring(154, "soft");
    var dialRotSpring = createSpring(0, "soft");

    if (isReducedMotion()) {
      for (var ri0 = 0; ri0 < 3; ri0++) {
        arcSprings[ri0].snap(ringMeta[ri0].targetRatio);
      }
      needleDegSpring.snap(defaultNeedleDeg);
      needleRadSpring.snap(154);
      dialRotSpring.snap(0);
    } else {
      needleDegSpring.setTarget(defaultNeedleDeg, "settle");
    }

    function getDisplayIdx() {
      return hoverIdx !== null ? hoverIdx : pinnedIdx;
    }

    function computeNeedleTarget(idx) {
      if (idx === null) {
        return {
          deg:
            measured > 0
              ? ORBIT_START + clamp(totalEst / 550, 0, 1) * ORBIT_SWEEP
              : ORBIT_START + 0.45 * ORBIT_SWEEP,
          rad: 156,
          dial: 0,
          color: "var(--signal)",
        };
      }
      var m = ringMeta[idx];
      var ratio = m.sec.score != null ? m.scoreRatio : m.pgRatio;
      return {
        deg: ORBIT_START + ratio * ORBIT_SWEEP,
        rad: m.cfg.r,
        dial: idx === 0 ? -4.5 : idx === 1 ? 0 : 4.5,
        color: m.cfg.colorVar,
      };
    }

    function updateReadout(idx, animateCount) {
      activeIdx = idx;

      /* Update ring emphasis */
      for (var gi = 0; gi < ringGroups.length; gi++) {
        var gEl = ringGroups[gi];
        var rIdx = parseInt(gEl.getAttribute("data-ring-idx"), 10);
        var focused = idx === null || idx === rIdx;
        gEl.style.opacity = focused ? "1" : "0.3";
        if (valArcs[rIdx]) {
          valArcs[rIdx].setAttribute("stroke-width", idx === rIdx ? "11.5" : "10");
        }
        if (tipHalos[rIdx]) {
          tipHalos[rIdx].setAttribute(
            "opacity",
            idx === rIdx && ringMeta[rIdx].sec.score != null ? "0.24" : "0"
          );
        }
      }

      /* Update sector buttons active/pressed state */
      for (var bi = 0; bi < sectorBtns.length; bi++) {
        var btn = sectorBtns[bi];
        var bIdx = parseInt(btn.getAttribute("data-orbital-idx"), 10);
        var isOn = idx === bIdx;
        btn.classList.toggle("is-active", isOn);
        btn.setAttribute("aria-pressed", pinnedIdx === bIdx ? "true" : "false");
      }

      /* Update center optical aperture & detail bar */
      if (idx === null) {
        resetBtn.classList.remove("is-sector");
        if (measured === 0) {
          coreK.textContent = "SKD 3 KOMPONEN";
          coreV.innerHTML = '0<small>/3</small>';
          coreS.textContent = "Belum diukur";
          coreS.className = "orbital-core-s num is-idle";

          footTitle.textContent = "Kalibrasi awal 20 menit";
          footSub.textContent = "Ukur posisi TWK, TIU & TKP terhadap Passing Grade resmi";
          actionBtn.textContent = "Mulai Tes Kesiapan";
        } else {
          coreK.textContent = "ESTIMASI SKD";
          coreV.innerHTML = '<span data-core-num>' + totalEst + '</span><small>/550</small>';
          if (animateCount && !isReducedMotion()) {
            var numSpan = coreV.querySelector("[data-core-num]");
            if (numSpan) countUp(numSpan, 0, totalEst, 560);
          }
          coreS.textContent = passed + "/3 PG lolos";
          coreS.className =
            "orbital-core-s num " + (passed === 3 ? "is-ok" : "is-warn");

          if (passed === 3) {
            footTitle.textContent = "Semua komponen aman di atas PG";
            footSub.textContent = weakestSec.weakTopic
              ? "Pertajam topik terlemah: " +
                weakestSec.weakTopic +
                (weakestSec.weakMastery != null ? " (" + weakestSec.weakMastery + "/100)" : "")
              : "Pertahankan ritme lewat simulasi Try Out CAT penuh";
            actionBtn.textContent = weakestSec.weakTopic
              ? "Drilling " + weakestSec.weakTopic
              : "Latih " + weakestSec.code;
          } else {
            var gapVal = weakestSec.score != null ? weakestSec.pg - weakestSec.score : null;
            footTitle.textContent =
              "Prioritas: " +
              weakestSec.code +
              (gapVal != null && gapVal > 0 ? " (−" + gapVal + " poin ke PG)" : "");
            footSub.textContent = weakestSec.weakTopic
              ? "Fokus topik terlemah: " +
                weakestSec.weakTopic +
                (weakestSec.weakMastery != null ? " (" + weakestSec.weakMastery + "/100)" : "")
              : weakestSec.full + " · PG " + weakestSec.pg + "/" + weakestSec.max;
            actionBtn.textContent = weakestSec.weakTopic
              ? "Drilling " + weakestSec.weakTopic
              : "Latih " + weakestSec.code;
          }
        }
      } else {
        var sec = sections[idx];
        var sc = ORBIT_CFG[idx];
        resetBtn.classList.add("is-sector");
        coreK.textContent = sec.code + (sec.isDiag ? " · DIAG" : "");
        if (sec.score != null) {
          var d = sec.score - sec.pg;
          coreV.innerHTML = sec.score + "<small>/" + sec.max + "</small>";
          coreS.textContent = d >= 0 ? "+" + d + " di atas PG" : d + " ke PG " + sec.pg;
          coreS.className = "orbital-core-s num " + (d >= 0 ? "is-ok" : "is-warn");
        } else {
          coreV.innerHTML = "&mdash;<small>/" + sec.max + "</small>";
          coreS.textContent = "PG " + sec.pg + " · Belum";
          coreS.className = "orbital-core-s num is-idle";
        }
        coreK.style.color = sc.fgVar;

        footTitle.textContent = sec.code + " · " + sec.full;
        if (sec.weakTopic) {
          footSub.textContent =
            "Topik terlemah: " +
            sec.weakTopic +
            " (" +
            (sec.weakMastery != null ? sec.weakMastery + "/100" : "perlu latih") +
            ") · PG " +
            sec.pg;
          actionBtn.textContent = "Drilling " + sec.weakTopic;
        } else if (sec.score != null) {
          footSub.textContent =
            "Estimasi " +
            sec.score +
            "/" +
            sec.max +
            " · Ambang PG " +
            sec.pg +
            " · " +
            (sec.count || 0).toLocaleString("id-ID") +
            " soal";
          actionBtn.textContent = "Latih " + sec.code;
        } else {
          footSub.textContent =
            "Ambang PG " +
            sec.pg +
            "/" +
            sec.max +
            " · " +
            (sec.count || 0).toLocaleString("id-ID") +
            " soal tersedia";
          actionBtn.textContent = "Latih " + sec.code;
        }
      }

      if (idx === null) {
        coreK.style.color = "";
      }

      /* Drive needle & dial springs */
      var nt = computeNeedleTarget(idx);
      if (needleTip) needleTip.setAttribute("fill", nt.color);
      if (isReducedMotion()) {
        needleDegSpring.snap(nt.deg);
        needleRadSpring.snap(nt.rad);
        dialRotSpring.snap(nt.dial);
        paintOrbitalGeometry();
      } else {
        needleDegSpring.setTarget(nt.deg, "settle");
        needleRadSpring.setTarget(nt.rad, "soft");
        dialRotSpring.setTarget(nt.dial, "soft");
        wakeOrbital();
      }
    }

    function paintOrbitalGeometry() {
      for (var i = 0; i < 3; i++) {
        var meta = ringMeta[i];
        var ratio = clamp(arcSprings[i].value, 0, 1);
        var offset = meta.arcLen * (1 - ratio);
        if (valArcs[i]) {
          valArcs[i].setAttribute("stroke-dashoffset", offset.toFixed(2));
        }
        var tipPt = orbitPolar(meta.cfg.r, ORBIT_START + ratio * ORBIT_SWEEP);
        if (tipDots[i]) {
          tipDots[i].setAttribute("cx", tipPt.x.toFixed(2));
          tipDots[i].setAttribute("cy", tipPt.y.toFixed(2));
        }
        if (tipHalos[i]) {
          tipHalos[i].setAttribute("cx", tipPt.x.toFixed(2));
          tipHalos[i].setAttribute("cy", tipPt.y.toFixed(2));
        }
      }

      var nDeg = needleDegSpring.value;
      var nRad = needleRadSpring.value;
      var pStart = orbitPolar(56, nDeg);
      var pEnd = orbitPolar(nRad, nDeg);
      if (needleLine) {
        needleLine.setAttribute("x1", pStart.x.toFixed(2));
        needleLine.setAttribute("y1", pStart.y.toFixed(2));
        needleLine.setAttribute("x2", pEnd.x.toFixed(2));
        needleLine.setAttribute("y2", pEnd.y.toFixed(2));
      }
      if (needleTip) {
        needleTip.setAttribute("cx", pEnd.x.toFixed(2));
        needleTip.setAttribute("cy", pEnd.y.toFixed(2));
      }
      if (dialRing) {
        dialRing.style.transform = "rotate(" + dialRotSpring.value.toFixed(2) + "deg)";
      }
    }

    function stepOrbital(ts) {
      rafId = 0;
      if (disposed || !containerEl.isConnected) return;

      var dt = lastTs ? clamp((ts - lastTs) / 1000, 0.001, 0.05) : 1 / 60;
      lastTs = ts;
      var elapsed = ts - mountTs;

      /* Staggered spring reveal on mount (outer TKP -> middle TIU -> inner TWK) */
      var allSettled = true;
      for (var i = 0; i < 3; i++) {
        var delay = (2 - i) * 75;
        if (elapsed >= delay) {
          arcSprings[i].setTarget(ringMeta[i].targetRatio, "settle");
          arcSprings[i].step(dt);
        } else {
          allSettled = false;
        }
        if (!arcSprings[i].isSettled(0.0008)) allSettled = false;
      }

      needleDegSpring.step(dt);
      needleRadSpring.step(dt);
      dialRotSpring.step(dt);

      if (
        !needleDegSpring.isSettled(0.05) ||
        !needleRadSpring.isSettled(0.08) ||
        !dialRotSpring.isSettled(0.02)
      ) {
        allSettled = false;
      }

      paintOrbitalGeometry();

      if (!allSettled) {
        rafId = global.requestAnimationFrame(stepOrbital);
      }
    }

    function wakeOrbital() {
      if (disposed || rafId || isReducedMotion()) return;
      lastTs = nowMs();
      rafId = global.requestAnimationFrame(stepOrbital);
    }

    function triggerActionFor(idx) {
      if (idx === null) {
        if (measured === 0) {
          if (typeof cb.onStartDiag === "function") cb.onStartDiag();
        } else {
          if (typeof cb.onDrill === "function") {
            cb.onDrill(weakestSec.idx, weakestSec.weakTopic || null);
          }
        }
        return;
      }
      var sec = sections[idx];
      if (typeof cb.onDrill === "function") {
        cb.onDrill(sec.idx, sec.weakTopic || null);
      }
    }

    /* Bind Interactive Events */
    if (statsBtn) {
      statsBtn.addEventListener("click", function () {
        if (typeof global.go === "function") global.go("stats");
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        pinnedIdx = null;
        hoverIdx = null;
        updateReadout(null, false);
      });
    }

    if (actionBtn) {
      actionBtn.addEventListener("click", function () {
        triggerActionFor(activeIdx);
      });
    }

    function bindSectorTarget(el, idx) {
      el.addEventListener("pointerenter", function (e) {
        if (e.pointerType === "touch") return;
        hoverIdx = idx;
        updateReadout(getDisplayIdx(), false);
      });
      el.addEventListener("pointerleave", function (e) {
        if (e.pointerType === "touch") return;
        if (hoverIdx === idx) {
          hoverIdx = null;
          updateReadout(getDisplayIdx(), false);
        }
      });
      el.addEventListener("click", function () {
        pinnedIdx = pinnedIdx === idx ? null : idx;
        hoverIdx = null;
        updateReadout(getDisplayIdx(), false);
      });
    }

    for (var hi = 0; hi < hitArcs.length; hi++) {
      var hEl = hitArcs[hi];
      bindSectorTarget(hEl, parseInt(hEl.getAttribute("data-hit-idx"), 10));
    }

    for (var sb = 0; sb < sectorBtns.length; sb++) {
      (function (btn, idx) {
        bindSectorTarget(btn, idx);

        btn.addEventListener("focus", function () {
          hoverIdx = idx;
          updateReadout(getDisplayIdx(), false);
        });

        btn.addEventListener("blur", function () {
          if (hoverIdx === idx) {
            hoverIdx = null;
            updateReadout(getDisplayIdx(), false);
          }
        });

        btn.addEventListener("keydown", function (e) {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            var next = (idx + 1) % 3;
            pinnedIdx = next;
            hoverIdx = null;
            updateReadout(next, false);
            if (sectorBtns[next]) sectorBtns[next].focus();
          } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            e.preventDefault();
            var prev = (idx + 2) % 3;
            pinnedIdx = prev;
            hoverIdx = null;
            updateReadout(prev, false);
            if (sectorBtns[prev]) sectorBtns[prev].focus();
          } else if (e.key === "Home") {
            e.preventDefault();
            pinnedIdx = 0;
            hoverIdx = null;
            updateReadout(0, false);
            if (sectorBtns[0]) sectorBtns[0].focus();
          } else if (e.key === "End") {
            e.preventDefault();
            pinnedIdx = 2;
            hoverIdx = null;
            updateReadout(2, false);
            if (sectorBtns[2]) sectorBtns[2].focus();
          } else if (e.key === "Escape") {
            e.preventDefault();
            pinnedIdx = null;
            hoverIdx = null;
            updateReadout(null, false);
          } else if (e.key === "Enter") {
            e.preventDefault();
            pinnedIdx = idx;
            updateReadout(idx, false);
            triggerActionFor(idx);
          }
        });
      })(sectorBtns[sb], parseInt(sectorBtns[sb].getAttribute("data-orbital-idx"), 10));
    }

    /* Initial paint */
    updateReadout(null, true);
    paintOrbitalGeometry();
    if (!isReducedMotion()) {
      wakeOrbital();
    }

    containerEl.__orbitalDispose = function () {
      disposed = true;
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }

  /* -------------------------------------------------------------------------
   * 5. Dual-Edge Rubber-Spring Pills (`syncSpringPill`, `hydrateSegPills`)
   * ------------------------------------------------------------------------- */
  var pillStates = new WeakMap();
  var activePillRecords = new Set();
  var hydratedSegs = new WeakSet();
  var pillResizeBound = false;
  var pillResizeTimer = 0;

  function measureBtnInContainer(container, pillEl, btn) {
    var parent = pillEl.offsetParent || container;
    var pRect = parent.getBoundingClientRect();
    var bRect = btn.getBoundingClientRect();
    if (bRect.width <= 0 || bRect.height <= 0) return null;
    var left = bRect.left - pRect.left - (parent.clientLeft || 0) + (parent.scrollLeft || 0);
    var top = bRect.top - pRect.top - (parent.clientTop || 0) + (parent.scrollTop || 0);
    return {
      left: left,
      right: left + bRect.width,
      top: top,
      height: bRect.height,
    };
  }

  function resyncAllActivePills() {
    activePillRecords.forEach(function (rec) {
      if (!rec.container.isConnected || !rec.pill.isConnected) {
        activePillRecords.delete(rec);
        return;
      }
      var active =
        rec.container.querySelector("button.on, [aria-current='page'], [aria-pressed='true'], [aria-selected='true']") ||
        rec.activeBtn;
      if (active && active.isConnected) {
        syncSpringPill(rec.container, rec.pill, active, true);
      }
    });
  }

  function ensurePillResizeHook() {
    if (pillResizeBound) return;
    pillResizeBound = true;
    global.addEventListener(
      "resize",
      function () {
        if (pillResizeTimer) global.clearTimeout(pillResizeTimer);
        pillResizeTimer = global.setTimeout(resyncAllActivePills, 100);
      },
      { passive: true }
    );
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
      document.fonts.ready.then(function () {
        global.requestAnimationFrame(resyncAllActivePills);
      });
    }
  }

  function syncSpringPill(container, pillEl, activeBtn, instant) {
    if (!container || !pillEl) return;
    ensurePillResizeHook();

    var state = pillStates.get(pillEl);
    if (!state) {
      state = {
        container: container,
        pill: pillEl,
        activeBtn: activeBtn,
        leftSp: createSpring(0, "lead"),
        rightSp: createSpring(0, "trail"),
        topSp: createSpring(0, "soft"),
        heightSp: createSpring(0, "soft"),
        initialized: false,
        rafId: 0,
        lastTs: 0,
      };
      pillStates.set(pillEl, state);
      activePillRecords.add(state);
    }

    state.container = container;
    state.activeBtn = activeBtn;

    if (!activeBtn) {
      pillEl.style.opacity = "0";
      return;
    }

    var box = measureBtnInContainer(container, pillEl, activeBtn);
    if (!box) {
      pillEl.style.opacity = "0";
      return;
    }

    /* Anchor top/left cleanly once so transform3d matches container box even on multi-line wrap */
    pillEl.style.left = "0px";
    pillEl.style.top = "0px";
    pillEl.style.right = "auto";
    pillEl.style.bottom = "auto";

    var snapNow = !!instant || isReducedMotion() || !state.initialized;

    function applyPillStyle() {
      var l = state.leftSp.value;
      var r = state.rightSp.value;
      var w = Math.max(4, r - l);
      var t = state.topSp.value;
      var h = Math.max(4, state.heightSp.value);
      pillEl.style.transform = "translate3d(" + l.toFixed(2) + "px," + t.toFixed(2) + "px,0)";
      pillEl.style.width = w.toFixed(2) + "px";
      pillEl.style.height = h.toFixed(2) + "px";
      pillEl.style.opacity = "1";
    }

    if (snapNow) {
      if (state.rafId) {
        global.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
      state.leftSp.snap(box.left);
      state.rightSp.snap(box.right);
      state.topSp.snap(box.top);
      state.heightSp.snap(box.height);
      state.initialized = true;
      applyPillStyle();
      return;
    }

    /* Dual-edge elastic rubber pill: leading edge snaps fast, trailing edge stretches */
    var movingRight = box.left >= state.leftSp.value;
    var rowChanged = Math.abs(box.top - state.topSp.value) > 4;
    if (rowChanged) {
      /* On wrapped 200%-zoom row jump, settle cleanly without horizontal smear */
      state.leftSp.setTarget(box.left, "soft");
      state.rightSp.setTarget(box.right, "soft");
    } else if (movingRight) {
      state.rightSp.setTarget(box.right, "lead");
      state.leftSp.setTarget(box.left, "trail");
    } else {
      state.leftSp.setTarget(box.left, "lead");
      state.rightSp.setTarget(box.right, "trail");
    }
    state.topSp.setTarget(box.top, "soft");
    state.heightSp.setTarget(box.height, "soft");

    if (!state.rafId) {
      state.lastTs = nowMs();
      var tick = function (ts) {
        state.rafId = 0;
        if (!pillEl.isConnected || !container.isConnected) {
          activePillRecords.delete(state);
          return;
        }
        var dt = clamp((ts - state.lastTs) / 1000, 0.001, 0.05);
        state.lastTs = ts;

        state.leftSp.step(dt);
        state.rightSp.step(dt);
        state.topSp.step(dt);
        state.heightSp.step(dt);
        applyPillStyle();

        var done =
          state.leftSp.isSettled(0.08) &&
          state.rightSp.isSettled(0.08) &&
          state.topSp.isSettled(0.08) &&
          state.heightSp.isSettled(0.08);
        if (!done) {
          state.rafId = global.requestAnimationFrame(tick);
        } else {
          state.leftSp.snap(state.leftSp.target);
          state.rightSp.snap(state.rightSp.target);
          state.topSp.snap(state.topSp.target);
          state.heightSp.snap(state.heightSp.target);
          applyPillStyle();
        }
      };
      state.rafId = global.requestAnimationFrame(tick);
    }
  }

  function hydrateSegPills(instant) {
    var segs = document.querySelectorAll(".seg[data-spring-seg], .seg");
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var pill = seg.querySelector(".seg-pill");
      if (!pill && seg.hasAttribute("data-spring-seg")) {
        pill = document.createElement("span");
        pill.className = "seg-pill";
        pill.setAttribute("aria-hidden", "true");
        seg.insertBefore(pill, seg.firstChild);
      }
      if (!pill) continue;

      var active = seg.querySelector(
        "button.on, button[aria-pressed='true'], button[aria-selected='true']"
      );
      syncSpringPill(seg, pill, active, !!instant);

      if (!hydratedSegs.has(seg)) {
        hydratedSegs.add(seg);
        (function (sEl, pEl) {
          sEl.addEventListener("click", function (e) {
            var btn = e.target && e.target.closest ? e.target.closest("button") : null;
            if (!btn || !sEl.contains(btn)) return;
            global.requestAnimationFrame(function () {
              if (!sEl.isConnected) return;
              var cur =
                sEl.querySelector(
                  "button.on, button[aria-pressed='true'], button[aria-selected='true']"
                ) || btn;
              syncSpringPill(sEl, pEl, cur, false);
            });
          });
        })(seg, pill);
      }
    }
  }

  /* -------------------------------------------------------------------------
   * 6. Magnetic CTA Parallax & Specular Optical Surface Sheen
   * ------------------------------------------------------------------------- */
  var magneticBound = new WeakSet();
  var specularBound = new WeakSet();

  function attachMagnetic(rootEl) {
    if (isReducedMotion() || !isFinePointer()) return;
    var root = rootEl || document;
    var els = root.querySelectorAll(".btn-magnetic");

    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (magneticBound.has(el)) continue;
      magneticBound.add(el);

      (function (btn) {
        var sx = createSpring(0, "follow");
        var sy = createSpring(0, "follow");
        var rafId = 0;
        var lastTs = 0;
        var hovering = false;

        function paint() {
          var x = sx.value;
          var y = sy.value;
          if (!hovering && Math.abs(x) < 0.04 && Math.abs(y) < 0.04) {
            btn.style.transform = "";
            var inner0 = btn.querySelector(".btn-inner");
            if (inner0) inner0.style.transform = "";
            return;
          }
          btn.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0)";
          var inner = btn.querySelector(".btn-inner");
          if (inner) {
            inner.style.transform =
              "translate3d(" + (x * 0.35).toFixed(2) + "px," + (y * 0.35).toFixed(2) + "px,0)";
          }
        }

        function tick(ts) {
          rafId = 0;
          if (!btn.isConnected || isReducedMotion()) {
            btn.style.transform = "";
            return;
          }
          var dt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
          lastTs = ts;
          sx.step(dt);
          sy.step(dt);
          paint();
          if (!sx.isSettled(0.04) || !sy.isSettled(0.04)) {
            rafId = global.requestAnimationFrame(tick);
          } else if (!hovering) {
            sx.snap(0);
            sy.snap(0);
            paint();
          }
        }

        function wake() {
          if (!rafId) {
            lastTs = nowMs();
            rafId = global.requestAnimationFrame(tick);
          }
        }

        btn.addEventListener("pointermove", function (e) {
          if (e.pointerType !== "mouse" || isReducedMotion()) return;
          hovering = true;
          var r = btn.getBoundingClientRect();
          var dx = e.clientX - (r.left + r.width * 0.5);
          var dy = e.clientY - (r.top + r.height * 0.5);
          sx.setTarget(clamp(dx * 0.22, -7, 7), "follow");
          sy.setTarget(clamp(dy * 0.22, -5, 5), "follow");
          wake();
        });

        btn.addEventListener("pointerleave", function () {
          hovering = false;
          sx.setTarget(0, "settle");
          sy.setTarget(0, "settle");
          wake();
        });

        btn.addEventListener("pointerdown", function () {
          sx.setTarget(0, "follow");
          sy.setTarget(0, "follow");
          wake();
        });
      })(el);
    }
  }

  function attachSpecular(rootEl) {
    if (isReducedMotion() || !isFinePointer()) return;
    var root = rootEl || document;
    var els = root.querySelectorAll("[data-specular]");

    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (specularBound.has(el)) continue;
      specularBound.add(el);

      (function (surf) {
        var pending = false;
        var mx = 50;
        var my = 50;

        surf.addEventListener(
          "pointermove",
          function (e) {
            if (e.pointerType !== "mouse" || isReducedMotion()) return;
            var r = surf.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return;
            mx = clamp(((e.clientX - r.left) / r.width) * 100, 0, 100);
            my = clamp(((e.clientY - r.top) / r.height) * 100, 0, 100);
            if (!pending) {
              pending = true;
              global.requestAnimationFrame(function () {
                pending = false;
                if (!surf.isConnected) return;
                surf.style.setProperty("--mx", mx.toFixed(1) + "%");
                surf.style.setProperty("--my", my.toFixed(1) + "%");
              });
            }
          },
          { passive: true }
        );
      })(el);
    }
  }

  /* -------------------------------------------------------------------------
   * 7. Focus-Tunnel Kinetic Feedback (`burstCorrect`, `recoilWrong`, `countUp`)
   * ------------------------------------------------------------------------- */
  function getAnchorPoint(anchorEl) {
    if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
      var r = anchorEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return {
          x: r.left + r.width * 0.5,
          y: r.top + r.height * 0.5,
        };
      }
    }
    return {
      x: (global.innerWidth || 390) * 0.5,
      y: (global.innerHeight || 600) * 0.45,
    };
  }

  function burstCorrect(anchorEl) {
    var pt = getAnchorPoint(anchorEl);
    addFieldRipple(pt.x, pt.y, "correct");
    if (isReducedMotion() || !document.body) return;

    var layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText =
      "position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:95;contain:layout style;";

    /* Expanding precision optical ring */
    var ring = document.createElement("span");
    ring.style.cssText =
      "position:fixed;left:" +
      pt.x.toFixed(1) +
      "px;top:" +
      pt.y.toFixed(1) +
      "px;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:9999px;" +
      "border:1.75px solid var(--signal);box-sizing:border-box;will-change:transform,opacity;";
    layer.appendChild(ring);

    /* 8 calibrated geometric particles */
    var particles = [];
    var count = 8;
    for (var i = 0; i < count; i++) {
      var angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.1);
      var dist = 36 + (i % 3) * 14;
      var size = i % 2 === 0 ? 5.5 : 4;
      var pEl = document.createElement("span");
      pEl.style.cssText =
        "position:fixed;left:" +
        pt.x.toFixed(1) +
        "px;top:" +
        pt.y.toFixed(1) +
        "px;width:" +
        size +
        "px;height:" +
        size +
        "px;margin:" +
        (-size * 0.5).toFixed(1) +
        "px 0 0 " +
        (-size * 0.5).toFixed(1) +
        "px;border-radius:" +
        (i % 2 === 0 ? "1.5px" : "9999px") +
        ";background:" +
        (i % 3 === 0 ? "var(--amber)" : "var(--signal)") +
        ";will-change:transform,opacity;";
      layer.appendChild(pEl);
      particles.push({
        el: pEl,
        vx: Math.cos(angle) * dist,
        vy: Math.sin(angle) * dist,
        rot: (angle * 180) / Math.PI + 45,
      });
    }

    document.body.appendChild(layer);

    var start = nowMs();
    var dur = 500;
    var step = function (ts) {
      var p = clamp((ts - start) / dur, 0, 1);
      var ease = 1 - Math.pow(1 - p, 3);
      var fade = Math.pow(1 - p, 1.5);

      ring.style.transform = "scale(" + (0.45 + ease * 1.65).toFixed(3) + ")";
      ring.style.opacity = (fade * 0.85).toFixed(3);

      for (var j = 0; j < particles.length; j++) {
        var ptc = particles[j];
        var px = ptc.vx * ease;
        var py = ptc.vy * ease + p * p * 8;
        var sc = 1 - p * 0.72;
        ptc.el.style.transform =
          "translate3d(" +
          px.toFixed(1) +
          "px," +
          py.toFixed(1) +
          "px,0) rotate(" +
          ptc.rot.toFixed(0) +
          "deg) scale(" +
          sc.toFixed(2) +
          ")";
        ptc.el.style.opacity = fade.toFixed(3);
      }

      if (p < 1) {
        global.requestAnimationFrame(step);
      } else if (layer.parentNode) {
        layer.parentNode.removeChild(layer);
      }
    };
    global.requestAnimationFrame(step);
  }

  var recoilCancelMap = new WeakMap();

  function recoilWrong(anchorEl) {
    var pt = getAnchorPoint(anchorEl);
    addFieldRipple(pt.x, pt.y, "wrong");
    if (!anchorEl || isReducedMotion()) return;

    var prevCancel = recoilCancelMap.get(anchorEl);
    if (typeof prevCancel === "function") prevCancel();

    var sp = createSpring(-7.5, "recoil");
    sp.setTarget(0, "recoil");
    sp.setVelocity(165);

    var rafId = 0;
    var lastTs = nowMs();
    var cancelled = false;

    recoilCancelMap.set(anchorEl, function () {
      cancelled = true;
      if (rafId) global.cancelAnimationFrame(rafId);
      anchorEl.style.transform = "";
    });

    var tick = function (ts) {
      rafId = 0;
      if (cancelled || !anchorEl.isConnected) return;
      var dt = clamp((ts - lastTs) / 1000, 0.001, 0.04);
      lastTs = ts;
      var x = sp.step(dt);
      anchorEl.style.transform = "translate3d(" + x.toFixed(2) + "px,0,0)";
      if (!sp.isSettled(0.08)) {
        rafId = global.requestAnimationFrame(tick);
      } else {
        anchorEl.style.transform = "";
        recoilCancelMap.delete(anchorEl);
      }
    };
    rafId = global.requestAnimationFrame(tick);
  }

  var countUpCancelMap = new WeakMap();

  function countUp(el, from, to, durMs) {
    if (!el) return;
    var prev = countUpCancelMap.get(el);
    if (typeof prev === "function") prev();

    var startVal = typeof from === "number" && isFinite(from) ? from : 0;
    var endVal = typeof to === "number" && isFinite(to) ? to : 0;
    var dur = typeof durMs === "number" && durMs > 0 ? durMs : 520;
    var useIdFmt = el.getAttribute("data-fmt") === "id";

    var formatNum = function (n) {
      var r = Math.round(n);
      return useIdFmt ? r.toLocaleString("id-ID") : String(r);
    };

    if (isReducedMotion() || dur <= 0 || startVal === endVal) {
      el.textContent = formatNum(endVal);
      return;
    }

    var startTs = nowMs();
    var rafId = 0;
    var cancelled = false;

    countUpCancelMap.set(el, function () {
      cancelled = true;
      if (rafId) global.cancelAnimationFrame(rafId);
    });

    var tick = function (ts) {
      rafId = 0;
      if (cancelled || !el.isConnected) return;
      var p = clamp((ts - startTs) / dur, 0, 1);
      /* Critically damped smooth deceleration */
      var eased = p >= 1 ? 1 : 1 - Math.pow(1 - p, 3.2);
      el.textContent = formatNum(mix(startVal, endVal, eased));
      if (p < 1) {
        rafId = global.requestAnimationFrame(tick);
      } else {
        el.textContent = formatNum(endVal);
        countUpCancelMap.delete(el);
      }
    };
    el.textContent = formatNum(startVal);
    rafId = global.requestAnimationFrame(tick);
  }

  /* -------------------------------------------------------------------------
   * 8. Dynamic Morph-Island Controller (`setIslandMode`, `syncNavPills`)
   * ------------------------------------------------------------------------- */
  var islandMorphTimer = 0;

  function setIslandMode(mode) {
    var m = mode === "session" ? "session" : "nav";
    var island = document.getElementById("morphIsland");
    var navSlot = document.getElementById("islandNavSlot");
    var sesSlot = document.getElementById("islandSessionSlot");
    var rail = document.getElementById("islandProgressRail");
    if (!island) return;

    var prevMode = island.getAttribute("data-island-mode") || "nav";
    var changed = prevMode !== m;

    island.setAttribute("data-island-mode", m);
    if (navSlot) navSlot.hidden = m === "session";
    if (sesSlot) sesSlot.hidden = m !== "session";
    if (rail) rail.hidden = m !== "session";

    if (changed && !isReducedMotion()) {
      island.classList.add("is-morphing");
      if (islandMorphTimer) global.clearTimeout(islandMorphTimer);
      islandMorphTimer = global.setTimeout(function () {
        island.classList.remove("is-morphing");
      }, 280);
    }

    if (m === "nav") {
      global.requestAnimationFrame(function () {
        var nav = document.getElementById("islandNav");
        var activeBtn = nav && nav.querySelector("button.on, button[aria-current='page']");
        if (activeBtn) {
          var route = activeBtn.getAttribute("data-nav") || "home";
          syncNavPills(route, true);
        }
      });
    }
  }

  function syncNavPills(route, instant) {
    var r = typeof route === "string" ? route : "";

    var deskNav = document.getElementById("islandNav");
    var deskPill = document.getElementById("islandNavPill");
    if (deskNav && deskPill) {
      var deskBtn =
        (r && deskNav.querySelector('[data-nav="' + r + '"]')) ||
        deskNav.querySelector("button.on, button[aria-current='page']");
      syncSpringPill(deskNav, deskPill, deskBtn, !!instant);
    }

    var mobNav = document.getElementById("botNavIn");
    var mobPill = document.getElementById("botNavPill");
    if (mobNav && mobPill) {
      var mobBtn =
        (r && mobNav.querySelector('[data-nav="' + r + '"]')) ||
        mobNav.querySelector("button.on, button[aria-current='page']");
      syncSpringPill(mobNav, mobPill, mobBtn, !!instant);
    }
  }

  /* -------------------------------------------------------------------------
   * 9. Spatial Command Lens Controller (`#cmdLensDlg`)
   * ------------------------------------------------------------------------- */
  var cmdState = {
    dialog: null,
    handlers: null,
    bound: false,
    activeIndex: 0,
    lastFocused: null,
    skipRestore: false,
    pillYSp: createSpring(0, "follow"),
    pillHSp: createSpring(44, "soft"),
    pillRaf: 0,
    pillLastTs: 0,
    pillInit: false,
  };

  function getCmdEls() {
    var dlg = cmdState.dialog || document.getElementById("cmdLensDlg");
    return {
      dlg: dlg,
      shell: dlg ? dlg.querySelector("#cmdShell") : document.getElementById("cmdShell"),
      input: dlg ? dlg.querySelector("#cmdInput") : document.getElementById("cmdInput"),
      wrap: dlg ? dlg.querySelector("#cmdResultsWrap") : document.getElementById("cmdResultsWrap"),
      pill: dlg ? dlg.querySelector("#cmdActivePill") : document.getElementById("cmdActivePill"),
      results: dlg ? dlg.querySelector("#cmdResults") : document.getElementById("cmdResults"),
    };
  }

  function isCommandLensOpen() {
    var dlg = cmdState.dialog || document.getElementById("cmdLensDlg");
    return !!(dlg && dlg.open);
  }

  function setCommandActiveIndex(idx, instant, shouldScroll) {
    var els = getCmdEls();
    if (!els.results || !els.pill || !els.wrap) return;
    var items = els.results.querySelectorAll(".cmd-item");
    if (!items.length) {
      cmdState.activeIndex = 0;
      els.pill.style.opacity = "0";
      if (els.input) els.input.removeAttribute("aria-activedescendant");
      return;
    }

    var safeIdx = clamp(parseInt(idx, 10) || 0, 0, items.length - 1);
    cmdState.activeIndex = safeIdx;

    var activeEl = null;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.id) it.id = "cmd-opt-" + i;
      var on = i === safeIdx;
      it.classList.toggle("is-active", on);
      it.setAttribute("aria-selected", on ? "true" : "false");
      if (on) activeEl = it;
    }

    if (!activeEl) {
      els.pill.style.opacity = "0";
      return;
    }

    if (els.input) {
      els.input.setAttribute("aria-activedescendant", activeEl.id);
    }

    if (shouldScroll && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }

    var wrapRect = els.wrap.getBoundingClientRect();
    var itemRect = activeEl.getBoundingClientRect();
    if (itemRect.height <= 0) {
      els.pill.style.opacity = "0";
      return;
    }

    var targetY = itemRect.top - wrapRect.top + els.wrap.scrollTop - (els.wrap.clientTop || 0);
    var targetH = itemRect.height;

    function paintPill() {
      els.pill.style.top = "0px";
      els.pill.style.transform = "translate3d(0," + cmdState.pillYSp.value.toFixed(2) + "px,0)";
      els.pill.style.height = Math.max(24, cmdState.pillHSp.value).toFixed(2) + "px";
      els.pill.style.opacity = "1";
    }

    if (instant || isReducedMotion() || !cmdState.pillInit) {
      if (cmdState.pillRaf) {
        global.cancelAnimationFrame(cmdState.pillRaf);
        cmdState.pillRaf = 0;
      }
      cmdState.pillYSp.snap(targetY);
      cmdState.pillHSp.snap(targetH);
      cmdState.pillInit = true;
      paintPill();
      return;
    }

    cmdState.pillYSp.setTarget(targetY, "follow");
    cmdState.pillHSp.setTarget(targetH, "soft");

    if (!cmdState.pillRaf) {
      cmdState.pillLastTs = nowMs();
      var tick = function (ts) {
        cmdState.pillRaf = 0;
        if (!isCommandLensOpen()) return;
        var dt = clamp((ts - cmdState.pillLastTs) / 1000, 0.001, 0.05);
        cmdState.pillLastTs = ts;
        cmdState.pillYSp.step(dt);
        cmdState.pillHSp.step(dt);
        paintPill();
        if (!cmdState.pillYSp.isSettled(0.08) || !cmdState.pillHSp.isSettled(0.08)) {
          cmdState.pillRaf = global.requestAnimationFrame(tick);
        } else {
          cmdState.pillYSp.snap(cmdState.pillYSp.target);
          cmdState.pillHSp.snap(cmdState.pillHSp.target);
          paintPill();
        }
      };
      cmdState.pillRaf = global.requestAnimationFrame(tick);
    }
  }

  function restoreCmdFocus() {
    if (cmdState.skipRestore) return;
    var prev = cmdState.lastFocused;
    if (!prev || !prev.isConnected) {
      prev = document.getElementById("cmdTrigger");
    }
    if (prev && prev.isConnected && !document.querySelector("dialog[open]")) {
      try {
        prev.focus({ preventScroll: true });
      } catch (e) {
        prev.focus();
      }
    }
  }

  function openCommandLens() {
    var els = getCmdEls();
    if (!els.dlg) return;
    if (els.dlg.open) {
      if (els.input) els.input.focus();
      return;
    }

    var activeEl = document.activeElement;
    cmdState.lastFocused =
      activeEl &&
      activeEl !== document.body &&
      activeEl !== document.documentElement &&
      activeEl.id !== "app"
        ? activeEl
        : document.getElementById("cmdTrigger");
    cmdState.skipRestore = false;
    cmdState.pillInit = false;

    if (els.input) els.input.value = "";
    if (els.wrap) els.wrap.scrollTop = 0;

    try {
      if (typeof els.dlg.showModal === "function") {
        els.dlg.showModal();
      } else {
        els.dlg.setAttribute("open", "");
      }
    } catch (e) {
      els.dlg.setAttribute("open", "");
    }

    if (cmdState.handlers && typeof cmdState.handlers.onOpen === "function") {
      cmdState.handlers.onOpen();
    }

    global.requestAnimationFrame(function () {
      if (els.input) {
        try {
          els.input.focus({ preventScroll: true });
        } catch (e) {
          els.input.focus();
        }
      }
      setCommandActiveIndex(0, true, false);
    });
  }

  function closeCommandLens(opts) {
    var els = getCmdEls();
    if (!els.dlg || !els.dlg.open) return;
    if (opts && opts.skipRestore) {
      cmdState.skipRestore = true;
    }
    if (cmdState.pillRaf) {
      global.cancelAnimationFrame(cmdState.pillRaf);
      cmdState.pillRaf = 0;
    }
    try {
      if (typeof els.dlg.close === "function") els.dlg.close();
      else els.dlg.removeAttribute("open");
    } catch (e) {
      els.dlg.removeAttribute("open");
    }
    restoreCmdFocus();
  }

  function bindCommandLens(dialogEl, handlers) {
    var dlg = dialogEl || document.getElementById("cmdLensDlg");
    cmdState.dialog = dlg;
    cmdState.handlers = handlers || {};
    if (!dlg || cmdState.bound) return;
    cmdState.bound = true;

    var els = getCmdEls();

    /* Global shortcut listener: Ctrl+K / Cmd+K / '/' */
    document.addEventListener("keydown", function (e) {
      var k = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && k === "k") {
        e.preventDefault();
        if (isCommandLensOpen()) closeCommandLens();
        else openCommandLens();
        return;
      }

      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isCommandLensOpen()) return;
        var openDlgs = document.querySelectorAll("dialog[open]");
        if (openDlgs.length) return;
        var t = e.target;
        var tag = t && t.tagName ? t.tagName.toUpperCase() : "";
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (t && t.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        openCommandLens();
      }
    });

    /* Input query filtering + Escape always closes modal (overrides <input type="search"> clear) */
    if (els.input) {
      els.input.addEventListener("input", function () {
        if (cmdState.handlers && typeof cmdState.handlers.onQuery === "function") {
          cmdState.handlers.onQuery(els.input.value || "");
        }
        global.requestAnimationFrame(function () {
          setCommandActiveIndex(0, true, false);
        });
      });

      els.input.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeCommandLens();
        }
      });
    }

    /* Keyboard navigation inside Command Lens */
    dlg.addEventListener("keydown", function (e) {
      if (!isCommandLensOpen()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeCommandLens();
        return;
      }
      var results = getCmdEls().results;
      var items = results ? results.querySelectorAll(".cmd-item") : [];

      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (items.length) {
          setCommandActiveIndex((cmdState.activeIndex + 1) % items.length, false, true);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (items.length) {
          setCommandActiveIndex(
            (cmdState.activeIndex - 1 + items.length) % items.length,
            false,
            true
          );
        }
      } else if (e.key === "Home") {
        if (items.length && document.activeElement !== els.input) {
          e.preventDefault();
          setCommandActiveIndex(0, false, true);
        }
      } else if (e.key === "End") {
        if (items.length && document.activeElement !== els.input) {
          e.preventDefault();
          setCommandActiveIndex(items.length - 1, false, true);
        }
      } else if (e.key === "Enter") {
        var activeBtn = items[cmdState.activeIndex];
        if (activeBtn) {
          e.preventDefault();
          cmdState.skipRestore = true;
          if (cmdState.handlers && typeof cmdState.handlers.onSelect === "function") {
            cmdState.handlers.onSelect(activeBtn);
          } else {
            activeBtn.click();
          }
        }
      }
    });

    /* Pointer hover glides active pill; click delegates cleanly without double-firing */
    if (els.results) {
      els.results.addEventListener("pointerover", function (e) {
        if (e.pointerType === "touch") return;
        var btn = e.target && e.target.closest ? e.target.closest(".cmd-item") : null;
        if (!btn) return;
        var items = els.results.querySelectorAll(".cmd-item");
        for (var i = 0; i < items.length; i++) {
          if (items[i] === btn) {
            if (cmdState.activeIndex !== i) {
              setCommandActiveIndex(i, false, false);
            }
            break;
          }
        }
      });

      els.results.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest(".cmd-item") : null;
        if (!btn) return;
        cmdState.skipRestore = true;
        if (
          !btn.hasAttribute("onclick") &&
          cmdState.handlers &&
          typeof cmdState.handlers.onSelect === "function"
        ) {
          cmdState.handlers.onSelect(btn);
        }
      });
    }

    /* Backdrop click fallback for browsers without native closedby="any" */
    dlg.addEventListener("click", function (e) {
      if (e.target === dlg) {
        closeCommandLens();
      }
    });

    /* WCAG focus restoration on close */
    dlg.addEventListener("close", function () {
      if (cmdState.pillRaf) {
        global.cancelAnimationFrame(cmdState.pillRaf);
        cmdState.pillRaf = 0;
      }
      restoreCmdFocus();
      cmdState.skipRestore = false;
    });
  }

  /* -------------------------------------------------------------------------
   * 10. Public Export (`window.LolosinSpatial`)
   * ------------------------------------------------------------------------- */
  global.LolosinSpatial = {
    SPRING_PRESETS: SPRING_PRESETS,
    isReducedMotion: isReducedMotion,

    /* 1. Ambient Optical Field Canvas */
    initField: initField,
    setAmbientMode: setAmbientMode,
    refreshTheme: refreshTheme,

    /* 2. Interactive Tri-Axis Orbital Passing Grade Instrument */
    mountOrbitalPG: mountOrbitalPG,

    /* 3. Spring Physics & Tactile Controls */
    createSpring: createSpring,
    syncSpringPill: syncSpringPill,
    hydrateSegPills: hydrateSegPills,
    attachMagnetic: attachMagnetic,
    attachSpecular: attachSpecular,

    /* 4. Focus-Tunnel Kinetic Feedback */
    burstCorrect: burstCorrect,
    recoilWrong: recoilWrong,
    countUp: countUp,

    /* 5. Dynamic Morph-Island Controller */
    setIslandMode: setIslandMode,
    syncNavPills: syncNavPills,

    /* 6. Spatial Command Lens Controller */
    bindCommandLens: bindCommandLens,
    openCommandLens: openCommandLens,
    closeCommandLens: closeCommandLens,
    isCommandLensOpen: isCommandLensOpen,
    setCommandActiveIndex: setCommandActiveIndex,
  };
})(window);
