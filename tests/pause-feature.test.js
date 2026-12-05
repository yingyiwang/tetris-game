import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, hardDrop, togglePause } from '../src/game.js';
import { renderGame } from '../src/renderer.js';
import { startGame } from '../src/main.js';

function makeContext() {
  const calls = [];
  return {
    calls,
    fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '',
    fillRect(...args) { calls.push({ type: 'fillRect', args, fillStyle: this.fillStyle }); },
    strokeRect() {}, clearRect() {},
    fillText(...args) { calls.push({ type: 'fillText', args, fillStyle: this.fillStyle, font: this.font }); },
  };
}

function harness({ withButton = true } = {}) {
  const context = makeContext();
  const canvas = { width: 0, height: 0, getContext: () => context };
  const listeners = new Map();
  const buttonListeners = new Map();
  const button = {
    textContent: '', disabled: false,
    addEventListener(name, fn) { buttonListeners.set(name, fn); },
    removeEventListener(name) { buttonListeners.delete(name); },
    click() { if (!this.disabled) buttonListeners.get('click')?.({ preventDefault() {} }); },
  };
  const timers = new Map();
  let nextTimer = 0;
  const target = {
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const info = { textContent: '' };
  const app = startGame({
    canvas, info: { element: info }, pauseButton: withButton ? button : undefined, target, random: () => 0,
    setTimer(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimer(id) { timers.delete(id); },
  });
  return {
    app, button, canvas, context, info, timers,
    key(key, repeat = false) { listeners.get('keydown')({ key, repeat, preventDefault() {} }); },
    stop() { app.stop(); },
  };
}

// AC-1：暂停停止重力计时并完整保留进度。
export function testPauseStopsGravityAndPreservesProgress() {
  const h = harness();
  const { app, button, timers } = h;
  app.game.score = 321;
  app.game.lines = 7;
  const before = JSON.stringify({ board: app.game.board, current: app.game.current, next: app.game.next, score: app.game.score, lines: app.game.lines, level: app.game.level });
  button.click();
  assert.equal(app.game.status, 'paused');
  assert.equal(button.textContent, '继续');
  assert.equal(timers.size, 0);
  assert.equal(JSON.stringify({ board: app.game.board, current: app.game.current, next: app.game.next, score: app.game.score, lines: app.game.lines, level: app.game.level }), before);
  h.stop();
}
test('testPauseStopsGravityAndPreservesProgress', testPauseStopsGravityAndPreservesProgress);

// AC-2：恢复按当前等级间隔安排下落并重新接受输入。
export function testResumeRestartsGravityAtCurrentLevel() {
  const h = harness();
  h.key('p');
  h.app.game.level = 2;
  h.app.game.dropInterval = 900;
  h.key('p');
  assert.equal(h.app.game.status, 'running');
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, 900);
  const x = h.app.game.current.x;
  h.key('ArrowLeft');
  assert.equal(h.app.game.current.x, x - 1);
  h.stop();
}
test('testResumeRestartsGravityAtCurrentLevel', testResumeRestartsGravityAtCurrentLevel);

// AC-3：结束后 P 无效、暂停按钮禁用，R 仍能重新开始。
export function testGameOverIgnoresPauseAndAllowsRestart() {
  const h = harness();
  h.app.game.status = 'ended';
  h.key('p');
  assert.equal(h.app.game.status, 'ended');
  assert.equal(h.button.disabled, true);
  assert.equal(h.timers.size, 0);
  h.key('r');
  assert.equal(h.app.game.status, 'running');
  assert.equal(h.button.disabled, false);
  assert.equal(h.timers.size, 1);
  h.stop();
}
test('testGameOverIgnoresPauseAndAllowsRestart', testGameOverIgnoresPauseAndAllowsRestart);

// AC-4：暂停时移动、旋转、软降和硬降均不改变进度。
export function testPausedStateIgnoresMovementRotationAndDrop() {
  const h = harness();
  h.key('p');
  const before = JSON.stringify(h.app.game);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', ' ', 'ArrowUp', 'x', 'X']) h.key(key);
  assert.equal(JSON.stringify(h.app.game), before);
  assert.equal(h.timers.size, 0);
  h.stop();
}
test('testPausedStateIgnoresMovementRotationAndDrop', testPausedStateIgnoresMovementRotationAndDrop);

// AC-5：暂停恢复不影响第十行升级与下落间隔。
export function testPauseResumePreservesLevelProgression() {
  const game = createGame({ random: () => 0 });
  game.lines = 9;
  game.board[19].fill('locked');
  game.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  togglePause(game);
  togglePause(game);
  hardDrop(game);
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.dropInterval, 900);
  assert.throws(() => togglePause(null), TypeError);
}
test('testPauseResumePreservesLevelProgression', testPauseResumePreservesLevelProgression);

// AC-6：忽略 P 键自动重复，独立按键切换且不重复启动计时器。
export function testPauseKeyIgnoresRepeatEvents() {
  const h = harness();
  h.key('p', true);
  assert.equal(h.app.game.status, 'running');
  h.key('p');
  assert.equal(h.app.game.status, 'paused');
  h.key('p', true);
  assert.equal(h.app.game.status, 'paused');
  h.key('p');
  assert.equal(h.app.game.status, 'running');
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, h.app.game.dropInterval);
  h.stop();
}
test('testPauseKeyIgnoresRepeatEvents', testPauseKeyIgnoresRepeatEvents);

// AC-1/AC-3：按钮文本随状态更新，结束时禁用。
export function testPauseButtonTextAndGameOverDisabledState() {
  const h = harness();
  assert.equal(h.button.textContent, '暂停');
  h.button.click();
  assert.equal(h.button.textContent, '继续');
  h.app.game.status = 'ended';
  h.key('p');
  assert.equal(h.button.disabled, true);
  assert.equal(h.button.textContent, '暂停');
  h.stop();
}
test('testPauseButtonTextAndGameOverDisabledState', testPauseButtonTextAndGameOverDisabledState);

// AC-1/AC-3：暂停遮罩与 Game Over 提示分开绘制，渲染异常路径仍受检验。
export function testPausedOverlayAndGameOverDisplayAreDistinct() {
  const h = harness({ withButton: false });
  h.key('p');
  assert.ok(h.context.calls.some((call) => call.type === 'fillRect' && call.fillStyle === 'rgba(0,0,0,0.5)' && call.args[2] === 300 && call.args[3] === 600));
  assert.ok(h.context.calls.some((call) => call.type === 'fillText' && call.args[0] === '已暂停' && call.fillStyle === '#fff'));
  h.context.calls.length = 0;
  h.app.game.status = 'ended';
  renderGame(h.app.game, h.canvas);
  assert.equal(h.context.calls.some((call) => call.type === 'fillRect' && call.fillStyle === 'rgba(0,0,0,0.5)'), false);
  assert.ok(h.context.calls.some((call) => call.type === 'fillText' && call.args[0] === 'Game Over'));
  assert.throws(() => renderGame(null, h.canvas), TypeError);
  assert.throws(() => renderGame(h.app.game, null), TypeError);
  h.stop();
}
test('testPausedOverlayAndGameOverDisplayAreDistinct', testPausedOverlayAndGameOverDisplayAreDistinct);
