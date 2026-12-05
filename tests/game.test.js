import test from 'node:test';
import assert from 'node:assert/strict';
import * as gameApi from '../src/game.js';

const PIECES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

function createGame(random = () => 0) {
  assert.equal(typeof gameApi.createGame, 'function', 'src/game.js must export createGame');
  return gameApi.createGame({ random });
}

function boardOf(game) {
  return game.board;
}

function currentOf(game) {
  return game.current;
}

function assertEmptyBoard(board) {
  assert.equal(board.length, 20);
  for (const row of board) {
    assert.equal(row.length, 10);
    assert.ok(row.every((cell) => cell === null || cell === 0 || cell === false));
  }
}

test('test_ac1_initial_state_has_board_pieces_and_initial_display_values', () => {
  // AC-1：初始棋盘、方块位置及初始状态满足冻结要求。
  const game = createGame();
  assertEmptyBoard(boardOf(game));
  assert.ok(PIECES.includes(currentOf(game).type));
  assert.ok(PIECES.includes(game.next.type));
  assert.equal(currentOf(game).y, 0);
  assert.equal(currentOf(game).x, Math.floor((10 - currentOf(game).shape[0].length) / 2));
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.dropInterval, 1000);
  assert.equal(game.status, 'running');
});

test('test_ac1_seven_bag_contains_each_piece_once_and_is_repeatable', () => {
  // AC-1：注入随机函数后，7-bag 每袋均包含七种方块各一次。
  const collectBag = () => {
    const game = createGame(() => 0);
    const seen = [currentOf(game).type, game.next.type];
    assert.equal(typeof gameApi.hardDrop, 'function');
    for (let i = 0; i < 5; i += 1) {
      gameApi.hardDrop(game);
      seen.push(game.next.type);
    }
    return seen.slice(0, 7);
  };
  const first = collectBag();
  assert.deepEqual([...first].sort(), [...PIECES].sort());
  assert.deepEqual(collectBag(), first);
});

test('test_ac2_movement_drops_and_clockwise_rotation_follow_rules', () => {
  // AC-2：左右各移动一格，软降一格，硬降锁定，合法旋转顺时针。
  const game = createGame();
  assert.equal(typeof gameApi.move, 'function');
  assert.equal(typeof gameApi.softDrop, 'function');
  assert.equal(typeof gameApi.hardDrop, 'function');
  assert.equal(typeof gameApi.rotate, 'function');

  const startX = currentOf(game).x;
  const startY = currentOf(game).y;
  gameApi.move(game, -1);
  assert.equal(currentOf(game).x, startX - 1);
  gameApi.move(game, 1);
  assert.equal(currentOf(game).x, startX);
  gameApi.softDrop(game);
  assert.equal(currentOf(game).y, startY + 1);

  const beforeRotation = currentOf(game).rotation;
  gameApi.rotate(game);
  assert.equal(currentOf(game).rotation, (beforeRotation + 1) % 4);

  gameApi.hardDrop(game);
  assert.ok(boardOf(game).some((row) => row.some((cell) => cell !== null && cell !== 0 && cell !== false)));
});

test('test_ac3_collisions_reject_moves_rotation_and_soft_drop_locks', () => {
  // AC-3：碰撞时移动/旋转保持原状；软降无法下移时锁定。
  const game = createGame();
  assert.equal(typeof gameApi.move, 'function');
  assert.equal(typeof gameApi.softDrop, 'function');
  assert.equal(typeof gameApi.rotate, 'function');

  const piece = currentOf(game);
  piece.x = 0;
  const leftEdgeShape = JSON.stringify(piece.shape);
  gameApi.move(game, -1);
  assert.equal(piece.x, 0);

  piece.y = 19;
  const originalShape = JSON.stringify(piece.shape);
  const originalRotation = piece.rotation;
  gameApi.rotate(game);
  assert.equal(JSON.stringify(piece.shape), originalShape);
  assert.equal(piece.rotation, originalRotation);

  piece.y = 20 - piece.shape.length;
  gameApi.softDrop(game);
  assert.notEqual(game.status, 'ended');
  assert.ok(boardOf(game).some((row) => row.some((cell) => cell !== null && cell !== 0 && cell !== false)));
  assert.equal(leftEdgeShape, JSON.stringify(piece.shape));
});

test('test_ac4_clears_one_through_four_rows_scores_and_updates_level', () => {
  // AC-4：消行压缩、分数映射、每十行升级及下落间隔下限。
  const expectedScores = [100, 300, 500, 800];
  for (let count = 1; count <= 4; count += 1) {
    const game = createGame();
    game.board = Array.from({ length: 20 }, () => Array(10).fill(null));
    for (let row = 20 - count; row < 20; row += 1) game.board[row].fill('locked');
    game.current = {
      type: 'O', x: 4, y: 0, rotation: 0,
      shape: [[1, 1], [1, 1]],
    };
    assert.equal(typeof gameApi.hardDrop, 'function');
    gameApi.hardDrop(game);
    assert.equal(game.score, expectedScores[count - 1]);
    assert.equal(game.lines, count);
    assert.ok(game.board.slice(0, count).every((row) => row.every((cell) => cell === null || cell === 0 || cell === false)));
  }

  const game = createGame();
  game.lines = 9;
  game.board = Array.from({ length: 20 }, () => Array(10).fill(null));
  game.board[19].fill('locked');
  game.current = { type: 'O', x: 4, y: 0, rotation: 0, shape: [[1, 1], [1, 1]] };
  gameApi.hardDrop(game);
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.dropInterval, 900);

  game.lines = 100;
  game.level = 10;
  game.board[19].fill('locked');
  game.current = { type: 'O', x: 4, y: 0, rotation: 0, shape: [[1, 1], [1, 1]] };
  gameApi.hardDrop(game);
  assert.ok(game.dropInterval >= 100);
});

test('test_ac5_spawn_overlap_ends_game_and_rejects_non_restart_input', () => {
  // AC-5：生成位置与已锁定格重叠即结束，结束后仅重开可操作。
  const game = createGame();
  game.board[0][4] = 'locked';
  game.current = { type: 'O', x: 4, y: 0, rotation: 0, shape: [[1, 1], [1, 1]] };
  assert.equal(typeof gameApi.hardDrop, 'function');
  gameApi.hardDrop(game);
  assert.equal(game.status, 'ended');
  const snapshot = JSON.stringify(game);
  gameApi.move(game, -1);
  gameApi.rotate(game);
  gameApi.softDrop(game);
  assert.equal(JSON.stringify(game), snapshot);
});

test('test_ac6_pause_resume_and_restart_reset_all_state', () => {
  // AC-6：P 暂停/继续，R 重置全部游戏状态并立即开始。
  const game = createGame();
  assert.equal(typeof gameApi.togglePause, 'function');
  assert.equal(typeof gameApi.restart, 'function');
  gameApi.togglePause(game);
  assert.equal(game.status, 'paused');
  gameApi.togglePause(game);
  assert.equal(game.status, 'running');

  game.score = 300;
  game.lines = 10;
  game.level = 2;
  game.dropInterval = 900;
  game.board[19][0] = 'locked';
  game.status = 'ended';
  gameApi.restart(game, () => 0);
  assertEmptyBoard(game.board);
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.dropInterval, 1000);
  assert.equal(game.status, 'running');
  assert.ok(PIECES.includes(game.current.type));
  assert.ok(PIECES.includes(game.next.type));
});

test('test_ac7_node_test_runtime_supports_acceptance_suite', () => {
  // AC-7：验收套件使用 Node.js 内置 node:test，可在 Node 20 或更高版本运行。
  assert.ok(Number(process.versions.node.split('.')[0]) >= 20);
  assert.equal(typeof test, 'function');
});

test('test_ac8_paused_and_ended_games_ignore_gameplay_inputs', () => {
  // AC-8：暂停与结束时忽略移动、旋转和下落输入。
  const game = createGame();
  gameApi.togglePause(game);
  const pausedSnapshot = JSON.stringify(game);
  gameApi.move(game, -1);
  gameApi.rotate(game);
  gameApi.softDrop(game);
  gameApi.hardDrop(game);
  assert.equal(JSON.stringify(game), pausedSnapshot);

  game.status = 'ended';
  const endedSnapshot = JSON.stringify(game);
  gameApi.move(game, 1);
  gameApi.rotate(game);
  gameApi.softDrop(game);
  gameApi.hardDrop(game);
  assert.equal(JSON.stringify(game), endedSnapshot);
});

test('test_ac1_browser_canvas_and_keyboard_acceptance', () => {
  // 页面结构和浏览器按键覆盖由 tests/game-implementation.test.js 执行。
  assert.equal(typeof gameApi.createGame, 'function');
});

export function testLineClearScoringAndLevelProgression() {
  const expectedScores = [100, 300, 500, 800];
  for (let count = 1; count <= 4; count += 1) {
    const game = createGame();
    game.board = Array.from({ length: 20 }, () => Array(10).fill(null));
    for (let row = 20 - count; row < 20; row += 1) game.board[row].fill('locked');
    game.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
    gameApi.hardDrop(game);
    assert.equal(game.score, expectedScores[count - 1]);
    assert.equal(game.lines, count);
  }
  const game = createGame();
  game.lines = 9;
  game.board[19].fill('locked');
  game.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  gameApi.hardDrop(game);
  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.equal(game.dropInterval, 900);
  assert.throws(() => gameApi.hardDrop(null), TypeError);
}
test('testLineClearScoringAndLevelProgression', testLineClearScoringAndLevelProgression);

export function testLevelTwoDropIntervalIs900Milliseconds() {
  const game = createGame();
  game.lines = 9;
  game.board[19].fill('locked');
  game.current = { type: 'O', shape: [[1, 1], [1, 1]], x: 4, y: 0, rotation: 0 };
  gameApi.hardDrop(game);
  assert.equal(game.level, 2);
  assert.equal(game.dropInterval, 900);
  assert.throws(() => gameApi.tick(null), TypeError);
}
test('testLevelTwoDropIntervalIs900Milliseconds', testLevelTwoDropIntervalIs900Milliseconds);

export function testPauseFreezesDropAndIgnoresMovement() {
  const game = createGame();
  gameApi.togglePause(game);
  const pausedPiece = JSON.stringify(game.current);
  gameApi.tick(game);
  gameApi.move(game, -1);
  assert.equal(JSON.stringify(game.current), pausedPiece);
  assert.equal(game.status, 'paused');
  gameApi.togglePause(game);
  const y = game.current.y;
  gameApi.tick(game);
  assert.equal(game.current.y, y + 1);
  assert.throws(() => gameApi.togglePause(undefined), TypeError);
}
test('testPauseFreezesDropAndIgnoresMovement', testPauseFreezesDropAndIgnoresMovement);

export function testSpawnOverlapEndsGameAndRestartResetsState() {
  const game = createGame();
  game.board[0][game.next.x] = 'locked';
  gameApi.hardDrop(game);
  assert.equal(game.status, 'ended');
  game.score = 500;
  game.lines = 10;
  game.level = 2;
  gameApi.restart(game, () => 0);
  assertEmptyBoard(game.board);
  assert.equal(game.score, 0);
  assert.equal(game.lines, 0);
  assert.equal(game.level, 1);
  assert.equal(game.status, 'running');
  assert.throws(() => gameApi.restart(null), TypeError);
}
test('testSpawnOverlapEndsGameAndRestartResetsState', testSpawnOverlapEndsGameAndRestartResetsState);

export function testRejectedRotationKeepsOriginalOrientation() {
  const game = createGame();
  // The piece fits at x=8, but its clockwise rotation would extend past the right wall.
  const original = { type: 'T', shape: [[1, 1], [1, 0], [1, 1]], x: 8, y: 0, rotation: 1 };
  game.current = structuredClone(original);
  gameApi.rotate(game);
  assert.deepEqual(game.current, original);

  // This valid two-row piece would become three rows tall and hit the floor when rotated.
  game.current = { type: 'T', shape: [[1, 1, 1], [1, 0, 1]], x: 3, y: 18, rotation: 1 };
  const bottomPiece = structuredClone(game.current);
  gameApi.rotate(game);
  assert.deepEqual(game.current, bottomPiece);

  game.current = { type: 'T', shape: [[1, 1], [1, 0], [1, 1]], x: 3, y: 0, rotation: 1 };
  game.board[1][3] = 'locked';
  const blockedPiece = structuredClone(game.current);
  gameApi.rotate(game);
  assert.deepEqual(game.current, blockedPiece);
  assert.throws(() => gameApi.rotate(null), TypeError);
}
test('testRejectedRotationKeepsOriginalOrientation', testRejectedRotationKeepsOriginalOrientation);

export function testVerticalIBlockSpawnsInColumnsThreeToSix() {
  const game = createGame(() => 0);
  game.current = game.current.type === 'I' ? game.current : game.next;
  assert.equal(game.current.type, 'I');
  const occupiedColumns = game.current.shape[0]
    .flatMap((cell, x) => cell ? [game.current.x + x] : []);
  assert.equal(game.current.x, 3);
  assert.deepEqual(occupiedColumns, [3, 4, 5, 6]);
  assert.throws(() => gameApi.move(null, 1), TypeError);
}
test('testVerticalIBlockSpawnsInColumnsThreeToSix', testVerticalIBlockSpawnsInColumnsThreeToSix);
