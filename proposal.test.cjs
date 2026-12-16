'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./geometry.js');
require('./scope.js');
require('./proposal.js');

const bank = { type: 'court', id: 'C1', x: 500, y: 350, w: 720, h: 360, angle: 0,
  cols: 4, rows: 1, widths: [28, 30, 30, 32], depths: [60], sport: 'Pickleball' };
const plan = { items: [bank], scale: 1 / 6, serial: 2 };
const perimeter = { material: 'PickleGlass', height: 10 };
const dividers = { material: 'Chain link', height: 4 };
const lights = { count: 6, height: 20 };
const canopy = { support: 'Glass integrated', height: 18 };
const door = { side: 'bottom', from: 'right', width: 4, offset: 37 };
const spec = { perimeter, dividers, lights, canopy, door };
const of = (p, type) => p.items.filter(i => i.type === type);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b);
const create = (spec, extra = []) => proposeDetails({ ...plan, items: [bank, ...extra] }, [bank], spec);

test('different court widths, correct local door parent, generated owners and no duplicate second pass', () => {
  const result = create(spec);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.added, 21);
  assert.equal(result.changed, 0);
  assert.equal(result.serial, 23);
  assert.ok(result.items.slice(1).every(i => i.owner === bank.id));
  assert.notEqual(result.items[0].widths, bank.widths);
  const [d] = of(result, 'door');
  const f = result.items.find(i => i.id === d.parent);
  close(f.a.x, 488);
  close(f.b.x, 668);
  close(f.b.y, 530);
  close(d.offset, 25);
  assert.equal(d.deduct, false);
  const project = { ...plan, ...result };
  const s = Scope.summarize(project);
  close(s.net, 540);
  close(s.area, 7200);
  assert.equal(s.fixtures, 12);
  const again = proposeDetails(project, [bank], spec);
  assert.deepEqual(again.items, result.items);
  assert.equal(again.added + again.changed, 0);
  assert.deepEqual(again.warnings, []);
});

test('respect rotated banks, total pole count, inward aim and door on first group only', () => {
  const a = { ...bank, angle: -29 };
  const b = { ...bank, id: 'C2', angle: 77, x: 1600, h: 1150 };
  const result = proposeDetails({ items: [a,b], serial: 3, scale: 1/6 }, [a,b], spec);
  assert.deepEqual(result.warnings, []);
  assert.equal(of(result, 'canopy').length, 2);
  assert.equal(of(result, 'door').length, 1);
  assert.equal(of(result, 'light').length, lights.count);
  for (const pole of of(result, 'light')) {
    const group = result.items.find(i => i.id === pole.owner);
    const t = pole.aim * Math.PI / 180;
    assert.ok((group.x - pole.x) * Math.sin(t) - (group.y - pole.y) * Math.cos(t) > 0);
  }
  close(of(result, 'door')[0].offset, 25);
});

test('reversed manual fence keeps endpoint order, role, existing door and notes', () => {
  const manual = { type: 'fence', id: 'F2', a: { x: 668, y: 530 }, b: { x: 488, y: 530 },
    material: 'Other', height: 8, note: 'Existing', role: 'Other' };
  const existing = { type: 'door', id: 'D3', parent: 'F2', offset: 15, width: 4, deduct: true };
  const result = create({ perimeter, door }, [manual, existing]);
  assert.equal(result.changed, 1);
  assert.equal(of(result, 'fence').length, 10);
  assert.deepEqual(result.items[1], { ...manual, ...perimeter });
  assert.deepEqual(result.items[2], existing);
  assert.equal(manual.material, 'Other');
  const d = of(result, 'door')[1];
  assert.equal(d.parent, 'F2');
  close(d.offset, 5);
});

test('no scale uses known widths and suppresses doors when missing or crossing a post', () => {
  const run = (bank, door) => proposeDetails({ ...plan, items: [bank], scale: null }, [bank], { perimeter, door });
  const first = run(bank, door);
  close(of(first, 'door')[0].offset, 25 / 30);
  for (const failed of [run({ ...bank, widths: null }, door), run(bank, { ...door, offset: 32 }),
    run(bank, { ...door, offset: 1 }), run(bank, { ...door, width: -1 })]) {
    assert.equal(of(failed, 'door').length, 0);
    assert.ok(failed.warnings.length > 0);
  }
});

test('keep integrated canopy parent glass and refuse overlapping fence proposals', () => {
  const first = create({ perimeter, canopy });
  const parent = of(first, 'canopy')[0].parent;
  const result = proposeDetails({ ...plan, ...first }, [bank], { perimeter: dividers });
  assert.equal(result.items.find(i => i.id === parent).material, 'PickleGlass');
  assert.equal(result.changed, 9);
  assert.ok(result.warnings.some(s => s.includes(parent)));
  const partial = { type: 'fence', id: 'F2', a: { x: 150, y: 170 }, b: { x: 240, y: 170 }, ...perimeter };
  const skipped = create({ perimeter }, [partial]);
  assert.equal(skipped.added, 9);
  assert.ok(skipped.warnings.length);
  assert.equal(of(create({ canopy }), 'canopy').length, 0);
});

test('existing manual equipment remains untouched and manual canopies do not get covered', () => {
  const l = { type: 'light', id: 'L2', x: 260, y: 158, fixtures: 1, height: 22, aim: 90 };
  const c = { type: 'canopy', id: 'S3', height: 16, support: 'Standalone',
    points: [{ x: 260, y: 240 }, { x: 360, y: 240 }, { x: 310, y: 300 }] };
  const result = create({ lights, canopy }, [l, c]);
  assert.deepEqual(result.items.slice(1, 3), [l, c]);
  assert.equal(of(result, 'light').length, lights.count);
  assert.equal(of(result, 'canopy').length, 1);
  assert.ok(result.warnings.length);
});

test('adjacent banks share a fence once and overlapping groups cannot generate layouts', () => {
  const next = { ...bank, id: 'C2', x: 1220 };
  const run = b => proposeDetails({ ...plan, items: [bank, b] }, [bank,b], { perimeter });
  assert.equal(of(run(next), 'fence').length, 19);
  assert.equal(run({ ...next, x: next.x - 1 }).added, 0);
});

test('a divider post and an opening on a long manual fence cannot occupy the same location', () => {
  const f = { type: 'fence', id: 'F2', a: { x: 140, y: 170 }, b: { x: 860, y: 170 }, ...perimeter };
  const d = { type: 'door', id: 'D3', parent: 'F2', offset: 29, width: 4 };
  const first = create({ dividers }, [f, d]);
  assert.equal(first.added, 2);
  assert.ok(first.warnings.length);
  const second = create({ dividers, door: { side: 'top', from: 'left', offset: 29, width: 4 } }, [f]);
  assert.equal(of(second, 'door').length, 0);
  assert.ok(second.warnings.length);
});

test('lights avoid the tight aisle and use the open edges of both groups', () => {
  const first={...bank,y:240},second={...bank,id:'C2',y:610};
  const p={items:[first,second],scale:null,serial:3};
  const r=proposeDetails(p,p.items,{lights:{count:8,height:20}});
  assert.equal(of(r,'light').length,8);
  assert.ok(of(r,'light').every(l=>l.y<60 || l.y>790));
});
test('a height-only request keeps custom span materials', () => {
  const first=create({perimeter});
  const changed=of(first,'fence')[0];
  changed.material='Chain link';
  const result=proposeDetails({...plan,...first},[bank],{perimeter:{material:'PickleGlass',height:8,keepMaterial:true}});
  assert.equal(result.items.find(i=>i.id===changed.id).material,'Chain link');
  assert.ok(of(result,'fence').every(i=>i.height===8));
});
