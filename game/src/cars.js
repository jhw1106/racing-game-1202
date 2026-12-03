// cars.js — arcade car physics and the AI drivers that race the player.
// One Car class serves both: the player steers with keys, the AI steers
// itself toward a point ahead on the racing line.
import { clamp, wrapAngle, angleDelta } from './util.js';
import { ROAD_HALF_WIDTH } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export class Car {
  constructor(opts) {
    this.name = opts.name;
    this.color = opts.color;
    this.accent = opts.accent;
    this.number = opts.number;
    this.isPlayer = !!opts.isPlayer;
    this.skill = opts.skill ?? 1; // AI pace multiplier (0.92 slow .. 1.04 quick)
    this.x = opts.x;
    this.y = opts.y;
    this.heading = opts.heading;
    this.speed = 0; // forward speed along the car's nose, px/s
    this.lateral = 0; // sideways slide velocity, px/s
    this.offTrack = false;
    this.wallHit = false;
    this.drifting = false;
    this.spark = false;
    this.progress = 0; // distance along track for position ranking
    this.nearestIndex = 0;
    this.lap = 1;
    this.nextGate = 1; // next checkpoint gate to pass (gate 0 is the line)
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.aiOffset = opts.aiOffset ?? 0; // lateral offset from the racing line
    this.aiWander = 0;
  }

  get kmh() {
    return Math.round(Math.abs(this.speed) * 0.36);
  }

  resetToStart(x, y, heading) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.speed = 0;
    this.lateral = 0;
    this.lap = 1;
    this.nextGate = 1;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.progress = 0;
  }

  // Arcade step: steer, throttle and brake feed a forward speed plus a
  // sideways slide that grip bleeds away — handbrake cuts grip, so the
  // car slides and turns harder (a drift you can feel and see).
  step(dt, input, track) {
    if (this.finished) {
      // A finished car coasts down gently instead of stopping dead.
      this.speed = Math.max(0, this.speed - 260 * dt);
    }
    const maxSpeed = this.offTrack ? 300 : 560;
    const accel = this.offTrack ? 300 : 540;
    if (!this.finished) {
      if (input.up) this.speed += accel * dt;
      if (input.down) {
        if (this.speed > 20) this.speed -= 900 * dt;
        else this.speed = Math.max(-170, this.speed - 320 * dt);
      }
      if (!input.up && !input.down) {
        this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 190 * dt);
      }
      this.speed = clamp(this.speed, -170, maxSpeed);
    }

    const speedFactor = clamp(Math.abs(this.speed) / 200, 0, 1);
    const steerAuthority = 2.5 * speedFactor * (this.speed >= 0 ? 1 : -1);
    const driftBoost = input.handbrake ? 1.45 : 1;
    this.heading += input.steer * steerAuthority * driftBoost * dt;
    this.heading = wrapAngle(this.heading);

    // Grip: how fast sideways slide dies. Handbrake and grass both loosen it.
    let grip = input.handbrake ? 2.2 : 7.5;
    if (this.offTrack) grip = 3.2;
    this.lateral *= Math.exp(-grip * dt);
    // Steering at speed feeds a little slide; the handbrake feeds a lot.
    this.lateral += input.steer * Math.abs(this.speed) * (input.handbrake ? 0.55 : 0.10) * dt * 8;
    this.lateral = clamp(this.lateral, -260, 260);
    this.drifting = input.handbrake && Math.abs(this.speed) > 180 && Math.abs(this.lateral) > 60;

    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const px = -fy;
    const py = fx;
    this.x += (fx * this.speed + px * this.lateral) * dt;
    this.y += (fy * this.speed + py * this.lateral) * dt;

    // Track limits: grass slows the car, the barrier bounces it back.
    const near = track.nearest(this.x, this.y);
    this.nearestIndex = near.index;
    this.offTrack = near.lateral > ROAD_HALF_WIDTH;
    this.wallHit = false;
    this.spark = false;
    const wall = ROAD_HALF_WIDTH + 20;
    if (near.lateral > wall) {
      const c = track.pointAt(near.index);
      const dx = this.x - c.x;
      const dy = this.y - c.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = near.lateral - wall;
      this.x -= (dx / d) * push;
      this.y -= (dy / d) * push;
      this.speed *= 0.55;
      this.lateral *= 0.4;
      this.wallHit = true;
      this.spark = true;
    }
    this.progress = (this.lap - 1) * track.length + near.s;
  }

  // AI driver: chase a point ahead on the racing line, brake for corners
  // by the curvature ahead, and rubber-band gently to keep the field close.
  aiInput(track, raceProgress, dt) {
    const lookAhead = clamp(90 + Math.abs(this.speed) * 0.42, 90, 320);
    const aheadS = this.nearestIndex + Math.round(lookAhead / (track.length / track.count));
    const target = track.pointAt(aheadS);
    // Wander slowly across the line so AI cars don't stack on each other.
    this.aiWander += (Math.random() - 0.5) * dt * 0.6;
    this.aiWander = clamp(this.aiWander, -14, 14);
    const h = track.headingAt(aheadS);
    const off = this.aiOffset + this.aiWander;
    const tx = target.x + Math.cos(h + Math.PI / 2) * off;
    const ty = target.y + Math.sin(h + Math.PI / 2) * off;
    const want = Math.atan2(ty - this.y, tx - this.x);
    const turn = angleDelta(this.heading, want);
    const steer = clamp(turn * 2.2, -1, 1);

    // Corner speed from curvature ahead, scaled by this driver's skill.
    const curve = track.curveAt(this.nearestIndex);
    let targetSpeed = 560;
    if (curve > 0.55) targetSpeed = 300;
    else if (curve > 0.35) targetSpeed = 380;
    else if (curve > 0.18) targetSpeed = 470;
    targetSpeed *= this.skill;
    // Rubber-band: a car a lap behind gains a little, a runaway leader loses a little.
    const gap = raceProgress - this.progress;
    targetSpeed *= clamp(1 + (gap / track.length) * 0.35, 0.94, 1.10);

    const up = this.speed < targetSpeed;
    const down = this.speed > targetSpeed + 40;
    const handbrake = curve > 0.7 && Math.abs(this.speed) > 380 && Math.abs(turn) > 0.35;
    return { steer, up, down, handbrake };
  }
}

// Simple circle push-apart so cars can't drive through each other.
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 42;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const tmp = a.speed;
        a.speed = a.speed * 0.7 + b.speed * 0.3;
        b.speed = b.speed * 0.7 + tmp * 0.3;
      }
    }
  }
}
