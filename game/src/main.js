// main.js — boots Sunset Circuit: the canvas, the race, the loop, the camera
// that chases the player's car and pulls back as speed rises.
import { Track } from './track.js';
import { Car, resolveCarCollisions } from './cars.js';
import { Race, TOTAL_LAPS } from './state.js';
import { Renderer } from './render.js';
import { SoundEngine } from './audio.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';

const VIEW_W = 1280;
const VIEW_H = 720;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const track = new Track();
const renderer = new Renderer(track);
const sound = new SoundEngine();
const input = new Input();

// Grid start: player at the back, AI ahead, staggered across the road.
function gridSlot(i) {
  const idx = (track.count - 14 - i * 7 + track.count) % track.count;
  const p = track.pointAt(idx);
  const h = track.headingAt(idx);
  const off = (i % 2 === 0 ? -26 : 26);
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  return { x: p.x + nx * off, y: p.y + ny * off, heading: h };
}

const drivers = [
  { name: 'YOU', color: '#ffb400', accent: '#fff', number: 7, isPlayer: true, skill: 1 },
  { name: 'Mara', color: '#e5484d', accent: '#fff', number: 12, skill: 1.02, aiOffset: -22 },
  { name: 'Juno', color: '#3e8fe8', accent: '#fff', number: 23, skill: 0.97, aiOffset: 18 },
  { name: 'Kip', color: '#7ac74f', accent: '#fff', number: 44, skill: 0.93, aiOffset: 0 },
];

const cars = drivers.map((d, i) => {
  const slot = gridSlot(i);
  return new Car({ ...d, x: slot.x, y: slot.y, heading: slot.heading });
});

const race = new Race(track, cars);
const player = race.player;

const game = {
  track,
  cars,
  race,
  renderer,
  camera: { x: 1650, y: 1125, zoom: 0.42 },
  shotCamera: false,
  freezePhysics: false, // staged ?shot= scenes hold their pose for the camera
  promptAlways: false, // staged title shot: never blink the start prompt away
  paused: false,
  bestLap: null,
};
// Exposed for the play-test harness (and curious players).
window.__game = {
  get state() { return race.state; },
  get lap() { return player.lap; },
  get position() { return race.playerPosition(); },
  get speed() { return player.speed; },
  get time() { return race.time; },
  get finished() { return player.finished; },
  player,
  cars,
  race,
  track,
};

function resetGrid() {
  cars.forEach((car, i) => {
    const slot = gridSlot(i);
    car.resetToStart(slot.x, slot.y, slot.heading);
  });
  renderer.skids = [];
  renderer.particles = [];
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

// Camera: chase the player, pull back with speed; title and staged shots
// hold a fixed wide view of the circuit instead.
function updateCamera(dt) {
  if (game.shotCamera) return;
  const speedKmh = Math.abs(player.speed) * 0.36;
  const targetZoom = 0.92 - Math.min(0.22, (speedKmh / 240) * 0.22);
  let tx;
  let ty;
  if (race.state === 'title' || race.state === 'finished') {
    tx = 1650;
    ty = 1125;
    game.camera.zoom += (0.42 - game.camera.zoom) * dt * 1.5;
  } else {
    tx = player.x + Math.cos(player.heading) * 70;
    ty = player.y + Math.sin(player.heading) * 70;
    game.camera.zoom += (targetZoom - game.camera.zoom) * dt * 1.2;
  }
  const k = 1 - Math.exp(-5 * dt);
  game.camera.x += (tx - game.camera.x) * k;
  game.camera.y += (ty - game.camera.y) * k;
}

let last = performance.now();
let countdownBeepAt = -1;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (input.anyKey) sound.ensure();
  if (input.wasPressed('m') || input.wasPressed('M')) sound.toggleMute();

  // Menu keys.
  if (race.state === 'title' && (input.wasPressed('Enter') || input.wasPressed(' '))) {
    resetGrid();
    race.startCountdown();
    countdownBeepAt = 3;
    sound.countdownBeep(false);
    setStatus('Race started. Three laps around Sunset Circuit.');
  }
  if ((race.state === 'racing' || race.state === 'countdown') && input.wasPressed('p')) {
    game.paused = !game.paused;
  }
  if ((race.state === 'finished' || race.state === 'racing' || race.state === 'countdown' || game.paused) && input.wasPressed('r')) {
    game.paused = false;
    resetGrid();
    race.startCountdown();
    countdownBeepAt = 3;
    sound.countdownBeep(false);
  }

  if (!game.paused && !game.freezePhysics) {
    if (race.state === 'countdown') {
      if (race.countdownShown !== countdownBeepAt) {
        countdownBeepAt = race.countdownShown;
        if (race.countdownShown > 0) sound.countdownBeep(false);
        else sound.countdownBeep(true);
      }
    }
    if (race.state === 'racing' || race.state === 'countdown') {
      const playerInput = race.state === 'racing'
        ? { steer: input.steer, up: input.up, down: input.down, handbrake: input.handbrake }
        : { steer: 0, up: false, down: false, handbrake: false };
      player.step(dt, playerInput, track);
      for (const car of cars) {
        if (car.isPlayer) continue;
        const ai = race.state === 'racing'
          ? car.aiInput(track, player.progress, dt)
          : { steer: 0, up: false, down: false, handbrake: false };
        car.step(dt, ai, track);
      }
      resolveCarCollisions(cars);
      // Lap chime on a new player lap.
      if (race.lastLapTime !== null && race._chimedLap !== player.lap) {
        race._chimedLap = player.lap;
        sound.lapChime();
      }
      // Skid marks, dust and sparks.
      for (const car of cars) {
        if (car.drifting) {
          renderer.addSkid(car.x - Math.cos(car.heading) * 10, car.y - Math.sin(car.heading) * 10, car.heading);
        }
        if (car.offTrack && Math.abs(car.speed) > 150 && Math.random() < 0.4) {
          renderer.addParticles(car.x, car.y, 1, '#cbb98a', 60);
        }
        if (car.spark) {
          renderer.addParticles(car.x, car.y, 4, '#ffb400', 200);
          renderer.shake = Math.max(renderer.shake, 7);
        }
      }
      race.update(dt);
    }
    sound.update(Math.abs(player.speed) * 0.36, player.drifting, player.offTrack, race.state === 'racing');
    renderer.update(dt);
  }

  updateCamera(dt);

  // ---- draw ----
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#4f8a40'; // grass green: what shows past the world's edge
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  renderer.drawWorld(ctx, game.camera);
  // Cars draw in world space, after the track.
  ctx.save();
  const shx = renderer.shake > 0 ? (Math.random() - 0.5) * renderer.shake : 0;
  const shy = renderer.shake > 0 ? (Math.random() - 0.5) * renderer.shake : 0;
  ctx.translate(VIEW_W / 2 + shx, VIEW_H / 2 + shy);
  ctx.scale(game.camera.zoom, game.camera.zoom);
  ctx.translate(-game.camera.x, -game.camera.y);
  for (const car of cars) renderer.drawCar(ctx, car);
  ctx.restore();
  if (race.state === 'title') {
    renderer.drawTitle(ctx, game.bestLap, game.promptAlways);
  } else if (race.state === 'finished') {
    renderer.drawHud(ctx, race, cars);
    renderer.drawResults(ctx, race, game.promptAlways);
    game.bestLap = race.bestLap ?? game.bestLap;
  } else {
    renderer.drawHud(ctx, race, cars);
    if (game.paused) renderer.drawPaused(ctx);
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

// Staged screenshot scenes (?shot=...) skip the menu entirely.
const shot = applyShot(game, new URLSearchParams(window.location.search));
if (shot === 'finish') game.bestLap = race.bestLap;
if (race.state === 'racing') setStatus('Racing. Lap 2 of 3.');
requestAnimationFrame(frame);
