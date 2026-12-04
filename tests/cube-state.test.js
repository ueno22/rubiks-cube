import test from 'node:test';
import assert from 'node:assert/strict';
import { CubeState, CubeController, createShuffle } from '../cube-state.js';

test('各面の4回転で初期状態に戻り、整数座標を保つ', () => {
  for (const face of 'RLUDFB') {
    const cube = new CubeState(); const before = cube.serialize();
    for (let i = 0; i < 4; i++) cube.applyMove(face);
    assert.equal(cube.serialize(), before);
    assert.ok(cube.cubies.every((c) => c.pos.every(Number.isInteger)));
  }
});

test('回転と逆回転が相殺される', () => {
  const cube = new CubeState(); const before = cube.serialize();
  for (const face of 'RLUDFB') { cube.applyMove(face); cube.applyMove(`${face}'`); }
  assert.equal(cube.serialize(), before); assert.equal(cube.isSolved(), true);
});

test('シャッフルで未完成になり、逆順適用で完成する', () => {
  const cube = new CubeState();
  const moves = createShuffle(30, (() => { let n = .137; return () => (n = (n * 7.13) % 1); })());
  moves.forEach((m) => cube.applyMove(m));
  assert.equal(cube.isSolved(), false);
  moves.toReversed().forEach((m) => cube.applyMove(CubeState.inverse(m)));
  assert.equal(cube.isSolved(), true);
});

test('Undo / Redo と手数カウントが一致する', () => {
  const control = new CubeController(); const initial = control.state.serialize();
  ['R','U',"F'"].forEach((m) => control.move(m));
  const moved = control.state.serialize(); assert.equal(control.moveCount, 3);
  control.undo(); control.undo(); control.undo();
  assert.equal(control.state.serialize(), initial); assert.equal(control.moveCount, 0);
  control.redo(); control.redo(); control.redo();
  assert.equal(control.state.serialize(), moved); assert.equal(control.moveCount, 3);
});

test('長い操作後も全座標と回転行列が離散値のまま', () => {
  const cube = new CubeState(); const moves = createShuffle(1200);
  moves.forEach((m) => cube.applyMove(m));
  for (const cubie of cube.cubies) {
    assert.ok(cubie.pos.every((n) => [-1,0,1].includes(n)));
    assert.ok(cubie.orientation.flat().every((n) => [-1,0,1].includes(n)));
  }
});
