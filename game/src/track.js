// track.js — the Sunset Circuit: a closed loop of asphalt with curbs, runoff,
// a checkered start/finish line, and the checkpoint gates that validate laps.
import { sampleClosedSpline, dist2, clamp } from './util.js';

// Control points of the circuit (world units, 2200 x 1500). A long start
// straight, a fast right sweeper, a tight hairpin, an S-bend and a kink
// back onto the straight — a shape you can recognise from one screenshot.
export const CONTROL_POINTS = [
  { x: 630, y: 1770 },
  { x: 1350, y: 1860 },
  { x: 2220, y: 1890 },
  { x: 2820, y: 1695 },
  { x: 3045, y: 1260 },
  { x: 2910, y: 810 },
  { x: 2430, y: 540 },
  { x: 1770, y: 450 },
  { x: 1320, y: 630 },
  { x: 1050, y: 960 },
  { x: 705, y: 1050 },
  { x: 450, y: 1380 },
];

export const ROAD_HALF_WIDTH = 54;
export const WORLD_W = 3300;
export const WORLD_H = 2250;

export class Track {
  constructor() {
    this.center = sampleClosedSpline(CONTROL_POINTS, 48);
    this.count = this.center.length;
    // Cumulative distance along the loop, for lap progress and AI lookahead.
    this.cum = new Float64Array(this.count + 1);
    for (let i = 0; i < this.count; i++) {
      const a = this.center[i];
      const b = this.center[(i + 1) % this.count];
      this.cum[i + 1] = this.cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = this.cum[this.count];
    // Heading of the road at each sample, for placing cars and AI steering.
    this.heading = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = this.center[(i - 1 + this.count) % this.count];
      const b = this.center[(i + 1) % this.count];
      this.heading[i] = Math.atan2(b.y - a.y, b.x - a.x);
    }
    // Curvature ahead: mean absolute heading change over the next samples.
    // AI uses it to pick a cornering speed.
    this.curve = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      let sum = 0;
      for (let k = 0; k < 14; k++) {
        const h0 = this.heading[(i + k) % this.count];
        const h1 = this.heading[(i + k + 1) % this.count];
        let d = h1 - h0;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d <= -Math.PI) d += Math.PI * 2;
        sum += Math.abs(d);
      }
      this.curve[i] = sum;
    }
    // Eight checkpoint gates spread around the loop; a lap only counts
    // when the car passes them in order before the start line.
    this.gateCount = 8;
    this.gates = [];
    for (let g = 0; g < this.gateCount; g++) {
      this.gates.push(Math.floor((g * this.count) / this.gateCount));
    }
  }

  // Nearest centerline sample to (x, y): index, distance along track and
  // lateral distance from the road. Brute force over ~600 samples is cheap
  // for four cars a frame.
  nearest(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i++) {
      const d = dist2(x, y, this.center[i].x, this.center[i].y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, s: this.cum[best], lateral: Math.sqrt(bestD) };
  }

  pointAt(index) {
    return this.center[((index % this.count) + this.count) % this.count];
  }

  headingAt(index) {
    return this.heading[((index % this.count) + this.count) % this.count];
  }

  curveAt(index) {
    return this.curve[((index % this.count) + this.count) % this.count];
  }

  // Distance along the track from sample a to sample b going forward.
  forwardDistance(a, b) {
    let d = this.cum[b] - this.cum[a];
    if (d < 0) d += this.length;
    return d;
  }
}
