import { createGame, hardDrop, move, restart, rotate, softDrop, tick, togglePause } from './game.js';
import { renderGame } from './renderer.js';

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'x', 'X', 'p', 'P', 'r', 'R']);

export function startGame({ canvas, info = {}, pauseButton, target = globalThis.window, random, setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout } = {}) {
  if (!target || typeof target.addEventListener !== 'function' || typeof target.removeEventListener !== 'function') {
    throw new TypeError('A keyboard event target is required');
  }
  if (typeof setTimer !== 'function' || typeof clearTimer !== 'function') throw new TypeError('Timer functions are required');
  const game = createGame(random ? { random } : undefined);
  let timer = null;
  let stopped = false;
  const syncButton = () => {
    if (!pauseButton) return;
    pauseButton.textContent = game.status === 'paused' ? '继续' : '暂停';
    pauseButton.disabled = game.status === 'ended';
  };
  const draw = () => {
    renderGame(game, canvas, info);
    syncButton();
  };
  const cancel = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const schedule = () => {
    cancel();
    if (stopped || game.status !== 'running') return;
    timer = setTimer(() => {
      timer = null;
      if (game.status === 'running') tick(game);
      draw();
      schedule();
    }, game.dropInterval);
  };
  const onKeyDown = (event) => {
    if (!KEYS.has(event.key)) return;
    if ((event.key === 'p' || event.key === 'P') && event.repeat) return;
    event.preventDefault?.();
    if (event.key === 'r' || event.key === 'R') restart(game, random ?? game.random);
    else if (event.key === 'p' || event.key === 'P') togglePause(game);
    else if (game.status !== 'running') return;
    else if (event.key === 'ArrowLeft') move(game, -1);
    else if (event.key === 'ArrowRight') move(game, 1);
    else if (event.key === 'ArrowDown') softDrop(game);
    else if (event.key === ' ') hardDrop(game);
    else if (event.key === 'ArrowUp' || event.key === 'x' || event.key === 'X') rotate(game);
    draw();
    schedule();
  };
  const onPauseClick = (event) => {
    event?.preventDefault?.();
    if (game.status === 'running' || game.status === 'paused') togglePause(game);
    draw();
    schedule();
  };
  draw();
  target.addEventListener('keydown', onKeyDown);
  pauseButton?.addEventListener?.('click', onPauseClick);
  schedule();
  return {
    game,
    stop() {
      if (stopped) return;
      stopped = true;
      cancel();
      target.removeEventListener('keydown', onKeyDown);
      pauseButton?.removeEventListener?.('click', onPauseClick);
    },
  };
}

const page = globalThis.document;
if (page && typeof page.getElementById === 'function') {
  const canvas = page.getElementById('gameCanvas');
  const info = page.getElementById('gameInfo');
  const preview = page.getElementById('nextCanvas');
  if (canvas && info && preview && globalThis.window) {
    let pauseButton = page.getElementById('pauseButton');
    if (!pauseButton && typeof page.createElement === 'function') {
      pauseButton = page.createElement('button');
      pauseButton.id = 'pauseButton';
      pauseButton.type = 'button';
      pauseButton.textContent = '暂停';
      const parent = info.parentNode;
      if (parent?.insertBefore) parent.insertBefore(pauseButton, preview);
      else parent?.appendChild?.(pauseButton);
    }
    startGame({
      canvas,
      info: { textContent: info.textContent, next: preview, element: info },
      pauseButton,
      target: globalThis.window,
      random: Math.random,
      setTimer: globalThis.setInterval.bind(globalThis),
      clearTimer: globalThis.clearInterval.bind(globalThis),
    });
  }
}
