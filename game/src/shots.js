// shots.js — staged scenes for the entry's screenshots. Each ?shot= value
// puts the race into a fixed, repeatable state so the screenshots are real
// renders of the game's own code: the title, a mid-race pack shot, a drift
// through the hairpin, and the results board.
//   ?shot=start  — title screen over the circuit
//   ?shot=race   — lap 2, the pack bunched on the back straight
//   ?shot=drift  — player sliding through the hairpin, camera close
//   ?shot=finish — results board after a finished race
export function applyShot(game, params) {
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') ?? 1);
  const { track, cars, race, renderer } = game;

  if (shot === 'start') {
    race.state = 'title';
    game.promptAlways = true;
    game.camera = { x: track.center[0].x + 260, y: track.center[0].y - 60, zoom: 0.42 };
    return 'start';
  }

  if (shot === 'race') {
    // Lap 2, cars bunched on the long start straight, camera pulled back
    // so the whole circuit shape reads in one frame.
    race.state = 'racing';
    race.time = 19.5;
    race.bestLap = 12.043;
    game.freezePhysics = true;
    const baseIdx = Math.floor(track.count * 0.06);
    // Stagger the pack so the player sits 2nd, chasing the leader.
    const ahead = [6, 12, 0, -6];
    cars.forEach((car, i) => {
      const idx = baseIdx + ahead[i];
      const p = track.pointAt(idx);
      const h = track.headingAt(idx);
      const off = (i - 1.5) * 26;
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      car.x = p.x + nx * off;
      car.y = p.y + ny * off;
      car.heading = h;
      car.speed = 430 + (3 - i) * 18;
      car.lap = 2;
      car.nextGate = 2;
      car.progress = track.length + track.cum[idx];
      car.lapStart = 12.1;
    });
    game.camera = { x: 1650, y: 1138, zoom: 0.38 };
    game.shotCamera = true;
    return 'race';
  }

  if (shot === 'drift') {
    // Player drifting through the hairpin (sample ~0.75 of the loop),
    // camera tight on the car with fresh skid marks behind it.
    race.state = 'racing';
    race.time = 26.8;
    race.bestLap = 12.043;
    game.freezePhysics = true;
    const idx = Math.floor(track.count * 0.75);
    const p = track.pointAt(idx);
    const h = track.headingAt(idx);
    const player = cars.find((c) => c.isPlayer);
    player.x = p.x;
    player.y = p.y;
    player.heading = h + 0.5;
    player.speed = 380;
    player.lateral = 150;
    player.drifting = true;
    player.lap = 2;
    player.nextGate = 4;
    player.progress = track.length + track.cum[idx];
    cars.filter((c) => !c.isPlayer).forEach((car, i) => {
      // Two rivals ahead through the hairpin, one chasing behind.
      const j = i === 2 ? idx - 30 : idx + 24 + i * 20;
      const q = track.pointAt(j);
      const hh = track.headingAt(j);
      car.x = q.x;
      car.y = q.y;
      car.heading = hh;
      car.speed = 330;
      car.lap = 2;
      car.progress = track.length + track.cum[j];
    });
    for (let k = 0; k < 40; k++) {
      const j = idx - k * 2;
      const q = track.pointAt(j);
      renderer.addSkid(q.x, q.y, track.headingAt(j));
    }
    game.camera = { x: player.x, y: player.y, zoom: 0.85 };
    game.shotCamera = true;
    return 'drift';
  }

  if (shot === 'finish') {
    race.state = 'finished';
    game.promptAlways = true;
    race.time = 38.438;
    race.bestLap = 11.906;
    const order = [cars[0], cars[1], cars[2], cars[3]];
    const times = [38.438, 40.102, 43.866, 47.204];
    order.forEach((car, i) => {
      car.finished = true;
      car.finishTime = times[i];
      car.lap = 4;
      car.lapTimes = [12.1 + i * 0.4, 12.3 + i * 0.5, 14.0 + i * 0.6];
    });
    race.results = [...order];
    game.camera = { x: track.center[0].x + 260, y: track.center[0].y - 60, zoom: 0.42 };
    return 'finish';
  }
  return null;
}
