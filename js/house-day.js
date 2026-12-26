/*
 * Two simulated days for the 3D house model: what the weather, sun, and house
 * do hour by hour. Sun positions are calculated for Saint Paul. Temperatures
 * and solar output are estimates for a clear day, not recorded data.
 */
const LATITUDE = 44.96 * Math.PI / 180;
const ARRAY_KW = 10.465;  // panels on the house roof

const bell = (h, peak, width) => Math.exp(-(((h - peak) / width) ** 2));

export const DAYS = {
  cold: {
    start: 10, declination: -21.2, solarNoon: 12.36, range: [-20, 80], ticks: [0, 40],
    sky: '#c3d9ea', snow: true,
    // Coldest near 7 am, warmest near 3 pm
    outdoor: (h) => -8.5 - 6.5 * Math.cos((h - (h < 7 ? -9 : h < 15 ? 7 : 15)) / (h < 7 ? 16 : h < 15 ? 8 : 16) * Math.PI) * (h >= 7 && h < 15 ? 1 : -1),
    indoor: (h) => 69.6 + 1.9 * bell(h, 15.5, 3.4),
    heatPump: (h) => (h > 11 && h < 16.5 ? 'Mostly resting' : 'Heating gently'),
    story: [
      [0, 'Everyone is asleep. Eighteen inches of insulation hold the heat in, so the heat pump only has to run gently.'],
      [6, 'Morning showers. The drain warms the cold water on its way to the water heater. Outside, this is the coldest part of the day.'],
      [8, 'The sun is up and the shades are open. Low sunlight starts to come in through the south windows.'],
      [11, 'The low winter sun reaches deep into the rooms. That free heat does much of the work, even well below zero.'],
      [15.5, 'The sun is setting. The house has soaked up warmth all afternoon and gives it back slowly.'],
      [17.5, 'Dinner on the induction cooktop. The ERV boosts to clear the steam, and keeps the heat from the air it sends out.'],
      [21, 'The temperature outside is dropping again. Inside it has barely moved all day.']
    ]
  },
  hot: {
    start: 14, declination: 21.5, solarNoon: 13.31, range: [60, 100], ticks: [60, 90],
    sky: '#a8d1ec', snow: false,
    // Coolest near 5 am, hottest near 4 pm
    outdoor: (h) => 85.5 - 11.5 * Math.cos((h - (h < 5 ? -8 : h < 16 ? 5 : 16)) / (h < 5 ? 13 : h < 16 ? 11 : 13) * Math.PI) * (h >= 5 && h < 16 ? 1 : -1),
    indoor: (h) => 71.4 + 1.8 * bell(h, 17, 4.5),
    // When the rooms on each side start to warm up
    shadesFrom: { E: 7, S: 10.5, W: 14 },
    heatPump: (h) => (h > 11 && h < 21 ? 'Cooling' : 'Mostly resting'),
    story: [
      [0, 'A warm, sticky night. The buried loop cools the fresh air before it comes inside.'],
      [5.5, 'The sun rises in the northeast, and the panels are already making power.'],
      [7, 'Sun is warming the east rooms, so the east shades lower. The slats tilt just enough to block direct sun and still let daylight in.'],
      [10.5, 'Now the south rooms are warming, so the south shades lower too. With the sun this high, nearly flat slats block it and let in more light.'],
      [13.25, 'The sun has left the east windows, so those shades go back up. The roof is close to its best output of the day.'],
      [14, 'The west shades lower as the afternoon sun warms those rooms.'],
      [15.5, 'The hottest hours. The water heater pulls heat out of the indoor air and stores it as hot water for later.'],
      [17.7, 'The south windows are out of the sun, so their shades go up. On the west side, the slats close further as the sun sinks.'],
      [20.8, 'The sun is setting, so the last shades go back up for the evening light.'],
      [21.5, 'Dark again. It passed 95°F outside today, and the house stayed in the low 70s.']
    ]
  }
};

// Direction to the sun as [east, up, south], a unit vector.
function sunDirection(day, h) {
  const d = day.declination * Math.PI / 180;
  const a = (h - day.solarNoon) * Math.PI / 12;
  return [
    -Math.cos(d) * Math.sin(a),
    Math.sin(LATITUDE) * Math.sin(d) + Math.cos(LATITUDE) * Math.cos(d) * Math.cos(a),
    Math.sin(LATITUDE) * Math.cos(d) * Math.cos(a) - Math.cos(LATITUDE) * Math.sin(d)
  ];
}

// Each side's shades work on their own. They are down while the sun shines on
// that side, once its rooms have started to warm up.
const FACING = { E: ([east]) => east, S: ([, , south]) => south, W: ([east]) => -east };
export const SIDES = { E: 'East', S: 'South', W: 'West' };

// The smallest slat tilt, in radians, that still blocks direct sun. Flat slats
// let in the most daylight and are enough when the sun is high.
export const SLAT_OVERLAP = 1.1;  // slat depth divided by spacing
export function slatTilt(sun, side) {
  const height = Math.atan2(Math.max(0, sun[1]), FACING[side](sun));
  return Math.max(0, Math.asin(Math.cos(height) / SLAT_OVERLAP) - height + 0.06);
}
function shadesAt(day, h, sun) {
  return Object.fromEntries(Object.keys(SIDES).map((side) => {
    const down = Boolean(day.shadesFrom) && h >= day.shadesFrom[side] && sun[1] > 0.01 && FACING[side](sun) > 0.02;
    return [side, { down, tilt: down ? slatTilt(sun, side) : 0 }];
  }));
}
function describeShades(shades) {
  const down = Object.keys(SIDES).filter((side) => shades[side].down).map((side) => SIDES[side]);
  if (!down.length) return 'All up';
  return `${down.join(' and ').replace(/ and (.)/, (m, c) => ` and ${c.toLowerCase()}`)} down`;
}

// Clear-sky estimate for panels tilted 10 degrees south.
function solarPower([, up, south]) {
  if (up <= 0.01) return 0;
  const beam = 1353 * 0.7 ** ((1 / up) ** 0.678);
  const facing = Math.max(0, up * Math.cos(Math.PI / 18) + south * Math.sin(Math.PI / 18));
  return ARRAY_KW * 0.85 * beam * (facing + 0.1) / 1000;
}

export function dayAt(name, hour) {
  const day = DAYS[name];
  const sun = sunDirection(day, hour);
  const shades = shadesAt(day, hour, sun);
  return {
    hour, sun,
    elevation: Math.asin(sun[1]) * 180 / Math.PI,
    outdoor: day.outdoor(hour),
    indoor: day.indoor(hour),
    solar: solarPower(sun),
    shades, shadesText: describeShades(shades),
    heatPump: day.heatPump(hour),
    story: day.story.filter(([from]) => hour >= from).pop()[1]
  };
}

export function clock(hour) {
  const minutes = Math.round(hour * 60) % 1440;
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// ---- Temperature chart -----------------------------------------------------
// The plot is inset by half a slider thumb so the marker lines up with the
// slider below it.
const INSET = 8;
export function createChart(name, onPick) {
  const NS = 'http://www.w3.org/2000/svg';
  const day = DAYS[name];
  const H = 132, TOP = 8, BOTTOM = 110;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'day-chart');
  svg.setAttribute('height', H);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', name === 'cold'
    ? 'Simulated temperatures: outdoors swings between about −15 and −2°F while indoors stays near 70°F.'
    : 'Simulated temperatures: outdoors swings between about 74 and 97°F while indoors stays in the low 70s.');
  const make = (tag, attributes, text) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attributes).forEach(([k, v]) => el.setAttribute(k, v));
    if (text) el.textContent = text;
    svg.append(el);
    return el;
  };
  let width = 0, hour = day.start, marker, dots;
  const x = (h) => INSET + h / 24 * (width - 2 * INSET);
  const y = (t) => BOTTOM - (t - day.range[0]) / (day.range[1] - day.range[0]) * (BOTTOM - TOP);
  const series = ['outdoor', 'indoor'];

  function draw() {
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${width} ${H}`);
    day.ticks.forEach((t) => {
      make('line', { class: 'grid', x1: INSET, x2: width - INSET, y1: y(t), y2: y(t) });
      make('text', { x: INSET, y: y(t) - 4 }, `${t}°F`);
    });
    [[6, '6 am'], [12, 'Noon'], [18, '6 pm']].forEach(([h, label]) => {
      make('text', { x: x(h), y: H - 6, 'text-anchor': 'middle' }, label);
    });
    marker = make('line', { class: 'marker', y1: TOP - 6, y2: BOTTOM });
    series.forEach((key) => {
      const points = [];
      for (let h = 0; h <= 24; h += 0.25) points.push(`${x(h).toFixed(1)},${y(day[key](h)).toFixed(1)}`);
      make('polyline', { class: key, points: points.join(' ') });
    });
    // Named at the right edge, clear of both lines.
    make('text', { class: 'name', x: width - INSET, y: y(day.indoor(22)) + 18, 'text-anchor': 'end' }, 'Indoors');
    make('text', { class: 'name', x: width - INSET, y: y(day.outdoor(name === 'cold' ? 20 : 19)) - 9, 'text-anchor': 'end' }, 'Outdoors');
    dots = series.map((key) => make('circle', { class: key, r: 5 }));
    move(hour);
  }
  function move(h) {
    hour = h;
    if (!marker) return;
    marker.setAttribute('x1', x(h));
    marker.setAttribute('x2', x(h));
    dots.forEach((dot, i) => {
      dot.setAttribute('cx', x(h));
      dot.setAttribute('cy', y(day[series[i]](h)));
    });
  }
  function pick(evt) {
    const box = svg.getBoundingClientRect();
    onPick(Math.min(23.75, Math.max(0, Math.round((evt.clientX - box.left - INSET) / (width - 2 * INSET) * 96) / 4)));
  }
  svg.addEventListener('pointerdown', (evt) => { svg.setPointerCapture(evt.pointerId); pick(evt); });
  svg.addEventListener('pointermove', (evt) => { if (evt.buttons) pick(evt); });
  new ResizeObserver(() => {
    if (svg.clientWidth && svg.clientWidth !== width) { width = svg.clientWidth; draw(); }
  }).observe(svg);
  return { svg, move };
}
