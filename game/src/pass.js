// The seeded mountain pass: nine connected regions on a 72x36 grid, one quest per seed,
// one true clue, gear that gates the dangers, and the corridors the return journey will
// change. Pure data and generation — no drawing, no browser, no input — so the same code
// runs in the game and in a headless test.

import { ENEMY, GEAR, MAP_H, MAP_W, QUESTS, REGION_H, REGION_NAMES, REGION_W, regionNumber } from './config.js';
import { pick, randInt } from './random.js';

export const TILE = {
  rock: '#',
  ground: '.',
  grass: ',',
  snow: '*',
  peak: '^',
  pine: 'T',
  stream: '~',
  chasm: '=',
  ridge: '"',
  track: ':',
};

const IMPASSABLE = new Set([TILE.rock, TILE.peak, TILE.pine]);

/** Whether a tile can ever be walked on (before gear is considered). */
export function isSolid(tile) {
  return IMPASSABLE.has(tile);
}

function idx(x, y) {
  return y * MAP_W + x;
}

function regionOf(x, y) {
  return { rx: Math.floor(x / REGION_W), ry: Math.floor(y / REGION_H) };
}

function regionCentre(rx, ry) {
  return { x: rx * REGION_W + Math.floor(REGION_W / 2), y: ry * REGION_H + Math.floor(REGION_H / 2) };
}

/** Carve a 1-wide L-shaped corridor between two points, recording every tile it opens. */
function carveCorridor(grid, corridors, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const stepX = x1 > x0 ? 1 : -1;
  while (x !== x1) {
    if (grid[idx(x, y)] === TILE.rock) grid[idx(x, y)] = TILE.ground;
    corridors.push({ x, y });
    x += stepX;
  }
  const stepY = y1 > y0 ? 1 : -1;
  while (y !== y1) {
    if (grid[idx(x, y)] === TILE.rock) grid[idx(x, y)] = TILE.ground;
    corridors.push({ x, y });
    y += stepY;
  }
  if (grid[idx(x, y)] === TILE.rock) grid[idx(x, y)] = TILE.ground;
  corridors.push({ x, y });
}

/**
 * Build the pass for `seed`. Returns the grid (a string of MAP_W*MAP_H glyphs), the
 * start tile, the quest, the clue stones, the placed gear, the enemies and the corridor
 * tiles (the ones a rockfall can close on the way back).
 */
export function generatePass(seed, random) {
  const grid = new Array(MAP_W * MAP_H).fill(TILE.rock);
  const corridors = [];

  // Open ground in every region, leaving a one-tile rock rim around each.
  for (let ry = 0; ry < 3; ry += 1) {
    for (let rx = 0; rx < 3; rx += 1) {
      const x0 = rx * REGION_W;
      const y0 = ry * REGION_H;
      for (let y = y0 + 1; y < y0 + REGION_H - 1; y += 1) {
        for (let x = x0 + 1; x < x0 + REGION_W - 1; x += 1) {
          grid[idx(x, y)] = TILE.ground;
        }
      }
    }
  }

  // Corridors join each region to its right and lower neighbour, centre to centre.
  for (let ry = 0; ry < 3; ry += 1) {
    for (let rx = 0; rx < 3; rx += 1) {
      const c = regionCentre(rx, ry);
      if (rx < 2) {
        const n = regionCentre(rx + 1, ry);
        carveCorridor(grid, corridors, c.x, c.y, n.x, n.y);
      }
      if (ry < 2) {
        const n = regionCentre(rx, ry + 1);
        carveCorridor(grid, corridors, c.x, c.y, n.x, n.y);
      }
    }
  }

  const centres = [];
  for (let ry = 0; ry < 3; ry += 1) {
    for (let rx = 0; rx < 3; rx += 1) centres.push(regionCentre(rx, ry));
  }
  const isCentre = (x, y) => centres.some((c) => c.x === x && c.y === y);

  // Scatter a feature inside a region, never on a centre, a corridor tile or another feature.
  function scatter(rx, ry, tile, count, avoidCorridor) {
    const x0 = rx * REGION_W + 1;
    const y0 = ry * REGION_H + 1;
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < 200) {
      tries += 1;
      const x = randInt(random, x0, x0 + REGION_W - 3);
      const y = randInt(random, y0, y0 + REGION_H - 3);
      if (grid[idx(x, y)] !== TILE.ground) continue;
      if (isCentre(x, y)) continue;
      if (avoidCorridor && corridors.some((c) => c.x === x && c.y === y)) continue;
      grid[idx(x, y)] = tile;
      placed += 1;
    }
    return placed;
  }

  // Meadow grass at the trailhead; snow on the high ground.
  scatter(0, 2, TILE.grass, 24, false);
  scatter(2, 0, TILE.snow, 14, false);
  scatter(1, 0, TILE.snow, 8, false);
  // Rock, pine and peak clusters everywhere but the trailhead.
  for (let ry = 0; ry < 3; ry += 1) {
    for (let rx = 0; rx < 3; rx += 1) {
      if (rx === 0 && ry === 2) continue;
      scatter(rx, ry, TILE.rock, randInt(random, 4, 8), true);
    }
  }
  scatter(1, 2, TILE.pine, 9, true);
  scatter(0, 1, TILE.pine, 7, true);
  scatter(2, 0, TILE.peak, 7, true);
  scatter(1, 0, TILE.peak, 5, true);
  // Ridges: high ground where a fighter stands firmer.
  scatter(2, 1, TILE.ridge, 6, true);
  scatter(1, 1, TILE.ridge, 4, true);
  scatter(0, 0, TILE.ridge, 4, true);
  // Streams across regions 3 and 6, with gaps to wade through.
  for (const [rx, ry] of [[2, 2], [0, 0]]) {
    const y = ry * REGION_H + randInt(random, 3, REGION_H - 4);
    for (let x = rx * REGION_W + 1; x < rx * REGION_W + REGION_W - 1; x += 1) {
      if (grid[idx(x, y)] === TILE.ground && !isCentre(x, y) && random() > 0.25) grid[idx(x, y)] = TILE.stream;
    }
  }
  // The chasm cuts region 7 top to bottom; its corridor tiles stay chasm, so only a rope
  // carries a climber across — the mountain's one hard gate.
  {
    const rx = 1;
    const ry = 1;
    const x = rx * REGION_W + randInt(random, 8, REGION_W - 9);
    for (let y = ry * REGION_H + 1; y < ry * REGION_H + REGION_H - 1; y += 1) {
      if (grid[idx(x, y)] !== TILE.rock && !isCentre(x, y)) grid[idx(x, y)] = TILE.chasm;
    }
  }

  // The quest: one per seed, always in the far country.
  const questType = pick(random, ['relic', 'curse', 'beast']);
  const quest = {
    type: questType,
    title: QUESTS[questType].title,
    target: QUESTS[questType].target,
    targetRegion: questType === 'curse' ? 8 : 9,
    targetName: REGION_NAMES[questType === 'curse' ? 8 : 9],
  };

  const start = regionCentre(0, 2);
  grid[idx(start.x, start.y)] = TILE.ground;

  // Pick a free ground tile inside a region, away from its centre.
  function freeTile(rx, ry) {
    for (let tries = 0; tries < 300; tries += 1) {
      const x = randInt(random, rx * REGION_W + 2, rx * REGION_W + REGION_W - 3);
      const y = randInt(random, ry * REGION_H + 2, ry * REGION_H + REGION_H - 3);
      if (grid[idx(x, y)] === TILE.ground && !isCentre(x, y)) return { x, y };
    }
    const c = regionCentre(rx, ry);
    return { x: c.x + 2, y: c.y };
  }

  // Gear, laid where the road to it runs first: torch before the dark hollow, boots
  // before the streams, rope before the chasm, sword before the beast.
  const gearSpots = [];
  function placeGear(kind, rx, ry) {
    const spot = freeTile(rx, ry);
    gearSpots.push({ x: spot.x, y: spot.y, kind });
    return spot;
  }
  placeGear('torch', 1, 2);
  placeGear('boots', 2, 2);
  placeGear('sword', 0, 1);
  placeGear('rope', 0, 0);
  if (questType === 'curse') placeGear('charm', 2, 1);
  for (let i = 0; i < 5; i += 1) {
    const [rx, ry] = pick(random, [[1, 2], [2, 2], [0, 1], [2, 1], [1, 0]]);
    placeGear('herb', rx, ry);
  }

  // The true clue stands by the trailhead; two old carvings elsewhere lie.
  const clueSpot = { x: start.x + 3, y: start.y - 1 };
  if (grid[idx(clueSpot.x, clueSpot.y)] !== TILE.ground) clueSpot.y = start.y + 1;
  grid[idx(clueSpot.x, clueSpot.y)] = TILE.ground;
  const clues = [
    {
      x: clueSpot.x,
      y: clueSpot.y,
      true: true,
      text:
        questType === 'relic'
          ? 'The sign reads: THE SUNKEN BELL LIES IN THE HIGH CRAG, REGION 9. The pinewood wolves fear fire.'
          : questType === 'curse'
            ? 'The sign reads: THE SHRINE WAITS IN WINDY RIDGE, REGION 8. Only a rowan charm breaks its curse.'
            : 'The sign reads: GREYBACK DENS IN THE HIGH CRAG, REGION 9. Bring a blade — fists will not do.',
    },
    { x: 0, y: 0, true: false, text: "An old carving: 'The bell sleeps beneath the lake.' The lake is a lie." },
    { x: 0, y: 0, true: false, text: "A weathered mark: 'The beast nests in the quarry.' Nothing nests there now." },
  ];
  const decoy1 = freeTile(0, 1);
  const decoy2 = freeTile(2, 1);
  clues[1].x = decoy1.x;
  clues[1].y = decoy1.y;
  clues[2].x = decoy2.x;
  clues[2].y = decoy2.y;

  // The quest's mark: a relic to carry home, a shrine to uncurse, a beast to drive out.
  let target = null;
  if (questType === 'relic') {
    const spot = freeTile(2, 0);
    target = { x: spot.x, y: spot.y, kind: 'relic' };
  } else if (questType === 'curse') {
    const spot = freeTile(1, 0);
    target = { x: spot.x, y: spot.y, kind: 'shrine' };
  }

  // Beasts and vermin, by region: wolves in the pinewood, snakes by the water,
  // eagles on the high ridges, and Greyback himself on the summit.
  const enemies = [];
  function spawn(kind, rx, ry, count) {
    for (let i = 0; i < count; i += 1) {
      const spot = freeTile(rx, ry);
      enemies.push({ x: spot.x, y: spot.y, kind, hp: ENEMY[kind].hp });
    }
  }
  spawn('wolf', 1, 2, 2);
  spawn('snake', 2, 2, 2);
  spawn('wolf', 0, 1, 2);
  spawn('snake', 1, 1, 2);
  spawn('eagle', 2, 1, 2);
  spawn('wolf', 1, 1, 1);
  spawn('eagle', 1, 0, 2);
  spawn('wolf', 2, 0, 2);
  if (questType === 'beast') {
    const spot = freeTile(2, 0);
    enemies.push({ x: spot.x, y: spot.y, kind: 'beast', hp: ENEMY.beast.hp });
    target = { x: spot.x, y: spot.y, kind: 'beast' };
  }

  // Last, a promise the mountain keeps: with every piece of gear, the start reaches
  // the quest's mark and every cache. If some scatter walled one off, carve a way.
  {
    const blocked = (x, y) => x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || IMPASSABLE.has(grid[idx(x, y)]);
    const seen = new Set([idx(start.x, start.y)]);
    const queue = [{ x: start.x, y: start.y }];
    while (queue.length > 0) {
      const cur = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (blocked(nx, ny) || seen.has(idx(nx, ny))) continue;
        seen.add(idx(nx, ny));
        queue.push({ x: nx, y: ny });
      }
    }
    const mustReach = [...gearSpots, ...clues, ...(target ? [target] : [])];
    for (const spot of mustReach) {
      if (seen.has(idx(spot.x, spot.y))) continue;
      let x = start.x;
      let y = start.y;
      const stepX = spot.x > x ? 1 : -1;
      while (x !== spot.x) {
        if (IMPASSABLE.has(grid[idx(x, y)])) grid[idx(x, y)] = TILE.ground;
        seen.add(idx(x, y));
        x += stepX;
      }
      const stepY = spot.y > y ? 1 : -1;
      while (y !== spot.y) {
        if (IMPASSABLE.has(grid[idx(x, y)])) grid[idx(x, y)] = TILE.ground;
        seen.add(idx(x, y));
        y += stepY;
      }
    }
  }

  return {
    grid: grid.join(''),
    corridors,
    start,
    quest,
    clues,
    gearSpots,
    target,
    enemies,
    regionNameAt(x, y) {
      const { rx, ry } = regionOf(x, y);
      return REGION_NAMES[regionNumber(rx, ry)];
    },
    regionNumberAt(x, y) {
      const { rx, ry } = regionOf(x, y);
      return regionNumber(rx, ry);
    },
  };
}
