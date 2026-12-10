// Drawing only: the world's state and the current screen in, pixels out. The map is
// drawn as ASCII glyphs on a canvas — a 46x26 window onto the 72x36 pass, beside a
// side panel that names the seed, the region, the quest, the clue and the gear, so the
// whole game reads at a glance even when a screenshot is shrunk.

import { ENEMY, FONT, GEAR, MAP_H, MAP_W, PALETTE, UI_FONT } from './config.js';
import { TILE } from './pass.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 46;
const VIEW_H = 26;
const CELL = 20;
const MAP_X = 20;
const MAP_Y = 84;
const PANEL_X = 960;
const PANEL_W = 300;

const TILE_COLOR = {
  [TILE.ground]: PALETTE.ground,
  [TILE.grass]: PALETTE.grass,
  [TILE.snow]: PALETTE.snow,
  [TILE.rock]: PALETTE.rock,
  [TILE.peak]: PALETTE.peak,
  [TILE.pine]: PALETTE.pine,
  [TILE.stream]: PALETTE.stream,
  [TILE.chasm]: PALETTE.chasm,
  [TILE.ridge]: PALETTE.ridge,
  [TILE.track]: PALETTE.track,
};

const ENEMY_COLOR = {
  wolf: PALETTE.wolf,
  snake: PALETTE.snake,
  eagle: PALETTE.eagle,
  beast: PALETTE.beast,
};

function wrap(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / 1280, canvas.height / 720);
    view.x = (canvas.width - 1280 * view.scale) / 2;
    view.y = (canvas.height - 720 * view.scale) / 2;
  }

  function font(size, mono) {
    const key = size + (mono ? 'm' : 'u');
    if (!fonts.has(key)) fonts.set(key, `bold ${size}px ${mono ? FONT : UI_FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, mono) {
    context.font = font(size, mono);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panelBox(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function sectionHeading(label, x, y) {
    text(label, x, y, 13, PALETTE.gold, 'left');
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(x, y + 5);
    context.lineTo(x + PANEL_W - 32, y + 5);
    context.stroke();
  }

  function drawMap(world) {
    const state = world.state;
    const p = state.player;
    const vx = Math.max(0, Math.min(MAP_W - VIEW_W, p.x - Math.floor(VIEW_W / 2)));
    const vy = Math.max(0, Math.min(MAP_H - VIEW_H, p.y - Math.floor(VIEW_H / 2)));
    context.fillStyle = '#0a0d12';
    context.fillRect(MAP_X - 4, MAP_Y - 4, VIEW_W * CELL + 8, VIEW_H * CELL + 8);
    context.font = font(CELL, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let row = 0; row < VIEW_H; row += 1) {
      for (let col = 0; col < VIEW_W; col += 1) {
        const x = vx + col;
        const y = vy + row;
        const i = y * MAP_W + x;
        if (!state.explored[i]) continue;
        const seen = state.visible[i] === 1;
        const cx = MAP_X + col * CELL + CELL / 2;
        const cy = MAP_Y + row * CELL + CELL / 2;
        context.globalAlpha = seen ? 1 : 0.32;
        const tile = state.grid[i];
        context.fillStyle = TILE_COLOR[tile] || PALETTE.ground;
        context.fillText(tile, cx, cy + 1);
        context.globalAlpha = 1;
      }
    }
    // Clues, gear and the quest's mark, drawn over the ground.
    function drawGlyph(x, y, glyph, color) {
      if (x < vx || x >= vx + VIEW_W || y < vy || y >= vy + VIEW_H) return;
      const i = y * MAP_W + x;
      if (state.visible[i] !== 1) return;
      context.fillStyle = color;
      context.fillText(glyph, MAP_X + (x - vx) * CELL + CELL / 2, MAP_Y + (y - vy) * CELL + CELL / 2 + 1);
    }
    for (const clue of state.clues) drawGlyph(clue.x, clue.y, '?', PALETTE.clue);
    for (const item of state.items) {
      if (item.taken) continue;
      drawGlyph(item.x, item.y, GEAR[item.kind].glyph, PALETTE.item);
    }
    if (state.target) {
      const glyph = state.target.kind === 'relic' ? '!' : state.target.kind === 'shrine' ? '&' : 'B';
      const color = state.target.kind === 'shrine' ? PALETTE.shrine : PALETTE.relic;
      if (state.target.kind !== 'beast') drawGlyph(state.target.x, state.target.y, glyph, color);
    }
    for (const enemy of state.enemies) drawGlyph(enemy.x, enemy.y, ENEMY[enemy.kind].glyph, ENEMY_COLOR[enemy.kind]);
    // The adventurer, always on top.
    context.fillStyle = PALETTE.player;
    context.fillText('@', MAP_X + (p.x - vx) * CELL + CELL / 2, MAP_Y + (p.y - vy) * CELL + CELL / 2 + 1);
    // A gold frame around the window, and the region under the cursor of the eye.
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(MAP_X - 4.5, MAP_Y - 4.5, VIEW_W * CELL + 9, VIEW_H * CELL + 9);
  }

  function drawTopBar(world) {
    const state = world.state;
    const p = state.player;
    text('WHEN THE MOUNTAIN CALLS', 20, 34, 24, PALETTE.title, 'left');
    text('Seed ' + state.seed, 20, 58, 14, PALETTE.muted, 'left');
    const region = world.regionNumberAt(p.x, p.y);
    const regionText = 'Region ' + region + ' / 9 — ' + world.regionNameAt(p.x, p.y);
    text(regionText, 640, 34, 16, PALETTE.text, 'center');
    text('Turn ' + state.turns + '   Kills ' + state.kills, 640, 58, 14, PALETTE.muted, 'center');
    // Health bar, right.
    const barW = 150;
    const barX = 1280 - 20 - barW;
    text('HP ' + p.hp + '/' + p.maxHp, barX - 8, 34, 16, p.hp <= 4 ? PALETTE.hpLow : PALETTE.text, 'right');
    context.fillStyle = '#2a1210';
    context.fillRect(barX, 44, barW, 12);
    context.fillStyle = p.hp <= 4 ? PALETTE.hpLow : PALETTE.hp;
    context.fillRect(barX, 44, Math.max(0, (barW * p.hp) / p.maxHp), 12);
    if (state.storm) text('STORM — the pass has changed', 1280 - 20, 78, 13, PALETTE.hpLow, 'right');
  }

  function drawSidePanel(world) {
    const state = world.state;
    const p = state.player;
    let y = MAP_Y;
    panelBox(PANEL_X, y, PANEL_W, VIEW_H * CELL + 8);
    let ty = y + 24;
    const tx = PANEL_X + 16;
    // Quest.
    sectionHeading('QUEST', tx, ty);
    ty += 24;
    text(state.quest.title, tx, ty, 16, PALETTE.text, 'left');
    ty += 22;
    const questLines = wrap(
      state.objectiveDone
        ? 'Done! Carry it home: return to the trailhead, Region 1.'
        : state.quest.target + ' waits in ' + state.quest.targetName + ' (Region ' + state.quest.targetRegion + ').',
      34,
    );
    for (const line of questLines) {
      text(line, tx, ty, 14, PALETTE.muted, 'left');
      ty += 19;
    }
    ty += 8;
    // Clue.
    sectionHeading('CLUE', tx, ty);
    ty += 24;
    const readClue = state.clues.find((c) => c.read && c.true);
    const readLie = state.clues.find((c) => c.read && !c.true);
    const clueText = readClue
      ? readClue.text
      : readLie
        ? readLie.text + '  (An old carving — it lied.)'
        : 'Not yet found. Look for the signpost by the trailhead, Region 1.';
    for (const line of wrap(clueText, 34)) {
      text(line, tx, ty, 14, readClue ? PALETTE.gold : PALETTE.muted, 'left');
      ty += 19;
    }
    ty += 8;
    // Gear.
    sectionHeading('GEAR', tx, ty);
    ty += 24;
    const gearRows = [
      ['sword', state.gear.sword],
      ['rope', state.gear.rope],
      ['torch', state.gear.torch],
      ['boots', state.gear.boots],
      ['charm', state.quest.type === 'curse' ? state.gear.charm : null],
    ];
    for (const [kind, has] of gearRows) {
      if (has === null) continue;
      text((has ? '[x] ' : '[ ] ') + GEAR[kind].glyph + ' ' + GEAR[kind].name, tx, ty, 14, has ? PALETTE.text : PALETTE.dim, 'left');
      ty += 19;
    }
    text((state.gear.herbs > 0 ? '[x] ' : '[ ] ') + '+ Mountain Herb x' + state.gear.herbs + '  (press F to eat)', tx, ty, 14, state.gear.herbs > 0 ? PALETTE.text : PALETTE.dim, 'left');
    ty += 19;
    if (world.onRidge()) {
      text('You stand on a ridge: foe damage -1.', tx, ty, 14, PALETTE.ridge, 'left');
      ty += 19;
    }
    ty += 8;
    // Log, kept short so it never runs into the minimap below it.
    sectionHeading('THE MOUNTAIN SPEAKS', tx, ty);
    ty += 24;
    const mmTop = MAP_Y + VIEW_H * CELL - 76;
    const recent = state.log.slice(-4);
    let shown = 0;
    for (const line of recent) {
      for (const part of wrap(line, 34)) {
        if (ty > mmTop - 6 || shown >= 6) break;
        text(part, tx, ty, 13, PALETTE.muted, 'left');
        ty += 17;
        shown += 1;
      }
      if (ty > mmTop - 6 || shown >= 6) break;
    }
    // Minimap: nine regions, visited ones lit, yours gold.
    const mmX = PANEL_X + 16;
    const mmY = mmTop;
    sectionHeading('THE NINE REGIONS', mmX, mmY);
    const cellW = 30;
    const cellH = 20;
    const here = world.regionNumberAt(p.x, p.y);
    for (let n = 1; n <= 9; n += 1) {
      const col = (n - 1) % 3;
      const row = 2 - Math.floor((n - 1) / 3);
      const x = mmX + col * (cellW + 4);
      const yy = mmY + 12 + row * (cellH + 4);
      context.fillStyle = n === here ? '#3a2f14' : state.visited.has(n) ? '#1d2733' : '#14181f';
      context.fillRect(x, yy, cellW, cellH);
      context.strokeStyle = n === here ? PALETTE.gold : PALETTE.panelEdge;
      context.strokeRect(x + 0.5, yy + 0.5, cellW - 1, cellH - 1);
      text(String(n), x + cellW / 2, yy + 15, 13, n === here ? PALETTE.gold : PALETTE.muted, 'center');
    }
    text('You are in Region ' + here, mmX + 3 * (cellW + 4) + 8, mmY + 12 + 2 * (cellH + 4) - 22, 13, PALETTE.muted, 'left');
  }

  function adjacentFoe(world) {
    const p = world.state.player;
    for (const e of world.state.enemies) {
      if (Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1) return e;
    }
    return null;
  }

  function drawBottomBar(world) {
    const state = world.state;
    const y = MAP_Y + VIEW_H * CELL + 16;
    const foe = adjacentFoe(world);
    if (foe) {
      context.fillStyle = PALETTE.banner;
      context.fillRect(MAP_X - 4, y, VIEW_W * CELL + 8, 34);
      context.strokeStyle = PALETTE.bannerEdge;
      context.strokeRect(MAP_X - 3.5, y + 0.5, VIEW_W * CELL + 7, 33);
      let line = `A ${ENEMY[foe.kind].name} bars the trail!  Bump to attack${state.gear.sword ? ' (sword: 3 dmg)' : ' (fists: 1 dmg)'}  ·  . wait`;
      if (state.gear.torch) line += '  ·  T brandish torch';
      if (state.gear.herbs > 0) line += '  ·  F eat herb';
      line += '  ·  ridge " gives cover';
      text(line, MAP_X + 10, y + 23, 15, PALETTE.gold, 'left');
    } else {
      text('Move: arrows / HJKL / QEZC diagonals   ·   . wait   ·   F herb   ·   T torch   ·   P pause', MAP_X, y + 23, 14, PALETTE.muted, 'left');
    }
    text('Original ASCII art drawn in code — no borrowed assets. All glyphs are the game itself.', MAP_X, y + 62, 13, PALETTE.dim, 'left');
  }

  function drawTitlePanel(world, best) {
    const state = world.state;
    const w = 780;
    const h = 560;
    const x = (1280 - w) / 2;
    const y = (720 - h) / 2;
    context.fillStyle = 'rgba(10, 13, 18, 0.88)';
    context.fillRect(0, 0, 1280, 720);
    panelBox(x, y, w, h);
    let ty = y + 78;
    text('WHEN THE MOUNTAIN CALLS', 640, ty, 44, PALETTE.title, 'center');
    ty += 44;
    text('An ASCII roguelike of nine seeded regions', 640, ty, 17, PALETTE.muted, 'center');
    ty += 52;
    text('Seed ' + state.seed + '  ·  ' + state.quest.title, 640, ty, 18, PALETTE.text, 'center');
    ty += 30;
    for (const line of wrap(state.quest.target + ' waits in ' + state.quest.targetName + ' (Region ' + state.quest.targetRegion + '). One adventurer, @, crosses the pass one keyboard turn at a time.', 62)) {
      text(line, 640, ty, 16, PALETTE.muted, 'center');
      ty += 24;
    }
    ty += 16;
    text('The signpost by the trailhead tells the truth. Gear opens the way:', 640, ty, 16, PALETTE.text, 'center');
    ty += 28;
    text('/ sword    ] rope — cross the chasm    ) torch — light the dark hollow', 640, ty, 15, PALETTE.muted, 'center');
    ty += 24;
    text('[ boots — wade the streams    + herb — eat with H    o charm — breaks the curse', 640, ty, 15, PALETTE.muted, 'center');
    ty += 24;
    text('On the way home the pass changes: rockfall, storm, and a goat track.', 640, ty, 15, PALETTE.muted, 'center');
    ty += 40;
    text('Move: arrows / HJKL / QEZC   ·   . wait   ·   F herb   ·   T brandish torch   ·   P pause', 640, ty, 15, PALETTE.text, 'center');
    ty += 44;
    text('Press Enter or click to climb', 640, ty, 20, PALETTE.gold, 'center');
    ty += 34;
    text('Death ends the run. Original work — ASCII drawn in code, no borrowed assets, no libraries.', 640, ty, 13, PALETTE.dim, 'center');
  }

  function drawOverPanel(world) {
    const state = world.state;
    const w = 720;
    const lines = [
      state.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
      '',
      state.won
        ? state.quest.title + ' — done. You carried it home.'
        : 'Your run ends: ' + state.cause + '.',
      'Quest: ' + state.quest.title + ' — ' + (state.objectiveDone ? 'settled' : 'unfinished'),
      'Regions walked: ' + [...state.visited].sort((a, b) => a - b).join(', ') + '  ·  Turns: ' + state.turns + '  ·  Foes slain: ' + state.kills,
      'Seed ' + state.seed + ' — every seed is a different mountain.',
    ];
    const h = 120 + lines.length * 30 + 70;
    const x = (1280 - w) / 2;
    const y = (720 - h) / 2;
    context.fillStyle = 'rgba(10, 13, 18, 0.88)';
    context.fillRect(0, 0, 1280, 720);
    panelBox(x, y, w, h);
    text(lines[0], 640, y + 76, 36, state.won ? PALETTE.gold : PALETTE.hpLow, 'center');
    let ty = y + 130;
    for (let i = 2; i < lines.length; i += 1) {
      text(lines[i], 640, ty, 17, i === 2 ? PALETTE.text : PALETTE.muted, 'center');
      ty += 30;
    }
    text('Press R to climb again', 640, y + h - 36, 19, PALETTE.gold, 'center');
  }

  /** Paint one frame: the field, the panel and the bar for the screen the game is on. */
  function draw(world, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(world);
    drawTopBar(world);
    drawSidePanel(world);
    if (screen === SCREEN_TITLE) {
      drawTitlePanel(world);
      return;
    }
    drawBottomBar(world);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(10, 13, 18, 0.7)';
      context.fillRect(0, 0, 1280, 720);
      text('Paused', 640, 350, 40, PALETTE.text, 'center');
      text('Press P to keep climbing', 640, 396, 18, PALETTE.gold, 'center');
    } else if (screen === SCREEN_OVER) {
      drawOverPanel(world);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
