export const MOVE_DEFS = Object.freeze({
  R: { axis: 0, layer: 1, normal: 1 }, L: { axis: 0, layer: -1, normal: -1 },
  U: { axis: 1, layer: 1, normal: 1 }, D: { axis: 1, layer: -1, normal: -1 },
  F: { axis: 2, layer: 1, normal: 1 }, B: { axis: 2, layer: -1, normal: -1 },
});

const FACE_COLORS = {
  '1,0,0': 'red', '-1,0,0': 'orange', '0,1,0': 'white',
  '0,-1,0': 'yellow', '0,0,1': 'green', '0,0,-1': 'blue',
};

const identity = () => [[1,0,0],[0,1,0],[0,0,1]];
const mul = (a, b) => a.map((row) => b[0].map((_, c) => row.reduce((sum, v, k) => sum + v * b[k][c], 0)));
const vec = (m, v) => m.map((row) => row.reduce((sum, n, i) => sum + n * v[i], 0));
const clean = (n) => Math.round(n);

export function rotationMatrix(axis, quarterTurns) {
  const q = ((quarterTurns % 4) + 4) % 4;
  const angle = q * Math.PI / 2;
  const c = clean(Math.cos(angle));
  const s = clean(Math.sin(angle));
  if (axis === 0) return [[1,0,0],[0,c,-s],[0,s,c]];
  if (axis === 1) return [[c,0,s],[0,1,0],[-s,0,c]];
  return [[c,-s,0],[s,c,0],[0,0,1]];
}

export class CubeState {
  constructor() { this.reset(); }

  reset() {
    this.cubies = [];
    let id = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (x === 0 && y === 0 && z === 0) continue;
      const stickers = {};
      [[x,0,0],[0,y,0],[0,0,z]].forEach((n) => {
        const key = n.join(',');
        if (FACE_COLORS[key]) stickers[key] = FACE_COLORS[key];
      });
      this.cubies.push({ id: id++, pos: [x,y,z], orientation: identity(), stickers });
    }
  }

  clone() {
    const next = Object.create(CubeState.prototype);
    next.cubies = structuredClone(this.cubies);
    return next;
  }

  applyMove(notation) {
    const parsed = CubeState.parseMove(notation);
    const def = MOVE_DEFS[parsed.face];
    const quarter = -def.normal * parsed.direction;
    const rotation = rotationMatrix(def.axis, quarter);
    for (const cubie of this.cubies) {
      if (cubie.pos[def.axis] !== def.layer) continue;
      cubie.pos = vec(rotation, cubie.pos).map(clean);
      cubie.orientation = mul(rotation, cubie.orientation).map((r) => r.map(clean));
      cubie.stickers = Object.fromEntries(Object.entries(cubie.stickers).map(([normal, color]) => [
        vec(rotation, normal.split(',').map(Number)).map(clean).join(','), color,
      ]));
    }
    return this;
  }

  isSolved() {
    return Object.keys(FACE_COLORS).every((normal) => {
      const colors = this.cubies.flatMap((c) => c.stickers[normal] ? [c.stickers[normal]] : []);
      return colors.length === 9 && colors.every((color) => color === colors[0]);
    });
  }

  serialize() {
    return this.cubies.map((c) => `${c.id}:${c.pos.join('')}:${Object.entries(c.stickers).sort().map(([n,v]) => n + v).join('|')}`).join(';');
  }

  static parseMove(notation) {
    const match = /^([RLUDFB])('?)(2?)$/.exec(notation);
    if (!match) throw new Error(`Unknown move: ${notation}`);
    return { face: match[1], direction: match[2] ? -1 : 1, double: Boolean(match[3]) };
  }

  static inverse(notation) {
    const { face, direction, double } = CubeState.parseMove(notation);
    if (double) return `${face}2`;
    return direction === 1 ? `${face}'` : face;
  }
}

export class CubeController {
  constructor(state = new CubeState()) {
    this.state = state;
    this.undoStack = [];
    this.redoStack = [];
    this.moveCount = 0;
  }
  move(notation, { record = true } = {}) {
    const { face, direction, double } = CubeState.parseMove(notation);
    const normalized = `${face}${direction < 0 ? "'" : ''}${double ? '2' : ''}`;
    this.state.applyMove(normalized);
    if (double) this.state.applyMove(normalized);
    if (record) { this.undoStack.push(normalized); this.redoStack = []; this.moveCount++; }
    return normalized;
  }
  undo() {
    const move = this.undoStack.pop();
    if (!move) return null;
    this.move(CubeState.inverse(move), { record: false });
    this.redoStack.push(move); this.moveCount = Math.max(0, this.moveCount - 1);
    return CubeState.inverse(move);
  }
  redo() {
    const move = this.redoStack.pop();
    if (!move) return null;
    this.move(move, { record: false });
    this.undoStack.push(move); this.moveCount++;
    return move;
  }
  reset() { this.state.reset(); this.undoStack = []; this.redoStack = []; this.moveCount = 0; }
}

export function createShuffle(length = 24, random = Math.random) {
  const faces = Object.keys(MOVE_DEFS);
  const result = [];
  while (result.length < length) {
    const face = faces[Math.floor(random() * faces.length)];
    if (result.at(-1)?.[0] === face) continue;
    result.push(face + (random() < 0.5 ? "'" : ''));
  }
  return result;
}
