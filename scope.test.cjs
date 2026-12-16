'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./scope.js');

const pt = (x, y) => ({ x, y });
const fence = {
  id: 'F1', type: 'fence', a: pt(140, 170), b: pt(860, 170),
  role: 'Perimeter', material: 'PickleGlass', height: 10
};
const door = {
  id: 'D1', type: 'door', parent: 'F1', width: 4, height: 8, kind: 'Single',
  offset: 20, deduct: true
};
const court = {
  id: 'C1', type: 'court', sport: 'Pickleball', cols: 4, rows: 1,
  w: 720, h: 360, x: 500, y: 350, angle: -10, widths: [28, 30, 30, 32], depths: [60]
};
const canopy = {
  id: 'S1', type: 'canopy', parent: 'F1', height: 20, support: 'Glass integrated',
  points: [pt(140, 170), pt(140, 230), pt(260, 230), pt(260, 170)]
};
const light = { id: 'L1', type: 'light', x: 10, y: 15, height: 20, fixtures: 3, aim: 45 };
const items = [door, fence, court, canopy, light];

// Fixtures here have plain text fields. CSV escaping is verified separately.
function rows(project) {
  const [header, ...lines] = Scope.csv(project).split('\r\n');
  const columns = header.split(',');
  return lines.map(line => {
    const values = line.split(',');
    assert.equal(values.length, columns.length);
    return Object.fromEntries(columns.map((key, i) => [key, values[i]]));
  });
}

test('count explicit items only, group by material AND height, and deduct only checked doors', () => {
  const result = Scope.summarize({ scale: 1 / 6, items: [
    ...items,
    { ...door, id: 'D2', offset: 40, deduct: false },
    { ...fence, id: 'F2', a: pt(860, 170), b: pt(860, 530) },
    { ...fence, id: 'F3', role: 'Divider', height: 4, a: pt(320, 170), b: pt(320, 530) },
    { ...fence, id: 'F4', material: 'Chain link', height: 4, a: pt(200, 200), b: pt(218, 224) }
  ] });
  assert.deepEqual(result, {
    courts: 4, doors: 2, lights: 1, fixtures: 3, canopies: 1, area: 200,
    gross: 245, deductions: 4, net: 241, materials: [
      { material: 'PickleGlass', height: 10, gross: 180, deductions: 4, net: 176 },
      { material: 'PickleGlass', height: 4, gross: 60, deductions: 0, net: 60 },
      { material: 'Chain link', height: 4, gross: 5, deductions: 0, net: 5 }
    ]
  });
});

test('one row per item, parent-relative anchors, widths, depths, positions and explicit checks', () => {
  const [d, f, c, s, l] = rows({ scale: 1 / 6, items });
  assert.deepEqual([f.Gross_LF, f.Deductions_LF, f.Net_LF], ['120', '4', '116']);
  assert.deepEqual([d.Parent_fence, d.X_units, d.Y_units, d.Deductions_LF], ['F1', '260', '170', '']);
  assert.deepEqual([c.Column_widths_ft, c.Row_depths_ft, c.Angle_deg], ['28 | 30 | 30 | 32', '60', '-10']);
  assert.equal(s.Canopy_SF, '200');
  assert.deepEqual([l.X_units, l.Y_units, l.Fixtures, l.Aim_deg], ['10', '15', '3', '45']);
});

test('no scale keeps explicit dimensions and door position, suppresses inferred measurements', () => {
  const project = { scale: null, items: [{ ...door, offset: 0.25 }, fence, court, canopy, light] };
  const [d, f, c, s] = rows(project);
  const totals = Scope.summarize(project);
  assert.deepEqual([totals.gross, totals.net, totals.deductions, totals.area], [0, 0, 0, 0]);
  assert.deepEqual([d.X_units, d.Center_fraction, d.Opening_ft], ['320', '0.25', '4']);
  assert.deepEqual([d.Center_offset_ft, d.Deduct_opening, f.Gross_LF, f.Deductions_LF, f.Net_LF,
    c.Bank_width_ft, c.Bank_depth_ft, s.Canopy_SF], Array(8).fill(''));
  assert.equal(c.Column_widths_ft, '28 | 30 | 30 | 32');
  assert.match(f.Check, /Not to scale/);
});

test('overlapping and out-of-bounds openings cannot double deduct or make net negative', () => {
  const project = { scale: 1 / 6, items: [fence, door,
    { ...door, id: 'D2', offset: 22 }, { ...door, id: 'D3', offset: 0 },
    { ...door, id: 'D4', parent: 'missing' }] };
  assert.equal(Scope.summarize(project).deductions, 8);
  const data = rows(project);
  assert.match(data[2].Check, /Overlapping/);
  assert.match(data[3].Check, /beyond/);
  assert.match(data[4].Check, /Missing/);
});

test('formula-like notes are inert, commas and quotes are escaped, metadata is omitted', () => {
  const project = { scale: 1, name: 'private details', items: [
    { ...light, note: '\t=SUM(1,2)' },
    { ...fence, note: 'Line "one"\nline two' },
    { ...court, note: '\u200b@SUM(B1)' }
  ] };
  const csv = Scope.csv(project);
  assert.ok(csv.includes('"\'=SUM(1,2)"'));
  assert.ok(csv.includes('"Line ""one"" line two"'));
  assert.ok(csv.includes("'\u200b@SUM(B1)"));
  assert.ok(!csv.includes('private details'));
  assert.equal(csv.split('\r\n').length, 4);
});
