// The game's rules and state, with no drawing and no browser in it: the adventurer, the
// beasts, the gear, the quest and the pass that changes behind you. act() takes one
// keyboard turn and returns what happened as bit flags, so the caller can react without
// the world knowing about screens or sound. Nothing here reads Math.random — every
// chance comes from the seeded stream, so a seed replays exactly.

import { ENEMY, GEAR, MAP_H, MAP_W, PLAYER_MAX_HP, HERB_HEAL, REGION_NAMES, SIGHT, regionNumber } from './config.js';
import { createRandom, randInt } from './random.js';
import { TILE, generatePass, isSolid } from './pass.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_KILL = 4;
export const EVENT_QUEST = 8;
export const EVENT_OVER = 16;
export const EVENT_CLUE = 32;

const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function idx(x, y) {
  return y * MAP_W + x;
}

function chebyshev(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Line of sight: true when no rock, peak or pine stands between the two tiles. */
function sees(grid, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 1; i < steps; i += 1) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    const t = grid[idx(x, y)];
    if (t === TILE.rock || t === TILE.peak || t === TILE.pine) return false;
  }
  return true;
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const pass = generatePass(seed, random);
  const grid = pass.grid.split('');
  const corridors = pass.corridors;
  const clues = pass.clues.map((c) => ({ ...c, read: false }));
  const items = pass.gearSpots.map((g) => ({ ...g, taken: false }));
  const enemies = pass.enemies.map((e) => ({ ...e, flee: 0 }));
  const explored = new Uint8Array(MAP_W * MAP_H);
  const visible = new Uint8Array(MAP_W * MAP_H);

  const state = {
    seed,
    grid,
    corridors,
    start: pass.start,
    quest: pass.quest,
    clues,
    items,
    enemies,
    explored,
    visible,
    player: { x: pass.start.x, y: pass.start.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
    gear: { sword: false, rope: false, torch: false, boots: false, charm: false, herbs: 0 },
    target: pass.target,
    objectiveDone: false,
    clueFound: false,
    storm: false,
    changed: false,
    turns: 0,
    kills: 0,
    visited: new Set([1]),
    log: [],
    over: false,
    won: false,
    cause: '',
  };

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return TILE.rock;
    return grid[idx(x, y)];
  }

  function regionNumberAt(x, y) {
    return regionNumber(Math.floor(x / 24), Math.floor(y / 12));
  }

  function sightRadius() {
    let r = SIGHT.normal;
    if (regionNumberAt(state.player.x, state.player.y) === 5) r = SIGHT.dark;
    if (state.storm) r = Math.min(r, SIGHT.storm);
    if (state.gear.torch) r += SIGHT.torchBonus;
    return r;
  }

  function recomputeVisibility() {
    visible.fill(0);
    const p = state.player;
    const r = sightRadius();
    for (let y = Math.max(0, p.y - r); y <= Math.min(MAP_H - 1, p.y + r); y += 1) {
      for (let x = Math.max(0, p.x - r); x <= Math.min(MAP_W - 1, p.x + r); x += 1) {
        if (Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > r) continue;
        if (!sees(grid, p.x, p.y, x, y)) continue;
        visible[idx(x, y)] = 1;
        explored[idx(x, y)] = 1;
      }
    }
  }

  function say(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  }

  function enemyAt(x, y) {
    for (const e of enemies) if (e.x === x && e.y === y) return e;
    return null;
  }

  /** Whether `who` (the player, or an enemy kind) may step onto a tile. */
  function canEnter(x, y, kind) {
    const t = tileAt(x, y);
    if (isSolid(t)) return false;
    if (t === TILE.chasm) {
      if (kind === 'eagle') return true;
      if (kind === 'player') return state.gear.rope;
      return false;
    }
    return true;
  }

  function onRidge() {
    return tileAt(state.player.x, state.player.y) === TILE.ridge;
  }

  function playerAttack(enemy) {
    const damage = state.gear.sword ? 3 : 1;
    enemy.hp -= damage;
    const name = ENEMY[enemy.kind].name;
    if (enemy.hp <= 0) {
      enemies.splice(enemies.indexOf(enemy), 1);
      state.kills += 1;
      say(`You slay the ${name}.`);
      if (enemy.kind === 'beast') {
        state.objectiveDone = true;
        say('Greyback is driven out! The mountain stirs behind you...');
        changeThePass();
        return EVENT_KILL | EVENT_QUEST;
      }
      return EVENT_KILL;
    }
    say(`You strike the ${name} (${enemy.hp} left).`);
    return 0;
  }

  /** The return journey: rockfall closes the old trail, new beasts wake, a storm comes
   * down — and a goat track opens where no track was. */
  function changeThePass() {
    if (state.changed) return;
    state.changed = true;
    state.storm = true;
    let closed = 0;
    let tries = 0;
    while (closed < 12 && tries < 200) {
      tries += 1;
      const c = corridors[Math.floor(random() * corridors.length)];
      if (tileAt(c.x, c.y) !== TILE.ground) continue;
      if (enemyAt(c.x, c.y) || (state.player.x === c.x && state.player.y === c.y)) continue;
      if (items.some((i) => !i.taken && i.x === c.x && i.y === c.y)) continue;
      grid[idx(c.x, c.y)] = TILE.rock;
      closed += 1;
    }
    // A goat track opens from this region's heart back toward the trailhead.
    const here = { x: Math.floor(state.player.x / 24) * 24 + 12, y: Math.floor(state.player.y / 12) * 12 + 6 };
    let x = here.x;
    let y = here.y;
    const stepX = state.start.x > x ? 1 : -1;
    while (x !== state.start.x) {
      const t = tileAt(x, y);
      if ((t === TILE.rock || t === TILE.peak || t === TILE.pine) && !enemyAt(x, y)) grid[idx(x, y)] = TILE.track;
      x += stepX;
    }
    const stepY = state.start.y > y ? 1 : -1;
    while (y !== state.start.y) {
      const t = tileAt(x, y);
      if ((t === TILE.rock || t === TILE.peak || t === TILE.pine) && !enemyAt(x, y)) grid[idx(x, y)] = TILE.track;
      y += stepY;
    }
    // Fresh beasts wake in the changed pass.
    for (let i = 0; i < 3; i += 1) {
      for (let t = 0; t < 60; t += 1) {
        const nx = state.player.x + randInt(random, -8, 8);
        const ny = state.player.y + randInt(random, -8, 8);
        if (!canEnter(nx, ny, 'wolf') || enemyAt(nx, ny)) continue;
        if (chebyshev({ x: nx, y: ny }, state.player) < 3) continue;
        enemies.push({ x: nx, y: ny, kind: 'wolf', hp: ENEMY.wolf.hp, flee: 0 });
        break;
      }
    }
    say('Rockfall! The old trail is blocked. A goat track opens; storm coming.');
  }

  function enterTile(x, y) {
    const p = state.player;
    p.x = x;
    p.y = y;
    const region = regionNumberAt(x, y);
    state.visited.add(region);
    let events = 0;
    const t = tileAt(x, y);
    if (t === TILE.stream && !state.gear.boots) {
      p.hp -= 1;
      say('You slip in the cold stream (-1 HP).');
      if (p.hp <= 0) {
        endRun(false, 'the cold stream');
        return EVENT_HIT | EVENT_OVER;
      }
    }
    // The true clue and the lying carvings.
    for (const clue of clues) {
      if (!clue.read && clue.x === x && clue.y === y) {
        clue.read = true;
        say(clue.text);
        if (clue.true) {
          state.clueFound = true;
          events |= EVENT_CLUE;
        }
      }
    }
    // Gear on the ground is picked up by walking over it.
    for (const item of items) {
      if (item.taken || item.x !== x || item.y !== y) continue;
      item.taken = true;
      if (item.kind === 'herb') {
        state.gear.herbs += 1;
        say('Picked up a mountain herb. Press F to eat one.');
      } else {
        state.gear[item.kind] = true;
        say(`Picked up the ${GEAR[item.kind].name} — ${GEAR[item.kind].blurb}.`);
      }
      events |= EVENT_PICKUP;
    }
    // The quest's mark.
    const target = state.target;
    if (target && target.x === x && target.y === y) {
      if (target.kind === 'relic') {
        state.objectiveDone = true;
        say('You lift the Sunken Bell. The mountain stirs behind you...');
        changeThePass();
        events |= EVENT_QUEST;
      } else if (target.kind === 'shrine') {
        if (state.gear.charm) {
          state.objectiveDone = true;
          say('The rowan charm burns bright — the curse breaks! The mountain stirs behind you...');
          changeThePass();
          events |= EVENT_QUEST;
        } else {
          say('The shrine is sealed by an old curse. You need a rowan charm.');
        }
      }
    }
    // Home, with the quest settled, ends the run in triumph.
    if (state.objectiveDone && x === state.start.x && y === state.start.y) {
      endRun(true, '');
      events |= EVENT_OVER;
    }
    return events;
  }

  function endRun(won, cause) {
    state.over = true;
    state.won = won;
    state.cause = cause;
    if (won) say('You step back onto the trailhead. The mountain lets you go.');
    else say(`The mountain keeps you. (${cause})`);
  }

  function enemyTurn() {
    let events = 0;
    const p = state.player;
    for (const enemy of [...enemies]) {
      if (state.over) break;
      if (enemy.flee > 0) {
        enemy.flee -= 1;
        // Flee: step to the neighbour farthest from the player.
        let best = null;
        let bestD = chebyshev(enemy, p);
        for (const [dx, dy] of DIRS8) {
          const nx = enemy.x + dx;
          const ny = enemy.y + dy;
          if (!canEnter(nx, ny, enemy.kind) || enemyAt(nx, ny)) continue;
          const d = chebyshev({ x: nx, y: ny }, p);
          if (d > bestD) {
            bestD = d;
            best = { x: nx, y: ny };
          }
        }
        if (best) {
          enemy.x = best.x;
          enemy.y = best.y;
        }
        continue;
      }
      if (chebyshev(enemy, p) === 1) {
        const base = ENEMY[enemy.kind].damage;
        const damage = Math.max(0, base - (onRidge() ? 1 : 0));
        if (damage > 0) {
          p.hp -= damage;
          say(`The ${ENEMY[enemy.kind].name} bites you (-${damage} HP).`);
          events |= EVENT_HIT;
          if (p.hp <= 0) {
            endRun(false, `slain by a ${ENEMY[enemy.kind].name}`);
            events |= EVENT_OVER;
            break;
          }
        } else {
          say(`The ${ENEMY[enemy.kind].name} snaps at you from below the ridge — no harm.`);
        }
        continue;
      }
      if (chebyshev(enemy, p) > ENEMY[enemy.kind].range) continue;
      // Hunt: the step that closes the distance most, ties broken by the seeded stream.
      const options = [];
      for (const [dx, dy] of DIRS8) {
        const nx = enemy.x + dx;
        const ny = enemy.y + dy;
        if (!canEnter(nx, ny, enemy.kind) || enemyAt(nx, ny)) continue;
        if (nx === p.x && ny === p.y) continue;
        options.push({ x: nx, y: ny, d: chebyshev({ x: nx, y: ny }, p) });
      }
      if (options.length === 0) continue;
      // Ties break by the seeded stream (a shuffle first), then the shortest step wins.
      for (let i = options.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      options.sort((a, b) => a.d - b.d);
      const step = options[0];
      if (step.d < chebyshev(enemy, p)) {
        enemy.x = step.x;
        enemy.y = step.y;
      }
    }
    return events;
  }

  /**
   * One turn. `action` is {dx, dy} to step (or bump an enemy), or {key} for
   * 'wait' | 'herb' | 'torch'. Returns EVENT_* flags.
   */
  function act(action) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;
    if (action.key === 'wait') {
      say('You catch your breath.');
    } else if (action.key === 'herb') {
      if (state.gear.herbs > 0 && p.hp < p.maxHp) {
        state.gear.herbs -= 1;
        p.hp = Math.min(p.maxHp, p.hp + HERB_HEAL);
        say(`You chew a mountain herb (+${HERB_HEAL} HP).`);
      } else if (state.gear.herbs === 0) {
        say('You carry no herbs.');
      } else {
        say('You are already hale.');
      }
    } else if (action.key === 'torch') {
      if (!state.gear.torch) {
        say('You carry no torch.');
      } else {
        let driven = 0;
        for (const enemy of enemies) {
          if ((enemy.kind === 'wolf' || enemy.kind === 'snake') && chebyshev(enemy, p) <= 2) {
            enemy.flee = 2;
            driven += 1;
          }
        }
        say(driven > 0 ? `You brandish the torch — ${driven} beast${driven > 1 ? 's' : ''} shrink back!` : 'You brandish the torch. Nothing close enough to scare.');
      }
    } else {
      const nx = p.x + action.dx;
      const ny = p.y + action.dy;
      const foe = enemyAt(nx, ny);
      if (foe) {
        events |= playerAttack(foe);
      } else if (canEnter(nx, ny, 'player')) {
        events |= enterTile(nx, ny);
      } else {
        const t = tileAt(nx, ny);
        if (t === TILE.chasm) say('A chasm yawns ahead. You need a climbing rope.');
        else say('Rock. No way through.');
      }
    }
    state.turns += 1;
    if (!state.over) events |= enemyTurn();
    recomputeVisibility();
    return events;
  }

  say('Seed ' + seed + '. ' + pass.quest.title + ': ' + pass.quest.target + ' waits in ' + pass.quest.targetName + ' (Region ' + pass.quest.targetRegion + ').');
  say('Find the signpost by the trailhead — it tells the truth.');
  recomputeVisibility();

  return {
    state,
    act,
    regionNameAt(x, y) {
      return REGION_NAMES[regionNumberAt(x, y)];
    },
    regionNumberAt,
    tileAt,
    enemyAt,
    canEnter,
    onRidge,
    sightRadius,
    recomputeVisibility,
  };
}
