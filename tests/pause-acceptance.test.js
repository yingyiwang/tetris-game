import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, hardDrop, tick, togglePause } from '../src/game.js';
import { renderGame } from '../src/renderer.js';
import { startGame } from '../src/main.js';

function makeContext() {
  const calls = [];
  return {
    calls,
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect(...args) { calls.push({ type: 'fillRect', args, fillStyle: this.fillStyle }); },
    strokeRect(...args) { calls.push({ type: 'strokeRect', args }); },
    clearRect(...args) { calls.push({ type: 'clearRect', args }); },
    fillText(...args) { calls.push({ type: 'fillText', args, fillStyle: this.fillStyle, font: this.font }); },
  };
}

function makeCanvas(context = makeContext()) {
  return { context, width: 0, height: 0, getContext() { return context; } };
}

function makeKeyboardApp() {
  const listeners = new Map();
  const timers = new Map();
  let nextTimerId = 0;
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const app = startGame({
    canvas: makeCanvas(),
    target,
    random: () => 0,
    setTimer(callback, delay) {
      const id = ++nextTimerId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) { timers.delete(id); },
  });
  return {
    app,
    timers,
    key(key, repeat = false) {
      listeners.get('keydown')({ key, repeat, preventDefault() {} });
    },
    fireNextTimer() {
      const [id, timer] = timers.entries().next().value ?? [];
      assert.notEqual(id, undefined, 'expected a scheduled gravity timer');
      timers.delete(id);
      timer.callback();
      return timer.delay;
    },
  };
}

async function startPageWithPauseButton() {
  const originals = {
    document: globalThis.document,
    window: globalThis.window,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  };
  const listeners = new Map();
  const timers = new Map();
  let timerId = 0;
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const buttonListeners = new Map();
  const button = {
    textContent: '',
    disabled: false,
    addEventListener(name, listener) { buttonListeners.set(name, listener); },
    removeEventListener(name) { buttonListeners.delete(name); },
    click() {
      if (this.disabled) return;
      buttonListeners.get('click')?.({ preventDefault() {} });
      this.onclick?.({ preventDefault() {} });
    },
  };
  const gameInfo = { textContent: '' };
  const gameCanvas = makeCanvas();
  const nextCanvas = makeCanvas();
  globalThis.document = {
    getElementById(id) {
      if (id === 'gameCanvas') return gameCanvas;
      if (id === 'gameInfo') return gameInfo;
      if (id === 'nextCanvas') return nextCanvas;
      return button;
    },
  };
  globalThis.window = target;
  globalThis.setInterval = (callback, delay) => {
    const id = ++timerId;
    timers.set(id, { callback, delay });
    return id;
  };
  globalThis.clearInterval = (id) => timers.delete(id);
  try {
    await import(`../src/main.js?pause-acceptance-${Date.now()}-${Math.random()}`);
    return {
      button,
      gameInfo,
      gameCanvas,
      timers,
      key(key, repeat = false) { listeners.get('keydown')({ key, repeat, preventDefault() {} }); },
      restore() {
        for (const id of timers.keys()) globalThis.clearInterval(id);
        globalThis.document = originals.document;
        globalThis.window = originals.window;
        globalThis.setInterval = originals.setInterval;
        globalThis.clearInterval = originals.clearInterval;
      },
    };
  } catch (error) {
    globalThis.document = originals.document;
    globalThis.window = originals.window;
    globalThis.setInterval = originals.setInterval;
    globalThis.clearInterval = originals.clearInterval;
    throw error;
  }
}

// AC-1：按 P 或点击「暂停」进入暂停，冻结进度并渲染指定遮罩和提示。
test('test_ac1_pause_freezes_progress_stops_gravity_and_renders_overlay', async () => {
  const page = await startPageWithPauseButton();
  try {
    assert.equal(page.button.textContent, '暂停');
    assert.equal(page.button.disabled, false);
    assert.equal(page.timers.size, 1);
    page.button.click();
    assert.match(page.gameInfo.textContent, /Paused/);
    assert.equal(page.button.textContent, '继续');
    assert.equal(page.timers.size, 0);

    const game = createGame({ random: () => 0 });
    game.score = 321;
    game.lines = 7;
    game.level = 1;
    const before = JSON.stringify({ board: game.board, current: game.current, next: game.next, score: game.score, lines: game.lines, level: game.level });
    togglePause(game);
    tick(game);
    assert.equal(JSON.stringify({ board: game.board, current: game.current, next: game.next, score: game.score, lines: game.lines, level: game.level }), before);

    const context = makeContext();
    const canvas = makeCanvas(context);
    renderGame(game, canvas);
    assert.ok(context.calls.some((call) => call.type === 'fillRect' && call.fillStyle === 'rgba(0,0,0,0.5)' && call.args[0] === 0 && call.args[1] === 0 && call.args[2] === 300 && call.args[3] === 600), 'pause overlay must cover the board with the specified translucent black');
    const pausedLabel = context.calls.find((call) => call.type === 'fillText' && call.args[0] === '已暂停');
    assert.ok(pausedLabel, 'paused canvas must display 已暂停');
    assert.equal(pausedLabel.fillStyle, '#fff');
    assert.match(pausedLabel.font, /\d+px/);
    assert.equal(pausedLabel.args[1], 150);
    assert.equal(pausedLabel.args[2], 300);
    assert.equal(game.score, 321);
    assert.equal(game.lines, 7);
    assert.equal(game.level, 1);
  } finally {
    page.restore();
  }
});

// AC-2：暂停后恢复计时及游戏输入，恢复的首次下落按完整等级间隔安排。
test('test_ac2_resume_restores_gravity_input_and_progress', () => {
  const harness = makeKeyboardApp();
  const { app, timers } = harness;
  const progress = JSON.stringify({ board: app.game.board, current: app.game.current, next: app.game.next, score: app.game.score, lines: app.game.lines, level: app.game.level });
  harness.key('p');
  assert.equal(app.game.status, 'paused');
  assert.equal(timers.size, 0);
  harness.key('p');
  assert.equal(app.game.status, 'running');
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].delay, app.game.dropInterval);
  assert.equal(JSON.stringify({ board: app.game.board, current: app.game.current, next: app.game.next, score: app.game.score, lines: app.game.lines, level: app.game.level }), progress);
  const x = app.game.current.x;
  harness.key('ArrowLeft');
  assert.equal(app.game.current.x, x - 1);
  const y = app.game.current.y;
  assert.equal(harness.fireNextTimer(), 1000);
  assert.equal(app.game.current.y, y + 1);
  assert.equal(timers.size, 1, 'gravity must be scheduled once after a tick');
  app.stop();
  assert.equal(timers.size, 0);
});

// AC-3：Game Over 时暂停操作无效、按钮禁用且不显示暂停遮罩；R 可重启。
test('test_ac3_game_over_rejects_pause_and_restart_remains_available', async () => {
  const page = await startPageWithPauseButton();
  try {
    for (let i = 0; i < 40 && !/Game Over/.test(page.gameInfo.textContent); i += 1) page.key(' ');
    assert.match(page.gameInfo.textContent, /Game Over/, 'repeated hard drops must reach the natural spawn-overlap game-over state');
    assert.equal(page.button.disabled, true);
    assert.equal(page.timers.size, 0);
    const context = page.gameCanvas.context;
    context.calls.length = 0;
    page.key('p');
    page.button.click();
    assert.match(page.gameInfo.textContent, /Game Over/);
    assert.equal(page.timers.size, 0);
    renderGame({ board: Array.from({ length: 20 }, () => Array(10).fill(null)), current: null, next: null, score: 0, lines: 0, level: 1, dropInterval: 1000, status: 'ended' }, page.gameCanvas);
    assert.equal(context.calls.some((call) => call.type === 'fillRect' && call.fillStyle === 'rgba(0,0,0,0.5)'), false);
    assert.equal(context.calls.some((call) => call.type === 'fillText' && call.args[0] === '已暂停'), false);
    page.key('r');
    assert.match(page.gameInfo.textContent, /Playing/);
    assert.equal(page.button.disabled, false);
    assert.equal(page.timers.size, 1);
  } finally {
    page.restore();
  }
});

// AC-4：暂停期间左右移动、软降、硬降和旋转输入均不改变状态或启动计时器。
test('test_ac4_paused_state_ignores_all_movement_rotation_and_drop_keys', () => {
  const harness = makeKeyboardApp();
  const { app, timers } = harness;
  harness.key('p');
  const pausedSnapshot = JSON.stringify(app.game);
  assert.equal(timers.size, 0);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', ' ', 'ArrowUp', 'x', 'X']) {
    harness.key(key);
    assert.equal(JSON.stringify(app.game), pausedSnapshot, `${key} must not alter a paused game`);
    assert.equal(timers.size, 0, `${key} must not schedule gravity while paused`);
  }
  app.stop();
});

// AC-5：9 行后暂停并恢复，完成第 10 行时升级至等级 2 且间隔为 900ms。
test('test_ac5_pause_resume_preserves_level_progression_at_ten_lines', () => {
  const game = createGame({ random: () => 0 });
  game.lines = 9;
  game.board[19].fill('locked');
  game.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  togglePause(game);
  assert.equal(game.lines, 9);
  togglePause(game);
  hardDrop(game);
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.dropInterval, 900);
});

// AC-6：P 的 repeat 事件不切换状态，独立快速按键可切换且计时器不重复。
test('test_ac6_pause_key_ignores_repeat_and_fast_independent_presses', () => {
  const harness = makeKeyboardApp();
  const { app, timers } = harness;
  harness.key('p', true);
  assert.equal(app.game.status, 'running');
  assert.equal(timers.size, 1);
  harness.key('p');
  assert.equal(app.game.status, 'paused');
  assert.equal(timers.size, 0);
  harness.key('p', true);
  assert.equal(app.game.status, 'paused');
  assert.equal(timers.size, 0);
  harness.key('p');
  assert.equal(app.game.status, 'running');
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].delay, app.game.dropInterval);
  harness.key('p');
  assert.equal(app.game.status, 'paused');
  assert.equal(timers.size, 0);
  harness.key('p');
  assert.equal(app.game.status, 'running');
  assert.equal(timers.size, 1, 'rapid independent presses must not create duplicate gravity timers');
  app.stop();
});
