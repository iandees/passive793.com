(function () {
  'use strict';

  // ---- Canvas dimensions ---------------------------------------------------
  var W = 900, H = 500;

  // ---- Zone coordinates ----------------------------------------------------
  var GROUND_Y = 330;       // grade level / interior floor
  var CEIL_Y = 90;          // interior ceiling

  // Exterior sky zone (left side)
  var EXTERIOR_R = 250;     // right edge of exterior sky

  // Ground-coupled heat exchanger coil (above grade, between exterior and ERV)
  var COIL_X = 185;         // center x of coil
  var COIL_W = 36;          // half-width of coil symbol
  var COIL_TOP = 185;       // y of top of coil
  // coil bottom = GROUND_Y

  // Underground pipe depth
  var GL_DEPTH_Y = 435;

  // ERV box
  var ERV_L = 310;
  var ERV_R = 460;
  var ERV_T = 155;
  var ERV_B = 355;
  var ERV_MID_Y = 260;      // divides fresh (below) from exhaust (above) inside core

  // ERV port y-positions (on left/right edges of ERV box)
  var FRESH_PORT_Y = 310;   // fresh air in (left) and out (right) — lower third
  var EXHST_PORT_Y = 205;   // exhaust in (right) and out (left) — upper third

  // House interior
  var HOUSE_L = 480;        // left edge of room (right of ERV)
  var ROOM_BACK_X = 875;

  // Thermometer (in exterior sky zone)
  var THERM_X = 55;
  var THERM_Y_TOP = 100;    // y when tOut = T_MAX (95°F, top = warmer)
  var THERM_Y_BOT = 295;    // y when tOut = T_MIN (-20°F)

  // ---- Temperature range ---------------------------------------------------
  var T_MIN = -20;
  var T_MAX = 95;
  var T_GROUND = 50;        // earth temperature year-round
  var T_INDOOR = 70;        // fixed indoor temperature

  // ---- Palette -------------------------------------------------------------
  var C = {
    skyTop: '#3a7bd5',
    skyBottom: '#b8d4f0',
    earth: '#5b3a1a',
    earthDeep: '#3d2510',
    grass: '#5b8c5a',
    wall: '#214570',
    room: '#dce2ea',
    roomShadow: '#c7cfda',
    text: '#465B77',
    textLight: '#cfe0f2',
    pipe: '#6a7080',
    ervBox: '#e8ecf0',
    ervBorder: '#214570'
  };

  // ---- State ---------------------------------------------------------------
  var tOut = 10;            // dragged outdoor temperature (°F); start at cold winter
  var dragging = null;

  // ---- Helpers -------------------------------------------------------------
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function fmtTemp(t) { return Math.round(t) + '°F'; }

  function computeTemps() {
    var tGl = lerp(tOut, T_GROUND, 0.65);
    var tSupply = lerp(tGl, T_INDOOR, 0.80);
    var tExhOut = lerp(T_INDOOR, tGl, 0.80);
    return { tOut: tOut, tGl: tGl, tSupply: tSupply, tIndoor: T_INDOOR, tExhOut: tExhOut };
  }

  function lerpRGB(a, b, t) {
    return [
      Math.round(lerp(a[0], b[0], t)),
      Math.round(lerp(a[1], b[1], t)),
      Math.round(lerp(a[2], b[2], t))
    ];
  }

  function tempToColor(t, alpha) {
    var rgb;
    if (t <= T_GROUND) {
      var f = clamp((t - T_MIN) / (T_GROUND - T_MIN), 0, 1);
      rgb = lerpRGB([106, 176, 245], [168, 212, 168], f);
    } else {
      var f = clamp((t - T_GROUND) / (T_MAX - T_GROUND), 0, 1);
      rgb = lerpRGB([168, 212, 168], [249, 172, 37], f);
    }
    if (alpha !== undefined) {
      return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
    }
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  function thermHandleY() {
    return lerp(THERM_Y_BOT, THERM_Y_TOP, (tOut - T_MIN) / (T_MAX - T_MIN));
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

  // ---- Arrow helpers -------------------------------------------------------
  function drawArrowR(ctx, x, y, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y - 5);
    ctx.lineTo(x - 9, y + 5);
    ctx.closePath();
    ctx.fill();
  }

  function drawArrowL(ctx, x, y, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 9, y - 5);
    ctx.lineTo(x + 9, y + 5);
    ctx.closePath();
    ctx.fill();
  }

  function drawArrowD(ctx, x, y, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y - 9);
    ctx.lineTo(x + 5, y - 9);
    ctx.closePath();
    ctx.fill();
  }

  // ---- Scene drawing -------------------------------------------------------
  function drawSky(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, C.skyTop);
    g.addColorStop(1, C.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, EXTERIOR_R, GROUND_Y);
  }

  function drawEarth(ctx) {
    var g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, C.earth);
    g.addColorStop(1, C.earthDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    // Grass strip at grade (exterior only)
    ctx.fillStyle = C.grass;
    ctx.fillRect(0, GROUND_Y - 4, EXTERIOR_R, 4);
  }

  function drawRoom(ctx) {
    // House wall (between ERV zone and room)
    ctx.fillStyle = C.wall;
    ctx.fillRect(ERV_R + 10, CEIL_Y, HOUSE_L - (ERV_R + 10), GROUND_Y - CEIL_Y);

    // Room interior
    ctx.fillStyle = C.room;
    ctx.fillRect(HOUSE_L, CEIL_Y, ROOM_BACK_X - HOUSE_L, GROUND_Y - CEIL_Y);

    // Floor shadow strip
    ctx.fillStyle = C.roomShadow;
    ctx.fillRect(HOUSE_L, GROUND_Y - 10, ROOM_BACK_X - HOUSE_L, 10);

    // Back wall line
    ctx.strokeStyle = C.roomShadow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ROOM_BACK_X, CEIL_Y);
    ctx.lineTo(ROOM_BACK_X, GROUND_Y);
    ctx.stroke();

    // Ceiling line
    ctx.strokeStyle = C.roomShadow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(HOUSE_L, CEIL_Y);
    ctx.lineTo(ROOM_BACK_X, CEIL_Y);
    ctx.stroke();
  }

  function drawGroundLoop(ctx, temps) {
    // Underground coolant pipe loop (gray dashed)
    ctx.strokeStyle = C.pipe;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(COIL_X - 8, GROUND_Y);
    ctx.lineTo(COIL_X - 8, GL_DEPTH_Y);
    ctx.lineTo(ERV_L - 8, GL_DEPTH_Y);
    ctx.lineTo(ERV_L - 8, ERV_B);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(COIL_X + 8, GROUND_Y);
    ctx.lineTo(COIL_X + 8, GL_DEPTH_Y + 14);
    ctx.lineTo(ERV_L + 8, GL_DEPTH_Y + 14);
    ctx.lineTo(ERV_L + 8, ERV_B);
    ctx.stroke();
    ctx.setLineDash([]);

    // "earth ~50°F" label underground
    ctx.fillStyle = '#8a7060';
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('earth ~50°F', (COIL_X + ERV_L) / 2, GL_DEPTH_Y + 7);

    // Heat exchanger coil: zigzag fins colored by temperature gradient
    var segments = 7;
    var segH = (GROUND_Y - COIL_TOP) / segments;
    for (var i = 0; i < segments; i++) {
      var y0 = COIL_TOP + i * segH;
      var y1 = y0 + segH;
      var tFrac = i / (segments - 1);
      var col = tempToColor(lerp(temps.tOut, temps.tGl, tFrac));
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(COIL_X + (i % 2 === 0 ? -COIL_W / 2 : COIL_W / 2), y0);
      ctx.lineTo(COIL_X + (i % 2 === 0 ? COIL_W / 2 : -COIL_W / 2), y1);
      ctx.stroke();
    }

    // Coil border box
    ctx.strokeStyle = 'rgba(33,69,112,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(COIL_X - COIL_W / 2 - 4, COIL_TOP - 4, COIL_W + 8, GROUND_Y - COIL_TOP + 4);

    // Ground loop coil label
    ctx.fillStyle = C.textLight;
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Ground loop', COIL_X + COIL_W / 2 + 8, COIL_TOP);
    ctx.fillText('heat exch.', COIL_X + COIL_W / 2 + 8, COIL_TOP + 14);

    // Outdoor air intake arrow (left → coil top)
    var intakeY = COIL_TOP + 20;
    ctx.strokeStyle = tempToColor(temps.tOut);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(THERM_X + 16, intakeY);
    ctx.lineTo(COIL_X - COIL_W / 2 - 4, intakeY);
    ctx.stroke();
    drawArrowR(ctx, COIL_X - COIL_W / 2 - 4, intakeY, tempToColor(temps.tOut));

    // Pre-conditioned air: coil bottom → ERV left port
    ctx.strokeStyle = tempToColor(temps.tGl);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(COIL_X, GROUND_Y - 4);
    ctx.lineTo(COIL_X, GROUND_Y + 20);
    ctx.lineTo(ERV_L, FRESH_PORT_Y);
    ctx.stroke();
    drawArrowR(ctx, ERV_L, FRESH_PORT_Y, tempToColor(temps.tGl));
  }

  function drawERV(ctx, temps) {
    var tExhOut = temps.tExhOut;

    // Box
    ctx.fillStyle = C.ervBox;
    ctx.strokeStyle = C.ervBorder;
    ctx.lineWidth = 2;
    ctx.fillRect(ERV_L, ERV_T, ERV_R - ERV_L, ERV_B - ERV_T);
    ctx.strokeRect(ERV_L, ERV_T, ERV_R - ERV_L, ERV_B - ERV_T);

    // ERV label
    ctx.fillStyle = C.wall;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ERV', (ERV_L + ERV_R) / 2, ERV_T + 6);

    // Core region
    var coreL = ERV_L + 16;
    var coreR = ERV_R - 16;
    var coreT = ERV_T + 28;
    var coreB = ERV_B - 16;

    ctx.save();
    ctx.beginPath();
    ctx.rect(coreL, coreT, coreR - coreL, coreB - coreT);
    ctx.clip();

    // Fresh air band (lower): tGl → tSupply, left to right
    var freshGrad = ctx.createLinearGradient(coreL, 0, coreR, 0);
    freshGrad.addColorStop(0, tempToColor(temps.tGl, 0.67));
    freshGrad.addColorStop(1, tempToColor(temps.tSupply, 0.67));
    ctx.fillStyle = freshGrad;
    ctx.fillRect(coreL, ERV_MID_Y, coreR - coreL, coreB - ERV_MID_Y);

    // Exhaust band (upper): tIndoor (right) → tExhOut (left), right to left
    var exhGrad = ctx.createLinearGradient(coreL, 0, coreR, 0);
    exhGrad.addColorStop(0, tempToColor(tExhOut, 0.67));
    exhGrad.addColorStop(1, tempToColor(T_INDOOR, 0.67));
    ctx.fillStyle = exhGrad;
    ctx.fillRect(coreL, coreT, coreR - coreL, ERV_MID_Y - coreT);

    // Heat exchanger fin lines
    ctx.strokeStyle = 'rgba(33,69,112,0.35)';
    ctx.lineWidth = 1;
    for (var fy = coreT + 8; fy < coreB; fy += 10) {
      ctx.beginPath();
      ctx.moveTo(coreL, fy);
      ctx.lineTo(coreR, fy);
      ctx.stroke();
    }

    // No-mix divider
    ctx.strokeStyle = 'rgba(33,69,112,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(coreL, ERV_MID_Y);
    ctx.lineTo(coreR, ERV_MID_Y);
    ctx.stroke();

    // Fresh flow arrow →
    var freshMidY = lerp(ERV_MID_Y, coreB, 0.5);
    ctx.strokeStyle = tempToColor(lerp(temps.tGl, temps.tSupply, 0.5));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(coreL + 6, freshMidY);
    ctx.lineTo(coreR - 6, freshMidY);
    ctx.stroke();
    drawArrowR(ctx, coreR - 6, freshMidY, tempToColor(temps.tSupply));

    // Exhaust flow arrow ←
    var exhMidY = lerp(coreT, ERV_MID_Y, 0.5);
    ctx.strokeStyle = tempToColor(lerp(T_INDOOR, tExhOut, 0.5));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(coreR - 6, exhMidY);
    ctx.lineTo(coreL + 6, exhMidY);
    ctx.stroke();
    drawArrowL(ctx, coreL + 6, exhMidY, tempToColor(tExhOut));

    ctx.restore();

    // Port stubs
    ctx.strokeStyle = tempToColor(temps.tGl);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ERV_L - 14, FRESH_PORT_Y);
    ctx.lineTo(ERV_L, FRESH_PORT_Y);
    ctx.stroke();

    ctx.strokeStyle = tempToColor(temps.tSupply);
    ctx.beginPath();
    ctx.moveTo(ERV_R, FRESH_PORT_Y);
    ctx.lineTo(ERV_R + 14, FRESH_PORT_Y);
    ctx.stroke();

    ctx.strokeStyle = tempToColor(T_INDOOR);
    ctx.beginPath();
    ctx.moveTo(ERV_R, EXHST_PORT_Y);
    ctx.lineTo(ERV_R + 14, EXHST_PORT_Y);
    ctx.stroke();

    ctx.strokeStyle = tempToColor(tExhOut);
    ctx.beginPath();
    ctx.moveTo(ERV_L - 14, EXHST_PORT_Y);
    ctx.lineTo(ERV_L, EXHST_PORT_Y);
    ctx.stroke();

    // Exhaust vent return (dashed line from upper-left port → up → outside exhaust)
    ctx.strokeStyle = tempToColor(tExhOut);
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ERV_L - 14, EXHST_PORT_Y);
    ctx.lineTo(ERV_L - 14, CEIL_Y);
    ctx.lineTo(COIL_X + COIL_W / 2, CEIL_Y);
    ctx.lineTo(COIL_X + COIL_W / 2, COIL_TOP);
    ctx.stroke();
    ctx.setLineDash([]);
    drawArrowD(ctx, COIL_X + COIL_W / 2, COIL_TOP + 10, tempToColor(tExhOut));

    // "no mix" label
    ctx.fillStyle = 'rgba(33,69,112,0.6)';
    ctx.font = '10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('no mix', (coreL + coreR) / 2, ERV_MID_Y);
  }

  function drawHouseStreams(ctx, temps) {
    // Fresh supply: ERV right → room interior
    ctx.strokeStyle = tempToColor(temps.tSupply);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ERV_R + 14, FRESH_PORT_Y);
    ctx.lineTo(ROOM_BACK_X - 20, FRESH_PORT_Y);
    ctx.stroke();
    drawArrowR(ctx, ROOM_BACK_X - 20, FRESH_PORT_Y, tempToColor(temps.tSupply));

    ctx.fillStyle = C.text;
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('fresh supply', ERV_R + 18, FRESH_PORT_Y - 3);

    // Stale exhaust: room interior → ERV right
    ctx.strokeStyle = tempToColor(T_INDOOR);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ROOM_BACK_X - 20, EXHST_PORT_Y);
    ctx.lineTo(ERV_R + 14, EXHST_PORT_Y);
    ctx.stroke();
    drawArrowL(ctx, ERV_R + 14, EXHST_PORT_Y, tempToColor(T_INDOOR));

    ctx.fillStyle = C.text;
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('stale exhaust', ERV_R + 18, EXHST_PORT_Y - 3);
  }

  function drawThermometer(ctx, temps) {
    var hy = thermHandleY();
    var col = tempToColor(temps.tOut);

    // Tube track
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    roundRect(ctx, THERM_X - 5, THERM_Y_TOP, 10, THERM_Y_BOT - THERM_Y_TOP, 5);
    ctx.fill();
    ctx.stroke();

    // Mercury fill
    ctx.fillStyle = col;
    roundRect(ctx, THERM_X - 3, hy, 6, THERM_Y_BOT - hy, 3);
    ctx.fill();

    // Handle knob
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(THERM_X, hy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Temperature readout
    ctx.fillStyle = C.textLight;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmtTemp(temps.tOut), THERM_X + 16, hy);

    // Endpoint labels
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '11px Georgia, serif';
    ctx.textBaseline = 'top';
    ctx.fillText('95°F', THERM_X + 16, THERM_Y_TOP);
    ctx.textBaseline = 'bottom';
    ctx.fillText('-20°F', THERM_X + 16, THERM_Y_BOT);

    // Drag hint at bottom of canvas
    ctx.fillStyle = C.text;
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Drag the thermometer ↑↓', W / 4, H - 10);
  }

  function drawStageLabels(ctx, temps) {
    function pill(x, y, label, temp, align) {
      var col = tempToColor(temp);
      ctx.save();
      ctx.font = '12px Georgia, serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = align || 'center';
      var tw = ctx.measureText(label).width;
      var pad = 5;
      var bx = align === 'right' ? x - tw - pad * 2 : x;
      ctx.fillStyle = 'rgba(33,69,112,0.75)';
      roundRect(ctx, bx - pad, y - 10, tw + pad * 2, 20, 4);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.fillText(label, align === 'right' ? x - pad : bx + pad, y);
      ctx.restore();
    }

    // After ground loop (beside coil)
    pill(COIL_X + COIL_W + 10, lerp(COIL_TOP, GROUND_Y, 0.5), fmtTemp(temps.tGl), temps.tGl, 'left');

    // ERV supply (right of ERV box)
    pill(ERV_R + 6, FRESH_PORT_Y - 18, fmtTemp(temps.tSupply), temps.tSupply, 'left');

    // Indoor label
    ctx.fillStyle = C.text;
    ctx.font = '13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Indoor: ' + fmtTemp(T_INDOOR), (HOUSE_L + ROOM_BACK_X) / 2, (CEIL_Y + GROUND_Y) / 2);

    // Contextual callout
    var msg = null;
    if (temps.tOut < 20) {
      msg = 'Ground loop pre-warms: ' + fmtTemp(temps.tOut) + ' → ' + fmtTemp(temps.tGl) + ' before the ERV';
    } else if (temps.tOut > 80) {
      msg = 'Ground loop pre-cools: ' + fmtTemp(temps.tOut) + ' → ' + fmtTemp(temps.tGl) + ' before the ERV';
    }
    if (msg) {
      ctx.fillStyle = 'rgba(33,69,112,0.88)';
      ctx.font = '12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(msg, W / 2, H - 10);
    }
  }

  // ---- Render --------------------------------------------------------------
  function render(ctx) {
    ctx.clearRect(0, 0, W, H);
    var temps = computeTemps();
    drawSky(ctx);
    drawEarth(ctx);
    drawRoom(ctx);
    drawGroundLoop(ctx, temps);
    drawERV(ctx, temps);
    drawHouseStreams(ctx, temps);
    drawThermometer(ctx, temps);
    drawStageLabels(ctx, temps);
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
    if (Math.abs(p.x - THERM_X) <= 24 && Math.abs(p.y - thermHandleY()) <= 22) return 'therm';
    return null;
  }

  function applyDrag(p) {
    if (dragging === 'therm') {
      var raw = (THERM_Y_BOT - p.y) / (THERM_Y_BOT - THERM_Y_TOP);
      tOut = clamp(lerp(T_MIN, T_MAX, raw), T_MIN, T_MAX);
    }
  }

  // ---- Init ----------------------------------------------------------------
  function init() {
    var h3s = document.querySelectorAll('.features-section h3');
    var anchor = null;
    for (var i = 0; i < h3s.length; i++) {
      if (/Energy Recovery Ventilator/i.test(h3s[i].textContent)) { anchor = h3s[i]; break; }
    }
    if (!anchor) return;

    var figure = document.createElement('figure');
    figure.className = 'interactive-figure';

    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label',
      'Interactive diagram of an Energy Recovery Ventilator system. ' +
      'Drag the thermometer to change outdoor temperature and see how the ground loop ' +
      'and ERV pre-condition and recover energy from the incoming fresh air.');

    var caption = document.createElement('figcaption');
    caption.textContent =
      'Drag the thermometer to set outdoor temperature. The ground-coupled loop ' +
      'pre-tempers the incoming air toward earth temperature (~50°F), then the ERV ' +
      'core recovers additional heat (or coolth) from the outgoing stale air.';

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
