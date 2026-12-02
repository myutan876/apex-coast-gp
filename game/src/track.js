// track.js — the Apex Coast circuit: a closed Catmull-Rom spline through
// control points, sampled into a polyline with lengths, checkpoints, boost
// pads and the start/finish line. Everything else asks this module where
// the road is and how far along it a point sits.

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;
export const TRACK_HALF_WIDTH = 78;
export const LAP_COUNT = 3;

// Control points of the coastal loop. The shape is a lopsided oval with a
// tight hairpin at the south-east, a fast kink on the north straight and a
// sweeping beach bend on the west side, so each sector drives differently.
export const CONTROL_POINTS = [
  [520, 330], [1020, 235], [1520, 290], [1960, 400], [2260, 660],
  [2310, 1010], [2060, 1260], [2110, 1560], [1690, 1640], [1190, 1510],
  [790, 1600], [430, 1410], [310, 1010], [360, 610],
];

// Fractions of a lap where a checkpoint gate sits. A lap only counts when
// every gate is passed in order, so cutting across the infield gains nothing.
export const CHECKPOINT_FRACTIONS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

// Fractions where a boost pad lies on the road.
export const BOOST_FRACTIONS = [0.18, 0.55, 0.82];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleSpline(points, stepsPerSegment) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < stepsPerSegment; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / stepsPerSegment);
      samples.push({ x, y });
    }
  }
  return samples;
}

export function buildTrack() {
  const samples = sampleSpline(CONTROL_POINTS, 24);
  const total = samples.length;
  // Heading of each sample, from the next sample along the loop.
  for (let i = 0; i < total; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Cumulative arc length and per-sample progress 0..1.
  let length = 0;
  for (let i = 0; i < total; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    a.progress = length;
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    length += a.seg;
  }
  for (const s of samples) s.progress /= length;

  const at = (fraction) => {
    const idx = Math.floor(((fraction % 1) + 1) % 1 * total) % total;
    return samples[idx];
  };

  const checkpoints = CHECKPOINT_FRACTIONS.map((f) => ({ fraction: f, point: at(f) }));
  const boosts = BOOST_FRACTIONS.map((f) => ({ fraction: f, point: at(f) }));
  const start = at(0);

  return {
    samples,
    total,
    length,
    start,
    checkpoints,
    boosts,
    halfWidth: TRACK_HALF_WIDTH,
    at,
  };
}

// Nearest sample to (x, y): coarse scan then a local refine. Returns the
// sample, its index, the distance to it and the progress along the loop.
export function nearestOnTrack(track, x, y) {
  const { samples, total } = track;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < total; i += 4) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  for (let k = -4; k <= 4; k++) {
    const i = (best + k + total) % total;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  const s = samples[best];
  return { sample: s, index: best, dist: Math.sqrt(bestDist), progress: s.progress };
}

// Signed progress difference in (-0.5, 0.5]: how far along the loop `to`
// sits ahead of `from`.
export function progressDelta(from, to) {
  let d = to - from;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}
