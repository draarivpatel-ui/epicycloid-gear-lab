/* global SpiroMath, SpirographMath, SpiroConfig, GearProfile, MeshTools, GearMesh, BinarySTL, SpiroSVG */
(function () {
  'use strict';

  const canvas = document.getElementById('studio');
  const ctx = canvas.getContext('2d');
  const statusEl = document.getElementById('status');
  const factsEl = document.getElementById('mathFacts');
  const playButton = document.getElementById('play');
  let theta = 0;
  let playing = true;
  let lastTime = performance.now();

  function numeric(id) {
    return Number(document.getElementById(id).value);
  }

  function qualitySettings() {
    const q = document.getElementById('quality').value;
    if (q === 'draft') return { angularResolution: 720, envelopeStepDeg: 0.02 };
    if (q === 'high') return { angularResolution: 2880, envelopeStepDeg: 0.005 };
    return { angularResolution: 1440, envelopeStepDeg: 0.01 };
  }

  function readConfig() {
    return SpiroConfig.normalizeConfig({
      R: numeric('R'),
      r: numeric('r'),
      module: numeric('module'),
      penOffset: numeric('penOffset'),
      backlash: numeric('backlash'),
      clearance: numeric('clearance'),
      thickness: numeric('thickness'),
      angularResolution: qualitySettings().angularResolution,
      envelopeStepDeg: qualitySettings().envelopeStepDeg
    });
  }

  function mode() {
    return document.getElementById('mode').value;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const w = Math.max(320, Math.floor(rect.width * ratio));
    const h = Math.max(320, Math.floor(rect.height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return ratio;
  }

  function polarTrace(cx, cy, scale, rotation, radiusFn, steps, color, width) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const a = Math.PI * 2 * i / steps;
      const rr = radiusFn(a);
      const aa = a + rotation;
      const x = cx + rr * Math.cos(aa) * scale;
      const y = cy - rr * Math.sin(aa) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function curvePoint(cfg, kind, dTeeth, t) {
    const p = kind === 'epicycloid'
      ? SpirographMath.epicycloidPoint(cfg.R, cfg.r, dTeeth, t)
      : SpirographMath.hypocycloidPoint(cfg.R, cfg.r, dTeeth, t);
    return { x: p.x * cfg.module / 2, y: p.y * cfg.module / 2 };
  }

  function drawCurve(cfg, kind, dTeeth, tMax, partial, cx, cy, scale) {
    const steps = Math.max(24, Math.floor(720 * Math.max(0.02, partial)));
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const p = curvePoint(cfg, kind, dTeeth, tMax * partial * i / steps);
      const x = cx + p.x * scale;
      const y = cy - p.y * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#c52735';
    ctx.lineWidth = Math.max(1.5, scale * 0.16);
    ctx.stroke();
  }

  function drawHole(hole, center, rotation, scale, fill) {
    const a0 = hole.centerAngle - hole.angularWidth / 2 + rotation;
    const a1 = hole.centerAngle + hole.angularWidth / 2 + rotation;
    const r0 = hole.centerRadius - hole.radialWidth / 2;
    const r1 = hole.centerRadius + hole.radialWidth / 2;
    ctx.beginPath();
    for (let k = 0; k <= 16; k += 1) {
      const a = a0 + (a1 - a0) * k / 16;
      const x = center.x + r1 * Math.cos(a) * scale;
      const y = center.y - r1 * Math.sin(a) * scale;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let k = 0; k <= 16; k += 1) {
      const a = a1 - (a1 - a0) * k / 16;
      ctx.lineTo(center.x + r0 * Math.cos(a) * scale, center.y - r0 * Math.sin(a) * scale);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#5a3700';
    ctx.lineWidth = 1;
    ctx.stroke();
    const ac = hole.centerAngle + rotation;
    return {
      x: center.x + hole.centerRadius * Math.cos(ac) * scale,
      y: center.y - hole.centerRadius * Math.sin(ac) * scale
    };
  }

  function updateFacts(cfg, holes) {
    const closure = SpirographMath.closureMath(cfg.R, cfg.r);
    const dTeeth = cfg.penOffset / (cfg.module / 2);
    const cusps = SpirographMath.cuspInfo(cfg.R, cfg.r, dTeeth);
    const rows = [
      ['gcd(R,r)', closure.gcd],
      ['lcm(R,r)', closure.lcm],
      ['petals / lobes', closure.petals + ' = R / gcd(R,r)'],
      ['revolutions to close', closure.revolutionsToClose + ' = r / gcd(R,r)'],
      ['parameter interval', '0 ≤ t ≤ ' + closure.parameterTurnsToClose + '·2π'],
      ['dimensionless pen offset', dTeeth.toFixed(6) + ' teeth-units'],
      ['cusp condition', cusps.hasCusps ? 'met: d = r, ' + cusps.cuspCount + ' cusps' : 'not met exactly (d ≠ r)'],
      ['primary hole radius', holes[0].centerRadius.toFixed(3) + ' mm'],
      ['pitch center distance', cfg.centerDistance.toFixed(3) + ' mm']
    ];
    factsEl.innerHTML = rows.map(row => '<dt>' + row[0] + '</dt><dd>' + row[1] + '</dd>').join('');
  }

  function draw() {
    let cfg;
    let holes;
    try {
      cfg = readConfig();
      holes = GearProfile.makePenHoleLayout(cfg);
    } catch (err) {
      statusEl.textContent = err.message;
      return;
    }
    updateFacts(cfg, holes);
    const ratio = resizeCanvas();
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const outside = mode() === 'epicycloid';
    const traceOutermost = (outside ? cfg.ringPitchRadius + cfg.planetPitchRadius * 2 : cfg.centerDistance) + cfg.penOffset + 8;
    const outermost = Math.max(cfg.ringOuterRadius + 6, traceOutermost);
    const scale = Math.min(w, h) / (outermost * 2.15);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    polarTrace(cx, cy, scale, 0, () => cfg.ringOuterRadius, 240, '#315f9d', Math.max(1, ratio));
    polarTrace(cx, cy, scale, 0, a => GearProfile.ringInnerRadiusAt(cfg, a), cfg.angularResolution, '#315f9d', Math.max(1.2, ratio));

    ctx.beginPath();
    ctx.arc(cx, cy, cfg.ringPitchRadius * scale, 0, Math.PI * 2);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = '#7c98bc';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    const kin = SpirographMath.rollingKinematics(cfg.R, cfg.r, theta, mode());
    const orbitRadius = (outside ? cfg.R + cfg.r : cfg.R - cfg.r) * cfg.module / 2;
    const center = {
      x: cx + orbitRadius * Math.cos(theta) * scale,
      y: cy - orbitRadius * Math.sin(theta) * scale
    };
    const rotation = kin.planetRotation + (outside ? Math.PI : 0);
    polarTrace(center.x, center.y, scale, rotation, a => GearProfile.planetRadiusAt(cfg, a), cfg.angularResolution, '#df8c1d', Math.max(1.3, ratio));

    ctx.beginPath();
    ctx.arc(center.x, center.y, (cfg.boreDiameter / 2 + cfg.clearance / 2) * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#5a3700';
    ctx.stroke();

    let penScreen = null;
    for (const hole of holes) {
      const p = drawHole(hole, center, rotation, scale, hole.primary ? '#c52735' : '#fff4d6');
      if (hole.primary) penScreen = p;
    }

    const closure = SpirographMath.closureMath(cfg.R, cfg.r);
    const dTeeth = cfg.penOffset / (cfg.module / 2);
    ctx.globalAlpha = 0.22;
    drawCurve(cfg, mode(), dTeeth, closure.parameterMax, 1, cx, cy, scale);
    ctx.globalAlpha = 1;
    drawCurve(cfg, mode(), dTeeth, closure.parameterMax, Math.min(1, theta / closure.parameterMax), cx, cy, scale);

    if (penScreen) {
      ctx.beginPath();
      ctx.arc(penScreen.x, penScreen.y, Math.max(3, 1.2 * ratio), 0, Math.PI * 2);
      ctx.fillStyle = '#c52735';
      ctx.fill();
    }

    ctx.fillStyle = '#17202a';
    ctx.font = Math.max(12, 12 * ratio) + 'px system-ui, sans-serif';
    ctx.fillText('t = ' + theta.toFixed(3) + ' rad / ' + closure.parameterMax.toFixed(3) + ' rad', 12 * ratio, 20 * ratio);
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (playing) {
      try {
        const cfg = readConfig();
        const max = SpirographMath.closureMath(cfg.R, cfg.r).parameterMax;
        theta += dt * 0.85;
        if (theta > max) theta -= max;
      } catch (err) {
        theta += dt * 0.85;
      }
    }
    draw();
    requestAnimationFrame(frame);
  }

  function downloadBlob(name, blob) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    try {
      const cfg = readConfig();
      const holes = GearProfile.makePenHoleLayout(cfg);
      const scale = cfg.module / 2;
      const dTeeth = cfg.penOffset / scale;
      const curve = SpiroSVG.curveSvg(cfg.R, cfg.r, dTeeth, mode(), { scale });
      const gears = SpiroSVG.gearSetSvg(cfg, holes);
      downloadBlob(mode() + '-curve.svg', new Blob([curve], { type: 'image/svg+xml' }));
      downloadBlob('gear-templates.svg', new Blob([gears], { type: 'image/svg+xml' }));
      statusEl.textContent = 'SVG exports generated locally.';
    } catch (err) {
      statusEl.textContent = err.message;
    }
  }

  function exportStl() {
    try {
      statusEl.textContent = 'Building deterministic STL meshes…';
      const cfg = readConfig();
      const holes = GearProfile.makePenHoleLayout(cfg);
      const planet = GearMesh.buildPlanetMesh(cfg, holes);
      const ring = GearMesh.buildRingMesh(cfg);
      const pv = MeshTools.validateMesh(planet);
      const rv = MeshTools.validateMesh(ring);
      if (!pv.pass || !rv.pass) {
        throw new Error('mesh validation failed: ' + pv.errors.concat(rv.errors).join('; '));
      }
      downloadBlob('planet-gear.stl', new Blob([BinarySTL.encodeBinarySTL(planet, 'planet-gear')], { type: 'model/stl' }));
      downloadBlob('ring-gear.stl', new Blob([BinarySTL.encodeBinarySTL(ring, 'ring-gear')], { type: 'model/stl' }));
      statusEl.textContent = 'STL exports passed manifold and positive-volume checks.';
    } catch (err) {
      statusEl.textContent = err.message;
    }
  }

  playButton.addEventListener('click', () => {
    playing = !playing;
    playButton.textContent = playing ? 'Pause' : 'Play';
  });
  document.getElementById('reset').addEventListener('click', () => { theta = 0; });
  document.getElementById('exportSvg').addEventListener('click', exportSvg);
  document.getElementById('exportStl').addEventListener('click', exportStl);
  for (const el of document.querySelectorAll('input,select')) {
    el.addEventListener('change', () => { theta = 0; draw(); });
  }
  window.addEventListener('resize', draw);
  requestAnimationFrame(frame);
})();
