// state.js — the race itself: countdown, laps, positions, timing and results.
// A lap only counts after all eight checkpoint gates are passed in order,
// so cutting the track can never steal a lap.
import { clamp } from './util.js';

export const TOTAL_LAPS = 3;

export class Race {
  constructor(track, cars) {
    this.track = track;
    this.cars = cars;
    this.state = 'title'; // title | countdown | racing | finished
    this.countdown = 0;
    this.countdownShown = 3;
    this.time = 0;
    this.raceStart = 0;
    this.player = cars.find((c) => c.isPlayer);
    this.results = []; // cars in finish order
    this.bestLap = null;
    this.lastLapTime = null;
    this.message = '';
    this.messageUntil = 0;
    this.finalLapAnnounced = false;
  }

  playerPosition() {
    const ordered = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return ordered.indexOf(this.player) + 1;
  }

  orderedCars() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  startCountdown() {
    this.state = 'countdown';
    this.countdown = 3.6;
    this.countdownShown = 3;
    this.time = 0;
    this.results = [];
    this.bestLap = null;
    this.lastLapTime = null;
    this.finalLapAnnounced = false;
    for (const car of this.cars) {
      car.lapStart = 0;
    }
  }

  startRace() {
    this.state = 'racing';
    this.time = 0;
    for (const car of this.cars) {
      car.lapStart = 0;
    }
  }

  backToTitle() {
    this.state = 'title';
    this.time = 0;
    this.results = [];
  }

  // Called every frame while racing: validate gates, count laps, record times.
  update(dt) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      this.countdownShown = Math.max(0, Math.ceil(this.countdown - 0.6));
      if (this.countdown <= 0) this.startRace();
      return;
    }
    if (this.state !== 'racing') return;
    this.time += dt;

    for (const car of this.cars) {
      if (car.finished) continue;
      const idx = car.nearestIndex;
      // Gate passing: the next gate's sample index has been reached.
      const gateIdx = this.track.gates[car.nextGate % this.track.gateCount];
      const dGate = this.track.forwardDistance(idx, gateIdx);
      if (dGate < 60) {
        car.nextGate++;
      }
      // Start line: only counts when every gate was passed in order.
      const dLine = this.track.forwardDistance(idx, 0);
      if (dLine < 55 && car.nextGate >= this.track.gateCount) {
        const lapTime = this.time - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lapStart = this.time;
        car.nextGate = 1;
        if (car.isPlayer) {
          this.lastLapTime = lapTime;
          if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
          if (car.lap < TOTAL_LAPS) {
            this.message = `LAP ${car.lap + 1} — ${formatTime(lapTime)}`;
            this.messageUntil = this.time + 2.2;
          }
        }
        car.lap++;
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.time;
          this.results.push(car);
          if (car.isPlayer) {
            this.message = `FINISH — ${formatTime(this.time)}`;
            this.messageUntil = this.time + 3;
          }
        } else if (car.isPlayer && car.lap === TOTAL_LAPS && !this.finalLapAnnounced) {
          this.finalLapAnnounced = true;
          this.message = 'FINAL LAP!';
          this.messageUntil = this.time + 2.2;
        }
      }
    }

    if (this.player.finished && this.results.length === this.cars.length) {
      this.state = 'finished';
    } else if (this.player.finished && this.time - this.player.finishTime > 12) {
      // Don't wait forever for a straggler: end the race 12s after the player.
      this.state = 'finished';
    }
  }
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function formatSpeed(kmh) {
  return `${clamp(Math.round(kmh), 0, 999)}`;
}
