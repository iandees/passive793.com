(function () {
  'use strict';

  // ---- Canvas dimensions ---------------------------------------------------
  var W = 900, H = 500;

  // ---- Zone coordinates ----------------------------------------------------
  var GROUND_Y = 300;       // grade level / interior floor
  var CEIL_Y = 75;          // interior ceiling

  // Exterior sky zone (left side)
  var EXTERIOR_R = 255;     // right edge of exterior sky

  // ERV box (sits on grade, between exterior and house)
  var ERV_L = 345;
  var ERV_R = 495;
  var ERV_T = 138;
  var ERV_B = 300;
  var ERV_MID_Y = 219;      // divides exhaust (above) from fresh (below) inside core

  // ERV port y-positions (on left/right edges of ERV box)
  var FRESH_PORT_Y = 268;   // fresh air: in from ground loop (left), out to house (right)
  var EXHST_PORT_Y = 170;   // exhaust: stale in from house (right), out to exterior (left)

  // Air-to-coolant pre-temper coil (above grade, in front of the ERV intake).
  // Fresh outdoor air passes horizontally THROUGH this coil and is tempered.
  var COIL_L = 246, COIL_R = 306;
  var COIL_T = 226, COIL_B = 300;   // sits on grade

  // Closed coolant ground loop (buried; an isolated fluid circuit, not airflow).
  // Circulates between the coil and the earth, staying near earth temperature.
  var CL_SUP_X = 262;               // supply leg (coil -> earth)
  var CL_RET_X = 290;               // return leg (earth -> coil)
  var CL_DEPTH_Y = 436;             // depth of the buried run

  // Fresh-air path runs horizontally at the fresh-port height
  var AIR_Y = FRESH_PORT_Y;

  // Exhaust vent x (up-and-out through the exterior)
  var EXH_VENT_X = 172;

  // House interior
  var WALL_L = 500;         // left edge of house wall
  var WALL_R = 516;         // right edge of house wall (room starts here)
  var ROOM_BACK_X = 882;

  // Thermometer (in exterior sky zone)
  var THERM_X = 50;
  var THERM_Y_TOP = 100;    // y when tOut = T_MAX (95°F, top = warmer)
  var THERM_Y_BOT = 282;    // y when tOut = T_MIN (-20°F)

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
    textLight: '#e8f1fb',
    pipe: '#c9b79c',
    ervBox: '#eef2f6',
    ervBorder: '#214570',
    coolant: '#2f8f9c',
    coolantLight: '#8fd0d6'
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
      rgb = lerpRGB([70, 140, 220], [150, 190, 150], f);
    } else {
      var f2 = clamp((t - T_GROUND) / (T_MAX - T_GROUND), 0, 1);
      rgb = lerpRGB([150, 190, 150], [230, 140, 30], f2);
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
  // dir: 'R','L','U','D' — draws a solid triangular arrowhead at (x,y)
  function arrowHead(ctx, x, y, dir, col, size) {
    var s = size || 6;
    ctx.fillStyle = col;
    ctx.beginPath();
    if (dir === 'R') { ctx.moveTo(x, y); ctx.lineTo(x - 1.6 * s, y - s); ctx.lineTo(x - 1.6 * s, y + s); }
    else if (dir === 'L') { ctx.moveTo(x, y); ctx.lineTo(x + 1.6 * s, y - s); ctx.lineTo(x + 1.6 * s, y + s); }
    else if (dir === 'U') { ctx.moveTo(x, y); ctx.lineTo(x - s, y + 1.6 * s); ctx.lineTo(x + s, y + 1.6 * s); }
    else { ctx.moveTo(x, y); ctx.lineTo(x - s, y - 1.6 * s); ctx.lineTo(x + s, y - 1.6 * s); }
    ctx.closePath();
    ctx.fill();
  }

  // Stroke a polyline of [x,y] points
  function polyline(ctx, pts, col, width) {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  // ---- Scene drawing -------------------------------------------------------
  function drawSky(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, C.skyTop);
    g.addColorStop(1, C.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, EXTERIOR_R, GROUND_Y);
    // neutral mechanical-space background behind the ERV
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(EXTERIOR_R, 0, WALL_L - EXTERIOR_R, GROUND_Y);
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
    ctx.fillRect(WALL_L, CEIL_Y, WALL_R - WALL_L, GROUND_Y - CEIL_Y);

    // Room interior
    ctx.fillStyle = C.room;
    ctx.fillRect(WALL_R, CEIL_Y, ROOM_BACK_X - WALL_R, GROUND_Y - CEIL_Y);

    // Floor shadow strip
    ctx.fillStyle = C.roomShadow;
    ctx.fillRect(WALL_R, GROUND_Y - 10, ROOM_BACK_X - WALL_R, 10);

    // Back + ceiling lines
    ctx.strokeStyle = C.roomShadow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ROOM_BACK_X, CEIL_Y);
    ctx.lineTo(ROOM_BACK_X, GROUND_Y);
    ctx.moveTo(WALL_R, CEIL_Y);
    ctx.lineTo(ROOM_BACK_X, CEIL_Y);
    ctx.stroke();
  }

  // Fresh air stays above ground and is pre-tempered at a coil by a SEPARATE,
  // closed coolant loop that circulates through the earth (~50°F) and back.
  function drawGroundLoop(ctx, temps) {
    var coolMid = (CL_SUP_X + CL_RET_X) / 2;

    // --- Closed coolant loop, buried in the earth (isolated fluid circuit) ----
    // Soil sleeve so the buried run reads as "in the earth"
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(201,183,156,0.5)';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(CL_SUP_X, COIL_B);
    ctx.lineTo(CL_SUP_X, CL_DEPTH_Y);
    ctx.lineTo(CL_RET_X, CL_DEPTH_Y);
    ctx.lineTo(CL_RET_X, COIL_B);
    ctx.stroke();

    // Coolant fluid pipe (fixed teal — it stays near earth temperature)
    var coolantPath = function () {
      ctx.beginPath();
      ctx.moveTo(CL_SUP_X, COIL_B - 8);
      ctx.lineTo(CL_SUP_X, CL_DEPTH_Y);
      ctx.lineTo(CL_RET_X, CL_DEPTH_Y);
      ctx.lineTo(CL_RET_X, COIL_B - 8);
      ctx.stroke();
    };
    ctx.strokeStyle = C.coolant;
    ctx.lineWidth = 7;
    coolantPath();
    ctx.strokeStyle = C.coolantLight;
    ctx.lineWidth = 2.5;
    coolantPath();

    // Circulation direction: down the supply leg, up the return leg
    arrowHead(ctx, CL_SUP_X, (COIL_B + CL_DEPTH_Y) / 2 + 8, 'D', C.coolant, 5);
    arrowHead(ctx, CL_RET_X, (COIL_B + CL_DEPTH_Y) / 2 - 8, 'U', C.coolant, 5);
    arrowHead(ctx, coolMid + 6, CL_DEPTH_Y, 'R', C.coolant, 5);

    // Circulator pump on the return leg
    ctx.fillStyle = C.coolant;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(CL_RET_X, COIL_B + 24, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(CL_RET_X - 4, COIL_B + 24);
    ctx.lineTo(CL_RET_X + 4, COIL_B + 24);
    ctx.moveTo(CL_RET_X, COIL_B + 20);
    ctx.lineTo(CL_RET_X, COIL_B + 28);
    ctx.stroke();

    // Buried-loop label
    ctx.fillStyle = '#d8c4a8';
    ctx.font = 'italic 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('closed coolant loop — earth ~' + T_GROUND + '°F', coolMid, CL_DEPTH_Y + 12);

    // --- Fresh outdoor air: intake -> through the coil -> ERV ----------------
    // Intake (tOut) from the exterior into the coil
    polyline(ctx, [[THERM_X + 40, AIR_Y], [COIL_L, AIR_Y]], tempToColor(temps.tOut), 4);
    arrowHead(ctx, COIL_L, AIR_Y, 'R', tempToColor(temps.tOut), 6);
    ctx.fillStyle = C.text;
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('outdoor intake', THERM_X + 44, AIR_Y - 8);

    // Coil box
    ctx.fillStyle = '#f4f7f9';
    ctx.strokeStyle = C.coolant;
    ctx.lineWidth = 2;
    roundRect(ctx, COIL_L, COIL_T, COIL_R - COIL_L, COIL_B - COIL_T, 6);
    ctx.fill();
    ctx.stroke();

    // Air being conditioned inside the coil: gradient tOut -> tGl
    ctx.save();
    roundRect(ctx, COIL_L + 2, COIL_T + 2, COIL_R - COIL_L - 4, COIL_B - COIL_T - 4, 5);
    ctx.clip();
    var airGrad = ctx.createLinearGradient(COIL_L, 0, COIL_R, 0);
    airGrad.addColorStop(0, tempToColor(temps.tOut, 0.5));
    airGrad.addColorStop(1, tempToColor(temps.tGl, 0.5));
    ctx.fillStyle = airGrad;
    ctx.fillRect(COIL_L, COIL_T, COIL_R - COIL_L, COIL_B - COIL_T);

    // Coolant tubes the air flows past (teal verticals fed by the two legs)
    ctx.strokeStyle = C.coolant;
    ctx.lineWidth = 3;
    for (var tx = COIL_L + 9; tx < COIL_R - 4; tx += 11) {
      ctx.beginPath();
      ctx.moveTo(tx, COIL_T + 5);
      ctx.lineTo(tx, COIL_B);
      ctx.stroke();
    }
    // Header connecting the tubes at the top of the coil
    ctx.beginPath();
    ctx.moveTo(COIL_L + 9, COIL_T + 5);
    ctx.lineTo(COIL_R - 8, COIL_T + 5);
    ctx.stroke();
    ctx.restore();

    // Air arrow straight through the coil
    polyline(ctx, [[COIL_L + 6, AIR_Y], [COIL_R - 6, AIR_Y]],
      tempToColor(lerp(temps.tOut, temps.tGl, 0.5)), 3);
    arrowHead(ctx, COIL_R - 6, AIR_Y, 'R', tempToColor(temps.tGl), 6);

    // Coil label
    ctx.fillStyle = C.coolant;
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('pre-temper coil', (COIL_L + COIL_R) / 2, COIL_T - 4);

    // Conditioned air (tGl) from the coil into the ERV fresh port
    polyline(ctx, [[COIL_R, AIR_Y], [ERV_L, FRESH_PORT_Y]], tempToColor(temps.tGl), 4);
    arrowHead(ctx, ERV_L, FRESH_PORT_Y, 'R', tempToColor(temps.tGl), 6);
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
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ERV core', (ERV_L + ERV_R) / 2, ERV_T + 6);

    // Core region
    var coreL = ERV_L + 14;
    var coreR = ERV_R - 14;
    var coreT = ERV_T + 26;
    var coreB = ERV_B - 14;

    ctx.save();
    ctx.beginPath();
    ctx.rect(coreL, coreT, coreR - coreL, coreB - coreT);
    ctx.clip();

    // Exhaust band (upper): tIndoor (right) -> tExhOut (left)
    var exhGrad = ctx.createLinearGradient(coreL, 0, coreR, 0);
    exhGrad.addColorStop(0, tempToColor(tExhOut, 0.62));
    exhGrad.addColorStop(1, tempToColor(T_INDOOR, 0.62));
    ctx.fillStyle = exhGrad;
    ctx.fillRect(coreL, coreT, coreR - coreL, ERV_MID_Y - coreT);

    // Fresh band (lower): tGl (left) -> tSupply (right)
    var freshGrad = ctx.createLinearGradient(coreL, 0, coreR, 0);
    freshGrad.addColorStop(0, tempToColor(temps.tGl, 0.62));
    freshGrad.addColorStop(1, tempToColor(temps.tSupply, 0.62));
    ctx.fillStyle = freshGrad;
    ctx.fillRect(coreL, ERV_MID_Y, coreR - coreL, coreB - ERV_MID_Y);

    // Counterflow plate hatch (diagonal) to read as a heat-exchanger core
    ctx.strokeStyle = 'rgba(33,69,112,0.14)';
    ctx.lineWidth = 1;
    for (var dx = -(coreB - coreT); dx < coreR - coreL; dx += 12) {
      ctx.beginPath();
      ctx.moveTo(coreL + dx, coreT);
      ctx.lineTo(coreL + dx + (coreB - coreT), coreB);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(coreL + dx + (coreB - coreT), coreT);
      ctx.lineTo(coreL + dx, coreB);
      ctx.stroke();
    }

    // Heat-transfer arrows across the divider (warm stream -> cool stream)
    var heatDown = T_INDOOR > temps.tGl; // winter: exhaust warmer -> heat sinks into fresh
    var hx0 = coreL + 22;
    for (var hx = hx0; hx < coreR - 14; hx += 34) {
      ctx.strokeStyle = 'rgba(33,69,112,0.38)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, ERV_MID_Y - 12);
      ctx.lineTo(hx, ERV_MID_Y + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      arrowHead(ctx, hx, heatDown ? ERV_MID_Y + 12 : ERV_MID_Y - 12,
        heatDown ? 'D' : 'U', 'rgba(33,69,112,0.5)', 4);
    }

    ctx.restore();

    // Divider (streams never mix)
    ctx.strokeStyle = 'rgba(33,69,112,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(coreL, ERV_MID_Y);
    ctx.lineTo(coreR, ERV_MID_Y);
    ctx.stroke();

    // Exhaust flow arrow (upper, right -> left)
    var exhY = lerp(coreT, ERV_MID_Y, 0.5);
    polyline(ctx, [[coreR - 6, exhY], [coreL + 12, exhY]],
      tempToColor(lerp(T_INDOOR, tExhOut, 0.4)), 3);
    arrowHead(ctx, coreL + 12, exhY, 'L', tempToColor(tExhOut), 7);

    // Fresh flow arrow (lower, left -> right)
    var frY = lerp(ERV_MID_Y, coreB, 0.5);
    polyline(ctx, [[coreL + 6, frY], [coreR - 12, frY]],
      tempToColor(lerp(temps.tGl, temps.tSupply, 0.4)), 3);
    arrowHead(ctx, coreR - 12, frY, 'R', tempToColor(temps.tSupply), 7);

    // Stream labels
    ctx.font = '10px Georgia, serif';
    ctx.fillStyle = 'rgba(33,69,112,0.85)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('stale out', coreL + 14, exhY - 6);
    ctx.textBaseline = 'top';
    ctx.fillText('fresh in', coreL + 8, frY + 6);
  }

  // Right side (house) + exhaust to exterior
  function drawHouseStreams(ctx, temps) {
    // Fresh supply: ERV right -> room
    polyline(ctx, [
      [ERV_R, FRESH_PORT_Y],
      [ROOM_BACK_X - 24, FRESH_PORT_Y]
    ], tempToColor(temps.tSupply), 4);
    arrowHead(ctx, ROOM_BACK_X - 24, FRESH_PORT_Y, 'R', tempToColor(temps.tSupply), 6);
    ctx.fillStyle = C.text;
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('fresh supply', WALL_R + 10, FRESH_PORT_Y - 6);

    // Stale return: room -> ERV right
    polyline(ctx, [
      [ROOM_BACK_X - 24, EXHST_PORT_Y],
      [ERV_R, EXHST_PORT_Y]
    ], tempToColor(T_INDOOR), 4);
    arrowHead(ctx, ERV_R, EXHST_PORT_Y, 'L', tempToColor(T_INDOOR), 6);
    ctx.fillStyle = C.text;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('stale return', ROOM_BACK_X - 28, EXHST_PORT_Y - 6);

    // Exhaust out: ERV left port -> up and out to exterior sky
    polyline(ctx, [
      [ERV_L, EXHST_PORT_Y],
      [EXH_VENT_X, EXHST_PORT_Y],
      [EXH_VENT_X, EXHST_PORT_Y - 82]
    ], tempToColor(temps.tExhOut), 4);
    arrowHead(ctx, EXH_VENT_X, EXHST_PORT_Y - 82, 'U', tempToColor(temps.tExhOut), 6);
    ctx.fillStyle = C.textLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('stale exhaust out', EXH_VENT_X, EXHST_PORT_Y - 90);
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
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(THERM_X, hy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Temperature readout
    ctx.fillStyle = C.textLight;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmtTemp(temps.tOut), THERM_X + 16, hy);

    // Endpoint labels (hidden when the handle would collide with them)
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '11px Georgia, serif';
    if (hy - THERM_Y_TOP > 22) {
      ctx.textBaseline = 'top';
      ctx.fillText('95°F', THERM_X + 16, THERM_Y_TOP);
    }
    if (THERM_Y_BOT - hy > 22) {
      ctx.textBaseline = 'bottom';
      ctx.fillText('-20°F', THERM_X + 16, THERM_Y_BOT);
    }

    // Drag hint
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'italic 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('drag ↕', THERM_X, THERM_Y_BOT + 10);
  }

  function drawLabels(ctx, temps) {
    function pill(cx, y, label, temp) {
      var col = tempToColor(temp);
      ctx.save();
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      var tw = ctx.measureText(label).width;
      var pad = 6;
      ctx.fillStyle = 'rgba(20,40,66,0.9)';
      roundRect(ctx, cx - tw / 2 - pad, y - 10, tw + pad * 2, 20, 5);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.fillText(label, cx, y);
      ctx.restore();
    }

    // After the pre-temper coil (between coil and ERV intake)
    pill((COIL_R + ERV_L) / 2, AIR_Y - 20, fmtTemp(temps.tGl), temps.tGl);
    // ERV supply to house
    pill((ERV_R + WALL_R) / 2 + 30, FRESH_PORT_Y + 20, fmtTemp(temps.tSupply), temps.tSupply);

    // Indoor label
    ctx.fillStyle = C.text;
    ctx.font = '14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Indoor ' + fmtTemp(T_INDOOR), (WALL_R + ROOM_BACK_X) / 2, (CEIL_Y + GROUND_Y) / 2 - 20);

    // Contextual callout
    var msg;
    if (temps.tOut < 45) {
      msg = 'Cold day: coolant loop pre-warms air ' + fmtTemp(temps.tOut) + ' → ' + fmtTemp(temps.tGl) +
            ', then the ERV core recovers heat from the outgoing air → ' + fmtTemp(temps.tSupply);
    } else if (temps.tOut > 75) {
      msg = 'Hot day: coolant loop pre-cools air ' + fmtTemp(temps.tOut) + ' → ' + fmtTemp(temps.tGl) +
            ', then the ERV core recovers coolth from the outgoing air → ' + fmtTemp(temps.tSupply);
    } else {
      msg = 'Mild day: little pre-tempering needed — fresh air arrives near indoor temperature (' +
            fmtTemp(temps.tSupply) + ')';
    }
    ctx.fillStyle = 'rgba(33,69,112,0.92)';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(msg, W / 2, H - 8);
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
    drawLabels(ctx, temps);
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
    if (Math.abs(p.x - THERM_X) <= 28 && Math.abs(p.y - thermHandleY()) <= 24) return 'therm';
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
      'Drag the thermometer to change outdoor temperature and see how a closed coolant loop ' +
      'buried in the earth pre-tempers the incoming fresh air at a coil, then the ERV core ' +
      'recovers additional energy from the outgoing stale air.');

    var caption = document.createElement('figcaption');
    caption.textContent =
      'Drag the thermometer to set outdoor temperature. A closed coolant loop circulating ' +
      'through the earth pre-tempers the incoming fresh air at a coil (toward ~50°F), then the ' +
      'ERV core recovers additional heat (or coolth) from the counter-flowing stale air on its way out.';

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
