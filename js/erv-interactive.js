(function () {
  'use strict';

  // ---- Canvas dimensions ---------------------------------------------------
  var W = 900, H = 480;

  // ---- Zone coordinates ----------------------------------------------------
  var GROUND_Y = 300;       // grade level / interior floor
  var CEIL_Y = 75;          // interior ceiling

  // Exterior sky zone (left side)
  var EXTERIOR_R = 214;     // outer face of the house wall
  var EXT_WALL_R = 234;     // inner face of the house wall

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
  var EXH_VENT_X = 148;

  // House interior
  var WALL_L = 512;         // partition between the mechanical and living space
  var WALL_R = 518;
  var ROOM_BACK_X = 900;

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
    sky: '#c8dce8',
    earth: '#6d5040',
    grass: '#7b964c',
    wall: '#28588a',
    wallRib: '#1f4871',
    roof: '#1b3c60',
    room: '#eef1f3',
    floor: '#c57c38',
    text: '#2b3036',
    ervBox: '#ffffff',
    ervBorder: '#2b3036',
    coolant: '#1f7f8c',
    coolantLight: '#8fd0d6'
  };

  // ---- State ---------------------------------------------------------------
  var tOut = 10;            // dragged outdoor temperature (°F); start at cold winter
  var readout = null;          // text line under the canvas
  var compact = false;         // small screens get fewer, larger labels
  var dragging = null;

  // ---- Helpers -------------------------------------------------------------
  function font(size, weight) {
    return (weight || 500) + ' ' + size + 'px "Familjen Grotesk", "Helvetica Neue", Arial, sans-serif';
  }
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
      rgb = lerpRGB([31, 95, 168], [98, 118, 122], f);
    } else {
      var f2 = clamp((t - T_GROUND) / (T_MAX - T_GROUND), 0, 1);
      rgb = lerpRGB([98, 118, 122], [196, 88, 16], f2);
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
    ctx.fillStyle = C.sky;
    ctx.fillRect(0, 0, W, GROUND_Y);
  }

  function drawEarth(ctx) {
    ctx.fillStyle = C.earth;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = C.grass;
    ctx.fillRect(0, GROUND_Y, EXTERIOR_R, 8);
  }

  function drawRoom(ctx) {
    ctx.fillStyle = C.room;
    ctx.fillRect(EXT_WALL_R, CEIL_Y, W - EXT_WALL_R, GROUND_Y - CEIL_Y);

    // Ribbed exterior wall
    for (var x = EXTERIOR_R; x < EXT_WALL_R; x += 10) {
      ctx.fillStyle = C.wall;
      ctx.fillRect(x, CEIL_Y, 7, GROUND_Y + 8 - CEIL_Y);
      ctx.fillStyle = C.wallRib;
      ctx.fillRect(x + 7, CEIL_Y, 3, GROUND_Y + 8 - CEIL_Y);
    }

    // Roof edge, partition, and floor
    ctx.fillStyle = C.roof;
    ctx.fillRect(EXTERIOR_R - 8, CEIL_Y - 14, W - EXTERIOR_R + 8, 14);
    ctx.fillStyle = '#c3ccd2';
    ctx.fillRect(WALL_L, CEIL_Y, WALL_R - WALL_L, GROUND_Y - CEIL_Y);
    ctx.fillStyle = C.floor;
    ctx.fillRect(EXT_WALL_R, GROUND_Y, W - EXT_WALL_R, 8);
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
    ctx.fillStyle = '#fff';
    ctx.font = font(compact ? 28 : 16);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Closed coolant loop', CL_RET_X + 26, 384);
    ctx.fillText('Earth stays near ' + T_GROUND + '°F', CL_RET_X + 26, compact ? 418 : 406);

    // --- Fresh outdoor air: intake -> through the coil -> ERV ----------------
    // Intake (tOut) from the exterior into the coil
    polyline(ctx, [[THERM_X + 40, AIR_Y], [COIL_L, AIR_Y]], tempToColor(temps.tOut), 9);
    arrowHead(ctx, COIL_L, AIR_Y, 'R', tempToColor(temps.tOut), 11);
    ctx.fillStyle = C.text;
    ctx.font = font(15);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Fresh air in', THERM_X + 52, AIR_Y - 10);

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
    arrowHead(ctx, COIL_R - 6, AIR_Y, 'R', tempToColor(temps.tGl), 11);

    // Coil label
    ctx.fillStyle = C.coolant;
    ctx.font = font(14, 600);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Pre-temper coil', EXT_WALL_R + 6, COIL_T - 6);

    // Conditioned air (tGl) from the coil into the ERV fresh port
    polyline(ctx, [[COIL_R, AIR_Y], [ERV_L, FRESH_PORT_Y]], tempToColor(temps.tGl), 9);
    arrowHead(ctx, ERV_L, FRESH_PORT_Y, 'R', tempToColor(temps.tGl), 11);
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
    ctx.font = font(compact ? 26 : 16, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('ERV core', (ERV_L + ERV_R) / 2, ERV_T + (compact ? 0 : 6));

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
    ctx.strokeStyle = 'rgba(43,48,54,0.14)';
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
      ctx.strokeStyle = 'rgba(43,48,54,0.38)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, ERV_MID_Y - 12);
      ctx.lineTo(hx, ERV_MID_Y + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      arrowHead(ctx, hx, heatDown ? ERV_MID_Y + 12 : ERV_MID_Y - 12,
        heatDown ? 'D' : 'U', 'rgba(43,48,54,0.5)', 4);
    }

    ctx.restore();

    // Divider (streams never mix)
    ctx.strokeStyle = 'rgba(43,48,54,0.85)';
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
    ctx.font = font(13);
    ctx.fillStyle = 'rgba(43,48,54,0.85)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Stale out', coreL + 14, exhY - 6);
    ctx.textBaseline = 'top';
    if (!compact) ctx.fillText('Fresh in', coreL + 8, frY + 6);
  }

  // Right side (house) + exhaust to exterior
  function drawHouseStreams(ctx, temps) {
    // Small screens need more room for the larger thermometer label.
    var ventX = compact ? 190 : EXH_VENT_X;
    // Fresh supply: ERV right -> room
    polyline(ctx, [
      [ERV_R, FRESH_PORT_Y],
      [ROOM_BACK_X - 24, FRESH_PORT_Y]
    ], tempToColor(temps.tSupply), 9);
    arrowHead(ctx, ROOM_BACK_X - 24, FRESH_PORT_Y, 'R', tempToColor(temps.tSupply), 11);
    ctx.fillStyle = C.text;
    ctx.font = font(15);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Fresh air to rooms', WALL_R + 14, FRESH_PORT_Y - 12);

    // Stale return: room -> ERV right
    polyline(ctx, [
      [ROOM_BACK_X - 24, EXHST_PORT_Y],
      [ERV_R, EXHST_PORT_Y]
    ], tempToColor(T_INDOOR), 9);
    arrowHead(ctx, ERV_R, EXHST_PORT_Y, 'L', tempToColor(T_INDOOR), 11);
    ctx.fillStyle = C.text;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Stale air from rooms', ROOM_BACK_X - 24, EXHST_PORT_Y - 12);

    // Exhaust out: ERV left port -> up and out to exterior sky
    polyline(ctx, [
      [ERV_L, EXHST_PORT_Y],
      [ventX, EXHST_PORT_Y],
      [ventX, EXHST_PORT_Y - 82]
    ], tempToColor(temps.tExhOut), 9);
    arrowHead(ctx, ventX, EXHST_PORT_Y - 82, 'U', tempToColor(temps.tExhOut), 11);
    ctx.fillStyle = C.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    if (!compact) ctx.fillText('Stale air out', ventX, EXHST_PORT_Y - 92);
  }

  function drawThermometer(ctx, temps) {
    var hy = thermHandleY();
    var col = tempToColor(temps.tOut);

    // Tube track
    ctx.fillStyle = '#fff';
    roundRect(ctx, THERM_X - 7, THERM_Y_TOP - 7, 14, THERM_Y_BOT - THERM_Y_TOP + 14, 7);
    ctx.fill();

    // Fill
    ctx.fillStyle = col;
    roundRect(ctx, THERM_X - 4, hy, 8, THERM_Y_BOT - hy + 4, 4);
    ctx.fill();

    // Handle. Yellow marks the things you can drag.
    ctx.fillStyle = '#F9AC25';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(THERM_X, hy, compact ? 19 : 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Temperature readout
    ctx.fillStyle = C.text;
    ctx.font = font(compact ? 32 : 22, 600);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // Stay clear of the intake duct and its label at the cold end.
    ctx.fillText(fmtTemp(temps.tOut), THERM_X + 24, Math.min(hy, compact ? 240 : 226));

    ctx.font = font(compact ? 28 : 15);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Outdoors', THERM_X - 30, THERM_Y_TOP - 26);
  }

  function drawLabels(ctx, temps) {
    function pill(cx, y, temp) {
      var label = fmtTemp(temp);
      var h = compact ? 38 : 26;
      ctx.font = font(compact ? 28 : 16, 600);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      var w = ctx.measureText(label).width + 14;
      ctx.fillStyle = tempToColor(temp);
      roundRect(ctx, cx - w / 2, y - h / 2, w, h, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, cx, y + 1);
    }

    // Tempered air leaving the coil, then supply air entering the rooms.
    pill(compact ? 290 : 287, compact ? 200 : 191, temps.tGl);
    pill(compact ? 585 : 700, compact ? AIR_Y - 32 : AIR_Y - 22, temps.tSupply);

    ctx.fillStyle = C.text;
    ctx.font = font(compact ? 32 : 22, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Indoors ' + fmtTemp(T_INDOOR), (WALL_R + ROOM_BACK_X) / 2, 112);
  }

  function updateReadout(temps) {
    var text;
    var steps = 'from ' + fmtTemp(temps.tOut) + ' to ' + fmtTemp(temps.tGl);
    if (temps.tOut < 45) {
      text = 'Cold day: the coolant loop warms incoming air ' + steps +
        ', then heat recovered from the outgoing air brings it to ' + fmtTemp(temps.tSupply) + '.';
    } else if (temps.tOut > 75) {
      text = 'Hot day: the coolant loop cools incoming air ' + steps +
        ', then the ERV brings it to ' + fmtTemp(temps.tSupply) + ', close to the indoor temperature.';
    } else {
      text = 'Mild day: little tempering is needed. Fresh air reaches the rooms at ' +
        fmtTemp(temps.tSupply) + '.';
    }
    if (readout.textContent !== text) readout.textContent = text;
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
    updateReadout(temps);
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

    readout = document.createElement('p');
    readout.className = 'figure-readout';

    figure.appendChild(canvas);
    figure.appendChild(readout);
    figure.appendChild(caption);
    anchor.parentNode.appendChild(figure);

    var ctx = canvas.getContext('2d');

    function resize() {
      var cssW = canvas.clientWidth || W;
      var dpr = window.devicePixelRatio || 1;
      compact = cssW < 600;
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
    // Canvas text does not repaint itself when the web font arrives.
    if (document.fonts) {
      document.fonts.load('600 16px "Familjen Grotesk"').then(function () { render(ctx); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
