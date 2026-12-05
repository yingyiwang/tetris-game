const CELL = 30;
const COLORS = { I: '#35c9d0', O: '#f2d64b', T: '#a55be8', S: '#59c95b', Z: '#e24c4c', J: '#4b75e2', L: '#ee963c' };

function setText(info, name, value) {
  if (info?.[name]) info[name].textContent = String(value);
}

function drawCell(context, x, y, type) {
  context.fillStyle = type ? COLORS[type] : '#111827';
  context.fillRect(x * CELL, y * CELL, CELL, CELL);
  context.strokeStyle = '#374151';
  context.strokeRect(x * CELL, y * CELL, CELL, CELL);
}

function drawPiece(context, piece, offsetX = 0, offsetY = 0) {
  if (!piece) return;
  piece.shape.forEach((row, y) => row.forEach((filled, x) => {
    if (filled) drawCell(context, x + piece.x + offsetX, y + piece.y + offsetY, piece.type);
  }));
}

function drawStatePrompt(context, status) {
  if (status !== 'paused' && status !== 'ended') return;
  if (typeof context.fillText !== 'function') return;
  context.fillStyle = '#fff';
  context.font = '36px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (status === 'paused') {
    context.fillStyle = 'rgba(0,0,0,0.5)';
    context.fillRect(0, 0, 300, 600);
    context.fillStyle = '#fff';
    context.fillText('已暂停', 150, 300);
  } else {
    context.fillText('Game Over', 150, 300);
  }
}

export function renderGame(game, canvas, info = {}) {
  if (!game || !Array.isArray(game.board) || game.board.length !== 20) throw new TypeError('A valid game state is required');
  if (!canvas || typeof canvas.getContext !== 'function') throw new TypeError('A canvas element is required');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas context is required');
  canvas.width = 300;
  canvas.height = 600;
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 10; x += 1) drawCell(context, x, y, game.board[y][x]);
  }
  drawPiece(context, game.current);
  drawStatePrompt(context, game.status);
  setText(info, 'score', game.score);
  setText(info, 'lines', game.lines);
  setText(info, 'level', game.level);
  setText(info, 'interval', `${game.dropInterval}ms`);
  const legacyStatus = game.status === 'paused' ? 'Paused' : game.status === 'ended' ? 'Game over' : '';
  setText(info, 'status', legacyStatus);
  const pageInfo = info.element ?? (typeof info.textContent === 'string' ? info : null);
  if (pageInfo) {
    const status = game.status === 'paused' ? 'Paused' : game.status === 'ended' ? 'Game Over' : 'Playing';
    pageInfo.textContent = `Score: ${game.score} / Lines: ${game.lines} / Level: ${game.level} / ${status}`;
  }
  if (info.next) {
    info.next.width = 120;
    info.next.height = 120;
    const nextContext = info.next.getContext('2d');
    if (!nextContext) throw new Error('A 2D preview context is required');
    nextContext.clearRect(0, 0, 120, 120);
    const width = game.next?.shape[0].length ?? 0;
    const height = game.next?.shape.length ?? 0;
    drawPiece(nextContext, game.next, Math.floor((4 - width) / 2), Math.floor((4 - height) / 2));
  }
  return game;
}
