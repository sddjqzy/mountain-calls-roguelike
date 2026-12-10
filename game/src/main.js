// Boot and the one loop: the game is turn based, so there is no frame clock — one
// keypress is one turn, the mountain answers, and the renderer paints what is there.
// The game moves between four screens: title, play, paused and run over.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_HERB, ACTION_PAUSE, ACTION_RESTART, ACTION_TORCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, seed);
  let painted = 0;
  function paint() {
    renderer.draw(scene.world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let world = createWorld(seed);
  let screen = SCREEN_TITLE;

  // Screen readers (and anyone watching the page's text) hear the screen changes and
  // the mountain's latest words.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world = createWorld(Math.floor(Math.random() * 4294967296));
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.title}. ${world.state.player.hp} health.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    announce(world.state.won ? `Victory. ${world.state.quest.title}, done in ${world.state.turns} turns.` : `The run ends: ${world.state.cause}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const step = input.takeStep();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    let acted = false;
    if (actions & ACTION_HERB) {
      world.act({ key: 'herb' });
      acted = true;
    } else if (actions & ACTION_TORCH) {
      world.act({ key: 'torch' });
      acted = true;
    } else if (step) {
      if (step[0] === 0 && step[1] === 0) world.act({ key: 'wait' });
      else world.act({ dx: step[0], dy: step[1] });
      acted = true;
    } else if (actions & ACTION_CONFIRM) {
      // Space on the trail is a held breath: wait a turn.
      world.act({ key: 'wait' });
      acted = true;
    }
    if (acted) {
      const last = world.state.log[world.state.log.length - 1];
      if (last) announce(last);
      if (world.state.over) endGame();
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world, screen);
  }

  // Leaving the tab pauses a running game rather than letting the mountain wait unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter or click to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
