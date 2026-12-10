const WIDTH = 10;
const HEIGHT = 20;
const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const SHAPES = {
  I: [[1], [1], [1], [1]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1]],
  S: [[0, 1, 1], [1, 1, 0]],
  Z: [[1, 1, 0], [0, 1, 1]],
  J: [[1, 0, 0], [1, 1, 1]],
  L: [[0, 0, 1], [1, 1, 1]],
};

function requireGame(game) {
  if (!game || !Array.isArray(game.board) || game.board.length !== HEIGHT || !game.current || !['running', 'paused', 'ended'].includes(game.status)) {
    throw new TypeError('A valid game state is required');
  }
}

function drawType(game) {
  if (game.bag.length === 0) {
    game.bag = [...TYPES];
    for (let i = game.bag.length - 1; i > 0; i -= 1) {
      const value = game.random();
      if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('random() must return a number in [0, 1)');
      const j = Math.floor(value * (i + 1));
      [game.bag[i], game.bag[j]] = [game.bag[j], game.bag[i]];
    }
  }
  return game.bag.pop();
}

function makePiece(type) {
  const shape = SHAPES[type].map((row) => [...row]);
  return { type, shape, x: Math.floor((WIDTH - shape[0].length) / 2), y: 0, rotation: 0 };
}

function collides(game, piece) {
  for (let row = 0; row < piece.shape.length; row += 1) {
    for (let col = 0; col < piece.shape[row].length; col += 1) {
      if (!piece.shape[row][col]) continue;
      const x = piece.x + col;
      const y = piece.y + row;
      if (x < 0 || x >= WIDTH || y >= HEIGHT) return true;
      if (y >= 0 && game.board[y][x] !== null) return true;
    }
  }
  return false;
}

function spawnNext(game) {
  game.current = game.next;
  game.next = makePiece(drawType(game));
  // A spawn position is occupied when a locked cell lies within the new
  // piece's top-aligned bounding area, including empty cells in its matrix.
  const overlapsSpawnArea = game.current.shape.some((row, y) =>
    row.some((_, x) => game.board[game.current.y + y]?.[game.current.x + x] !== null),
  );
  if (collides(game, game.current) || overlapsSpawnArea) game.status = 'ended';
}

function lockPiece(game) {
  for (let row = 0; row < game.current.shape.length; row += 1) {
    for (let col = 0; col < game.current.shape[row].length; col += 1) {
      if (!game.current.shape[row][col]) continue;
      const y = game.current.y + row;
      const x = game.current.x + col;
      if (y < 0) {
        game.status = 'ended';
        return;
      }
      game.board[y][x] = game.current.type;
    }
  }
  const remaining = game.board.filter((row) => !row.every((cell) => cell !== null));
  const cleared = HEIGHT - remaining.length;
  if (cleared) {
    game.board = Array.from({ length: cleared }, () => Array(WIDTH).fill(null)).concat(remaining);
    game.lines += cleared;
    game.score += [0, 100, 300, 500, 800][cleared] ?? 800;
    game.level = Math.floor(game.lines / 10) + 1;
    game.dropInterval = Math.max(100, 1000 - (game.level - 1) * 100);
  }
  spawnNext(game);
}

export function createGame({ random = Math.random } = {}) {
  if (typeof random !== 'function') throw new TypeError('random must be a function');
  const game = {
    board: Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(null)),
    current: null,
    next: null,
    score: 0,
    lines: 0,
    level: 1,
    dropInterval: 1000,
    status: 'running',
    bag: [],
    random,
  };
  game.current = makePiece(drawType(game));
  game.next = makePiece(drawType(game));
  return game;
}

export function move(game, direction) {
  requireGame(game);
  if (!Number.isInteger(direction) || ![-1, 1].includes(direction)) throw new RangeError('direction must be -1 or 1');
  if (game.status !== 'running') return game;
  const candidate = { ...game.current, x: game.current.x + direction };
  if (!collides(game, candidate)) game.current.x = candidate.x;
  return game;
}

export function softDrop(game) {
  requireGame(game);
  if (game.status !== 'running') return game;
  const candidate = { ...game.current, y: game.current.y + 1 };
  if (collides(game, candidate)) lockPiece(game);
  else game.current.y = candidate.y;
  return game;
}

export function hardDrop(game) {
  requireGame(game);
  if (game.status !== 'running') return game;
  while (!collides(game, { ...game.current, y: game.current.y + 1 })) game.current.y += 1;
  lockPiece(game);
  return game;
}

export function rotate(game) {
  requireGame(game);
  if (game.status !== 'running') return game;
  const old = game.current.shape;
  const shape = old[0].map((_, col) => old.map((row) => row[col]).reverse());
  const candidate = { ...game.current, shape, rotation: (game.current.rotation + 1) % 4 };
  if (!collides(game, candidate)) {
    game.current.shape = shape;
    game.current.rotation = candidate.rotation;
  }
  return game;
}

export function tick(game) {
  return softDrop(game);
}

export function togglePause(game) {
  requireGame(game);
  if (game.status === 'running') game.status = 'paused';
  else if (game.status === 'paused') game.status = 'running';
  return game;
}

export function restart(game, random = game?.random ?? Math.random) {
  requireGame(game);
  const fresh = createGame({ random });
  Object.assign(game, fresh);
  return game;
}
