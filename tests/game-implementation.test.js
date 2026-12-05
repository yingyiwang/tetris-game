import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as game from '../src/game.js';
import { renderGame } from '../src/renderer.js';
import { startGame } from '../src/main.js';

const emptyBoard = () => Array.from({ length: 20 }, () => Array(10).fill(null));
const occupied = (state) => state.board.some((row) => row.some((cell) => cell !== null));

function makeContext() {
  return { fillRect() {}, strokeRect() {}, clearRect() {}, fillStyle: '', strokeStyle: '' };
}
function makeCanvas() {
  return { getContext: () => makeContext(), width: 0, height: 0 };
}

export function testIndexHtmlProvidesRequiredGameElements() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<canvas\b[^>]*id="gameCanvas"[^>]*width="300"[^>]*height="600"/);
  assert.match(html, /<canvas\b[^>]*id="nextCanvas"[^>]*width="120"[^>]*height="120"/);
  assert.match(html, /<[^>]+\bid="gameInfo"/);
  assert.match(html, /Score: 0 \/ Lines: 0 \/ Level: 1 \/ Playing/);
}
test('testIndexHtmlProvidesRequiredGameElements', testIndexHtmlProvidesRequiredGameElements);

export function testIndexHtmlLoadsMainModule() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<script\b(?=[^>]*\btype="module")(?=[^>]*\bsrc="src\/main\.js")[^>]*><\/script>/);
}
test('testIndexHtmlLoadsMainModule', testIndexHtmlLoadsMainModule);

test('createsInitialGameState', () => {
  const state = game.createGame({ random: () => 0 });
  assert.equal(state.board.length, 20);
  assert.ok(state.board.every((row) => row.length === 10 && row.every((cell) => cell === null)));
  assert.equal(state.current.y, 0);
  assert.equal(state.current.x, Math.floor((10 - state.current.shape[0].length) / 2));
  assert.equal(state.score, 0);
  assert.equal(state.lines, 0);
  assert.equal(state.level, 1);
  assert.equal(state.dropInterval, 1000);
  assert.equal(state.status, 'running');
  assert.throws(() => game.createGame({ random: 1 }), TypeError);
  assert.throws(() => game.createGame({ random: () => 1 }), RangeError);
});

test('generatesEachPieceOncePerBag', () => {
  const state = game.createGame({ random: () => 0 });
  const types = [state.current.type];
  for (let i = 0; i < 6; i += 1) {
    game.hardDrop(state);
    types.push(state.current.type);
  }
  assert.deepEqual([...types].sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
});

test('spawnsPieceAtCenteredTopPosition', () => {
  const state = game.createGame({ random: () => 0 });
  for (const piece of [state.current, state.next]) {
    assert.equal(piece.y, 0);
    assert.equal(piece.x, Math.floor((10 - piece.shape[0].length) / 2));
  }
});

test('movesPieceOneCellWhenSpaceIsAvailable', () => {
  const state = game.createGame({ random: () => 0 });
  const x = state.current.x;
  game.move(state, -1);
  assert.equal(state.current.x, x - 1);
  game.move(state, 1);
  assert.equal(state.current.x, x);
  assert.throws(() => game.move(state, 0), RangeError);
  assert.throws(() => game.move(null, 1), TypeError);
});

test('softDropsOneCellAndLocksWhenBlocked', () => {
  const state = game.createGame({ random: () => 0 });
  const y = state.current.y;
  game.softDrop(state);
  assert.equal(state.current.y, y + 1);
  state.current.y = 20 - state.current.shape.length;
  game.softDrop(state);
  assert.ok(occupied(state));
  assert.notEqual(state.status, 'ended');
  assert.throws(() => game.softDrop(undefined), TypeError);
});

test('hardDropsToLowestLegalPositionAndLocks', () => {
  const state = game.createGame({ random: () => 0 });
  game.hardDrop(state);
  assert.ok(occupied(state));
  assert.throws(() => game.hardDrop(null), TypeError);
});

test('rotatesClockwiseWhenRotationIsLegal', () => {
  const state = game.createGame({ random: () => 0 });
  const rotation = state.current.rotation;
  game.rotate(state);
  assert.equal(state.current.rotation, (rotation + 1) % 4);
  assert.throws(() => game.rotate(null), TypeError);
});

test('rejectsMovesAndRotationThatCollide', () => {
  const state = game.createGame({ random: () => 0 });
  state.current.x = 0;
  game.move(state, -1);
  assert.equal(state.current.x, 0);
  state.current.y = 19;
  const shape = JSON.stringify(state.current.shape);
  const rotation = state.current.rotation;
  game.rotate(state);
  assert.equal(JSON.stringify(state.current.shape), shape);
  assert.equal(state.current.rotation, rotation);
});

test('clearsRowsAndScoresForOneThroughFourLines', () => {
  const scores = [100, 300, 500, 800];
  for (let count = 1; count <= 4; count += 1) {
    const state = game.createGame({ random: () => 0 });
    state.board = emptyBoard();
    for (let row = 20 - count; row < 20; row += 1) state.board[row].fill('locked');
    state.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
    game.hardDrop(state);
    assert.equal(state.score, scores[count - 1]);
    assert.equal(state.lines, count);
    assert.ok(state.board.slice(0, count).every((row) => row.every((cell) => cell === null)));
  }
});

test('increasesLevelAtEachTenClearedLines', () => {
  const state = game.createGame({ random: () => 0 });
  state.lines = 9;
  state.board = emptyBoard();
  state.board[19].fill('locked');
  state.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  game.hardDrop(state);
  assert.equal(state.lines, 10);
  assert.equal(state.level, 2);
  assert.equal(state.dropInterval, 900);
  state.lines = 100;
  state.level = 10;
  state.board[19].fill('locked');
  state.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  game.hardDrop(state);
  assert.equal(state.dropInterval, 100);
});

test('endsGameWhenSpawnPositionOverlapsLockedCells', () => {
  const state = game.createGame({ random: () => 0 });
  state.board[0][state.next.x] = 'locked';
  game.hardDrop(state);
  assert.equal(state.status, 'ended');
});

test('pausesAndResumesGame', () => {
  const state = game.createGame({ random: () => 0 });
  game.togglePause(state);
  assert.equal(state.status, 'paused');
  game.togglePause(state);
  assert.equal(state.status, 'running');
  assert.throws(() => game.togglePause(null), TypeError);
});

test('restartResetsAllGameState', () => {
  const state = game.createGame({ random: () => 0 });
  state.score = 300;
  state.lines = 10;
  state.status = 'ended';
  game.restart(state, () => 0);
  assert.equal(state.score, 0);
  assert.equal(state.lines, 0);
  assert.equal(state.level, 1);
  assert.equal(state.dropInterval, 1000);
  assert.equal(state.status, 'running');
  assert.ok(state.board.every((row) => row.every((cell) => cell === null)));
  assert.throws(() => game.restart(null), TypeError);
});

test('ignoresGameplayInputWhenPausedOrEnded', () => {
  const state = game.createGame({ random: () => 0 });
  game.togglePause(state);
  const paused = JSON.stringify(state);
  game.move(state, -1);
  game.rotate(state);
  game.softDrop(state);
  game.hardDrop(state);
  game.tick(state);
  assert.equal(JSON.stringify(state), paused);
  state.status = 'ended';
  const ended = JSON.stringify(state);
  game.move(state, 1);
  game.rotate(state);
  game.softDrop(state);
  game.hardDrop(state);
  assert.equal(JSON.stringify(state), ended);
});

test('rendersCanvasAndUsesTextOnlyForStatus', () => {
  const state = game.createGame({ random: () => 0 });
  const canvas = makeCanvas();
  const info = Object.fromEntries(['score', 'lines', 'level', 'interval', 'status'].map((key) => [key, { textContent: '' }]));
  info.next = makeCanvas();
  renderGame(state, canvas, info);
  assert.equal(canvas.width, 300);
  assert.equal(canvas.height, 600);
  assert.equal(info.score.textContent, '0');
  assert.equal(info.interval.textContent, '1000ms');
  state.status = 'ended';
  renderGame(state, canvas, info);
  assert.equal(info.status.textContent, 'Game over');
  assert.throws(() => renderGame(state, null), TypeError);
  assert.throws(() => renderGame(state, { getContext: () => null }), /2D canvas context/);
  assert.throws(() => renderGame(null, canvas), TypeError);
});

test('rendersPageInformationUsingTextContent', () => {
  const state = game.createGame({ random: () => 0 });
  const info = { textContent: '', next: makeCanvas() };
  const canvas = makeCanvas();
  renderGame(state, canvas, info);
  assert.equal(info.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Playing');
  state.status = 'paused';
  renderGame(state, canvas, info);
  assert.equal(info.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Paused');
  state.status = 'ended';
  renderGame(state, canvas, info);
  assert.equal(info.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Game Over');
});

test('connectsKeyboardAndTimersAndCanStop', () => {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const timers = new Map();
  let timerId = 0;
  const app = startGame({
    canvas: makeCanvas(), target, random: () => 0,
    setTimer(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimer(id) { timers.delete(id); },
  });
  assert.equal(listeners.has('keydown'), true);
  const startX = app.game.current.x;
  let prevented = false;
  listeners.get('keydown')({ key: 'ArrowLeft', preventDefault() { prevented = true; } });
  assert.equal(app.game.current.x, startX - 1);
  assert.equal(prevented, true);
  listeners.get('keydown')({ key: 'p', preventDefault() {} });
  assert.equal(app.game.status, 'paused');
  listeners.get('keydown')({ key: 'p', preventDefault() {} });
  assert.equal(app.game.status, 'running');
  listeners.get('keydown')({ key: 'r', preventDefault() {} });
  assert.equal(app.game.score, 0);
  app.stop();
  app.stop();
  assert.equal(listeners.has('keydown'), false);
  assert.equal(timers.size, 0);
  assert.throws(() => startGame({ canvas: makeCanvas(), target: null }), TypeError);
  assert.throws(() => startGame({ canvas: makeCanvas(), target, setTimer: 1 }), TypeError);
  assert.throws(() => startGame({ canvas: null, target }), TypeError);
});

export function testKeyboardControlsMoveDropRotatePauseAndRestart() {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const app = startGame({ canvas: makeCanvas(), target, random: () => 0, setTimer: () => 1, clearTimer() {} });
  const keydown = (key) => listeners.get('keydown')({ key, preventDefault() {} });
  const initialX = app.game.current.x;
  keydown('ArrowLeft');
  assert.equal(app.game.current.x, initialX - 1);
  keydown('ArrowRight');
  assert.equal(app.game.current.x, initialX);
  const initialY = app.game.current.y;
  keydown('ArrowDown');
  assert.equal(app.game.current.y, initialY + 1);
  const initialRotation = app.game.current.rotation;
  keydown('ArrowUp');
  assert.equal(app.game.current.rotation, (initialRotation + 1) % 4);
  keydown('p');
  assert.equal(app.game.status, 'paused');
  const pausedX = app.game.current.x;
  keydown('ArrowLeft');
  assert.equal(app.game.current.x, pausedX);
  keydown('p');
  assert.equal(app.game.status, 'running');
  app.game.score = 300;
  keydown('r');
  assert.equal(app.game.score, 0);
  assert.equal(app.game.status, 'running');
  app.stop();
}
test('testKeyboardControlsMoveDropRotatePauseAndRestart', testKeyboardControlsMoveDropRotatePauseAndRestart);

export function testHardDropLocksImmediately() {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const app = startGame({ canvas: makeCanvas(), target, random: () => 0, setTimer: () => 1, clearTimer() {} });
  listeners.get('keydown')({ key: ' ', preventDefault() {} });
  assert.ok(occupied(app.game));
  assert.equal(app.game.current.y, 0);
  app.stop();
}
test('testHardDropLocksImmediately', testHardDropLocksImmediately);

export async function testPageModuleStartsGameWhenElementsExist() {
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
  const info = { textContent: '' };
  const canvas = makeCanvas();
  const preview = makeCanvas();
  globalThis.document = { getElementById(id) { return ({ gameCanvas: canvas, gameInfo: info, nextCanvas: preview })[id] ?? null; } };
  globalThis.window = target;
  globalThis.setInterval = (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; };
  globalThis.clearInterval = (id) => timers.delete(id);
  try {
    await import(`../src/main.js?page-start-${Date.now()}`);
    assert.equal(info.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Playing');
    assert.equal(preview.width, 120);
    assert.equal(listeners.has('keydown'), true);
    let prevented = false;
    listeners.get('keydown')({ key: 'ArrowLeft', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(timers.size, 1);
    listeners.get('keydown')({ key: 'r', preventDefault() {} });
    assert.equal(info.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Playing');
  } finally {
    for (const id of timers.keys()) globalThis.clearInterval(id);
    globalThis.document = originals.document;
    globalThis.window = originals.window;
    globalThis.setInterval = originals.setInterval;
    globalThis.clearInterval = originals.clearInterval;
  }
}
test('testPageModuleStartsGameWhenElementsExist', testPageModuleStartsGameWhenElementsExist);

export async function testPageModuleDoesNotStartWithoutRequiredElements() {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const listeners = new Map();
  globalThis.document = { getElementById() { return null; } };
  globalThis.window = { addEventListener(name, fn) { listeners.set(name, fn); }, removeEventListener() {} };
  try {
    await import(`../src/main.js?page-missing-elements-${Date.now()}`);
    assert.equal(listeners.size, 0);
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  }
}
test('testPageModuleDoesNotStartWithoutRequiredElements', testPageModuleDoesNotStartWithoutRequiredElements);
