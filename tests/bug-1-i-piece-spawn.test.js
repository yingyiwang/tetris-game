import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, hardDrop } from '../src/game.js';

test('BUG-1: I piece spawns vertically in a centered column', () => {
  const state = createGame({ random: () => 0 });
  let iPiece;

  for (let index = 0; index < 14; index += 1) {
    if (state.current.type === 'I') {
      iPiece = state.current;
      break;
    }
    hardDrop(state);
  }

  assert.ok(iPiece);
  assert.deepEqual(iPiece.shape, [[1], [1], [1], [1]]);
  assert.equal(iPiece.x, 4);
  assert.equal(iPiece.y, 0);
});
