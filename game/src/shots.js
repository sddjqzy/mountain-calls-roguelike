// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays the
// real rules forward from a fresh world for a fixed number of turns, steered by a simple
// autopilot (breadth-first paths, fight when cornered, heal when hurt, fetch the gear
// the quest needs first), so the frame is what a real game really looks like and the
// same seed always gives the same frame.

import { MAP_H, MAP_W } from './config.js';
import { createWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** Breadth-first steps from (sx, sy) to the nearest tile `isGoal` accepts. */
function findPath(world, sx, sy, isGoal) {
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (isGoal(cur.x, cur.y) && !(cur.x === sx && cur.y === sy)) {
      const steps = [];
      let node = cur;
      while (prev.get(key(node.x, node.y)) !== null) {
        const from = prev.get(key(node.x, node.y));
        steps.unshift([node.x - from.x, node.y - from.y]);
        node = from;
      }
      return steps;
    }
    for (const [dx, dy] of DIRS8) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (prev.has(key(nx, ny))) continue;
      if (!world.canEnter(nx, ny, 'player')) continue;
      if (world.enemyAt(nx, ny)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function adjacentFoes(world) {
  const p = world.state.player;
  return world.state.enemies.filter((e) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1);
}

function nearestEnemy(world) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of world.state.enemies) {
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// The pilot keeps the path it is walking: recomputing every turn flips between equal
// shortest paths as beasts move, and the climber walks back and forth on one spot.
// A cached path is only dropped when its next step is blocked, it runs out, or the
// goal changes.
const pathCache = new WeakMap();

function walkToward(world, goal) {
  const p = world.state.player;
  const sig = goal.x + ',' + goal.y + (goal.adjacent ? 'a' : 'e');
  let cached = pathCache.get(world);
  if (!cached || cached.sig !== sig || cached.steps.length === 0) {
    const isGoal = goal.adjacent
      ? (x, y) => Math.max(Math.abs(x - goal.x), Math.abs(y - goal.y)) === 1
      : (x, y) => x === goal.x && y === goal.y;
    const steps = findPath(world, p.x, p.y, isGoal);
    if (!steps || steps.length === 0) {
      pathCache.delete(world);
      return null;
    }
    cached = { sig, steps };
    pathCache.set(world, cached);
  }
  const [dx, dy] = cached.steps[0];
  const nx = p.x + dx;
  const ny = p.y + dy;
  if (!world.canEnter(nx, ny, 'player') || world.enemyAt(nx, ny)) {
    pathCache.delete(world);
    return walkToward(world, goal);
  }
  cached.steps.shift();
  return { dx, dy };
}

/** The step that puts the most distance between the player and the nearest foe. */
function retreatStep(world) {
  const p = world.state.player;
  let best = null;
  let bestD = -1;
  for (const [dx, dy] of DIRS8) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!world.canEnter(nx, ny, 'player') || world.enemyAt(nx, ny)) continue;
    let d = Infinity;
    for (const e of world.state.enemies) d = Math.min(d, Math.max(Math.abs(e.x - nx), Math.abs(e.y - ny)));
    if (d > bestD) {
      bestD = d;
      best = { dx, dy };
    }
  }
  return best;
}

/**
 * One autopilot turn. `mode` is 'quest' (play well: fetch the gear first, heal, use
 * the torch), 'encounter' (fetch the torch, then walk up to a wolf) or 'reckless'
 * (attack everything, never heal, never brandish). Exported for headless tests.
 */
export function pilotTurn(world, mode) {
  const state = world.state;
  const p = state.player;
  const foes = adjacentFoes(world);

  if (foes.length > 0) {
    if (mode === 'reckless') {
      const foe = foes.find((e) => e.kind === 'beast') || foes[0];
      return { dx: foe.x - p.x, dy: foe.y - p.y };
    }
    if (p.hp <= 6 && state.gear.herbs > 0) return { key: 'herb' };
    if (p.hp <= 3 && state.gear.herbs === 0) {
      const step = retreatStep(world);
      if (step) return step;
    }
    const close = world.state.enemies.filter(
      (e) => (e.kind === 'wolf' || e.kind === 'snake') && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 2,
    );
    if (close.length >= 1 && state.gear.torch && p.hp <= 7) return { key: 'torch' };
    // Against the beast, high ground is worth a step: a ridge cuts its bite.
    if (foes.some((e) => e.kind === 'beast') && !world.onRidge()) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (world.tileAt(nx, ny) === '"' && world.canEnter(nx, ny, 'player') && !world.enemyAt(nx, ny)) {
          return { dx, dy };
        }
      }
    }
    const foe = foes.find((e) => e.kind === 'beast') || foes[0];
    return { dx: foe.x - p.x, dy: foe.y - p.y };
  }

  let goal = null;
  if (mode === 'encounter') {
    // Read the true clue first, then take the torch, then walk up to a wolf: the
    // frame shows the clue found, the gear carried and the choice all at once.
    if (!state.clueFound) {
      const clue = state.clues.find((c) => c.true);
      if (clue) goal = { x: clue.x, y: clue.y, exact: true };
    }
    if (!goal && !state.gear.torch) {
      const torch = state.items.find((i) => !i.taken && i.kind === 'torch');
      if (torch) goal = { x: torch.x, y: torch.y, exact: true };
    }
    if (!goal) {
      const wolf = world.state.enemies.find((e) => e.kind === 'wolf');
      if (wolf) goal = { x: wolf.x, y: wolf.y, adjacent: true };
    }
  } else if (mode === 'reckless') {
    const foe = nearestEnemy(world);
    if (foe) goal = { x: foe.x, y: foe.y, adjacent: true };
  } else if (!state.objectiveDone) {
    // Hurt and carrying no medicine, go and pick some before the next fight.
    if (p.hp <= 6 && state.gear.herbs > 0) return { key: 'herb' };
    if (p.hp <= 8 && state.gear.herbs === 0) {
      const herb = state.items.find((i) => !i.taken && i.kind === 'herb');
      if (herb) goal = { x: herb.x, y: herb.y, exact: true };
    }
    // A good climb fetches the gear first: torch for the dark and the beasts, sword
    // before any fighting, charm before the shrine.
    if (!goal && !state.gear.torch) {
      const torch = state.items.find((i) => !i.taken && i.kind === 'torch');
      if (torch) goal = { x: torch.x, y: torch.y, exact: true };
    }
    if (!goal && !state.gear.sword) {
      const sword = state.items.find((i) => !i.taken && i.kind === 'sword');
      if (sword) goal = { x: sword.x, y: sword.y, exact: true };
    }
    if (!goal && state.quest.type === 'curse' && !state.gear.charm) {
      const charm = state.items.find((i) => !i.taken && i.kind === 'charm');
      if (charm) goal = { x: charm.x, y: charm.y, exact: true };
    }
    if (!goal && state.target) {
      goal = state.target.kind === 'beast'
        ? { x: state.target.x, y: state.target.y, adjacent: true }
        : { x: state.target.x, y: state.target.y, exact: true };
    }
  } else {
    goal = { x: state.start.x, y: state.start.y, exact: true };
  }
  if (!goal) return { key: 'wait' };

  const step = walkToward(world, goal);
  if (step) return step;
  // No road without the rope: go and fetch it, then try again.
  if (!state.gear.rope) {
    const rope = state.items.find((i) => !i.taken && i.kind === 'rope');
    if (rope) {
      const ropeStep = walkToward(world, { x: rope.x, y: rope.y, exact: true });
      if (ropeStep) return ropeStep;
    }
  }
  return { key: 'wait' };
}

/** Run the autopilot until `stop` says so, or the turn cap. Returns the turns played. */
function runPilot(world, mode, stop, cap) {
  let turns = 0;
  while (turns < cap && !world.state.over) {
    if (stop(world, turns)) break;
    world.act(pilotTurn(world, mode));
    turns += 1;
  }
  return turns;
}

/**
 * Set the world to the named scene (start, encounter, return or end) and return the
 * screen to draw over it.
 */
export function stageShot(name, seed) {
  if (name === 'encounter') {
    const world = createWorld(seed);
    runPilot(world, 'encounter', (w) => adjacentFoes(w).length > 0 && w.state.gear.torch, 300);
    return { world, screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    const world = createWorld(seed);
    let changedAt = -1;
    runPilot(
      world,
      'quest',
      (w, turns) => {
        if (w.state.changed && changedAt < 0) changedAt = turns;
        return changedAt >= 0 && turns - changedAt >= 10;
      },
      600,
    );
    return { world, screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'end') {
    const world = createWorld(seed);
    runPilot(world, 'reckless', () => false, 800);
    return { world, screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  const world = createWorld(seed);
  return { world, screen: SCREEN_TITLE };
}
