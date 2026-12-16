'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./brief.js');
const { parseBrief } = globalThis;

test('dictated full scope has a repeating unequal row and independently specified materials', () => {
  const text = 'Eight pickleball courts in two rows of four. First court in each row 34 by 62 feet, the rest 33 by 62. 10 foot PickleGlass perimeter, 4 foot chain link dividers. 8 lights. 18 foot standalone canopy. A 4 foot door 8 feet from the left.';
  assert.deepEqual(parseBrief(text), {
    count:8, sport:'Pickleball', rows:2, cols:4, widths:[34,33,33,33], depth:62,
    perimeter:{height:10,material:'PickleGlass'}, dividers:{height:4,material:'Chain link'},
    lights:{count:8}, canopy:{height:18,support:'Standalone'},
    door:{width:4,offset:8,from:'left'}, warnings:[]
  });
});

test('dimensions can repeat, unspecified arrangements and divider materials stay unset', () => {
  assert.deepEqual(parseBrief('4 pickleball courts, 30 by 60. 10 ft PickleGlass around the perimeter with 4 ft dividers. 6 light poles.'), {
    count:4,sport:'Pickleball',widths:[30],depth:60,
    perimeter:{height:10,material:'PickleGlass'},dividers:{height:4},lights:{count:6},warnings:[]
  });
});

test('explicit width lists are preserved and rows of four imply eight courts', () => {
  assert.deepEqual(parseBrief('Two rows of four. Widths 34, 33, 33, 33. Depth 62 ft. 6 ft aisle. Add four lights and a glass integrated canopy 20 feet high.'), {
    count:8,rows:2,cols:4,widths:[34,33,33,33],depth:62,aisle:6,lights:{count:4},
    canopy:{support:'Glass integrated',height:20},warnings:[]
  });
});

test('changes apply only to the requested components', () => {
  assert.deepEqual(parseBrief('make the perimeter 8 ft chain link'),{
    perimeter:{height:8,material:'Chain link'},warnings:[]
  });
  assert.deepEqual(parseBrief('put 10 foot tall pickle glass around the perimeter with four foot tall dividers'),{
    perimeter:{height:10,material:'PickleGlass'},dividers:{height:4},warnings:[]
  });
});

test('the special split layout cannot silently assume positions', () => {
  const {warnings,...proposal} = parseBrief('8 courts: 2 at 34x62, 6 at 33x62');
  assert.deepEqual(proposal,{count:8,rows:2,cols:4,widths:[34,33,33,33],depth:62});
  assert.match(warnings.join(' '),/assumed/i);
});

test('hyphens, apostrophes, spoken quantities, light height and door offset', () => {
  assert.deepEqual(parseBrief("Two tennis courts. Thirty-four by sixty-two. Six twenty-foot light poles. A 4' door on the bottom 8 feet from the right."), {
    sport:'Tennis',count:2,widths:[34],depth:62,lights:{count:6,height:20},
    door:{width:4,from:'right',offset:8,side:'bottom'},warnings:[]
  });
  assert.deepEqual(parseBrief('Three padel courts. 10-foot chain-link perimeter.'), {
    count:3,sport:'Padel',perimeter:{height:10,material:'Chain link'},warnings:[]
  });
});

test('negative commands, unrelated dimensions and unknown quantities are not additions', () => {
  for(const phrase of ['Do not add lights and a canopy.', 'Skip dividers.', 'A 20x40 canopy.', '3 benches.',
    '6 m aisle.', '10 by 20 m', 'No lights or doors.', 'Add 0 light poles.', '4 benches and 9 trees.']) {
    const { warnings, ...data } = parseBrief(phrase);
    assert.ok(warnings.length,phrase);
    assert.deepEqual(data,{},phrase);
  }
});

test('conflicting scopes require review instead of choosing the last value', () => {
  const mixed = parseBrief('4 pickleball courts and 2 padel courts');
  assert.equal(mixed.sport,undefined);
  assert.equal(mixed.count,undefined);
  assert.ok(mixed.warnings.length);
  const partial = parseBrief('4 pickleball courts. No lights. Add benches.');
  assert.equal(partial.count,4);
  assert.equal(partial.lights,undefined);
  assert.ok(partial.warnings.length);
});

test('speech can flow from dividers into another action without punctuation', () => {
  const phrase = 'give me eight pickleball courts in two rows of four with ten foot pickle glass around the perimeter and four foot tall chain link dividers add eight light poles and an eighteen foot standalone canopy';
  assert.deepEqual(parseBrief(phrase), {
    count:8, sport:'Pickleball', rows:2, cols:4,
    perimeter:{height:10, material:'PickleGlass'}, dividers:{height:4,material:'Chain link'},
    lights:{count:8}, canopy:{height:18,support:'Standalone'}, warnings:[]
  });
});

test('unnamed transitions keep counts, materials and heights with the right product', () => {
  assert.deepEqual(parseBrief('eight pickleball courts two rows of four ten foot glass around the outside four foot chain link between courts six lights'), {
    count:8, sport:'Pickleball', rows:2, cols:4,
    perimeter:{height:10, material:'PickleGlass'}, dividers:{height:4,material:'Chain link'},
    lights:{count:6},warnings:[]
  });
  assert.deepEqual(parseBrief('four courts with ten foot pickle glass all the way around and four foot chain link between them'), {
    count:4, perimeter:{height:10, material:'PickleGlass'}, dividers:{height:4,material:'Chain link'},warnings:[]
  });
  assert.deepEqual(parseBrief('add a four foot wide gate eight feet from the left'), {
    door:{width:4,offset:8,from:'left'},warnings:[]
  });
});

test('implicit grouped counts are not widths and repeated arrangements require review', () => {
  const a=parseBrief('eight courts with two 34 by 62 and six 33 by 62');
  assert.deepEqual(a,parseBrief('8 courts: 2 at 34x62, 6 at 33x62'));
  const b=parseBrief('nine courts with three 36 by 60 and six 32 by 60');
  assert.deepEqual(b.widths,[36,32,32]);
  assert.equal(b.rows,3);
  assert.equal(b.cols,3);
  assert.match(b.warnings.join(' '),/assumed/i);
});

test('conflicting materials never silently assign the first fence', () => {
  for (const phrase of ['perimeter chain link and PickleGlass',
    'glass and chain link perimeter','chain link perimeter and glass perimeter',
    '10 ft perimeter 8 ft perimeter','glass or chain link perimeter']) {
    const result=parseBrief(phrase);
    assert.equal(result.perimeter,undefined,phrase);
    assert.ok(result.warnings.length,phrase);
  }
});

test('negative clauses do not add the excluded objects or erase separate unambiguous requests', () => {
  for (const phrase of ['No lights, canopy or door.', 'Do not add six lights and a standalone canopy.',
    'No lights, canopy, or doors.', 'Four lights. Do not add lights.']) {
    const {warnings,...data}=parseBrief(phrase);
    assert.deepEqual(data,{},phrase);
    assert.ok(warnings.length,phrase);
  }
  const {warnings,...data}=parseBrief('four courts with a ten foot glass perimeter and no dividers or lights');
  assert.deepEqual(data,{count:4,perimeter:{height:10,material:'PickleGlass'}});
  assert.ok(warnings.length);
});
