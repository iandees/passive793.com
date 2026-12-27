/*
 * Explorable 3D model of the house.
 *
 * Units are feet:
 *   x runs west to east (0 to 50.7), y is up from the first floor,
 *   z runs north to south (0 to 22).
 *
 * Rooms are deliberately left out: this page is public, and the passive house
 * features are all in the shell. Do not add interior walls.
 *
 * The view follows the Key Features entry being read. house-model-loader.js
 * imports this file when that section nears the viewport.
 */
// three.bundle.js is three.js 0.188.0 cut down to the exports used here. To use
// another THREE class, add it to the bundle too.
import * as THREE from './vendor/three.bundle.js';
import { DAYS, SLAT_OVERLAP, dayAt, slatTilt, clock, createChart } from './house-day.js';
import { WINDOW_PARTS, HEAT_PICTURE, GLASS_TOP } from './house-window.js';

const { OrbitControls } = THREE;

const L = 50.7;          // length, west to east
const D = 22;            // depth, north to south
const GRADE = -0.5;
const PARAPET = 21.3;
const CEILING = 18.66;   // underside of the roof trusses
const DECK = 20.33;
const FLOOR2 = 10.23;
const CUT_X = 37.3;      // cross-section position, clear of every window
// Slices across the house, by the name of the part that holds their cut faces
const SECTIONS = { capX: CUT_X, capAir: 44 };  // capAir goes through two south windows
const CUT_Y = 8.4;       // height of the horizontal cut in the sun view
const OFF = 1000;        // clipping plane constant that clips nothing

// Wall layers as [outer depth, inner depth], measured inward from the siding.
const LAYERS = {
  siding: [0, 0.1],
  ijoist: [0.1, 0.93],
  sheath: [0.93, 0.98],
  stud: [0.98, 1.58],
  drywall: [1.58, 1.63]
};

// Openings: u is x on the north and south walls, z on the east and west walls.
const OPENINGS = {
  S: [
    { u: 4.36, w: 3.27, y: 0.1, top: 7.24, door: true },
    { u: 13.35, w: 6.25, y: 3.6, top: 7.24, split: true, shade: true },
    { u: 26.4, w: 7.25, y: 1.6, top: 7.24, split: true, shade: true },
    { u: 38.4, w: 7.25, y: 1.6, top: 7.24, shade: true },
    { u: 5.35, w: 2.25, y: 11.5, top: 17.13, shade: true },
    { u: 13.35, w: 6.25, y: 11.5, top: 17.13, split: true, shade: true },
    { u: 30.4, w: 3.25, y: 11.5, top: 17.13, shade: true },
    { u: 42.4, w: 3.25, y: 11.5, top: 17.13, shade: true }
  ],
  N: [
    { u: 23.3, w: 2.3, y: 1.6, top: 7.24 },
    { u: 23.3, w: 2.3, y: 11.5, top: 17.13 },
    { u: 29.3, w: 7.3, y: 11.5, top: 17.13 },
    { u: 45.3, w: 2.3, y: 11.5, top: 17.13 }
  ],
  E: [
    { u: 6.35, w: 3.3, y: 0.1, top: 7.24, door: true },
    { u: 13.35, w: 3.25, y: 11.5, top: 17.13, shade: true },
    { u: 2.65, w: 4.85, y: 12.7, top: 17.13, shade: true }
  ],
  W: [
    { u: 5.4, w: 3.3, y: 0.1, top: 7.24, door: true },
    { u: 5.35, w: 2.3, y: 11.5, top: 17.13, shade: true },
    { u: 10.4, w: 2.25, y: 11.5, top: 17.13, shade: true }
  ]
};

const EARTH = 50;
const INDOOR = 70;
function airTemperatures(outdoor) {
  const tempered = outdoor + (EARTH - outdoor) * 0.65;
  return {
    outdoor, tempered,
    supply: tempered + (INDOOR - tempered) * 0.8,
    exhaust: INDOOR + (tempered - INDOOR) * 0.8
  };
}
function degrees(t) { return `${Math.round(t)}°F`.replace('-', '\u2212'); }

// The ERV close-up is laid out in millimeters from the bottom left corner of the
// ERV cabinet, then enlarged so the parts are easy to see.
const UNIT_SCALE = 0.005;
function inUnit(x, y, z) { return [17.4 + (x - 640) * UNIT_SCALE, 3 + (y - 430) * UNIT_SCALE, 2.9 + z * UNIT_SCALE]; }

// The window close-up is a slice of real construction, enlarged about three times.
const SLICE_SCALE = 0.25, SLICE_Z = 5;
function inSlice(x, y, z = 0) { return [17.4 + (x - 9.5) * SLICE_SCALE, 3 + (y - 4) * SLICE_SCALE, SLICE_Z + z * SLICE_SCALE]; }
const LEFT = { left: true };  // text goes to the left of the dot
const SLICE_LABELS = {
  materials: [
    ['Three panes of glass', inSlice(12.3, 11.6)],
    ['Low-e coating', inSlice(10.64, 9.6), LEFT],
    ['Argon gas', inSlice(11.85, 8.2)],
    ['Insulating spacer', inSlice(12, 3.9)],
    ['Aluminum, outside only', inSlice(9.75, 3.6), LEFT],
    ['Three gaskets', inSlice(13.4, 1.12)],
    ['Insulation in the frame', inSlice(11.9, 0.7)],
    ['Foam', inSlice(6.5, 0.4), LEFT],
    ['Mineral wool', inSlice(7.5, -0.6)]
  ],
  insulating: [
    ['Outdoors, 10°F', inSlice(7.5, 7), LEFT], ['Indoors, 70°F', inSlice(15, 8.5)],
    ['Middle of the glass, 66°F', inSlice(12.34, 11.5)], ['Edge of the glass, 57°F', inSlice(12.34, 4.45)]
  ],
  aluminum: [
    ['Outdoors, 10°F', inSlice(7.5, 7), LEFT], ['Indoors, 70°F', inSlice(15, 8.5)],
    ['Middle of the glass, 66°F', inSlice(12.34, 11.5)], ['Edge of the glass, 46°F', inSlice(12.34, 4.45)]
  ]
};
const SLICE_TEXT = {
  materials: 'Aluminum carries heat over a thousand times better than wood or foam does. Here it only covers the outside of the frame, for weather, and never reaches the inside.',
  insulating: 'On a 10°F day, the cold stops partway through the glass and frame. Even the edge of the glass, the weakest spot, stays around 57°F on the inside.',
  aluminum: 'With the aluminum spacer found in many ordinary windows, heat runs straight around the edge of the glass. The inside edge drops to about 46°F, cold enough to collect condensation when the air indoors is humid.'
};

const DAY_LABELS = [
  [(t) => `Solar, ${t.solar.toFixed(1)} kW`, [22, 22, 13.6]],
  [(t) => `Indoors, ${degrees(t.indoor)}`, [44, 14.5, 21]]
];

// One view for each data-view in the Key Features section of index.html.
const VIEWS = {
  house: { from: [92, 40, 84], at: [27, 7, 13] },
  walls: {
    from: [-8, 18, -38], at: [11.5, 9.5, 1], light: [-0.5, 0.85, -0.7],
    hide: ['peel', 'equipment'], show: ['framing'],
    labels: [
      ['Metal siding', [21.5, 17, 0]],
      ['Weather barrier and furring', [19.2, 14.7, 0.05]],
      ['Wood fiber board', [17.3, 12.4, 0.06]],
      ['I-joists, up to the roof ledge', [14, 19.9, 0.1]],
      ['Cellulose', [15, 9.7, 0.1]],
      ['Taped, airtight sheathing', [10.4, 7, 0.93]],
      ['2x8 studs and more cellulose', [6, 4.6, 0.98]],
      ['Drywall', [2.8, 2.2, 1.58]]
    ]
  },
  insulation: {
    from: [92, 27, 37], at: [35, 9.5, 11.5], section: 'capX',
    labels: [
      ['Roof: 20" of cellulose', [CUT_X, 19.4, 9]],
      ['Walls: 18" thick', [CUT_X, 13, 21.3]],
      ['Slab: 10" of foam', [CUT_X, -0.8, 11]],
      ['Foam around the foundation', [CUT_X, -2.4, 21.6]]
    ]
  },
  air: {
    from: [90, 21, 36], at: [42, 9.2, 11], section: 'capAir', show: ['air'], hide: ['equipment'],
    labels: [
      ['Membrane under the roof', [44, CEILING, 9]],
      ['Window frame and glass', [44, 14.3, 21.05]],
      ['Taped sheathing', [44, 9.3, 21.05]],
      ['Membrane under the slab', [44, -0.33, 13]]
    ]
  },
  vent: {
    from: [68, 62, 122], at: [28, -1, 28], hide: ['equipment'],
    ghost: ['shell', 'window', 'canopy', 'solar', 'slab', 'foundation', 'floor', 'ground'], show: ['vent', 'oldHouse'],
    labels: [
      ['Where our old house stood', [16, GRADE, 52]],
      ['Buried coolant loop', [42, -5.5, 41.8]],
      [(t) => `Pre-temper coil, ${degrees(t.tempered)}`, [20.2, 1.4, 3.5]],
      ['ERV', [17.4, 5, 2.6]],
      [(t) => `Rooms, ${degrees(t.supply)}`, [42, 9.4, 9]]
    ]
  },
  core: {
    from: [21.9, 5.9, 16.6], at: [17.75, 3.15, 2.9], close: true, light: [0.4, 0.6, 0.8],
    hide: ['equipment', 'solar', 'canopy', 'ground', 'foundation', 'slab', 'floor', 'shell', 'peel', 'window'], show: ['core'],
    // Labels inside the cabinets go away with the covers on; minor ones are left off small screens.
    labels: [
      [(t) => `Outdoor air, ${degrees(t.outdoor)}`, inUnit(1400, 420, 60)],
      [(t) => `Ground loop coil, ${degrees(t.tempered)}`, inUnit(1060, 570, 210), { inside: true }],
      [`Stale air in, ${degrees(INDOOR)}`, inUnit(117, 880, 160)],
      [(t) => `To rooms, ${degrees(t.supply)}`, inUnit(130, 1120, -162)],
      [(t) => `Stale air out, ${degrees(t.exhaust)}`, inUnit(607, 985, 160)],
      ['Filter', inUnit(200, 640, 230), { inside: true, minor: true }],
      ['Heat exchanger', inUnit(362, 330, 245), { inside: true }],
      ['Fan', inUnit(610, 130, 150), { inside: true, minor: true }]
    ]
  },
  shower: {
    from: [-13, 17, 34], at: [4.6, 8.4, 2.8], hide: ['equipment', 'solar', 'canopy', 'ground', 'foundation'],
    ghost: ['shell', 'window', 'slab', 'floor'], show: ['shower'], ghostOpacity: 0.04,
    labels: [
      ['Shower', [4.8, 16.9, 2.8]],
      ['Warm water draining', [4.8, 9, 2.6]],
      ['Copper heat exchanger', [4.8, 5.6, 2.96]],
      ['Cold water in', [7.5, 0.6, 2.6]],
      ['Water heater', [2.6, 3.4, 3.3]]
    ]
  },
  window: {
    from: [47, 9, 42], at: [30.2, 4.6, 21.2],
    labels: [
      ['Triple-pane glass', [32, 5, 21]],
      ['Set deep in the wall', [26.5, 3.2, 21.6]]
    ]
  },
  // The house that stood next door: cut open, whole, and beside the new one
  old: {
    from: [78, 19, 12], at: [29, 6.5, 42], alone: true, light: [0.8, 0.7, -0.6], show: ['old', 'oldAir', 'oldGround'],
    labels: [
      ['Warm air escapes at the top', [33.4, 22, 41]],
      ['Thin insulation', [36.6, 12.6, 35.1]],
      ['Thick studs', [35.7, 6.6, 35]],
      ['Gaps around the windows', [25.7, 8.3, 34.7]],
      ['Stacked stone foundation', [37.3, -2, 35.6]],
      ['Oversized air conditioner', [19.3, 1.2, 31.2]]
    ]
  },
  oldWhole: {
    from: [98, 26, 2], at: [31, 7, 43], alone: true, light: [0.8, 0.7, -0.6], show: ['old', 'oldFront', 'oldGround'],
    labels: [['Office, once a patio', [9, 9, 36]], ['Front door', [56, 5, 49.2]],
      ['Crawl space', [47.5, 0, 34.6]], ['Basement', [30.5, 0, 34.6]], ['Crawl space', [6.5, 0, 34.6]]]
  },
  oldBoth: {
    from: [125, 27, 30], at: [33, 6.5, 26], section: 'capX', light: [0.9, 0.7, 0.35], hide: ['peel', 'equipment', 'groundSouth'], show: ['framing', 'air', 'old', 'oldAir', 'oldGround'],
    labels: [
      ['Old house', [37.3, 22.5, 43.4]],
      ['New house', [37.3, 18.9, 13]],
      ['No air barrier', [37.3, 7, 51.7]],
      ['Airtight layer', [37.4, 7, 20.95]]
    ]
  },
  glass: {
    from: [14.3, 5.4, 12.9], at: [17.5, 3.1, 4.5], close: true, light: [-0.3, 0.7, 0.9],
    hide: ['equipment', 'solar', 'canopy', 'ground', 'foundation', 'slab', 'floor', 'shell', 'peel', 'window'], show: ['slice'],
    labels: SLICE_LABELS.materials
  },
  sun: { from: [65, 54, -36], at: [25, 1, 12], lift: true, sun: true, hide: ['equipment'] },
  cold: { from: [84, 27, 94], at: [26, 8, 13], day: true, labels: DAY_LABELS },
  // The camera moves to the southwest once the sun is on the west windows.
  hot: { from: [84, 27, 94], fromAfternoon: [-34, 27, 92], at: [26, 8, 13], day: true, labels: DAY_LABELS }
};

// Air temperatures through the ventilation system, in Fahrenheit. The ground
// loop closes 65% of the gap to the earth; the ERV recovers 80% of the rest.
const SUNS = {
  winter: { angle: 21.6, shades: 0, text: 'In late December the noon sun is only about 22° high. It shines deep into the room and warms it for free.' },
  summer: { angle: 68.5, shades: 1, text: 'In late June the noon sun is about 68° high. The shades lower and their slats stay nearly flat, which blocks direct sun but lets daylight in.' }
};

function canvasTexture(size, draw, repeatX, repeatY) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

export function createHouseModel(root) {
  const stage = root.querySelector('.model-stage');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label',
    '3D model of the house. Drag, or use the arrow keys, to turn it. The text beside it describes each feature.');
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 400);

  // ---- Materials -----------------------------------------------------------
  const clipX = new THREE.Plane(new THREE.Vector3(-1, 0, 0), OFF);
  const clipY = new THREE.Plane(new THREE.Vector3(0, -1, 0), OFF);
  const planes = [clipX, clipY];

  const ribs = canvasTexture(64, (g, s) => {
    g.fillStyle = '#2f649a'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#23507d'; g.fillRect(0, 0, s * 0.3, s);
  }, 1 / 0.6, 1);
  const boards = canvasTexture(256, (g, s) => {
    ['#d6924e', '#cd8540', '#dc9b59', '#c97f3b'].forEach((c, i) => {
      g.fillStyle = c; g.fillRect(0, i * s / 4, s, s / 4);
      g.fillStyle = '#a5652c'; g.fillRect(0, i * s / 4, s, 4);
    });
  }, 1 / 9, 1 / 1.9);
  const fluff = canvasTexture(128, (g, s) => {
    g.fillStyle = '#e6d8bd'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = i % 2 ? '#cdb98f' : '#f3ead7';
      g.fillRect((i * 53) % s, (i * 97 + (i * i) % 31) % s, 4, 2);
    }
  }, 0.5, 0.5);

  const mat = (options) => new THREE.MeshLambertMaterial({ clippingPlanes: planes, ...options });
  const M = {
    blue: mat({ map: ribs }),
    trim: mat({ color: '#1f4871' }),
    cedar: mat({ map: boards }),
    cellulose: mat({ map: fluff }),
    sheath: mat({ color: '#5f8a3c' }),
    drywall: mat({ color: '#f2f3f2' }),
    floor: mat({ color: '#d3a673' }),
    timber: mat({ color: '#c08a4e' }),
    web: mat({ color: '#d9b981' }),
    fiberboard: mat({ color: '#8f6a42' }),
    weather: mat({ color: '#3d5a73' }),
    tape: mat({ color: '#23282d' }),
    charcoal: mat({ color: '#2b3036' }),
    yellow: mat({ color: '#F9AC25' }),
    glass: mat({ color: '#a9cbe0', transparent: true, opacity: 0.45, depthWrite: false }),
    slats: mat({ color: '#66717a' }),
    concrete: mat({ color: '#b3b8ba' }),
    foam: mat({ color: '#f4d58c' }),
    membrane: mat({ color: '#d9dddf' }),
    panel: mat({ color: '#16283d' }),
    panelEdge: mat({ color: '#aebac4' }),
    lawn: mat({ color: '#86a455' }),
    earth: mat({ color: '#7d5d4a' }),
    gravel: mat({ color: '#a59c90' }),
    metal: mat({ color: '#e3e6e8' }),
    air: new THREE.MeshLambertMaterial({ color: '#e0301e', emissive: '#a01408' }),
    coolant: mat({ color: '#1f8f9c' }),
    membraneSheet: mat({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    airBand: mat({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false }),
    clearCase: mat({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    filter: mat({ color: '#8fa58a', transparent: true, opacity: 0.75 }),
    // Marked transparent so they are drawn after the see-through air and membranes
    freshArrow: mat({ color: '#ffffff', emissive: '#555555', transparent: true }),
    staleArrow: mat({ color: '#2b3036', transparent: true }),
    heatDot: mat({ color: '#ff7a1a', emissive: '#a33c00', transparent: true }),
    vaporDot: mat({ color: '#1f7fe0', emissive: '#0b3f86', transparent: true }),
    copper: mat({ color: '#b8693a' }),
    coldWater: mat({ color: '#2a6cc0' }),
    warmWater: mat({ color: '#d9a03a' }),
    hotWater: mat({ color: '#cf4a1c' }),
    drained: mat({ color: '#7d9094' }),
    white: mat({ color: '#f4f6f7' }),
    outline: mat({ color: '#fff3c9' }),
    outlineFill: mat({ color: '#fff3c9', transparent: true, opacity: 0.35, depthWrite: false }),
    // Air, colored by temperature in setOutdoor()
    outdoor: mat({}),
    tempered: mat({}),
    supply: mat({}),
    stale: mat({}),
    exhaust: mat({})
  };
  const ghosts = new Map();
  let ghostOpacity = 0.09;
  function ghostOf(material) {
    if (!ghosts.has(material)) {
      const g = material.clone();
      g.clippingPlanes = planes;
      g.transparent = true;
      g.opacity = ghostOpacity;
      g.depthWrite = false;
      ghosts.set(material, g);
    }
    return ghosts.get(material);
  }

  // ---- Builders ------------------------------------------------------------
  // Each mesh belongs to a part; views hide, ghost, or show parts by name.
  const parts = {};
  function add(mesh, part) {
    mesh.castShadow = mesh.material !== M.glass;
    mesh.receiveShadow = mesh.material !== M.glass;
    mesh.userData.solid = mesh.material;
    (parts[part] = parts[part] || []).push(mesh);
    scene.add(mesh);
    return mesh;
  }

  // Faces that close the cut in the sliced views.
  function capX(z0, z1, y0, y1, material, part = 'capX') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, y1 - y0), capMaterial(material));
    m.rotation.y = Math.PI / 2;
    m.position.set(SECTIONS[part], (y0 + y1) / 2, (z0 + z1) / 2);
    add(m, part).castShadow = false;
    return m;
  }
  function capY(x0, x1, z0, z1, material) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), capMaterial(material));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, CUT_Y, (z0 + z1) / 2);
    add(m, 'capY').castShadow = false;
  }
  const capMaterials = new Map();
  function capMaterial(material) {
    if (!capMaterials.has(material)) {
      const flat = material === M.blue ? '#23507d' : (material === M.cedar ? '#b87434' : null);
      const m = flat ? new THREE.MeshLambertMaterial({ color: flat }) : material.clone();
      m.clippingPlanes = null;
      capMaterials.set(material, m);
    }
    return capMaterials.get(material);
  }

  function box(x0, x1, y0, y1, z0, z1, material, part) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (!['vent', 'shower', 'oldHouse', 'old', 'oldFront', 'oldGround'].includes(part)) {
      Object.entries(SECTIONS).forEach(([cap, x]) => {
        if (x0 < x && x1 > x) capX(z0, z1, y0, y1, material, cap);
      });
    }
    return add(m, part);
  }

  // A slab of wall from depth d0 to d1, with openings cut out. `outline` is a
  // list of [u, y] corners.
  function wall(side, outline, d0, d1, material, part) {
    // The end walls' blue siding is L-shaped, so being within its bounds is not
    // enough: the middle of the opening has to be inside the outline itself.
    const inside = (u, y) => outline.reduce((hit, [ua, ya], i) => {
      const [ub, yb] = outline[(i + 1) % outline.length];
      return (ya > y) !== (yb > y) && u < ua + (y - ya) / (yb - ya) * (ub - ua) ? !hit : hit;
    }, false);
    const shape = new THREE.Shape(outline.map(([u, y]) => new THREE.Vector2(u, y)));
    const us = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const u0 = Math.min(...us), u1 = Math.max(...us), y0 = Math.min(...ys), y1 = Math.max(...ys);
    OPENINGS[side].forEach((o) => {
      if (o.u > u0 && o.u + o.w < u1 && o.y > y0 && o.top < y1 &&
        inside(o.u + o.w / 2, (o.y + o.top) / 2)) {
        shape.holes.push(new THREE.Path([[o.u, o.y], [o.u, o.top], [o.u + o.w, o.top], [o.u + o.w, o.y]]
          .map(([u, y]) => new THREE.Vector2(u, y))));
      }
    });
    const g = new THREE.ExtrudeGeometry(shape, { depth: d1 - d0, bevelEnabled: false });
    const m = new THREE.Mesh(g, material);
    if (side === 'S') m.position.z = D - d1;
    if (side === 'N') m.position.z = d0;
    // Turn the shape so that u runs along +z.
    if (side === 'E' || side === 'W') {
      m.rotation.y = -Math.PI / 2;
      m.position.x = side === 'W' ? d1 : L - d0;
    }
    if (side === 'N' || side === 'S') {
      const z0 = side === 'N' ? d0 : D - d1, z1 = z0 + d1 - d0;
      Object.entries(SECTIONS).forEach(([cap, x]) => {
        if (u0 >= x || u1 <= x) return;
        // Leave out the openings that the slice passes through.
        let from = y0;
        OPENINGS[side].filter((o) => o.u < x && o.u + o.w > x && o.y >= y0 && o.top <= y1).sort((a, b) => a.y - b.y)
          .forEach((o) => { capX(z0, z1, from, o.y, material, cap); from = o.top; });
        capX(z0, z1, from, y1, material, cap);
      });
      if (y0 < CUT_Y && y1 > CUT_Y) capY(u0, u1, z0, z1, material);
    } else if (y0 < CUT_Y && y1 > CUT_Y) {
      const x0 = side === 'W' ? d0 : L - d1;
      // The cladding outline is L-shaped, so take its width at the cut.
      const at = outline.length === 4 ? [u0, u1] : [u0, 3.9];
      capY(x0, x0 + d1 - d0, at[0], at[1], material);
    }
    return add(m, part);
  }
  const rect = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];

  // ---- Walls ---------------------------------------------------------------
  // The north wall is split so the west end can be peeled back layer by layer.
  const PEEL = { siding: 20, ijoist: 14, sheath: 9, stud: 6 };
  const heights = { ijoist: 21.2, sheath: CEILING, stud: CEILING, drywall: 18.4 };
  const materials = { ijoist: M.cellulose, sheath: M.sheath, stud: M.cellulose, drywall: M.drywall };
  function northWall(name, y1, material) {
    const [d0, d1] = LAYERS[name];
    const stop = PEEL[name];
    if (!stop) { wall('N', rect(d0, L - d0, 0, y1), d0, d1, material, 'shell'); return; }
    wall('N', rect(d0, 1.7, 0, y1), d0, d1, material, 'shell');
    wall('N', rect(1.7, stop, 0, y1), d0, d1, material, 'peel');
    wall('N', rect(stop, L - d0, 0, y1), d0, d1, material, 'shell');
  }
  Object.keys(materials).forEach((name) => {
    const [d0, d1] = LAYERS[name];
    const y1 = heights[name];
    wall('S', rect(d0, L - d0, 0, y1), d0, d1, materials[name], 'shell');
    wall('E', rect(d1, D - d1, 0, y1), d0, d1, materials[name], 'shell');
    wall('W', rect(d1, D - d1, 0, y1), d0, d1, materials[name], 'shell');
    northWall(name, y1, materials[name]);
  });
  const [s0, s1] = LAYERS.siding;
  northWall('siding', PARAPET, M.blue);
  wall('S', rect(0, L, 0, 9.6), s0, s1, M.cedar, 'shell');
  wall('S', rect(0, L, 9.6, PARAPET), s0, s1, M.blue, 'shell');
  ['E', 'W'].forEach((side) => {
    wall(side, rect(3.9, D - s1, 0, 9.6), s0, s1, M.cedar, 'shell');
    wall(side, [[s1, 0], [3.9, 0], [3.9, 9.6], [D - s1, 9.6], [D - s1, PARAPET], [s1, PARAPET]], s0, s1, M.blue, 'shell');
  });
  // ---- Inside the peeled wall, from the outside in ---------------------------
  const lumber = (x0, x1, y0, y1, z0, z1, m) => box(x0, x1, y0, y1, z0, z1, m, 'framing');
  // Wood fiber board, then the weather barrier, then furring behind the siding
  lumber(16.5, 20, 0, PARAPET - 0.02, 0.06, 0.1, M.fiberboard);
  lumber(18.2, 20, 0, PARAPET - 0.02, 0.05, 0.06, M.weather);
  for (let y = 0.3; y < PARAPET; y += 2) lumber(18.7, 20, y, y + 0.29, 0.005, 0.05, M.timber);
  // I-joists 24" apart, unbroken past both floors and the roof to the top of
  // the parapet: two flanges with a thin web between them
  [12, 14, 16].forEach((x) => {
    [[0.092, 0.225], [0.805, 0.925]].forEach(([z0, z1]) => lumber(x - 0.105, x + 0.105, 0, PARAPET - 0.13, z0, z1, M.timber));
    lumber(x - 0.018, x + 0.018, 0, PARAPET - 0.13, 0.225, 0.805, M.web);
  });
  lumber(PEEL.sheath, 16.5, PARAPET - 0.13, PARAPET - 0.005, 0.092, 0.925, M.timber);
  // Sheathing carries on past the roof and up the back of the parapet
  lumber(PEEL.sheath, PEEL.ijoist, CEILING, PARAPET - 0.13, 0.922, 0.93, M.sheath);
  lumber(1.7, PEEL.sheath, DECK, PARAPET - 0.005, 0.922, 0.93, M.sheath);
  for (let y = 4; y < 20; y += 4) lumber(PEEL.sheath, PEEL.ijoist, y - 0.13, y + 0.13, 0.915, 0.922, M.tape);
  // 2x8 studs 24" apart, in line with the trusses, one set for each floor
  [[0, 8.56], [FLOOR2 - 0.1, CEILING]].forEach(([y0, y1]) => {
    [4, 6, 8].forEach((x) => lumber(x - 0.0625, x + 0.0625, y0 + 0.125, y1 - 0.25, 0.972, 1.575, M.timber));
    lumber(3.9, PEEL.sheath, y0, y0 + 0.125, 0.972, 1.575, M.timber);
    [0.25, 0.125].forEach((d) => lumber(3.9, PEEL.sheath, y1 - d, y1 - d + 0.118, 0.972, 1.575, M.timber));
  });
  // Ends of the floor and roof trusses, which rest on the stud walls
  lumber(3.9, PEEL.stud, 8.56, FLOOR2 - 0.1, 1.0, 1.575, M.cellulose);
  [[3.9, 8.56, FLOOR2 - 0.1], [1.7, CEILING, DECK]].forEach(([x0, y0, y1]) => {
    lumber(x0, PEEL.sheath, y0, y0 + 0.125, 0.962, 1.1, M.timber);
    lumber(x0, PEEL.sheath, y1 - 0.29, y1, 0.962, 1.1, M.timber);
    for (let x = 8; x > x0; x -= 2) lumber(x - 0.146, x + 0.146, y0 + 0.125, y1 - 0.29, 0.965, 1.1, M.timber);
  });

  // ---- Windows, doors, and shades --------------------------------------------
  const blinds = { E: [], S: [], W: [] };
  Object.keys(OPENINGS).forEach((side) => {
    OPENINGS[side].forEach((o) => {
      // Place a box using wall coordinates: u along, d inward from the siding.
      const put = (u0, u1, y0, y1, d0, d1, material) => {
        if (side === 'S') return box(u0, u1, y0, y1, D - d1, D - d0, material, 'window');
        if (side === 'N') return box(u0, u1, y0, y1, d0, d1, material, 'window');
        if (side === 'W') return box(d0, d1, y0, y1, u0, u1, material, 'window');
        return box(L - d1, L - d0, y0, y1, u0, u1, material, 'window');
      };
      const u1 = o.u + o.w, t = 0.07, f = 0.24;
      const frame = o.door ? M.yellow : M.charcoal;
      // Reveal lining, outside then inside
      [[-0.04, 0.85, frame], [0.85, 1.64, M.drywall]].forEach(([d0, d1, m]) => {
        put(o.u, o.u + t, o.y, o.top, d0, d1, m);
        put(u1 - t, u1, o.y, o.top, d0, d1, m);
        put(o.u + t, u1 - t, o.top - t, o.top, d0, d1, m);
        put(o.u + t, u1 - t, o.y, o.y + t, d0, d1, m);
      });
      // Sash, set back in the wall
      put(o.u + t, o.u + f, o.y + t, o.top - t, 0.85, 1.05, frame);
      put(u1 - f, u1 - t, o.y + t, o.top - t, 0.85, 1.05, frame);
      put(o.u + f, u1 - f, o.top - f, o.top - t, 0.85, 1.05, frame);
      put(o.u + f, u1 - f, o.y + t, o.y + f, 0.85, 1.05, frame);
      if (o.split) put(o.u + o.w / 2 - 0.12, o.u + o.w / 2 + 0.12, o.y + f, o.top - f, 0.85, 1.05, frame);
      put(o.u + f, u1 - f, o.y + f, o.top - f, 0.93, 0.96, M.glass);
      if (o.shade) {
        const h = o.top - o.y - 2 * t;
        // One shade is a row of slats. Local z points outdoors.
        const count = Math.round(h / 0.27), pitch = h / count;
        const slat = new THREE.BoxGeometry(o.w - 2 * t, 0.012, pitch * SLAT_OVERLAP);
        const m = new THREE.InstancedMesh(slat, M.slats, count);
        m.frustumCulled = false;  // its bounds change as it lowers
        const mid = o.u + o.w / 2, d = 0.4;
        if (side === 'S') m.position.set(mid, o.top - t, D - d);
        if (side === 'E') { m.position.set(L - d, o.top - t, mid); m.rotation.y = Math.PI / 2; }
        if (side === 'W') { m.position.set(d, o.top - t, mid); m.rotation.y = -Math.PI / 2; }
        blinds[side].push({ mesh: add(m, 'window'), count, pitch });
      }
    });
  });

  // Lower one side's shades by a fraction and tilt their slats, outer edge down.
  const slatAt = new THREE.Object3D();
  function placeSlats(side, lowered, tilt) {
    blinds[side].forEach(({ mesh, count, pitch }) => {
      const step = 0.013 + (pitch - 0.013) * lowered;
      for (let i = 0; i < count; i++) {
        slatAt.position.y = -(i + 0.5) * step;
        slatAt.rotation.x = tilt * lowered;
        slatAt.updateMatrix();
        mesh.setMatrixAt(i, slatAt.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- Floors, roof, and foundation ----------------------------------------------
  const inner = LAYERS.drywall[1];
  box(inner, L - inner, -0.33, -0.03, inner, D - inner, M.concrete, 'slab');
  box(inner, L - inner, -0.03, 0, inner, D - inner, M.floor, 'slab');
  box(inner, L - inner, -1.17, -0.33, inner, D - inner, M.foam, 'slab');
  box(inner, L - inner, FLOOR2 - 0.1, FLOOR2, inner, D - inner, M.floor, 'floor');
  box(inner, L - inner, 8.5, 8.56, inner, D - inner, M.drywall, 'floor');
  box(inner, L - inner, CEILING - 0.35, CEILING - 0.3, inner, D - inner, M.drywall, 'floor');

  const r0 = LAYERS.sheath[1];
  box(r0, L - r0, CEILING, DECK, r0, D - r0, M.cellulose, 'shell');
  box(r0, L - r0, DECK, 20.7, r0, D - r0, M.foam, 'shell');
  box(r0, L - r0, 20.7, 20.76, r0, D - r0, M.membrane, 'shell');
  // Roofing turned up the inside of the parapet, and metal coping on top
  ring(0.93, r0, DECK, PARAPET, M.membrane, 'shell');
  box(-0.06, L + 0.06, PARAPET, PARAPET + 0.12, -0.06, 1, M.trim, 'shell');
  box(-0.06, L + 0.06, PARAPET, PARAPET + 0.12, D - 1, D + 0.06, M.trim, 'shell');
  box(-0.06, 1, PARAPET, PARAPET + 0.12, 1, D - 1, M.trim, 'shell');
  box(L - 1, L + 0.06, PARAPET, PARAPET + 0.12, 1, D - 1, M.trim, 'shell');

  // A ring at depth d0 to d1 around the footprint
  function ring(d0, d1, y0, y1, material, part) {
    box(d0, L - d0, y0, y1, d0, d1, material, part);
    box(d0, L - d0, y0, y1, D - d1, D - d0, material, part);
    box(d0, d1, y0, y1, d1, D - d1, material, part);
    box(L - d1, L - d0, y0, y1, d1, D - d1, material, part);
  }
  ring(0.05, 0.77, -2.83, 0, M.foam, 'foundation');
  ring(0.77, 1.27, -2.83, 0, M.concrete, 'foundation');
  ring(1.27, inner, -2.83, 0, M.foam, 'foundation');
  ring(0.05, 0.4, -3.67, -2.83, M.foam, 'foundation');
  ring(0.4, 2.05, -3.67, -2.83, M.concrete, 'foundation');
  ring(2.05, 2.4, -3.67, -2.83, M.foam, 'foundation');
  ring(0.05, 2.4, -4, -3.67, M.foam, 'foundation');

  // Floor and roof trusses, drawn on the cross-section
  function truss(y0, y1, cap) {
    const z0 = 1.7, z1 = D - 1.7, n = 10, step = (z1 - z0) / n;
    capX(z0, z1, y0, y0 + 0.13, M.timber, cap).position.x += 0.02;
    capX(z0, z1, y1 - 0.13, y1, M.timber, cap).position.x += 0.02;
    for (let i = 0; i < n; i++) {
      const h = y1 - y0 - 0.2, len = Math.hypot(step, h);
      const m = capX(0, len, 0, 0.12, M.timber, cap);
      m.position.set(SECTIONS[cap] + 0.02, (y0 + y1) / 2, z0 + (i + 0.5) * step);
      m.rotation.set(0, Math.PI / 2, 0);
      m.rotateZ((i % 2 ? 1 : -1) * Math.atan2(h, step));
    }
  }
  Object.keys(SECTIONS).forEach((cap) => {
    truss(CEILING, DECK - 0.06, cap);
    truss(8.56, FLOOR2 - 0.1, cap);
  });

  // ---- Canopy, solar, and equipment ------------------------------------------------
  function canopy(x0, x1, z0, z1) {
    box(x0, x1, 9.62, 10.3, z0, z1, M.charcoal, 'canopy');
    box(x0 + 0.15, x1 - 0.15, 9.56, 9.62, z0 + 0.15, z1 - 0.15, M.cedar, 'canopy');
  }
  canopy(-10.4, 0, 3.9, D + 0.5);
  canopy(L, L + 5.4, 3.9, D + 0.5);
  box(0, L, 9.62, 10.3, D, D + 0.5, M.charcoal, 'canopy');
  [-10.1, L + 5.1].forEach((x) => [4.2, 13.2, 22.2].forEach((z) => {
    box(x - 0.15, x + 0.15, GRADE, 9.62, z - 0.15, z + 0.15, M.charcoal, 'canopy');
  }));

  [2.3, 7.1, 11.9, 16.7].forEach((z, row) => {
    for (let i = 0; i < 8; i++) {
      if (row === 0 && i === 4) continue;  // gap for the roof vents
      const x = 6 + i * 5.12;
      const tilt = new THREE.Group();
      const size = [[5.02, 0.1, 3.4, M.panelEdge, 0], [4.8, 0.02, 3.18, M.panel, 0.06]];
      size.forEach(([w, h, d, m, y]) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        p.position.y = y;
        tilt.add(p);
        p.castShadow = p.receiveShadow = true;
        p.userData.solid = m;
        (parts.solar = parts.solar || []).push(p);
      });
      tilt.position.set(x + 2.56, 21.75, z + 1.7);
      tilt.rotation.x = 10 * Math.PI / 180;
      scene.add(tilt);
    }
  });

  box(2.9, 5.7, 1.3, 4.2, -1.9, -0.9, M.metal, 'equipment');
  [[3.3], [5.1]].forEach(([x]) => box(x, x + 0.2, GRADE, 1.3, -1.8, -1, M.charcoal, 'equipment'));
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.05, 32), M.charcoal);
  fan.rotation.x = Math.PI / 2;
  fan.position.set(4, 2.75, -1.92);
  add(fan, 'equipment');
  [11, 40].forEach((x) => box(x - 0.17, x + 0.17, GRADE, 20.8, -0.35, 0, M.trim, 'equipment'));

  // ---- Ground ------------------------------------------------------------------
  // Laid around the foundation so the slices show it in place.
  const G = { x0: -14, x1: 60, z0: -7, z1: 56, y0: -8 };
  const e = 0.05;
  [[G.y0, GRADE - 0.15, M.earth], [GRADE - 0.15, GRADE, M.lawn]].forEach(([y0, y1, m]) => {
    box(G.x0, G.x1, y0, y1, G.z0, e, m, 'ground');
    // Next to the old house, this side gives way to ground with a basement in it.
    const caps = Object.keys(SECTIONS).map((cap) => (parts[cap] || []).length);
    box(G.x0, G.x1, y0, y1, D - e, G.z1, m, 'groundSouth');
    Object.keys(SECTIONS).forEach((cap, i) => parts[cap].slice(caps[i]).forEach((c) => { c.userData.south = true; }));
    box(G.x0, e, y0, y1, e, D - e, m, 'ground');
    box(L - e, G.x1, y0, y1, e, D - e, m, 'ground');
  });
  box(e, L - e, G.y0, -4, e, D - e, M.earth, 'ground');
  box(2.4, L - 2.4, -4, -2.83, 2.4, D - 2.4, M.earth, 'ground');
  box(inner, L - inner, -2.83, -1.17, inner, D - inner, M.gravel, 'ground');
  box(-13.4, 0, GRADE, GRADE + 0.12, 4.9, D + 4.5, M.concrete, 'ground');
  box(0, L + 4.5, GRADE, GRADE + 0.12, D, D + 4.5, M.concrete, 'ground');
  box(L, L + 4.5, GRADE, GRADE + 0.12, 4.9, D, M.concrete, 'ground');

  // ---- Airtight layer -------------------------------------------------------------
  // One unbroken line on the slice through the south windows: [y, z] corners,
  // starting and ending in the middle of the slab.
  const S0 = LAYERS.sheath[0] + 0.02, FOOT = 1.55;
  const airPath = [
    [-0.33, D / 2], [-0.33, D - FOOT], [0.02, D - FOOT], [0.02, D - S0], [CEILING, D - S0],
    [CEILING, S0], [0.02, S0], [0.02, FOOT], [-0.33, FOOT], [-0.33, D / 2]
  ];
  const airLine = [];
  let airLength = 0;
  airPath.slice(1).forEach(([y1, z1], i) => {
    const [y0, z0] = airPath[i];
    const length = Math.hypot(y1 - y0, z1 - z0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.2), M.air);
    m.rotation.x = Math.atan2(z1 - z0, y1 - y0);
    add(m, 'air');
    airLine.push({ m, y0, z0, y1, z1, length, start: airLength });
    airLength += length;
  });
  const airTip = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), M.air), 'air');
  // Draw the line up to `distance`.
  function drawAirLine(distance) {
    let where = airLine[0], k = 0;
    airLine.forEach((s) => {
      const f = Math.min(1, Math.max(0, (distance - s.start) / s.length));
      s.m.scale.y = f * s.length + (f > 0 ? 0.2 : 0.001);  // overlap at the corners
      s.m.position.set(SECTIONS.capAir + 0.06, s.y0 + (s.y1 - s.y0) * f / 2, s.z0 + (s.z1 - s.z0) * f / 2);
      if (distance > s.start) { where = s; k = f; }
    });
    airTip.position.set(SECTIONS.capAir + 0.06, where.y0 + (where.y1 - where.y0) * k, where.z0 + (where.z1 - where.z0) * k);
    airTip.scale.setScalar(distance >= airLength ? 0.001 : 1);
  }
  // The trace pauses at the end of each step so there is time to read.
  const [lower, upper] = OPENINGS.S.filter((o) => o.u < SECTIONS.capAir && o.u + o.w > SECTIONS.capAir);
  const upWall = (y) => airLine[3].start + y - airLine[3].y0;
  const airSteps = [
    [airLine[1].start, 'It starts under the concrete slab, with a sealed membrane.'],
    [airLine[3].start, 'At the edge, the membrane goes up and over the foundation wall and is taped to the wall sheathing.'],
    [upWall(lower.top), 'At a window, the sheathing is taped to the frame. The frame and the glass carry the line across the opening.'],
    [upWall(upper.y), 'Above the window is sheathing again, with every seam taped. It runs straight past the second floor.'],
    [airLine[4].start, 'It crosses another window the same way, then reaches the top of the wall.'],
    [airLine[5].start, 'A membrane is sandwiched between the walls and the roof trusses, and runs under the whole roof.'],
    [airLength, 'Down the north wall and back under the slab. The line ends where it started, with no gaps, and the same layer continues around the whole house.']
  ];

  // ---- Ventilation -----------------------------------------------------------------
  function pipe(points, radius, material, part = 'vent') {
    const v = points.map((p) => new THREE.Vector3(...p));
    v.forEach((p, i) => {
      if (i < v.length - 1) {
        const span = new THREE.Vector3().subVectors(v[i + 1], p);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, span.length(), 12), material);
        m.position.copy(p).addScaledVector(span, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.normalize());
        add(m, part);
      }
      const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), material);
      joint.position.copy(p);
      add(joint, part);
    });
  }
  const loop = [[19.3, 1, 2.6], [19.3, -5.5, 2.6], [19.3, -5.5, 37]];
  for (let i = 0; i < 6; i++) {
    const z = 37 + i * 2.4;
    const [from, to] = i % 2 ? [53, 8] : [i ? 8 : 19.3, 53];
    loop.push([from, -5.5, z], [to, -5.5, z]);
  }
  loop.push([6.2, -5.5, 49], [6.2, -5.5, 34.6], [20.2, -5.5, 34.6], [20.2, -5.5, 2.6], [20.2, 1, 2.6]);
  pipe(loop, 0.22, M.coolant);
  box(18.9, 20.6, 1, 3.6, 1.8, 3.5, M.coolant, 'vent');
  box(16.2, 18.6, 1, 5, 1.8, 3.5, M.metal, 'vent');
  pipe([[21.4, 3, -0.6], [21.4, 3, 2.6], [20.6, 3, 2.6]], 0.42, M.outdoor);
  pipe([[18.9, 3, 2.6], [18.6, 3, 2.6]], 0.42, M.tempered);
  pipe([[18.2, 5, 2.4], [18.2, 9.85, 2.4], [18.2, 9.85, -0.6]], 0.42, M.exhaust);
  pipe([[17.4, 5, 2.9], [17.4, 9.4, 2.9], [17.4, 9.4, 9], [44, 9.4, 9]], 0.4, M.supply);
  pipe([[17.4, 9.4, 9], [8, 9.4, 9]], 0.4, M.supply);
  pipe([[16.6, 5, 2.9], [16.6, 9.0, 2.9], [16.6, 9.0, 15], [44, 9.0, 15]], 0.4, M.stale);

  // Footprint of the old house
  const OLD = { x0: 5.1, x1: 55.9, z0: 34.8, z1: 52 };
  box(OLD.x0, OLD.x1, GRADE, GRADE + 0.03, OLD.z0, OLD.z1, M.outlineFill, 'oldHouse');
  [[OLD.x0, OLD.x1, OLD.z0, OLD.z0 + 0.4], [OLD.x0, OLD.x1, OLD.z1 - 0.4, OLD.z1],
    [OLD.x0, OLD.x0 + 0.4, OLD.z0, OLD.z1], [OLD.x1 - 0.4, OLD.x1, OLD.z0, OLD.z1]].forEach(([x0, x1, z0, z1]) => {
    box(x0, x1, GRADE, GRADE + 0.15, z0, z1, M.outline, 'oldHouse');
  });

  // ---- Inside the ERV ------------------------------------------------------------------
  // The ERV and, to its right, the cabinet where the ground loop tempers incoming
  // air. Both have their fronts off. In the exchanger, fresh and stale air pass in
  // opposite directions, in alternating layers.
  const core = { bands: [], beads: [], heat: [], vapor: [], fans: [] };
  {
    const v = (x, y, z) => new THREE.Vector3(...inUnit(x, y, z));
    const slab = (x0, x1, y0, y1, z0, z1, material, part = 'core') => {
      const a = inUnit(x0, y0, z0), b = inUnit(x1, y1, z1);
      return box(a[0], b[0], a[1], b[1], a[2], b[2], material, part);
    };
    const rod = (points, radius, material, part = 'core') => pipe(points.map((p) => inUnit(...p)), radius * UNIT_SCALE, material, part);
    const LAYERS = [[180, false], [60, true], [-60, false], [-180, true]];  // [z, fresh]

    // Centerline of each stream: [x, y, z, half width, spread of the layers]
    const freshRows = [
      [1400, 640, 0, 55, 0.2], [1400, 300, 0, 55, 0.2], [1330, 170, 0, 55, 0.2], [1200, 145, 0, 60, 0.3],
      [1100, 200, 0, 75, 0.6], [1095, 300, 0, 95, 0.9], [1085, 420, 0, 110, 1],
      [1015, 520, 0, 115, 1], [930, 610, 0, 85, 0.8], [905, 760, 0, 55, 0.3],
      [900, 900, 0, 55, 0.2], [760, 1050, -80, 55, 0.2], [612, 920, -162, 55, 0.2], [600, 790, -162, 55, 0.2],
      [488, 660, -190, 60, 0.2], [370, 460, -262, 45, 0.05], [230, 300, -262, 45, 0.05], [110, 230, -170, 45, 0.2],
      [130, 180, -20, 55, 0.6], [219, 220, 0, 90, 1], [330, 290, 0, 135, 1], [394, 370, 0, 135, 1], [504, 455, 0, 80, 1],
      [500, 575, -150, 45, 0.3], [362, 625, -225, 45, 0.1], [180, 690, -190, 45, 0.2], [117, 830, -162, 55, 0.2], [117, 1130, -162, 55, 0.2]
    ];
    const staleRows = [
      [117, 1130, 118, 55, 0.2], [117, 840, 118, 55, 0.2], [150, 740, 110, 60, 0.3], [235, 640, 70, 75, 0.6],
      [220, 455, 0, 90, 1], [330, 370, 0, 135, 1], [394, 290, 0, 135, 1], [505, 220, 0, 90, 1],
      [612, 190, 50, 55, 0.4], [650, 400, 118, 45, 0.2], [610, 820, 118, 55, 0.2], [607, 1130, 118, 55, 0.2]
    ];
    // Where along each centerline the air changes temperature
    const FRESH_STOPS = [[6, 'outdoor'], [8, 'tempered'], [19, 'tempered'], [22, 'supply']];
    const STALE_STOPS = [[4, 'stale'], [7, 'exhaust']];
    LAYERS.forEach(([z, fresh], layer) => {
      const rows = fresh ? freshRows : staleRows, last = rows.length - 1, STEPS = last * 8;
      const center = new THREE.CatmullRomCurve3(rows.map((row) => v(row[0], row[1], row[2] + z * row[4])), false, 'centripetal');
      const edge = (across) => Array.from({ length: STEPS + 1 }, (_, i) => {
        const f = i / STEPS, k = Math.min(last - 1, Math.floor(f * last)), along = f * last - k;
        const half = (rows[k][3] + (rows[k + 1][3] - rows[k][3]) * along) * UNIT_SCALE;
        const tangent = center.getTangent(f);
        const side = new THREE.Vector3(tangent.y, -tangent.x, 0).normalize();
        return center.getPoint(f).addScaledVector(side, half * across);
      });
      const left = edge(-1), right = edge(1);
      const positions = [], index = [];
      for (let i = 0; i <= STEPS; i++) {
        positions.push(...left[i].toArray(), ...right[i].toArray());
        if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      }
      const count = positions.length / 3;
      const band = new THREE.BufferGeometry();
      band.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      band.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));
      band.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
      band.setIndex(index);
      add(new THREE.Mesh(band, M.airBand), 'core');
      core.bands.push({ band, stops: fresh ? FRESH_STOPS : STALE_STOPS, last });
      [-0.6, 0.6].forEach((across, lane) => {
        const route = new THREE.CatmullRomCurve3(edge(across).filter((_, i) => i % 4 === 0));
        const length = route.getLength(), beads = Math.round(length / 1.1);
        for (let i = 0; i < beads; i++) {
          const bead = add(new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 14), fresh ? M.freshArrow : M.staleArrow), 'core');
          bead.renderOrder = 2;
          core.beads.push({ bead, route, speed: 0.75 / length, offset: (i + lane * 0.5 + layer * 0.25) / beads });
        }
      });
    });

    // Exchanger: a membrane between each pair of layers
    const hexagon = [[463, 540], [546, 370], [463, 90], [261, 90], [178, 370], [261, 540]];
    [240, 120, 0, -120, -240].forEach((z) => {
      const sheet = new THREE.Mesh(new THREE.ExtrudeGeometry(
        new THREE.Shape(hexagon.map(([x, y]) => { const p = inUnit(x, y, 0); return new THREE.Vector2(p[0], p[1]); })), { depth: 0.015, bevelEnabled: false }
      ), M.membraneSheet);
      sheet.position.z = inUnit(0, 0, z)[2];
      add(sheet, 'core');
      rod([...hexagon, hexagon[0]].map(([x, y]) => [x, y, z]), 5, M.white);
    });
    // Heat and water vapor crossing the three membranes between the streams
    for (let i = 0; i < 42; i++) {
      const heat = i % 2 === 0, gap = Math.floor(i / 2) % 3;
      const dot = add(new THREE.Mesh(new THREE.SphereGeometry(heat ? 0.05 : 0.042, 12, 8), heat ? M.heatDot : M.vaporDot), 'core');
      dot.renderOrder = 2;
      dot.position.copy(v(262 + ((i * 0.618) % 1) * 200, 200 + ((i * 0.383) % 1) * 260, 0));
      const pair = [LAYERS[gap], LAYERS[gap + 1]].map(([z, fresh]) => [inUnit(0, 0, z)[2], fresh]);
      core[heat ? 'heat' : 'vapor'].push({
        dot, fresh: pair.find(([, f]) => f)[0], stale: pair.find(([, f]) => !f)[0], offset: (i * 0.29) % 1
      });
    }

    // Two cabinets on floor stands: solid backs, clear sides
    [[0, 725, 810, 285], [735, 1217, 760, 259]].forEach(([x0, x1, top, deep]) => {
      slab(x0, x1, 0, top, -deep - 12, -deep, M.metal);
      [[x0, x1, 0, 8], [x0, x1, top - 8, top], [x0, x0 + 8, 0, top], [x1 - 8, x1, 0, top]]
        .forEach(([a, b, c, d]) => slab(a, b, c, d, -deep, deep, M.clearCase));
      [-deep, deep].forEach((z) => rod([[x0, 0, z], [x1, 0, z], [x1, top, z], [x0, top, z], [x0, 0, z]], 8, M.white));
      [[x0, 0], [x1, 0], [x1, top], [x0, top]].forEach(([x, y]) => rod([[x, y, -deep], [x, y, deep]], 8, M.white));
      [-deep + 40, deep - 40].forEach((z) => rod([[x0 + 30, 0, z], [x0 + 30, -340, z], [x1 - 30, -340, z], [x1 - 30, 0, z]], 11, M.charcoal));
      // Cover with the front on
      slab(x0 - 4, x1 + 4, -4, top + 4, -deep - 14, deep, M.metal, 'covers');
      slab(x0 - 4, x1 + 4, -4, top + 4, deep, deep + 16, M.white, 'covers');
    });
    slab(130, 595, 560, 816, 285, 306, M.charcoal, 'covers');
    slab(150, 575, 215, 560, 285, 303, M.metal, 'covers');
    slab(890, 1090, 300, 345, 259, 285, M.charcoal, 'covers');
    // Control panel
    slab(312, 412, 650, 800, 130, 270, M.charcoal);
    slab(324, 400, 700, 785, 270, 273, M.clearCase);

    // Ducts, open at the ends
    const duct = (points, radius) => {
      const path = new THREE.CatmullRomCurve3(points.map((p) => v(...p)), false, 'centripetal');
      add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, radius * UNIT_SCALE, 28), M.clearCase), 'core');
    };
    [[117, -162], [117, 118], [607, 118]].forEach(([x, z]) => duct([[x, 810, z], [x, 1130, z]], 80));
    duct([[905, 760, 0], [900, 900, 0], [760, 1050, -80], [612, 920, -162], [607, 810, -162]], 85);
    duct([[1217, 145, 0], [1330, 170, 0], [1400, 300, 0], [1400, 640, 0]], 90);

    // Filters
    const tilted = (x, y, width, thick, deep, angle, material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(width * UNIT_SCALE, thick * UNIT_SCALE, deep * UNIT_SCALE), material);
      m.position.copy(v(x, y, 0));
      m.rotation.z = angle;
      return add(m, 'core');
    };
    tilted(225, 665, 190, 26, 520, 0.87, M.filter);
    tilted(499, 665, 190, 26, 520, -0.87, M.filter);
    slab(985, 1205, 290, 304, -235, 235, M.filter);
    slab(743, 985, 288, 298, -250, 250, M.white);  // shelf over the pump
    slab(980, 990, 8, 290, -250, 250, M.white);

    // Coil: the ground loop's coolant runs back and forth across the airstream
    const coil = [];
    for (let i = 0; i < 9; i++) {
      const x = 904 + i * 30, y = 320 + i * 48, z = i % 2 ? 200 : -200;
      coil.push([x, y, z], [x, y, -z]);
    }
    rod(coil, 11, M.coolant);
    tilted(1024, 512, 440, 46, 440, 1.01, M.membraneSheet);
    // Coolant comes in low, through the pump and coil, and leaves at the top.
    const end = coil[coil.length - 1];
    rod([[1300, -340, 190], [1300, 60, 190], [1217, 60, 190], [860, 60, 190], [860, 200, 190], [860, 320, 190], [860, 320, -200], coil[0]], 13, M.coolant);
    rod([end, [1180, end[1], 190], [1260, end[1], 190], [1260, -340, 190]], 13, M.coolant);
    slab(825, 895, 150, 235, 130, 235, M.charcoal);  // pump

    // A fan on each side at the bottom
    [110, 612].forEach((x) => {
      const housing = add(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.6, 32, 1, true), M.clearCase), 'core');
      housing.position.copy(v(x, 190, 0));
      housing.rotation.z = Math.PI / 2;
      const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 20), M.charcoal), 'core');
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.035), M.charcoal);
        blade.position.set(0.36 * Math.cos(a), 0, 0.36 * Math.sin(a));
        blade.rotation.y = -a + 0.5;
        hub.add(blade);
      }
      hub.position.copy(v(x, 190, 0));
      core.fans.push(hub);
    });
  }
  const UP = new THREE.Vector3(0, 1, 0);
  let blown = 0;
  function moveAir() {
    core.beads.forEach(({ bead, route, speed, offset }) => {
      const f = (offset + blown * speed) % 1;
      route.getPointAt(f, bead.position);
      bead.quaternion.setFromUnitVectors(UP, route.getTangentAt(f));
    });
    core.fans.forEach((hub) => { hub.rotation.set(blown * 5, 0, Math.PI / 2); });
    // Heat goes to the cooler stream, and vapor to the drier one.
    const summer = air.outdoor > INDOOR;
    [[core.heat, air.tempered < INDOOR], [core.vapor, !summer]].forEach(([dots, toFresh]) => dots.forEach(({ dot, stale, fresh, offset }) => {
      const f = (offset + blown * 0.22) % 1;
      dot.position.z = toFresh ? stale + (fresh - stale) * f : fresh + (stale - fresh) * f;
    }));
  }
  const CORE_FRIGID = new THREE.Color('#123f94'), CORE_HOT = new THREE.Color('#a81c1c');
  const CORE_COLD = new THREE.Color('#2f7fd6'), CORE_MILD = new THREE.Color('#d9dee0'), CORE_WARM = new THREE.Color('#e0622a');
  function coreColor(t, color) {
    if (t < 30) color.lerpColors(CORE_FRIGID, CORE_COLD, Math.max(0, t / 30));
    else if (t < 50) color.lerpColors(CORE_COLD, CORE_MILD, (t - 30) / 20);
    else if (t < 70) color.lerpColors(CORE_MILD, CORE_WARM, (t - 50) / 20);
    else color.lerpColors(CORE_WARM, CORE_HOT, Math.min(1, (t - 70) / 25));
  }
  function paintCore() {
    const c = new THREE.Color(), now = { ...air, stale: INDOOR };
    core.bands.forEach(({ band, stops, last }) => {
      const colors = band.attributes.color, rows = colors.count / 2 - 1;
      for (let i = 0; i < colors.count; i++) {
        const row = Math.floor(i / 2) / rows * last;
        const next = stops.findIndex(([at]) => at > row);
        let t = now[stops[next < 0 ? stops.length - 1 : next][1]];
        if (next > 0) {
          const [from, before] = stops[next - 1];
          t = now[before] + (t - now[before]) * (row - from) / (stops[next][0] - from);
        }
        coreColor(t, c);
        colors.setXYZ(i, c.r, c.g, c.b);
      }
      colors.needsUpdate = true;
    });
    // Fewer dots when there is less heat to trade
    const share = Math.min(1, Math.abs(INDOOR - air.tempered) / 30);
    core.heat.forEach(({ dot }, i) => { dot.scale.setScalar(i < Math.max(3, share * core.heat.length) ? 1 : 0.001); });
  }

  // ---- The old house ---------------------------------------------------------------------
  // Drawn from photos on its real footprint, already cut at the same place as the
  // new house. The street end is a separate part so it can be lifted away.
  const oldAir = [];
  {
    const CUT = SECTIONS.capX - 0.03, N = OLD.z0, SO = OLD.z1, MID = (N + SO) / 2;
    const JOINT = 29, BACK = 17, FLOOR = 1, UPPER = 10;
    const vinyl = canvasTexture(64, (g, s) => {
      g.fillStyle = '#f3f4f2'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#c3c9cb'; g.fillRect(0, s - 9, s, 9);
    }, 1, 1 / 0.5);
    const stones = canvasTexture(256, (g, s) => {
      g.fillStyle = '#4b463f'; g.fillRect(0, 0, s, s);
      const tones = ['#a39a8b', '#8f877a', '#b5ac9b', '#7f796e', '#9c8f7c'];
      for (let row = 0; row < 5; row++) {
        for (let k = -1; k < 4; k++) {
          const w = s / 4, h = s / 5, x = k * w + (row % 2 ? w / 2 : 0);
          g.fillStyle = tones[(row * 3 + k * 2 + 7) % 5];
          g.beginPath();
          g.roundRect(x + 5, row * h + 5, w - 9 - (row + k + 5) % 3 * 4, h - 9, 13);
          g.fill();
        }
      }
    }, 1 / 4, 1 / 3.4);
    const shingles = canvasTexture(64, (g, s) => {
      g.fillStyle = '#565d62'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#41474b'; g.fillRect(0, 0, s, 6); g.fillRect(0, 0, 4, s);
    }, 1, 1.4);
    const siding = mat({ map: vinyl }), stone = mat({ map: stones }), roof = mat({ map: shingles });
    const plank = mat({ color: '#b08d62' }), stud = mat({ color: '#a8743c' }), plaster = mat({ color: '#e9e2d2', side: THREE.DoubleSide });
    const batt = mat({ color: '#e8b8b0' }), dark = mat({ color: '#2c3a46' }), bead = mat({ color: '#efd94c' }), boards = mat({ color: '#8b5f38' });

    // Extrude a shape drawn in [x, y] along z, or one drawn in [z, y] along x.
    const shapeOf = (points, holes = []) => {
      const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
      holes.forEach(([a0, a1, b0, b1]) => s.holes.push(new THREE.Path([[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => new THREE.Vector2(a, b)))));
      return s;
    };
    const alongZ = (points, z0, z1, material, part, holes) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shapeOf(points, holes), { depth: z1 - z0, bevelEnabled: false }), material);
      m.position.z = z0;
      return add(m, part);
    };
    const alongX = (points, x0, x1, material, part, holes = []) => {
      const g = new THREE.ExtrudeGeometry(shapeOf(points.map(([z, y]) => [-z, y]), holes.map(([z0, z1, y0, y1]) => [-z1, -z0, y0, y1])), { depth: x1 - x0, bevelEnabled: false });
      g.rotateY(Math.PI / 2);
      const m = new THREE.Mesh(g, material);
      m.position.x = x0;
      return add(m, part);
    };
    const rect = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];

    // Windows on the north side, facing the new house: [x0, x1, y0, y1]
    const lower = [[24, 27.4, 4.4, 8.2], [39.6, 41.8, 3.8, 8.4]], upper = [[19.6, 22, 10.6, 13.2], [27.2, 28.8, 10.6, 13.2], [39, 41.4, 10.8, 14]];
    const front = [[49.6, 51.8, 3.8, 8.4]];
    const holes = [...lower, ...upper];
    const within = (list, a, b) => list.filter(([x0, x1]) => x0 > a && x1 < b);
    // Walls, from the outside in. Siding and planks stop short of the cut to show the studs.
    const long = (a, b, top, d0, d1, material, part = 'old', north = true, south = true) => {
      if (north) alongZ(rect(a, b, FLOOR - 0.5, top), N + d0, N + d1, material, part, within([...holes, ...front], a, b));
      if (south) alongZ(rect(a, b, FLOOR - 0.5, top), SO - d1, SO - d0, material, part);
    };
    long(BACK, JOINT, 13.5, 0, 0.08, siding);
    long(JOINT, 32.8, 14.5, 0, 0.08, siding, 'old', true, false);
    long(JOINT, CUT, 14.5, 0, 0.08, siding, 'old', false, true);
    long(32.8, CUT, 14.5, 0, 0.08, siding, 'oldFront', true, false);
    long(CUT, OLD.x1, 14.5, 0, 0.08, siding, 'oldFront');
    long(BACK, JOINT, 13.5, 0.08, 0.16, plank);
    long(JOINT, 34.2, 14.5, 0.08, 0.16, plank, 'old', true, false);
    long(JOINT, CUT, 14.5, 0.08, 0.16, plank, 'old', false, true);
    long(BACK, JOINT, 13.5, 0.5, 0.58, plaster);
    long(JOINT, CUT, 14.5, 0.5, 0.58, plaster);
    for (let x = CUT - 0.1; x > 32.4; x -= 1.33) {
      box(x - 0.1, x + 0.1, FLOOR - 0.5, 14.5, N + 0.16, N + 0.5, stud, 'old');
      if (x - 1.23 > 32.4) box(x - 1.23, x - 0.1, FLOOR - 0.5, 14.5, N + 0.38, N + 0.5, batt, 'old');
    }
    box(CUT - 0.2, CUT, FLOOR - 0.5, 14.5, SO - 0.5, SO - 0.16, stud, 'old');

    // Window units with a thin bead of foam as their only seal
    [...lower, ...upper, ...front].forEach(([x0, x1, y0, y1]) => {
      const part = x0 > CUT ? 'oldFront' : 'old', g = 0.09, f = 0.14;
      box(x0, x1, y0, y1, N + 0.3, N + 0.33, dark, part);
      [[x0 - 0.28, x1 + 0.28, y1, y1 + 0.28], [x0 - 0.28, x1 + 0.28, y0 - 0.28, y0], [x0 - 0.28, x0, y0, y1], [x1, x1 + 0.28, y0, y1]]
        .forEach(([a, b, c, d]) => box(a, b, c, d, N - 0.07, N, M.white, part));
      [[x0, x1, y1 - 0.04, y1], [x0, x0 + 0.04, y0, y1], [x1 - 0.04, x1, y0, y1]].forEach(([a, b, c, d]) => box(a, b, c, d, N + 0.12, N + 0.3, bead, part));
      [[x0 + g, x1 - g, y1 - g - f, y1 - g], [x0 + g, x1 - g, y0, y0 + f], [x0 + g, x0 + g + f, y0, y1 - g], [x1 - g - f, x1 - g, y0, y1 - g], [x0 + g, x1 - g, (y0 + y1) / 2 - 0.06, (y0 + y1) / 2 + 0.06]]
        .forEach(([a, b, c, d]) => box(a, b, c, d, N + 0.1, N + 0.32, M.white, part));
    });

    // Gable roofs: the street end was a little taller.
    const slope = 9.5 / (MID - N);
    const gable = (eave, drop, out) => {  // outline of the roof, lowered by drop, reaching out past the walls
      const e = eave - slope * out - drop, ridge = eave + 9.5 - drop;
      return [[N - out, e], [MID, ridge], [SO + out, e]];
    };
    const roofOver = (eave, x0, x1, part) => {
      const layer = (d0, d1, out, material) => alongX([...gable(eave, d0, out), ...gable(eave, d1, out).reverse()], x0, x1, material, part);
      layer(-0.55, -0.35, 1, roof);
      layer(-0.35, -0.2, 1, M.white);
      layer(-0.2, 0.35, 0, stud);
      layer(0.35, 0.45, -0.5, plaster);
    };
    roofOver(13.5, BACK - 0.8, JOINT, 'old');
    roofOver(14.5, JOINT - 0.4, CUT, 'old');
    roofOver(14.5, CUT, OLD.x1 + 1, 'oldFront');
    const end = (eave) => [[N, FLOOR - 0.5], [N, eave], [MID, eave + 9.5], [SO, eave], [SO, FLOOR - 0.5]];
    alongX(end(13.5), BACK, BACK + 0.16, siding, 'old', [[38, 40.2, 12.6, 15.6]]);
    box(BACK + 0.06, BACK + 0.1, 12.6, 15.6, 38, 40.2, dark, 'old');
    // Street end: door on the left, big window on the right, a pair of windows upstairs
    const street = [[47.6, 50.7, FLOOR, 8], [37.6, 42.8, 3.4, 8.4], [41, 45.8, 11.6, 16]];
    alongX(end(14.5), OLD.x1 - 0.16, OLD.x1, siding, 'oldFront', street);
    street.forEach(([z0, z1, y0, y1], i) => {
      box(OLD.x1 - 0.12, OLD.x1 - 0.08, y0, y1, z0, z1, i ? dark : boards, 'oldFront');
      [[z0 - 0.3, z1 + 0.3, y1, y1 + 0.3], [z0 - 0.3, z0, y0, y1], [z1, z1 + 0.3, y0, y1], ...(i ? [[z0 - 0.3, z1 + 0.3, y0 - 0.3, y0]] : []), ...(i === 2 ? [[43.2, 43.6, y0, y1]] : [])]
        .forEach(([a, b, c, d]) => box(OLD.x1 - 0.1, OLD.x1 + 0.07, c, d, a, b, M.white, 'oldFront'));
    });
    box(OLD.x1, OLD.x1 + 4, GRADE, FLOOR - 0.2, 46.6, 51.6, M.concrete, 'oldFront');

    // The patio that became an office
    const lean = [[OLD.x0, GRADE], [BACK, GRADE], [BACK, 12], [OLD.x0, 8.2]], side = [9, 11, 3.6, 6.8], wide = [39, 45.4, 3.8, 6.8];
    alongZ(lean, N, N + 0.16, siding, 'old', [side]);
    alongZ(lean, SO - 0.16, SO, siding, 'old');
    alongX(rect(N, SO, GRADE, 8.2), OLD.x0, OLD.x0 + 0.16, siding, 'old', [wide]);
    box(side[0], side[1], side[2], side[3], N + 0.08, N + 0.12, dark, 'old');
    box(OLD.x0 + 0.08, OLD.x0 + 0.12, wide[2], wide[3], wide[0], wide[1], dark, 'old');
    alongZ([[OLD.x0 - 1, 7.95], [BACK, 12.1], [BACK, 12.45], [OLD.x0 - 1, 8.3]], N - 0.5, SO + 0.5, roof, 'old');

    // Floors and ceiling
    [[FLOOR - 0.9, FLOOR], [UPPER - 0.9, UPPER]].forEach(([y0, y1]) => {
      box(BACK, CUT, y1 - 0.12, y1, N + 0.58, SO - 0.58, boards, 'old');
      for (let x = CUT - 0.1; x > BACK; x -= 1.33) box(x - 0.09, x + 0.09, y0, y1 - 0.12, N + 0.3, SO - 0.3, stud, 'old');
    });
    box(BACK, CUT, 18, 18.12, N + 3.7, SO - 3.7, plaster, 'old');
    box(BACK, CUT, 18.12, 18.45, N + 4, SO - 4, batt, 'old');

    // Stacked stone foundation. Only the middle third had a basement, with dirt
    // crawl spaces sealed off in front of and behind it.
    const BOTTOM = -7, REAR = 22;
    alongX(rect(N - 0.1, N + 1.5, BOTTOM, FLOOR - 0.5), REAR, CUT, stone, 'old');
    alongX(rect(SO - 1.5, SO + 0.1, BOTTOM, FLOOR - 0.5), REAR, CUT, stone, 'old');
    alongX(rect(N - 0.1, SO + 0.1, GRADE - 0.2, FLOOR - 0.5), BACK, REAR, stone, 'old');
    alongX(rect(N + 1.5, SO - 1.5, BOTTOM, FLOOR - 0.5), REAR, REAR + 1.5, stone, 'old');
    alongX(rect(N - 0.1, SO + 0.1, GRADE - 0.2, FLOOR - 0.5), CUT, OLD.x1 - 0.05, stone, 'oldFront');
    box(REAR, CUT, BOTTOM - 0.3, BOTTOM, N, SO, M.concrete, 'old');
    // Furnace, ducts, and the air conditioner beside the back corner
    box(28, 30.4, BOTTOM, -2, 44, 46.2, M.metal, 'old');
    box(28.6, 29.8, -2, -0.9, 44.5, 45.7, M.metal, 'old');
    box(REAR + 1.5, CUT - 1.5, -1.5, -0.4, 44.3, 45.9, M.metal, 'old');
    box(18, 20.8, GRADE, 2.4, 31, 33.8, M.metal, 'old');
    for (let y = -0.1; y < 2.2; y += 0.3) box(17.95, 20.85, y, y + 0.1, 30.95, 33.85, dark, 'old');

    // Ground, open where the basement is
    [[G.y0, GRADE - 0.15, M.earth], [GRADE - 0.15, GRADE, M.lawn]].forEach(([y0, y1, m]) => {
      box(G.x0, CUT, y0, y1, D - e, N - 0.1, m, 'oldGround');
      box(G.x0, CUT, y0, y1, SO + 0.1, G.z1, m, 'oldGround');
      box(G.x0, REAR, y0, Math.min(y1, GRADE - 0.15), N - 0.1, SO + 0.1, M.earth, 'oldGround');
      if (m === M.lawn) box(G.x0, OLD.x0, y0, y1, N - 0.1, SO + 0.1, m, 'oldGround');
      box(CUT, G.x1, y0, y1, D - e, G.z1, m, 'oldFront');
    });
    if (G.y0 < BOTTOM - 0.3) box(REAR, CUT, G.y0, BOTTOM - 0.3, N - 0.1, SO + 0.1, M.earth, 'oldGround');
    alongX([[N + 0.58, FLOOR], [N + 0.58, 13.5], [MID, 22.5], [SO - 0.58, 13.5], [SO - 0.58, FLOOR]], BACK + 0.16, BACK + 0.22, plaster, 'old', [[38, 40.2, 12.6, 15.6]]);

    // Drafts: cold air is drawn in low down and warm air leaks out at the top.
    const cold = mat({ color: '#1f7fe0', emissive: '#0b3f86' }), warm = mat({ color: '#ff7a1a', emissive: '#a33c00' });
    const draft = (points, material) => {
      const route = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)));
      const length = route.getLength(), count = Math.round(length / 2.6);
      for (let i = 0; i < count; i++) {
        oldAir.push({ arrow: add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 14), material), 'oldAir'), route, length, offset: i / count });
      }
    };
    const both = (points, material) => [points, points.map(([x, y, z]) => [x, y, 2 * MID - z])].forEach((q) => draft(q, material));
    [36.4, 31, 25].forEach((x) => both([[x, 0.2, N - 4], [x, 0.1, N], [x, -0.8, N + 3], [x, -4, N + 5.5]], cold));
    both([[36.4, 5, N - 4], [36.4, 5, N], [36.4, 4, N + 4], [36.4, 3.2, N + 6]], cold);
    both([[36.4, 12.4, N - 4], [36.4, 12.4, N], [36.4, 12, N + 4], [36.4, 12.6, N + 6]], cold);
    [24, 27.4, 25.7].forEach((x) => draft([[x, 7, N - 4], [x, 6.8, N], [x, 5, N + 4], [x, 4, N + 7]], cold));
    [36, 30, 22].forEach((x) => both([[x, 14.5, MID - 0.8], [x, 18, MID - 1.5], [x, 21.5, MID - 3], [x, 26.5, MID - 5]], warm));
  }
  let drifted = 0;
  function moveDrafts() {
    oldAir.forEach(({ arrow, route, length, offset }) => {
      const f = (offset + drifted * 1.8 / length) % 1;
      route.getPointAt(f, arrow.position);
      arrow.quaternion.setFromUnitVectors(UP, route.getTangentAt(f));
      arrow.scale.setScalar(Math.max(0.01, Math.min(1, f * 6, (1 - f) * 6)));  // fade at the ends
    });
  }
  moveDrafts();

  // ---- Inside the window ---------------------------------------------------------------
  const heatPictures = {};
  {
    const DEEP = 15;  // inches of window behind the cut
    const colors = {
      cedar: '#d6924e', fiberboard: '#8a5a2e', timber: '#d9a866', web: '#c39a5f', mineralWool: '#b9b36a', cellulose: '#6b8f3c',
      sheath: '#d8b98a', drywall: '#ece9e2', foam: '#f0cf72', metal: '#4a525b', white: '#ffffff', frameWood: '#c98f4f',
      frameCore: '#f7dc8c', gasket: '#15181b', spacer: '#d0560f'
    };
    const solids = {};
    Object.entries(colors).forEach(([name, color]) => { solids[name] = mat({ color }); });
    const paneEdge = mat({ color: '#3f8f8a' }), film = mat({ color: '#e9a53a', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const pane = mat({ color: '#bfe3e0', transparent: true, opacity: 0.2, depthWrite: false });
    const block = (points, z0, z1, material) => {
      const shape = new THREE.Shape(points.map(([x, y]) => { const p = inSlice(x, y); return new THREE.Vector2(p[0], p[1]); }));
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: (z1 - z0) * SLICE_SCALE, bevelEnabled: false }), material);
      m.position.z = inSlice(0, 0, z0)[2];
      return add(m, 'slice');
    };
    WINDOW_PARTS.forEach(({ material, points }) => {
      if (material === 'argon') return;
      if (material === 'pane') {
        block(points, -DEEP, -0.1, pane);
        block(points, -0.1, 0, paneEdge);
      } else {
        block(points, -DEEP, 0, solids[material]);
      }
    });
    // Coatings on the inner faces of the outer and inner panes
    [10.64, 12.16].forEach((x) => block([[x - 0.01, 4.05], [x + 0.01, 4.05], [x + 0.01, GLASS_TOP], [x - 0.01, GLASS_TOP]], -DEEP, 0, film));

    // Calculated temperatures, laid over the cut
    const { x0, x1, y0, y1 } = HEAT_PICTURE;
    ['insulating', 'aluminum'].forEach((name) => {
      const map = new THREE.TextureLoader().load(`img/window-${name}.png`, () => invalidate());
      map.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * SLICE_SCALE, (y1 - y0) * SLICE_SCALE),
        new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
      m.position.set(...inSlice((x0 + x1) / 2, (y0 + y1) / 2, 0.04));
      m.renderOrder = 3;
      heatPictures[name] = add(m, 'sliceHeat');
    });
  }

  // ---- Shower heat recovery ------------------------------------------------------------
  // The drain runs down through a coil of incoming cold water, which goes on to
  // the water heater. Each flow is a route that beads travel along.
  const flows = [];
  {
    const x = 4.8, z = 2.6;
    const coil = [];
    for (let i = 0; i <= 24 * 12; i++) {  // 24 turns over six feet
      const a = i / 12 * Math.PI * 2;
      coil.push([x + 0.34 * Math.cos(a), 1.5 + 6 * i / 288, z + 0.34 * Math.sin(a)]);
    }
    const cold = [[7.5, -3, z], [7.5, 1.5, z], coil[0]];
    const warmed = [coil[coil.length - 1], [x + 0.34, 7.9, z], [3.2, 7.9, z], [3.2, 5.4, z]];
    const hot = [[2.4, 5.4, 2.3], [2.4, 17, 2.3], [x, 17, 2.3], [x, 17, 2.8]];
    pipe(cold, 0.11, M.coldWater, 'shower');
    pipe(warmed, 0.11, M.warmWater, 'shower');
    pipe(hot, 0.11, M.hotWater, 'shower');
    pipe([[x, 10.3, z], [x, 7.5, z]], 0.2, M.hotWater, 'shower');
    pipe([[x, 7.5, z], [x, 1.5, z]], 0.2, M.copper, 'shower');
    pipe([[x, 1.5, z], [x, -3, z], [-6, -3, z]], 0.2, M.drained, 'shower');
    // The coil shifts from cold to warm as it climbs
    for (let i = 0; i < 24; i++) {
      const m = mat({});
      m.color.lerpColors(M.coldWater.color, M.warmWater.color, i / 23);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.11, 8, 24), m);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 1.5 + (i + 0.5) / 4, z);
      add(ring, 'shower');
    }
    const cylinder = (r, h, px, y, pz, m) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), m);
      c.position.set(px, y, pz);
      add(c, 'shower');
    };
    cylinder(0.85, 5, 2.8, 2.5, 2.5, M.white);
    cylinder(0.87, 0.5, 2.8, 5.1, 2.5, M.charcoal);
    cylinder(0.4, 0.1, x, 16.9, 2.8, M.charcoal);
    box(3.3, 6.3, FLOOR2, FLOOR2 + 0.2, 1.7, 4.5, M.white, 'shower');

    [
      { route: [...cold, ...coil, ...warmed], count: 46, size: 0.17, material: M.white },
      { route: hot, count: 9, size: 0.17, material: M.white },
      { route: [[x, 10.3, z], [x, -3, z], [-6, -3, z]], count: 14, size: 0.26, material: M.white },
      ...[-0.25, 0, 0.25].map((d) => (
        { route: [[x + d, 16.8, 2.8 + d / 2], [x + d * 2.5, FLOOR2 + 0.2, 2.8 + d]], count: 8, size: 0.07, material: M.hotWater }
      ))
    ].forEach(({ route, count, size, material }) => {
      const points = route.map((p) => new THREE.Vector3(...p));
      const at = [0];
      for (let i = 1; i < points.length; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1]));
      const shape = new THREE.SphereGeometry(size, 10, 8);
      const beads = Array.from({ length: count }, () => add(new THREE.Mesh(shape, material), 'flow'));
      flows.push({ points, at, beads });
    });
  }
  let travelled = 0;
  function moveBeads() {
    flows.forEach(({ points, at, beads }) => {
      const total = at[at.length - 1];
      beads.forEach((bead, i) => {
        const d = (travelled + i * total / beads.length) % total;
        let k = 1;
        while (at[k] < d) k++;
        bead.position.lerpVectors(points[k - 1], points[k], (d - at[k - 1]) / (at[k] - at[k - 1] || 1));
      });
    });
  }

  // ---- Light -----------------------------------------------------------------------
  const ambient = new THREE.HemisphereLight('#ffffff', '#b9b3a6', 2.1);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff3df', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 260 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.target.position.set(24, 0, 18);
  scene.add(sun, sun.target);
  function aimSun(x, y, z) {
    sun.position.set(x, y, z).normalize().multiplyScalar(120).add(sun.target.position);
  }

  // ---- Camera ------------------------------------------------------------------------
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;   // the wheel should scroll the page
  controls.enablePan = false;
  controls.enableDamping = !reduceMotion;
  controls.minDistance = 14;
  controls.maxDistance = 220;
  controls.maxPolarAngle = Math.PI * 0.52;
  canvas.style.touchAction = 'pan-y';  // vertical swipes still scroll the page

  let queued = false;
  function invalidate() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }
  let move = null, last = 0;
  const shades = {};
  Object.keys(blinds).forEach((side) => { shades[side] = { lowered: 0, tilt: 0, down: false, tiltGoal: 0 }; });
  function frame(now) {
    queued = false;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    if (move) {
      move.t = Math.min(1, move.t + dt / 1.1);
      const k = move.t * move.t * (3 - 2 * move.t);
      controls.target.lerpVectors(move.target0, move.target1, k);
      // Swing around the house instead of cutting through it.
      const s = move.s0, e1 = move.s1;
      camera.position.setFromSphericalCoords(
        s.radius + (e1.radius - s.radius) * k, s.phi + (e1.phi - s.phi) * k, s.theta + (e1.theta - s.theta) * k
      ).add(controls.target);
      if (move.t === 1) move = null; else busy = true;
    }
    Object.entries(shades).forEach(([side, s]) => {
      const goal = s.down ? 1 : 0;
      if (s.lowered === goal && s.tilt === s.tiltGoal) return;
      const step = reduceMotion ? 2 : dt / 1.2;
      const toward = (v, to) => v + Math.min(step, Math.max(-step, to - v));
      s.lowered = toward(s.lowered, goal);
      s.tilt = toward(s.tilt, s.tiltGoal);
      if (Math.abs(s.tilt - s.tiltGoal) < 1e-4) s.tilt = s.tiltGoal;
      placeSlats(side, s.lowered, s.tilt);
      busy = busy || s.lowered !== goal || s.tilt !== s.tiltGoal;
    });
    if (playing) {
      const box = stage.getBoundingClientRect();
      if (current !== playing || box.bottom <= 0 || box.top >= innerHeight) {
        play(null);
      } else {
        setHour(playing, (days[playing].hour + dt * 24 / 20) % 24);  // a day in 20 seconds
        busy = true;
      }
    }
    if (step >= 0 && traced < airSteps[step][0] && current === 'air') {
      traced = Math.min(airSteps[step][0], traced + dt * 6);
      drawAirLine(traced);
      busy = true;
    }
    if (blowing && current === 'core') {
      const box = stage.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight) {
        blown += dt;
        moveAir();
        busy = true;
      }
    }
    if (current.startsWith('old') && current !== 'oldWhole' && !reduceMotion) {
      const box = stage.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight) {
        drifted += dt;
        moveDrafts();
        busy = true;
      }
    }
    if (showering && current === 'shower' && !reduceMotion) {
      const box = stage.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight) {
        travelled += dt * 4;
        moveBeads();
        busy = true;
      }
    }
    controls.update();  // fires "change", which invalidates, while damping
    renderer.render(scene, camera);
    placeLabels();
    if (busy) invalidate();
  }
  controls.addEventListener('change', invalidate);
  let turned = false;  // someone has turned the house since this view opened
  controls.addEventListener('start', () => { move = null; turned = true; });

  function fit() { return Math.max(1, 1.25 / camera.aspect); }
  function goTo(view, instant) {
    const target1 = new THREE.Vector3(...view.at);
    const from = view.fromAfternoon && moment.hour >= AFTERNOON ? view.fromAfternoon : view.from;
    const offset = new THREE.Vector3(...from).sub(target1).multiplyScalar(fit());
    const s1 = new THREE.Spherical().setFromVector3(offset);
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const turn = s1.theta - s0.theta;
    s1.theta = s0.theta + Math.atan2(Math.sin(turn), Math.cos(turn));
    if (instant || reduceMotion) {
      controls.target.copy(target1);
      camera.position.copy(target1).add(offset);
      move = null;
    } else {
      move = { t: 0, target0: controls.target.clone(), target1, s0, s1 };
    }
    invalidate();
  }

  // ---- Labels ---------------------------------------------------------------------------
  let labels = [];
  const labelLayer = stage.querySelector('.model-labels');
  function placeLabels() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const placed = [];
    labels.forEach(({ el, at, left }) => {
      const p = at.clone().project(camera);
      el.hidden = p.z > 1;
      const x = (p.x + 1) / 2 * w;
      el.classList.toggle('flip', Boolean(left && x > el.offsetWidth + 14) || x + el.offsetWidth > w - 4);
      const y = (1 - p.y) / 2 * h;
      el.style.transform = `translate(${x}px, ${y}px)`;
      placed.push({ el, x: el.classList.contains('flip') ? x - el.offsetWidth - 10 : x, y, w: el.offsetWidth + 10 });
    });
    // Nudge overlapping text down; the dots stay on their targets.
    placed.sort((a, b) => a.y - b.y);
    placed.forEach((a, i) => {
      const above = placed.slice(0, i).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w);
      const y = Math.max(a.y, ...above.map((b) => b.textY + 27));
      a.textY = y;
      a.el.firstChild.style.top = `${y - a.y}px`;
    });
  }

  // ---- Views ----------------------------------------------------------------------------
  const seasonButtons = root.querySelectorAll('[data-season]');
  const shadeButton = root.querySelector('.model-shade');
  const sunReadout = root.querySelector('.sun-readout');
  const slider = root.querySelector('#outdoor');
  let season = 'winter';
  const coreButtons = root.querySelectorAll('[data-outdoor]');
  let blowing = !reduceMotion;
  let showering = false;
  let traced = airLength, step = -1;  // step -1 shows the whole line
  let air;

  function setShade(side, down, tilt) {
    shades[side].down = down;
    if (down) shades[side].tiltGoal = tilt;  // keep the tilt while it rises
    invalidate();
  }
  function raiseShades() {
    Object.keys(shades).forEach((side) => setShade(side, false));
  }
  // The noon sun only reaches the south side.
  function setNoonShades(down) {
    raiseShades();
    const a = SUNS[season].angle * Math.PI / 180;
    setShade('S', down, slatTilt([0, Math.sin(a), Math.cos(a)], 'S'));
    shadeButton.textContent = down ? 'Raise the shades' : 'Lower the shades';
  }
  function setSeason(name) {
    season = name;
    seasonButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.season === name)));
    const a = SUNS[name].angle * Math.PI / 180;
    aimSun(0, Math.sin(a), Math.cos(a));
    setNoonShades(SUNS[name].shades === 1);
    sunReadout.textContent = SUNS[name].text;
  }

  const COLD = new THREE.Color('#1f63b8'), MILD = new THREE.Color('#7d9094'), HOT = new THREE.Color('#d0560f');
  function temperatureColor(t, color) {
    if (t < EARTH) color.lerpColors(COLD, MILD, (t + 20) / (EARTH + 20));
    else color.lerpColors(MILD, HOT, (t - EARTH) / (95 - EARTH));
  }
  function setOutdoor(outdoor) {
    air = airTemperatures(outdoor);
    Object.entries({ ...air, stale: INDOOR }).forEach(([name, t]) => {
      temperatureColor(t, M[name].color);
    });
    paintCore();
    moveAir();
    coreButtons.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.outdoor) === outdoor)));
    root.querySelector('.core-readout').textContent = outdoor > INDOOR
      ? `The buried loop has already cooled the incoming air to ${degrees(air.tempered)}, so there is little heat left to trade. The main job now is moisture: some of the humidity in the fresh air crosses into the outgoing air before it can reach the rooms.`
      : `Stale air comes in at ${degrees(INDOOR)} and leaves at ${degrees(air.exhaust)}. The heat it gives up warms the fresh air from ${degrees(air.tempered)} to ${degrees(air.supply)}. Some of its moisture crosses over too, so the house doesn\u2019t dry out in winter.`;
    root.querySelector('.outdoor-value').textContent = degrees(outdoor);
    let text;
    if (outdoor < 45) {
      text = `The coolant loop warms incoming air to ${degrees(air.tempered)}, then heat recovered from the outgoing air brings it to ${degrees(air.supply)}.`;
    } else if (outdoor > 75) {
      text = `The coolant loop cools incoming air to ${degrees(air.tempered)}, then the ERV brings it to ${degrees(air.supply)}, close to the indoor temperature.`;
    } else {
      text = `Little tempering is needed. Fresh air reaches the rooms at ${degrees(air.supply)}.`;
    }
    root.querySelector('.air-readout').textContent = text;
    writeLabels();
    invalidate();
  }
  function writeLabels() {
    labels.forEach(({ el, text }) => {
      el.firstChild.textContent = typeof text === 'function' ? text(VIEWS[current].day ? moment : air) : text;
    });
  }

  // ---- A day in the life -------------------------------------------------------------------
  const days = {};
  const AFTERNOON = 13.5;
  let moment = null;
  let playing = null;
  const LAWN = M.lawn.color.clone(), SNOW = new THREE.Color('#f1f5f8');
  const NIGHT = new THREE.Color('#1b2b45'), DUSK = new THREE.Color('#e2ae90');
  const LOW_SUN = new THREE.Color('#ff9a52'), HIGH_SUN = sun.color.clone();
  const MOONLIGHT = new THREE.Color('#8ea6d6'), DAYLIGHT = ambient.color.clone();
  const LAMPS = new THREE.Color('#ffc66a'), GLASS = M.glass.opacity;
  const ramp = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));

  function setHour(name, hour) {
    const day = days[name];
    day.hour = hour;
    const now = dayAt(name, hour);
    day.write(now);
    if (current !== name) return;
    const crossed = moment && (moment.hour >= AFTERNOON) !== (hour >= AFTERNOON);
    moment = now;
    if (crossed && VIEWS[name].fromAfternoon && !turned) goTo(VIEWS[name]);
    const up = now.elevation;
    const sky = NIGHT.clone().lerp(DUSK, ramp(up, -9, 0)).lerp(new THREE.Color(DAYS[name].sky), ramp(up, 0, 10));
    scene.background = sky;
    if (up > 0) aimSun(...now.sun);
    sun.color.lerpColors(LOW_SUN, HIGH_SUN, ramp(up, 0, 18));
    sun.intensity = 2.8 * ramp(up, 0, 8);
    ambient.color.lerpColors(MOONLIGHT, DAYLIGHT, ramp(up, -6, 6));
    ambient.intensity = 0.7 + 1.1 * ramp(up, -6, 10);
    M.lawn.color.copy(DAYS[name].snow ? SNOW : LAWN);
    // Lamps are on after dark, until bedtime
    const lamps = hour > 5.75 && hour < 22.5 ? 1 - ramp(up, -4, 3) : 0;
    M.glass.emissive.copy(LAMPS).multiplyScalar(lamps * 0.9);
    M.glass.opacity = GLASS + 0.4 * lamps;
    Object.entries(now.shades).forEach(([side, s]) => setShade(side, s.down, s.tilt));
    writeLabels();
    invalidate();
  }
  function clearDay() {
    if (!moment) return;
    moment = null;
    scene.background = null;
    sun.color.copy(HIGH_SUN);
    ambient.color.copy(DAYLIGHT);
    M.lawn.color.copy(LAWN);
    M.glass.emissive.set(0);
    M.glass.opacity = GLASS;
  }
  function play(name) {
    playing = name;
    Object.entries(days).forEach(([key, day]) => { day.button.textContent = key === name ? 'Pause' : 'Play the day'; });
    invalidate();
  }

  root.querySelectorAll('[data-day]').forEach((panel) => {
    const name = panel.dataset.day;
    const make = (tag, className, text) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text) el.textContent = text;
      return el;
    };
    const choose = (hour) => { play(null); show(name); setHour(name, hour); };
    const chart = createChart(name, choose);
    const range = make('input');
    Object.assign(range, { type: 'range', min: 0, max: 23.75, step: 0.25 });
    range.setAttribute('aria-label', 'Time of day');
    range.addEventListener('input', () => choose(Number(range.value)));
    const bar = make('div', 'day-bar');
    const time = make('output', 'day-time');
    const button = make('button', '', 'Play the day');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (playing === name) { play(null); return; }
      show(name);
      play(name);
    });
    bar.append(time, button);
    const story = make('p', 'day-story');
    const facts = make('dl', 'day-facts');
    const values = ['Outdoors', 'Indoors', 'Fresh air after the buried loop', 'Solar from the house roof', 'Heat pump', 'Shades'].map((label) => {
      const row = make('div');
      const value = make('dd');
      row.append(make('dt', '', label), value);
      facts.append(row);
      return value;
    });
    panel.append(bar, chart.svg, range, story, facts,
      make('p', 'model-note', 'This is a simulated clear day, not recorded data. The sun\u2019s position is calculated for Saint Paul.'));
    days[name] = {
      hour: DAYS[name].start, button,
      write(now) {
        range.value = now.hour;
        time.textContent = clock(now.hour);
        range.setAttribute('aria-valuetext', clock(now.hour));
        chart.move(now.hour);
        if (story.textContent !== now.story) story.textContent = now.story;
        [degrees(now.outdoor), degrees(now.indoor), degrees(airTemperatures(now.outdoor).tempered),
          now.solar < 0.05 ? 'None' : `${now.solar.toFixed(1)} kW`, now.heatPump, now.shadesText
        ].forEach((text, i) => { if (values[i].textContent !== text) values[i].textContent = text; });
      }
    };
    days[name].write(dayAt(name, DAYS[name].start));
  });

  const HIDDEN = ['old', 'oldAir', 'oldFront', 'oldGround', 'framing', 'air', 'vent', 'oldHouse', 'core', 'covers', 'slice', 'sliceHeat', 'shower', 'flow', 'capX', 'capAir', 'capY'];
  const coverButton = root.querySelector('.model-covers');
  let current = null;
  function show(name, instant) {
    if (name === current) return;
    current = name;
    turned = false;
    const view = VIEWS[name];
    ghostOpacity = view.ghostOpacity || 0.09;
    ghosts.forEach((g) => { g.opacity = ghostOpacity; });
    controls.minDistance = view.close ? 4 : 14;
    clipX.constant = view.section ? SECTIONS[view.section] : OFF;
    clipY.constant = view.lift ? CUT_Y : OFF;
    Object.keys(parts).forEach((name) => {
      const part = name === 'groundSouth' && !(view.hide || []).includes(name) ? 'ground' : name;
      // three.js only hides on a strict false, so keep this a real boolean.
      const visible = Boolean(!(view.alone && !HIDDEN.includes(part)) && !(view.hide || []).includes(part) &&
        (!HIDDEN.includes(part) || (view.show || []).includes(part) ||
          part === view.section || (part === 'capY' && view.lift)));
      const ghost = (view.ghost || []).includes(part === 'peel' ? 'shell' : part);
      const cap = part.startsWith('cap');
      parts[name].forEach((m) => {
        m.visible = visible && !(m.userData.south && (view.hide || []).includes('groundSouth'));
        m.material = ghost ? ghostOf(m.userData.solid) : m.userData.solid;
        m.castShadow = !ghost && m.userData.solid !== M.glass && !cap && part !== 'oldAir';
        // The half that is sliced away still casts a shadow. Keep it off the cut face.
        m.receiveShadow = (m.castShadow && part !== 'core') || part === 'capY';
      });
    });
    ambient.intensity = view.sun ? 1.5 : 2.1;
    sun.intensity = view.sun ? 3.2 : 2.4;
    if (!view.day) clearDay();
    if (view.sun) {
      setSeason(season);
    } else if (view.day) {
      setHour(name, days[name].hour);
    } else {
      aimSun(...(view.light || [0.6, 0.85, 0.6]));
      raiseShades();
    }
    if (name === 'core') setCovers(false);
    if (name === 'glass') setSlice('materials');
    makeLabels();
    if (name === 'air' || name === 'oldBoth') resetTrace();
    if (name.startsWith('old')) setOldView(name);
    // The side-by-side slice is farther back than the one the line was drawn for.
    airGroup.position.x = name === 'oldBoth' ? SECTIONS.capX - SECTIONS.capAir : 0;
    writeLabels();
    showFlow();
    goTo(view, instant);
  }

  function makeLabels() {
    labelLayer.replaceChildren();
    labels = (VIEWS[current].labels || []).filter(([, , o = {}]) => !(o.inside && covered) && !(o.minor && stage.clientWidth < 500)).map(([text, at, options = {}]) => {
      const el = document.createElement('span');
      el.className = 'model-label';
      el.append(document.createElement('span'));
      labelLayer.append(el);
      return { el, text, left: options.left, at: new THREE.Vector3(...at) };
    });
  }

  const sliceButtons = root.querySelectorAll('[data-slice]');
  function setSlice(mode) {
    VIEWS.glass.labels = SLICE_LABELS[mode];
    Object.entries(heatPictures).forEach(([name, m]) => { m.visible = name === mode; });
    sliceButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.slice === mode)));
    root.querySelector('.slice-readout').textContent = SLICE_TEXT[mode];
  }
  sliceButtons.forEach((b) => b.addEventListener('click', () => {
    show('glass');
    setSlice(b.dataset.slice);
    makeLabels();
    writeLabels();
    invalidate();
  }));

  const oldButtons = root.querySelectorAll('[data-old]');
  const OLD_TEXT = {
    old: 'Blue arrows are cold air and orange arrows are warm air. In winter, warm air rises and escapes at the top of the house, which pulls cold air in through every gap below.',
    oldWhole: 'The house was long and narrow, with one end facing the street. The office at the back started out as a patio. Only the middle third had a basement. The crawl spaces on either side were bare dirt.',
    oldBoth: 'Both houses are cut at the same spot and drawn at the same scale. The new walls are more than twice as thick, and the red line shows the airtight layer the old house never had.'
  };
  let oldView = 'old';
  function setOldView(name) {
    oldView = name;
    oldButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.old === name)));
    root.querySelector('.old-readout').textContent = OLD_TEXT[name];
  }
  oldButtons.forEach((b) => b.addEventListener('click', () => show(b.dataset.old)));

  let covered = false;
  function setCovers(on) {
    covered = on;
    parts.covers.forEach((m) => { m.visible = on; });
    coverButton.textContent = on ? 'Take the covers off' : 'Put the covers on';
  }

  const airGroup = new THREE.Group();
  scene.add(airGroup);
  parts.air.forEach((m) => airGroup.add(m));

  function showFlow() {
    const on = showering && current === 'shower';
    if (on) moveBeads();
    parts.flow.forEach((m) => { m.visible = on; });
    invalidate();
  }

  seasonButtons.forEach((b) => b.addEventListener('click', () => {
    show('sun');
    setSeason(b.dataset.season);
  }));
  shadeButton.addEventListener('click', () => {
    show('sun');
    setNoonShades(!shades.S.down);
  });
  coreButtons.forEach((b) => b.addEventListener('click', () => {
    show('core');
    slider.value = b.dataset.outdoor;
    setOutdoor(Number(slider.value));
  }));
  coverButton.addEventListener('click', () => {
    show('core');
    setCovers(!covered);
    makeLabels();
    writeLabels();
    invalidate();
  });
  const airButton = root.querySelector('.model-air');
  function setBlowing(on) {
    blowing = on;
    airButton.textContent = on ? 'Pause the air' : 'Move the air';
    invalidate();
  }
  setBlowing(blowing);
  airButton.addEventListener('click', () => { show('core'); setBlowing(!blowing); });
  const airCaption = root.querySelector('.air-caption');
  const traceButton = root.querySelector('.model-trace');
  function resetTrace() {
    step = -1;
    traced = airLength;
    drawAirLine(traced);
    traceButton.textContent = 'Trace the line';
    airCaption.textContent = 'Follow the line one step at a time.';
  }
  traceButton.addEventListener('click', () => {
    show('air');
    if (step === airSteps.length - 1) step = -1;
    // Continuing early finishes the current step first.
    traced = step < 0 ? 0 : airSteps[step][0];
    step += 1;
    if (reduceMotion) traced = airSteps[step][0];
    drawAirLine(traced);
    airCaption.textContent = airSteps[step][1];
    traceButton.textContent = step === airSteps.length - 1 ? 'Trace it again' : `Continue (${step + 1} of ${airSteps.length})`;
    invalidate();
  });
  const showerButton = root.querySelector('.model-shower');
  showerButton.addEventListener('click', () => {
    show('shower');
    showering = !showering;
    showerButton.textContent = showering ? 'Stop the shower' : 'Run the shower';
    showFlow();
  });
  slider.addEventListener('input', () => {
    show('vent');
    setOutdoor(Number(slider.value));
  });

  // ---- Scrolling ---------------------------------------------------------------------------
  // Show the last feature whose top has passed a line across the reading area.
  const steps = [...root.querySelectorAll('.features [data-view]')];
  function readingStep() {
    const box = stage.getBoundingClientRect();
    const stacked = box.width > root.clientWidth * 0.8;
    const top = stacked ? Math.max(0, box.bottom) : 0;
    const line = top + (innerHeight - top) * 0.5;
    return steps.reduce((found, s) => (s.getBoundingClientRect().top <= line ? s : found), steps[0]);
  }
  let settle = 0;
  addEventListener('scroll', () => {
    clearTimeout(settle);
    // Wait for a brief pause so a fast scroll does not swing through every view.
    invalidate();  // resume the shower if the model is back on screen
    settle = setTimeout(() => {
      const { view } = readingStep().dataset;
      show(view === 'old' ? oldView : view);
    }, 90);
  }, { passive: true });

  function nudge(dTheta, dPhi, zoom) {
    move = null;
    turned = true;
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    s.theta += dTheta;
    s.phi = Math.min(controls.maxPolarAngle, Math.max(0.1, s.phi + dPhi));
    s.radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, s.radius * zoom));
    camera.position.setFromSpherical(s).add(controls.target);
    invalidate();
  }
  root.querySelector('.model-in').addEventListener('click', () => nudge(0, 0, 0.8));
  root.querySelector('.model-out').addEventListener('click', () => nudge(0, 0, 1.25));
  canvas.addEventListener('keydown', (evt) => {
    const step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[evt.key];
    if (step) { evt.preventDefault(); nudge(step[0], step[1], 1); }
  });

  // ---- Size --------------------------------------------------------------------------------
  let sized = false;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const before = sized ? fit() : 1;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (sized && !move && fit() !== before) nudge(0, 0, fit() / before);
    sized = true;
    invalidate();
  }
  resize();
  new ResizeObserver(resize).observe(stage);
  Object.keys(blinds).forEach((side) => placeSlats(side, 0, 0));
  setOutdoor(Number(slider.value));
  show(readingStep().dataset.view, true);
}
