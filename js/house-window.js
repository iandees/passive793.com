// A slice through the bottom of a window and the wall under it. Points are
// [inches in from the face of the siding, inches above the wall framing].
// `k` is how easily heat passes through, in W/(m K).
const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const GLASS_TOP = 13;
export const WALL_BOTTOM = -5;

export const WINDOW_PARTS = [
  // Wall under the window
  { material: 'cedar', k: 0.12, points: [[0, WALL_BOTTOM], [0.76, WALL_BOTTOM], [0.76, 0.3], [0, 0.18]] },
  { material: 'fiberboard', k: 0.045, points: rect(1.5, 2, WALL_BOTTOM, 0) },
  { material: 'timber', k: 0.12, points: rect(2, 3.5, -2.5, 0) },
  { material: 'timber', k: 0.12, points: rect(10, 11.5, -2.5, 0) },
  { material: 'web', k: 0.13, points: rect(3.5, 10, -1.45, -1.07) },
  { material: 'mineralWool', k: 0.036, points: rect(3.5, 10, -1.07, 0) },
  { material: 'cellulose', k: 0.04, points: rect(3.5, 10, -2.5, -1.45) },
  { material: 'cellulose', k: 0.04, points: rect(2, 11.5, WALL_BOTTOM, -2.5) },
  { material: 'sheath', k: 0.13, points: rect(11.5, 12, WALL_BOTTOM, 0) },
  { material: 'timber', k: 0.12, points: rect(12, 19.25, -1.5, 0) },
  { material: 'cellulose', k: 0.04, points: rect(12, 19.25, WALL_BOTTOM, -1.5) },
  { material: 'drywall', k: 0.21, points: rect(19.25, 19.875, WALL_BOTTOM, 0.92) },
  // Sills, and the foam under them
  { material: 'foam', k: 0.035, points: [[1.5, 0], [10.05, 0], [10.05, 1.27], [1.5, 0.38]] },
  { material: 'metal', k: 160, points: [[-1.4, 0.08], [10.05, 1.27], [10.05, 1.37], [-1.5, 0.18], [-1.5, -1.1], [-1.4, -1.1]] },
  { material: 'white', k: 0.2, points: rect(13.95, 20.5, 0.92, 1.42) },
  { material: 'foam', k: 0.03, points: rect(10.1, 13.9, 0, 0.5) },
  // Fixed frame, with insulation in its core
  { material: 'frameWood', k: 0.11, points: [
    [10.1, 0.5], [10.55, 0.5], [10.55, 1.42], [12.1, 1.42], [12.1, 0.5], [13.89, 0.5], [13.89, 0.95], [13.1, 0.95],
    [13.1, 1.47], [12, 1.47], [12, 1.75], [11.25, 1.75], [11.25, 2.2], [10.42, 2.2], [10.42, 2.62], [10.1, 2.62]
  ] },
  { material: 'frameCore', k: 0.035, points: rect(10.55, 12.1, 0.5, 1.42) },
  // Opening sash, with aluminum clipped to its outside
  { material: 'frameWood', k: 0.11, points: [
    [10.5, 2.72], [10.9, 2.72], [10.9, 2.4], [11.5, 2.4], [11.5, 1.95], [13.16, 1.95], [13.16, 1.27], [13.89, 1.27],
    [13.89, 4.1], [12.48, 4.36], [12.48, 3.55], [10.5, 3.55]
  ] },
  { material: 'metal', k: 160, points: [
    [9.72, 2.55], [9.8, 2.55], [9.8, 2.95], [10.3, 2.95], [10.3, 3.03], [9.8, 3.03], [9.8, 4.1], [10.36, 4.28], [10.36, 4.36], [9.72, 4.16]
  ] },
  { material: 'gasket', k: 0.25, points: rect(10.16, 10.5, 3.1, 3.42) },
  // Three gaskets between the sash and the frame, and two against the glass
  { material: 'gasket', k: 0.25, points: rect(10.5, 10.74, 2.2, 2.72) },
  { material: 'gasket', k: 0.25, points: rect(11.52, 11.8, 1.75, 1.95) },
  { material: 'gasket', k: 0.25, points: rect(13.2, 13.5, 0.95, 1.27) },
  { material: 'gasket', k: 0.25, points: rect(10.36, 10.46, 4.05, 4.42) },
  { material: 'gasket', k: 0.25, points: rect(12.34, 12.48, 3.95, 4.42) },
  // Three panes. The gas conductivity includes the effect of the low-e coatings.
  { material: 'pane', k: 1, points: rect(10.46, 10.62, 3.6, GLASS_TOP) },
  { material: 'pane', k: 1, points: rect(11.32, 11.48, 3.6, GLASS_TOP) },
  { material: 'pane', k: 1, points: rect(12.18, 12.34, 3.6, GLASS_TOP) },
  { material: 'gasket', k: 0.4, points: rect(10.62, 11.32, 3.6, 3.75) },
  { material: 'gasket', k: 0.4, points: rect(11.48, 12.18, 3.6, 3.75) },
  { material: 'spacer', k: 0.25, points: rect(10.62, 11.32, 3.75, 4.05) },
  { material: 'spacer', k: 0.25, points: rect(11.48, 12.18, 3.75, 4.05) },
  { material: 'argon', k: 0.0224, points: rect(10.62, 11.32, 4.05, GLASS_TOP) },
  { material: 'argon', k: 0.0224, points: rect(11.48, 12.18, 4.05, GLASS_TOP) }
];

// Extent of the temperature pictures, which are drawn from the slice above
export const HEAT_PICTURE = { x0: -2, x1: 21, y0: WALL_BOTTOM, y1: GLASS_TOP };
