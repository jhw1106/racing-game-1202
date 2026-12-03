// render.js — every pixel of Sunset Circuit: the grass and grandstands, the
// asphalt with its curbs and checkered line, the cars, skid marks, sparks,
// the HUD (lap, position, speed, time, minimap) and the title/results screens.
import { clamp, makeRng } from './util.js';
import { ROAD_HALF_WIDTH, WORLD_W, WORLD_H } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';
import { TOTAL_LAPS, formatTime } from './state.js';

const VIEW_W = 1280;
const VIEW_H = 720;

const POS_WORDS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export class Renderer {
  constructor(track) {
    this.track = track;
    this.skids = [];
    this.particles = [];
    this.shake = 0;
    this.trees = this.placeTrees();
    this.grass = this.paintGrass();
  }

  placeTrees() {
    const rng = makeRng(20261202);
    const trees = [];
    for (let i = 0; i < 90; i++) {
      const x = rng() * WORLD_W;
      const y = rng() * WORLD_H;
      const near = this.track.nearest(x, y);
      if (near.lateral < ROAD_HALF_WIDTH + 70) continue;
      trees.push({ x, y, r: 16 + rng() * 14, shade: rng() });
    }
    return trees;
  }

  paintGrass() {
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const g = off.getContext('2d');
    const grad = g.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    grad.addColorStop(0, '#4d8a3f');
    grad.addColorStop(0.5, '#578f43');
    grad.addColorStop(1, '#477e38');
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    // Mown stripes across the infield.
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let x = 0; x < WORLD_W; x += 160) g.fillRect(x, 0, 80, WORLD_H);
    // Sand runoff outside the hairpin and the sweeper.
    const rng = makeRng(77);
    g.fillStyle = '#d9c08a';
    for (const [cx, cy, r] of [[1140, 930, 225], [2970, 1170, 255], [1770, 495, 195]]) {
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
    // Speckle.
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      g.fillRect(rng() * WORLD_W, rng() * WORLD_H, 3, 3);
    }
    return off;
  }

  addSkid(x, y, heading) {
    this.skids.push({ x, y, heading, a: 0.7 });
    if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
  }

  addParticles(x, y, n, color, spread = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * spread;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.4,
        max: 0.9,
        color,
        size: 2 + Math.random() * 4,
      });
    }
    if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
  }

  update(dt) {
    for (const s of this.skids) s.a -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.a > 0.02);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.shake = Math.max(0, this.shake - dt * 26);
  }

  // ---- world drawing ----
  drawWorld(ctx, cam) {
    ctx.save();
    const shx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(VIEW_W / 2 + shx, VIEW_H / 2 + shy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    ctx.drawImage(this.grass, 0, 0);

    // Trees.
    for (const t of this.trees) {
      ctx.fillStyle = t.shade > 0.5 ? '#2f6b2a' : '#357a30';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawTrack(ctx);
    this.drawSkids(ctx);
    this.drawParticles(ctx);
    ctx.restore();
  }

  traceCenter(ctx) {
    const c = this.track.center;
    ctx.beginPath();
    ctx.moveTo(c[0].x, c[0].y);
    for (let i = 1; i < c.length; i++) ctx.lineTo(c[i].x, c[i].y);
    ctx.closePath();
  }

  drawTrack(ctx) {
    // Asphalt bed, then the surface, then edge lines and a dashed spine.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.traceCenter(ctx);
    ctx.strokeStyle = '#2c2f36';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 14;
    ctx.stroke();
    this.traceCenter(ctx);
    ctx.strokeStyle = '#43484f';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2;
    ctx.stroke();
    this.traceCenter(ctx);
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = 4;
    ctx.stroke();
    this.traceCenter(ctx);
    ctx.strokeStyle = '#3a3e45';
    ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 10;
    ctx.stroke();
    // Dashed centre line.
    this.traceCenter(ctx);
    ctx.strokeStyle = 'rgba(240,240,240,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Red-white curbs where the road bends hardest.
    const c = this.track.center;
    for (let i = 0; i < this.track.count; i += 2) {
      if (this.track.curve[i] < 0.22) continue;
      const p = c[i];
      const h = this.track.heading[i];
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      const w = 12;
      ctx.fillStyle = Math.floor(i / 2) % 2 === 0 ? '#d23b2e' : '#f5f5f5';
      ctx.save();
      ctx.translate(p.x + nx * (ROAD_HALF_WIDTH + 2), p.y + ny * (ROAD_HALF_WIDTH + 2));
      ctx.rotate(h);
      ctx.fillRect(-7, -w / 2, 14, w);
      ctx.restore();
    }

    // Checkered start/finish line across the road at sample 0.
    const s0 = c[0];
    const h0 = this.track.heading[0];
    const nx = Math.cos(h0 + Math.PI / 2);
    const ny = Math.sin(h0 + Math.PI / 2);
    const tx = Math.cos(h0);
    const ty = Math.sin(h0);
    const cell = 13.5;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = (r + k) % 2 === 0 ? '#111' : '#fff';
        ctx.save();
        ctx.translate(
          s0.x - nx * ROAD_HALF_WIDTH + nx * k * cell + tx * r * cell,
          s0.y - ny * ROAD_HALF_WIDTH + ny * k * cell + ty * r * cell,
        );
        ctx.rotate(h0);
        ctx.fillRect(0, 0, cell, cell);
        ctx.restore();
      }
    }

    // Grandstand block beside the start straight.
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(780, 1995, 630, 90);
    ctx.fillStyle = '#e8e0d0';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUNSET CIRCUIT', 1095, 2052);
  }

  drawSkids(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(20,20,20,0.55)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const s of this.skids) {
      ctx.globalAlpha = s.a;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.heading) * 12, s.y - Math.sin(s.heading) * 12);
      ctx.lineTo(s.x + Math.cos(s.heading) * 12, s.y + Math.sin(s.heading) * 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 8);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 8);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = car.accent;
    ctx.fillRect(6, -CAR_WIDTH / 2 + 3, 14, CAR_WIDTH - 6);
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    ctx.roundRect(-6, -8, 16, 16, 4);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = '#14181d';
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 6, CAR_WIDTH + 4);
    // Number roundel.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-2, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -2, 0.5);
    // Player marker.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(0, -CAR_WIDTH / 2 - 16);
      ctx.lineTo(-7, -CAR_WIDTH / 2 - 26);
      ctx.lineTo(7, -CAR_WIDTH / 2 - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- screen-space HUD and menus ----
  drawHud(ctx, race, cars) {
    const player = race.player;
    const pos = race.playerPosition();
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap.
    this.panel(ctx, 18, 16, 190, 64);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 34, 38);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 34, 68);
    // Top-center: position.
    this.panel(ctx, VIEW_W / 2 - 90, 16, 180, 64);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POSITION', VIEW_W / 2, 38);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(POS_WORDS[pos - 1] ?? `${pos}th`, VIEW_W / 2, 68);
    // Top-right: speed and time.
    this.panel(ctx, VIEW_W - 228, 16, 210, 64);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.36)}`, VIEW_W - 72, 52);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW_W - 34, 50);
    ctx.fillStyle = '#cfd6dd';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(formatTime(race.time), VIEW_W - 34, 70);
    // Best lap line, on its own dark pill so it reads over sand and grass.
    if (race.bestLap !== null) {
      ctx.font = '13px system-ui, sans-serif';
      const label = `BEST LAP ${formatTime(race.bestLap)}`;
      const w = ctx.measureText(label).width + 20;
      this.panel(ctx, VIEW_W - 34 - w, 86, w, 26);
      ctx.fillStyle = '#9fe870';
      ctx.textAlign = 'right';
      ctx.fillText(label, VIEW_W - 44, 104);
    }
    // Message banner (lap times, final lap, finish).
    if (race.message && race.time < race.messageUntil) {
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(race.message).width + 48;
      this.panel(ctx, VIEW_W / 2 - w / 2, 96, w, 48);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(race.message, VIEW_W / 2, 129);
    }
    // Countdown.
    if (race.state === 'countdown') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.font = 'bold 150px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = race.countdownShown === 0 ? '#9fe870' : '#fff';
      ctx.fillText(race.countdownShown === 0 ? 'GO!' : String(race.countdownShown), VIEW_W / 2, VIEW_H / 2 + 50);
    }
    // Controls hint, early in the race only.
    if (race.state === 'racing' && race.time < 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('↑ / W accelerate   ↓ / S brake   ← → steer   SPACE handbrake drift   P pause   M mute', 18, VIEW_H - 18);
    }
    this.drawMinimap(ctx, cars);
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawMinimap(ctx, cars) {
    const mw = 210;
    const mh = 132;
    const mx = VIEW_W - mw - 18;
    const my = VIEW_H - mh - 18;
    this.panel(ctx, mx, my, mw, mh);
    const pad = 16;
    const sx = (mw - pad * 2) / WORLD_W;
    const sy = (mh - pad * 2) / WORLD_H;
    const s = Math.min(sx, sy);
    const ox = mx + (mw - WORLD_W * s) / 2;
    const oy = my + (mh - WORLD_H * s) / 2;
    ctx.beginPath();
    const c = this.track.center;
    ctx.moveTo(ox + c[0].x * s, oy + c[0].y * s);
    for (let i = 1; i < c.length; i++) ctx.lineTo(ox + c[i].x * s, oy + c[i].y * s);
    ctx.closePath();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawTitle(ctx, bestLap, showPrompt = false) {
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('MAKE.FUN  GRAND PRIX', VIEW_W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 92px system-ui, sans-serif';
    ctx.fillText('SUNSET CIRCUIT', VIEW_W / 2, 250);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('3 LAPS  ·  4 DRIVERS  ·  ONE SUNSET', VIEW_W / 2, 300);
    ctx.fillStyle = '#e8ecf0';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Out-drive Mara, Juno and Kip around the Sunset Circuit.', VIEW_W / 2, 350);
    ctx.fillText('Brake early for the hairpin. Drift the S-bends. Mind the grass.', VIEW_W / 2, 382);
    const blink = showPrompt || Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('PRESS ENTER TO RACE', VIEW_W / 2, 460);
    }
    ctx.fillStyle = '#b9c2ca';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer    SPACE handbrake drift', VIEW_W / 2, 540);
    ctx.fillText('R restart    P pause    M mute    —  first across the line after 3 laps wins', VIEW_W / 2, 570);
    if (bestLap !== null) {
      ctx.fillStyle = '#9fe870';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`YOUR BEST LAP: ${formatTime(bestLap)}`, VIEW_W / 2, 620);
    }
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 44);
  }

  drawResults(ctx, race, showPrompt = false) {
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const ordered = race.orderedCars();
    const pw = 560;
    const ph = 150 + ordered.length * 52;
    const px = VIEW_W / 2 - pw / 2;
    const py = VIEW_H / 2 - ph / 2;
    this.panel(ctx, px, py, pw, ph);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 40px system-ui, sans-serif';
    const pos = race.playerPosition();
    ctx.fillText(pos === 1 ? '🏆  YOU WIN!' : `RACE OVER — YOU FINISHED ${POS_WORDS[pos - 1].toUpperCase()}`, VIEW_W / 2, py + 62);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    let y = py + 108;
    ordered.forEach((car, i) => {
      const t = car.finished ? formatTime(car.finishTime) : 'DNF';
      ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#e8ecf0';
      ctx.fillText(`${i + 1}.  ${car.name}  #${car.number}`, px + 36, y);
      ctx.textAlign = 'right';
      ctx.fillText(t, px + pw - 36, y);
      ctx.textAlign = 'left';
      y += 46;
    });
    if (race.bestLap !== null) {
      ctx.fillStyle = '#9fe870';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Your best lap: ${formatTime(race.bestLap)}`, px + 36, y + 8);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const blink = showPrompt || Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, py + ph - 28);
  }
}
