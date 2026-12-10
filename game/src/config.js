// Every tuning number, glyph and colour in one place. The map is a fixed 72x36 grid of
// nine regions (3 across, 3 down, each 24x12); the renderer shows a 46x26 window of it
// beside a side panel, so no rule below depends on the screen size.

export const MAP_W = 72;
export const MAP_H = 36;
export const REGION_W = 24;
export const REGION_H = 12;

/** The simulation is turn based: one keypress is one turn, then the mountain answers. */
export const PLAYER_MAX_HP = 12;
export const HERB_HEAL = 5;

/** Region number (1..9) of a region column/row: 1 is the bottom-left trailhead, 9 the top-right summit. */
export function regionNumber(rx, ry) {
  return (2 - ry) * 3 + rx + 1;
}

export const REGION_NAMES = {
  1: 'Trailhead Meadow',
  2: 'Pinewood',
  3: 'Cold Stream',
  4: 'Old Quarry',
  5: 'Gloomy Hollow',
  6: 'High Pasture',
  7: 'The Chasm',
  8: 'Windy Ridge',
  9: 'High Crag',
};

/** Sight radius in tiles: the dark hollow is tighter, a storm tighter still, a torch opens it up. */
export const SIGHT = { normal: 8, dark: 4, storm: 5, torchBonus: 3 };

export const ENEMY = {
  wolf: { glyph: 'w', name: 'wolf', hp: 3, damage: 1, range: 7 },
  snake: { glyph: 's', name: 'snake', hp: 2, damage: 1, range: 6 },
  eagle: { glyph: 'e', name: 'eagle', hp: 2, damage: 1, range: 7, flies: true },
  beast: { glyph: 'B', name: 'Greyback', hp: 10, damage: 2, range: 8 },
};

export const QUESTS = {
  relic: { title: 'Recover the Relic', target: 'the Sunken Bell', targetGlyph: '!' },
  curse: { title: 'Break the Curse', target: "the shrine's curse", targetGlyph: '&' },
  beast: { title: 'Drive Out the Beast', target: 'Greyback', targetGlyph: 'B' },
};

export const GEAR = {
  sword: { glyph: '/', name: 'Mountain Sword', blurb: 'attacks deal 3 instead of 1' },
  rope: { glyph: ']', name: 'Climbing Rope', blurb: 'cross the chasm' },
  torch: { glyph: ')', name: 'Pine Torch', blurb: 'light in the dark; brandish [T] to drive beasts off' },
  boots: { glyph: '[', name: 'Felt Boots', blurb: 'cross streams without slipping' },
  charm: { glyph: 'o', name: 'Rowan Charm', blurb: 'breaks the shrine curse' },
  herb: { glyph: '+', name: 'Mountain Herb', blurb: 'eat [F] to heal 5' },
};

export const PALETTE = {
  backdrop: '#0e1116',
  panel: '#171c26',
  panelEdge: '#2c3444',
  text: '#e8e4d8',
  muted: '#9aa3b2',
  dim: '#5a6373',
  gold: '#f2c94c',
  title: '#f2c94c',
  hp: '#e5534b',
  hpLow: '#ff7a6b',
  player: '#ffd94d',
  wolf: '#e5534b',
  snake: '#7ee081',
  eagle: '#8ecae6',
  beast: '#ff5a3c',
  item: '#4fc3f7',
  relic: '#ffd94d',
  shrine: '#c77dff',
  clue: '#f2c94c',
  ground: '#8a7f6a',
  grass: '#6f8f5a',
  snow: '#cdd6e4',
  rock: '#7d8590',
  peak: '#d7dde8',
  pine: '#4e9a51',
  stream: '#4f9fd8',
  chasm: '#8a3b2e',
  ridge: '#c9a86a',
  track: '#a08b62',
  rubble: '#6b7280',
  banner: '#2a2118',
  bannerEdge: '#f2c94c',
};

export const FONT = '"Courier New", ui-monospace, Menlo, Consolas, monospace';
export const UI_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
