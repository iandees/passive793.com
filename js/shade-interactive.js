/*
 * Interactive south-facing window cross-section.
 *
 * Teaches the passive-solar geometry lesson: a low winter sun reaches deep
 * into the room for free heat, while a high summer sun is blocked by the
 * exterior venetian shade (and partly by the 10" window setback) to keep the
 * room cool.
 *
 * Two independent drag controls:
 *   - the sun, constrained to an arc from a low winter angle to a high summer one
 *   - the shade, which lowers with slats vertical (closed) and, in the first
 *     10% of the raise, tilts its slats to horizontal before retracting upward
 *
 * Everything is drawn each frame on a single <canvas> in logical pixel space
 * and scaled for devicePixelRatio. No dependencies, no build step.
 */
(function () {
  'use strict';

  // ---- Logical scene dimensions -------------------------------------------
  var W = 900;
  var H = 460;

  // Vertical reference lines (cross-section is viewed from the east).
  var FACADE_X = 360;      // outer face of the wall
  var SHADE_X = 388;       // plane the exterior shade hangs in
  var GLASS_X = 422;       // glazing plane
  var INNER_WALL_X = 430;  // room-side face of the wall
  var ROOM_BACK_X = 884;   // back wall of the room

  // The window opening (reveal) in the facade.
  var WINDOW_HEAD = 130;   // top of the opening
  var WINDOW_SILL = 300;   // bottom of the opening

  var GROUND_Y = 360;      // exterior grade + room floor (continuous)
  var FLOOR_Y = 360;
  var CEIL_Y = 96;

  // Sun arc. The sun sits on a ray from the window at the given elevation.
  var ARC_CX = 422;
  var ARC_CY = 360;
  var ARC_R = 300;
  var WINTER_ELEV = 22;    // degrees above the horizon (~45N, winter solstice)
  var SUMMER_ELEV = 68;    // degrees above the horizon (~45N, summer solstice)

  // Shade slats.
  var SLAT_PITCH = 13;     // center-to-center spacing
  var SLAT_DEPTH = 13;     // the visible width of one slat plate
  var SLAT_SOLID_OPEN = 4; // vertical coverage of a slat when horizontal

  // ---- Palette (matches the site) -----------------------------------------
  var C = {
    skyTop: '#3a7bd5',
    skyBottom: '#b8d4f0',
    ground: '#5b8c5a',
    groundDark: '#4a7c59',
    wall: '#214570',
    wallLight: '#2d5688',
    reveal: '#14293f',
    glass: 'rgba(120, 170, 210, 0.35)',
    room: '#dce2ea',        // cool, dim interior so warm sunlight stands out
    roomShadow: '#c7cfda',
    sun: '#F9AC25',
    sunCore: '#ffd070',
    light: 'rgba(255, 190, 70, 0.5)',
    lightCore: 'rgba(255, 226, 150, 0.72)',
    slat: '#c9ccd1',
    slatEdge: '#9aa0a8',
    handle: '#8a9099',
    text: '#465B77',
    textLight: '#cfe0f2'
  };

  // ---- State ---------------------------------------------------------------
  var arcT = 0.15;             // 0 = winter (low), 1 = summer (high)
  var shadeProgress = 1.0;     // 0 = fully down, 1 = fully up
  var prevShadeProgress = 1.0; // used to detect drag direction
  var slatTilt = 1;            // 0 = vertical/closed, 1 = horizontal/open
  var dragging = null;         // 'sun' | 'shade' | null

  // ---- Small helpers -------------------------------------------------------
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rad(d) { return d * Math.PI / 180; }

  function sunElevation() { return lerp(WINTER_ELEV, SUMMER_ELEV, arcT); }

  function sunPos() {
    var e = rad(sunElevation());
    return { x: ARC_CX - ARC_R * Math.cos(e), y: ARC_CY - ARC_R * Math.sin(e) };
  }

  // Direction light travels: rightward and downward, steeper in summer.
  function rayDir() {
    var e = rad(sunElevation());
    return { x: Math.cos(e), y: Math.sin(e) };
  }

  // Bottom of the shade ("hem"). It stays at the sill while the slats tilt
  // (first 10% of the raise), then rises toward the head.
  function hemY() {
    if (shadeProgress <= 0.1) return WINDOW_SILL;
    return lerp(WINDOW_SILL, WINDOW_HEAD, (shadeProgress - 0.1) / 0.9);
  }

  // ---- Light model ---------------------------------------------------------
  // For a point on the glass, decide whether direct sun reaches it by tracing
  // the ray back out through the shade plane and the facade opening.
  function litAtGlass(gy) {
    var d = rayDir();
    var slope = d.y / d.x;

    // Facade reveal: the ray must pass through the opening at the outer face.
    var yFacade = gy - slope * (GLASS_X - FACADE_X);
    if (yFacade < WINDOW_HEAD || yFacade > WINDOW_SILL) return false;

    // Shade plane.
    var yShade = gy - slope * (GLASS_X - SHADE_X);
    if (yShade <= hemY()) {
      // Inside the covered region: blocked unless the ray threads a slat gap.
      var solid = lerp(SLAT_PITCH, SLAT_SOLID_OPEN, slatTilt);
      var phase = ((yShade - WINDOW_HEAD) % SLAT_PITCH + SLAT_PITCH) % SLAT_PITCH;
      if (phase < solid) return false;
    }
    return true;
  }

  // Where a ray leaving the glass at gy lands: the floor, or the back wall.
  function rayLanding(gy) {
    var d = rayDir();
    var tFloor = (FLOOR_Y - gy) / d.y;
    var xFloor = GLASS_X + d.x * tFloor;
    if (xFloor <= ROOM_BACK_X) return { x: xFloor, y: FLOOR_Y };
    var tWall = (ROOM_BACK_X - GLASS_X) / d.x;
    return { x: ROOM_BACK_X, y: gy + d.y * tWall };
  }

  // Contiguous runs of lit glass, sampled finely.
  function litRuns() {
    var runs = [];
    var step = 1.5;
    var start = null;
    for (var gy = WINDOW_HEAD; gy <= WINDOW_SILL + 0.001; gy += step) {
      var y = Math.min(gy, WINDOW_SILL);
      if (litAtGlass(y)) {
        if (start === null) start = y;
      } else if (start !== null) {
        runs.push([start, y - step]);
        start = null;
      }
    }
    if (start !== null) runs.push([start, WINDOW_SILL]);
    return runs;
  }

  // ---- Rendering -----------------------------------------------------------
  function drawSky(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, C.skyTop);
    g.addColorStop(1, C.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, GROUND_Y);
  }

  function drawGround(ctx) {
    var g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, C.ground);
    g.addColorStop(1, C.groundDark);
    ctx.fillStyle = g;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  }

  function drawRoom(ctx) {
    ctx.fillStyle = C.room;
    ctx.fillRect(INNER_WALL_X, CEIL_Y, ROOM_BACK_X - INNER_WALL_X, FLOOR_Y - CEIL_Y);
    // Floor band for a little depth.
    ctx.fillStyle = C.roomShadow;
    ctx.fillRect(INNER_WALL_X, FLOOR_Y - 10, ROOM_BACK_X - INNER_WALL_X, 10);
    // Back wall + ceiling outline.
    ctx.strokeStyle = C.roomShadow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ROOM_BACK_X, CEIL_Y);
    ctx.lineTo(ROOM_BACK_X, FLOOR_Y);
    ctx.stroke();
  }

  function drawInteriorBeams(ctx, runs) {
    ctx.save();
    // Clip to the room so beams never spill onto the wall.
    ctx.beginPath();
    ctx.rect(INNER_WALL_X, CEIL_Y, ROOM_BACK_X - INNER_WALL_X, FLOOR_Y - CEIL_Y);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < runs.length; i++) {
      var a = runs[i][0], b = runs[i][1];
      var pa = rayLanding(a), pb = rayLanding(b);
      var paOnWall = pa.x >= ROOM_BACK_X - 0.5 && pa.y < FLOOR_Y - 0.5;
      ctx.beginPath();
      ctx.moveTo(GLASS_X, a);
      ctx.lineTo(GLASS_X, b);
      ctx.lineTo(pb.x, pb.y);
      // When top ray hits the back wall before the floor, include the
      // back-wall/floor corner so the polygon stays grounded.
      if (paOnWall) ctx.lineTo(ROOM_BACK_X, FLOOR_Y);
      ctx.lineTo(pa.x, pa.y);
      ctx.closePath();
      var g = ctx.createLinearGradient(GLASS_X, a, pa.x, pa.y);
      g.addColorStop(0, C.lightCore);
      g.addColorStop(1, C.light);
      ctx.fillStyle = g;
      ctx.fill();
      // Brighten the floor strip where the beam lands.
      if (pb.y >= FLOOR_Y - 0.5) {
        var xFloorRight = paOnWall ? ROOM_BACK_X : pa.x;
        ctx.fillStyle = 'rgba(255, 210, 110, 0.4)';
        ctx.fillRect(pb.x, FLOOR_Y - 8, xFloorRight - pb.x, 8);
      }
    }
    ctx.restore();
  }

  function drawWall(ctx) {
    // Reveal cavity (behind the shade) shown dark for depth.
    ctx.fillStyle = C.reveal;
    ctx.fillRect(FACADE_X, WINDOW_HEAD, INNER_WALL_X - FACADE_X, WINDOW_SILL - WINDOW_HEAD);

    // Wall body above and below the opening.
    var g = ctx.createLinearGradient(FACADE_X, 0, INNER_WALL_X, 0);
    g.addColorStop(0, C.wallLight);
    g.addColorStop(1, C.wall);
    ctx.fillStyle = g;
    ctx.fillRect(FACADE_X, CEIL_Y - 6, INNER_WALL_X - FACADE_X, WINDOW_HEAD - (CEIL_Y - 6));
    ctx.fillRect(FACADE_X, WINDOW_SILL, INNER_WALL_X - FACADE_X, (FLOOR_Y) - WINDOW_SILL);

    // Setback dimension hint: a subtle line marking the 10" reveal depth.
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(GLASS_X, WINDOW_HEAD);
    ctx.lineTo(GLASS_X, WINDOW_SILL);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glass pane.
    ctx.fillStyle = C.glass;
    ctx.fillRect(GLASS_X - 2, WINDOW_HEAD, 4, WINDOW_SILL - WINDOW_HEAD);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(GLASS_X, WINDOW_HEAD);
    ctx.lineTo(GLASS_X, WINDOW_SILL);
    ctx.stroke();
  }

  function drawShade(ctx) {
    var hem = hemY();
    var tilt = (1 - slatTilt) * Math.PI / 2; // slatTilt=0 → PI/2 (vertical), 1 → 0 (horizontal)

    // Headbox at the top of the opening.
    ctx.fillStyle = '#aeb4bb';
    roundRect(ctx, SHADE_X - 9, WINDOW_HEAD - 10, 18, 12, 3);
    ctx.fill();

    // Slats within the covered region.
    for (var y = WINDOW_HEAD + SLAT_PITCH / 2; y <= hem; y += SLAT_PITCH) {
      ctx.save();
      ctx.translate(SHADE_X, y);
      ctx.rotate(tilt);
      var grad = ctx.createLinearGradient(-SLAT_DEPTH / 2, 0, SLAT_DEPTH / 2, 0);
      grad.addColorStop(0, C.slatEdge);
      grad.addColorStop(0.5, C.slat);
      grad.addColorStop(1, C.slatEdge);
      ctx.fillStyle = grad;
      roundRect(ctx, -SLAT_DEPTH / 2, -2, SLAT_DEPTH, 4, 2);
      ctx.fill();
      ctx.restore();
    }

    // Bottom rail + drag handle.
    ctx.fillStyle = C.handle;
    roundRect(ctx, SHADE_X - 11, hem - 3, 22, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#5f656d';
    for (var dx = -4; dx <= 4; dx += 4) {
      ctx.beginPath();
      ctx.arc(SHADE_X + dx, hem + 1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSun(ctx) {
    var s = sunPos();
    var glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 60);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
    glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 60, 0, Math.PI * 2);
    ctx.fill();

    // Rays.
    ctx.strokeStyle = C.sun;
    ctx.lineWidth = 2;
    for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * 24, s.y + Math.sin(a) * 24);
      ctx.lineTo(s.x + Math.cos(a) * 32, s.y + Math.sin(a) * 32);
      ctx.stroke();
    }

    ctx.fillStyle = C.sun;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.sunCore;
    ctx.beginPath();
    ctx.arc(s.x - 4, s.y - 4, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLabels(ctx) {
    ctx.font = '14px Georgia, serif';
    ctx.textBaseline = 'middle';

    // Season readout.
    var season = arcT < 0.34 ? 'Winter sun' : (arcT > 0.66 ? 'Summer sun' : 'Spring / Fall sun');
    ctx.fillStyle = C.textLight;
    ctx.textAlign = 'left';
    ctx.fillText(season + ' — ' + Math.round(sunElevation()) + '°', 16, 24);

    // Arc endpoint hints.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    var lo = sunOnArc(0), hi = sunOnArc(1);
    ctx.textAlign = 'center';
    ctx.fillText('Winter', lo.x, lo.y + 30);
    ctx.fillText('Summer', hi.x - 4, hi.y - 28);

    // Drag hints.
    ctx.fillStyle = C.text;
    ctx.textAlign = 'center';
    ctx.fillText('Drag the sun and the shade handle', W / 2, H - 16);
  }

  function sunOnArc(t) {
    var e = rad(lerp(WINTER_ELEV, SUMMER_ELEV, t));
    return { x: ARC_CX - ARC_R * Math.cos(e), y: ARC_CY - ARC_R * Math.sin(e) };
  }

  function drawArcTrack(ctx) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    for (var t = 0; t <= 1.0001; t += 0.02) {
      var p = sunOnArc(t);
      if (t === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render(ctx) {
    ctx.clearRect(0, 0, W, H);
    var runs = litRuns();
    drawSky(ctx);
    drawArcTrack(ctx);
    drawGround(ctx);
    drawRoom(ctx);
    drawInteriorBeams(ctx, runs);
    drawWall(ctx);
    drawShade(ctx);
    drawSun(ctx);
    drawLabels(ctx);
  }

  // ---- Interaction ---------------------------------------------------------
  function pointerPos(canvas, evt) {
    var rect = canvas.getBoundingClientRect();
    var src = evt.touches ? evt.touches[0] : evt;
    return {
      x: (src.clientX - rect.left) * (W / rect.width),
      y: (src.clientY - rect.top) * (H / rect.height)
    };
  }

  function hitTest(p) {
    var s = sunPos();
    if (Math.hypot(p.x - s.x, p.y - s.y) <= 34) return 'sun';
    if (Math.abs(p.x - SHADE_X) <= 26 && Math.abs(p.y - hemY()) <= 22) return 'shade';
    return null;
  }

  function applyDrag(p) {
    if (dragging === 'sun') {
      var e = Math.atan2(ARC_CY - p.y, ARC_CX - p.x) * 180 / Math.PI;
      arcT = clamp((e - WINTER_ELEV) / (SUMMER_ELEV - WINTER_ELEV), 0, 1);
    } else if (dragging === 'shade') {
      var raw = (WINDOW_SILL - p.y) / (WINDOW_SILL - WINDOW_HEAD);
      var newProgress = clamp(raw, 0, 1);
      if (newProgress > prevShadeProgress) {
        // Going up: tilt slats open during the first 10% of travel.
        slatTilt = clamp(newProgress / 0.1, 0, 1);
      } else if (newProgress < prevShadeProgress) {
        // Going down: slats stay vertical/closed.
        slatTilt = 0;
      }
      prevShadeProgress = newProgress;
      shadeProgress = newProgress;
    }
  }

  function init() {
    var h3s = document.querySelectorAll('.features-section h3');
    var anchor = null;
    for (var i = 0; i < h3s.length; i++) {
      if (/Automated Exterior Shades/i.test(h3s[i].textContent)) { anchor = h3s[i]; break; }
    }
    if (!anchor) return;

    var figure = document.createElement('figure');
    figure.className = 'interactive-figure';

    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label',
      'Interactive cross-section of a south-facing window. Drag the sun to change ' +
      'the season and drag the shade to see how a low winter sun heats the room ' +
      'while a high summer sun is blocked.');

    var caption = document.createElement('figcaption');
    caption.textContent =
      'Drag the sun along its arc (low winter → high summer) and drag the shade ' +
      'up or down. Notice how the low winter sun reaches deep into the room, while ' +
      'the high summer sun is easily blocked by the shade and the recessed window.';

    figure.appendChild(canvas);
    figure.appendChild(caption);
    anchor.parentNode.insertBefore(figure, anchor.nextSibling);

    var ctx = canvas.getContext('2d');

    function resize() {
      var cssW = canvas.clientWidth || W;
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssW * (H / W) * dpr);
      ctx.setTransform(dpr * (cssW / W), 0, 0, dpr * (cssW / W), 0, 0);
      render(ctx);
    }

    function onDown(evt) {
      var p = pointerPos(canvas, evt);
      dragging = hitTest(p);
      if (dragging) {
        evt.preventDefault();
        applyDrag(p);
        render(ctx);
      }
    }
    function onMove(evt) {
      var p = pointerPos(canvas, evt);
      if (dragging) {
        evt.preventDefault();
        applyDrag(p);
        render(ctx);
      } else {
        canvas.style.cursor = hitTest(p) ? 'grab' : 'default';
      }
    }
    function onUp() { dragging = null; }

    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    window.addEventListener('resize', resize);

    resize();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
