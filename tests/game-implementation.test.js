import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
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

// AC-4：入口页画布尺寸、信息区和初始信息满足结构契约。
export function testIndexHtmlProvidesRequiredGameElements() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<canvas\b[^>]*id="gameCanvas"[^>]*width="300"[^>]*height="600"/);
  assert.match(html, /<canvas\b[^>]*id="nextCanvas"[^>]*width="120"[^>]*height="120"/);
  assert.match(html, /<[^>]+\bid="gameInfo"/);
  assert.match(html, /Score: 0 \/ Lines: 0 \/ Level: 1 \/ Playing/);
}
test('testIndexHtmlProvidesRequiredGameElements', testIndexHtmlProvidesRequiredGameElements);

// AC-4：入口页通过 module 脚本加载 src/main.js。
export function testIndexHtmlLoadsMainModule() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<script\b(?=[^>]*\btype="module")(?=[^>]*\bsrc="src\/main\.js")[^>]*><\/script>/);
}
test('testIndexHtmlLoadsMainModule', testIndexHtmlLoadsMainModule);

// AC-1：核心初始状态以及随机数输入异常路径。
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

// AC-1：每袋包含所有七种方块。
test('generatesEachPieceOncePerBag', () => {
  const state = game.createGame({ random: () => 0 });
  const types = [state.current.type];
  for (let i = 0; i < 6; i += 1) {
    game.hardDrop(state);
    types.push(state.current.type);
  }
  assert.deepEqual([...types].sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
});

// AC-1：当前和下一个方块在顶部居中生成。
test('spawnsPieceAtCenteredTopPosition', () => {
  const state = game.createGame({ random: () => 0 });
  for (const piece of [state.current, state.next]) {
    assert.equal(piece.y, 0);
    assert.equal(piece.x, Math.floor((10 - piece.shape[0].length) / 2));
  }
});

// AC-2：合法移动正常，非法方向和无效状态抛错。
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

// AC-2：软降一格，受阻时锁定。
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

// AC-4：硬降落到底部并立即锁定。
test('hardDropsToLowestLegalPositionAndLocks', () => {
  const state = game.createGame({ random: () => 0 });
  game.hardDrop(state);
  assert.ok(occupied(state));
  assert.throws(() => game.hardDrop(null), TypeError);
});

// AC-5：合法旋转正常，无效状态抛错。
test('rotatesClockwiseWhenRotationIsLegal', () => {
  const state = game.createGame({ random: () => 0 });
  const rotation = state.current.rotation;
  game.rotate(state);
  assert.equal(state.current.rotation, (rotation + 1) % 4);
  assert.throws(() => game.rotate(null), TypeError);
});

// AC-5：边界碰撞时移动与旋转均保持原位和朝向，不进行墙踢。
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

// AC-2：消除一至四行分别按 100、300、500、800 分计分。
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

// AC-2：每累计十行升一级，二级间隔 900ms，间隔下限 100ms。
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

// AC-3：新方块生成区域与锁定格重叠时结束游戏。
test('endsGameWhenSpawnPositionOverlapsLockedCells', () => {
  const state = game.createGame({ random: () => 0 });
  state.board[0][state.next.x] = 'locked';
  game.hardDrop(state);
  assert.equal(state.status, 'ended');
});

// AC-2：暂停和恢复切换状态，无效状态抛错。
test('pausesAndResumesGame', () => {
  const state = game.createGame({ random: () => 0 });
  game.togglePause(state);
  assert.equal(state.status, 'paused');
  game.togglePause(state);
  assert.equal(state.status, 'running');
  assert.throws(() => game.togglePause(null), TypeError);
});

// AC-3：重启重置棋盘、计分、等级与状态。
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

// AC-2/AC-3：暂停或结束时忽略普通游戏输入。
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

// AC-4：渲染画布，信息使用 textContent，避免将状态作为 HTML 注入。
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

// AC-2：信息区运行、暂停和结束文案准确，并通过 textContent 更新。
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

// AC-4：键盘、定时器注入和 stop 正常工作，参数异常被拒绝。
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

// AC-4：按键确实触发移动、软降、旋转、暂停/恢复和重启。
export function testKeyboardControlsMoveDropRotatePauseAndRestart() {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const infoElement = { textContent: '' };
  const app = startGame({ canvas: makeCanvas(), info: { textContent: '', element: infoElement, next: makeCanvas() }, target, random: () => 0, setTimer: () => 1, clearTimer() {} });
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
  assert.equal(infoElement.textContent.endsWith('/ Paused'), true);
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

// AC-4：空格硬降后方块立即锁定。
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

// AC-2：消行、升级与暂停操作会刷新页面信息。
export function testGameInfoUpdatesForScoringAndPause() {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const element = { textContent: '' };
  const app = startGame({ canvas: makeCanvas(), info: { textContent: '', element, next: makeCanvas() }, target, random: () => 0, setTimer: () => 1, clearTimer() {} });
  app.game.score = 1000;
  app.game.lines = 10;
  app.game.level = 2;
  app.game.dropInterval = 900;
  renderGame(app.game, makeCanvas(), { textContent: '', element, next: makeCanvas() });
  assert.equal(element.textContent, 'Score: 1000 / Lines: 10 / Level: 2 / Playing');
  listeners.get('keydown')({ key: 'p', preventDefault() {} });
  assert.equal(element.textContent, 'Score: 1000 / Lines: 10 / Level: 2 / Paused');
  app.stop();
}
test('testGameInfoUpdatesForScoringAndPause', testGameInfoUpdatesForScoringAndPause);

// AC-3：锁定格导致下一方块生成重叠时显示 Game Over，R 清空并重启。
export function testSpawnOverlapEndsGameAndRestartResetsState() {
  const listeners = new Map();
  const target = {
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const element = { textContent: '' };
  const app = startGame({ canvas: makeCanvas(), info: { textContent: '', element, next: makeCanvas() }, target, random: () => 0, setTimer: () => 1, clearTimer() {} });
  app.game.board[0][app.game.next.x] = 'locked';
  listeners.get('keydown')({ key: ' ', preventDefault() {} });
  assert.equal(app.game.status, 'ended');
  assert.equal(element.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Game Over');
  listeners.get('keydown')({ key: 'r', preventDefault() {} });
  assert.equal(app.game.status, 'running');
  assert.equal(element.textContent, 'Score: 0 / Lines: 0 / Level: 1 / Playing');
  assert.ok(app.game.board.every((row) => row.every((cell) => cell === null)));
  assert.equal(app.game.score, 0);
  assert.equal(app.game.lines, 0);
  assert.equal(app.game.level, 1);
  app.stop();
}
test('testSpawnOverlapEndsGameAndRestartResetsState', testSpawnOverlapEndsGameAndRestartResetsState);

// AC-4：模块在页面元素齐全时启动游戏，并在缺少元素时安全退出。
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

// AC-4：页面元素缺失时不注册键盘监听或启动游戏。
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

// AC-6：以本地服务验证 /healthz 返回 200 JSON 和版本 1.0.0。
export async function testHealthzReturnsVersion100() {
  const reservation = createServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));

  const serverPath = fileURLToPath(new URL('../server.js', import.meta.url));
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(port), VERSION: '1.0.0' },
    stdio: 'ignore',
  });
  try {
    let response;
    let lastError;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (child.exitCode !== null) throw new Error(`Health server exited with code ${child.exitCode}`);
      try {
        response = await fetch(`http://127.0.0.1:${port}/healthz`);
        break;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    if (!response) throw lastError ?? new Error('Health server did not become ready');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/i);
    assert.equal((await response.json()).version, '1.0.0');
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
}
test('testHealthzReturnsVersion100', testHealthzReturnsVersion100);
