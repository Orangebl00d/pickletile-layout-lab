'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./geometry.js');
const { rectangle, cells, spans, overlaps } = globalThis.LayoutGeometry;
const p = (x, y) => ({ x, y });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8,
  'Expected ' + expected + ', got ' + actual);
const total = edges => edges.reduce((s, edge) => s + edge.len, 0);

test('four courts on the 120 ft by 60 ft practice sheet', () => {
  const block = rectangle([p(140, 170), p(860, 170), p(851, 530)]);
  assert.deepEqual(block, {
    x: 500, y: 350, w: 720, h: 360, angle: 0, side: 1,
    corners: [p(140, 170), p(860, 170), p(860, 530), p(140, 530)]
  });
  const bank = { ...block, id: 'A', cols: 4, rows: 1 };
  const runs = spans(bank, 1 / 6);
  assert.equal(runs.length, 13);
  assert.equal(new Set(runs.map(e => e.id)).size, 13);
  assert.equal(total(runs.filter(e => e.outside)), 360);
  assert.equal(total(runs.filter(e => !e.outside)), 180);
  assert.deepEqual(runs.find(e => e.id === 'AV1-0'), {
    id: 'AV1-0', bank: 'A', vertical: true, outside: false, x: -180, y: -180, len: 60
  });
  assert.deepEqual(runs, spans({ ...bank, angle: -25, x: 300, y: 800 }, 1 / 6));
});

test('a diagonal bank projected on either side is square and finite', () => {
  for (const s of [-1, 1]) {
    const b = rectangle([p(0, 0), p(3, 4), p(6 - 8 * s, 8 + 6 * s)]);
    assert.equal(b.side, s);
    close(b.w, 5);
    close(b.h, 10);
    close(b.angle, 53.130102354156);
    close(b.x, 1.5 - 4 * s);
    close(b.y, 2 + 3 * s);
    close(b.corners[2].x, 3 - 8 * s);
    close(b.corners[2].y, 4 + 6 * s);
  }
});

test('a 3 by 2 bank and a 1 by 3 bank count each shared segment once', () => {
  const runs = [
    ...spans({ id: 'A', w: 90, h: 120, cols: 3, rows: 2 }, 1),
    ...spans({ id: 'B', w: 30, h: 180, cols: 1, rows: 3 }, 1)
  ];
  assert.equal(new Set(runs.map(e => e.id)).size, 27);
  assert.equal(total(runs.filter(e => e.outside)), 840);
  assert.equal(total(runs.filter(e => !e.outside)), 390);
});

test('one wide court and three narrower courts scale together without moving the outside edge', () => {
  const bank = {
    id: 'A', cols: 4, rows: 1, w: 266, h: 124, widths: [34, 33, 33, 33], depths: [62]
  };
  const layout = cells(bank);
  const runs = spans(bank, 0.5);
  assert.equal(layout.length, 4);
  assert.equal(runs.length, 13);
  for (const [i, cell] of layout.entries()) {
    close(cell.x, [-133, -65, 1, 67][i]);
    close(cell.w, i ? 66 : 68);
    close(cell.h, 124);
    close(runs[i].len, i ? 33 : 34);
    close(runs.find(e => e.id === 'AV' + i + '-0').x, cell.x);
  }
  close(layout[3].x + layout[3].w, 133);
  close(total(runs.filter(e => e.outside)), 390);
  close(total(runs.filter(e => !e.outside)), 186);
});

test('unequal depths, uniform widths and local row-major order', () => {
  const bank = { id: 'B', cols: 2, rows: 2, w: 100, h: 80, depths: [1, 3] };
  assert.deepEqual(cells(bank), [
    { x: -50, y: -40, w: 50, h: 20, col: 0, row: 0 },
    { x:   0, y: -40, w: 50, h: 20, col: 1, row: 0 },
    { x: -50, y: -20, w: 50, h: 60, col: 0, row: 1 },
    { x:   0, y: -20, w: 50, h: 60, col: 1, row: 1 }
  ]);
  const runs = spans(bank, 2);
  assert.equal(runs.find(e => e.id === 'BV1-0').len, 40);
  assert.equal(runs.find(e => e.id === 'BV1-1').len, 120);
  assert.equal(runs.find(e => e.id === 'BH0-1').y, -20);
  assert.deepEqual(cells(bank), cells({ ...bank, widths: [30, 30], depths: [20, 60] }));
});

test('rotated rectangles can touch, cross or contain one another', () => {
  const a = { x: 0, y: 0, w: 60, h: 10, angle: 45 };
  const touch = { ...a, x: -Math.SQRT1_2 * 10, y: Math.SQRT1_2 * 10 };
  assert.equal(overlaps(a, touch), false);
  assert.equal(overlaps(a, { ...touch, x: touch.x - 1 }), false);
  assert.equal(overlaps(a, { ...touch, x: touch.x + 0.0001 }), true);
  assert.equal(overlaps(a, { ...a, angle: -45 }), true);
  assert.equal(overlaps({ ...a, w: 2, h: 2 }, a), true);
  assert.equal(overlaps(a, { ...a, angle: -45, y: 48 }), true);
  assert.equal(overlaps(a, { ...a, angle: -45, y: 50 }), false);
});

test('invalid inputs and degenerate edges are rejected', () => {
  const bank = { id: 'A', w: 30, h: 60, cols: 1, rows: 1 };
  assert.equal(spans(bank, 1).length, 4);
  assert.throws(() => spans(bank, 0));
  assert.throws(() => spans({ ...bank, cols: 1.5 }, 1));
  assert.throws(() => spans({ ...bank, widths: [34, 33] }, 1));
  assert.throws(() => cells({ ...bank, depths: [0] }));
  assert.throws(() => cells({ ...bank, widths: [-1] }));
  assert.throws(() => cells({ ...bank, widths: [Infinity] }));
  assert.throws(() => rectangle([p(0, 0), p(1, 1)]));
  assert.throws(() => rectangle([p(0, 0), p(1, 1), p(Infinity, 0)]));
  assert.throws(() => rectangle([p(1, 1), p(1, 1), p(1, 2)]));
  assert.throws(() => rectangle([p(5, 6), p(8, 10), p(17, 22)]));
});
