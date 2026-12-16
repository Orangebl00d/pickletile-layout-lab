'use strict';
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { mkdtemp, readFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

// Two synthetic sheets, portrait then landscape. No external document needed.
function twoSheetPDF() {
  const drawing = '0.2 0.5 0.6 rg 40 30 120 60 re f\n';
  const pages = ['120 240', '300 120'].map(size =>
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + size + '] /Resources << >> /Contents 5 0 R >>');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    ...pages,
    '<< /Length ' + drawing.length + ' >>\nstream\n' + drawing + 'endstream'
  ];
  let text = '%PDF-1.4\n';
  const offsets = [];
  for (const object of objects) {
    offsets.push(text.length);
    text += offsets.length + ' 0 obj\n' + object + '\nendobj\n';
  }
  const xref = text.length;
  const size = objects.length + 1;
  text += 'xref\n0 ' + size + '\n0000000000 65535 f \n';
  for (const n of offsets) text += String(n).padStart(10, '0') + ' 00000 n \n';
  text += 'trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(text, 'ascii');
}

function near(actual, expected, tolerance) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    'Expected ' + expected + ' within ' + tolerance + ', got ' + actual);
}

(async () => {
  const url = process.env.TEST_URL || 'http://127.0.0.1:52831/';
  const out = await mkdtemp(join(tmpdir(), 'layout-lab-'));
  const browser = await chromium.launch({ executablePath: process.env.TEST_SHELL });
  const page = await browser.newPage({ viewport: { width: 1360, height: 920 } });
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const click = selector => page.locator(selector).click();
  const screenshot = name => page.screenshot({ path: join(out, name + '.png'), fullPage: true });
  const tool = name => click('[data-tool="' + name + '"]');
  const board = page.locator('#board');
  async function draw(...points) {
    for (const point of points) {
      await board.scrollIntoViewIfNeeded();
      const { x, y } = await board.evaluate((svg, [u, v]) => {
        const pt = new DOMPoint(u, v).matrixTransform(svg.getScreenCTM());
        return { x: pt.x, y: pt.y };
      }, point);
      await page.mouse.click(x, y);
    }
  }
  async function download(selector) {
    const [file] = await Promise.all([page.waitForEvent('download'), click(selector)]);
    assert.equal(await file.failure(), null);
    return readFile(await file.path());
  }
  async function newPlan() {
    await click('#new');
    await page.locator('#home').waitFor();
  }
  try {
    await page.goto(url);
    await screenshot('home');
    await click('#help');
    assert.match(await page.innerText('#body'), /scale/i);
    await click('#close');
    await click('#sample');
    await board.waitFor();
    await screenshot('practice');
    await draw([140, 110], [860, 110]);
    await click('#setScale');
    await page.locator('[data-tool="fence"][aria-pressed="true"]').waitFor();
    await draw([140, 170], [860, 170]);
    await click('#finish');
    await tool('door');
    await draw([284, 170], [680, 170]);
    await tool('light');
    await draw([220, 90], [740, 88]);
    await tool('canopy');
    await draw([120, 150], [880, 150], [880, 540], [120, 540]);
    await click('#finish');
    await tool('court');
    await page.fill('#cols', '4');
    await page.fill('#rows', '1');
    await page.fill('#widths', '31,29,30,30');
    await page.fill('#depths', '60');
    await draw([140, 170], [860, 170], [860, 530]);
    await click('#addCourt');
    await screenshot('design');

    const bytes = await download('#save');
    const project = JSON.parse(bytes);
    const items = type => project.items.filter(item => item.type === type);
    // Mouse events are rounded to CSS pixels in some browser builds.
    near(project.scale, 1 / 6, 0.001);
    assert.equal(project.items.length, 7);
    assert.equal(items('fence').length, 1);
    assert.equal(items('door').length, 2);
    for (const [index, door] of items('door').entries()) {
      assert.equal(door.parent, items('fence')[0].id);
      assert.equal(door.width, 4);
      near(door.offset, [24, 90][index], 0.6);
    }
    assert.equal(items('light').length, 2);
    assert.equal(items('canopy')[0].points.length, 4);
    const [court] = items('court');
    assert.deepEqual(court.widths, [31, 29, 30, 30]);
    assert.deepEqual(court.depths, [60]);
    assert.equal(court.cols * court.rows, 4);

    await click('#review');
    await screenshot('review');
    const csv = (await download('#csv')).toString('utf8').trim();
    const [header, ...rows] = csv.split(/\r?\n/);
    assert.equal(rows.length, project.items.length);
    assert.match(header, /Center_offset_ft/);
    assert.match(header, /Net_LF/);
    assert.equal(rows.filter(line => line.includes(',door,')).length, 2);
    assert.ok(rows.some(line => line.includes('31 | 29 | 30 | 30')));
    await click('#close');
    await newPlan();
    await page.setInputFiles('#savedFile', { name: 'practice.json', mimeType: 'application/json', buffer: bytes });
    await board.waitFor();
    const reopened = JSON.parse(await download('#save'));
    assert.equal(reopened.scale, project.scale);
    assert.deepEqual(reopened.items, project.items);
    await newPlan();

    const png = await page.locator('#sample img').screenshot();
    await page.setInputFiles('#planFile', { name: 'drawing.png', mimeType: 'image/png', buffer: png });
    await board.waitFor();
    assert.match(await page.getAttribute('#underlay', 'href'), /^data:image\/png/);
    assert.equal(await page.locator('#marks > *').count(), 0);
    await newPlan();
    await page.setInputFiles('#planFile', { name: 'plans.pdf', mimeType: 'application/pdf', buffer: twoSheetPDF() });
    await page.locator('#preview').waitFor({ timeout: 15000 });
    await click('#next');
    await click('#usePage');
    await board.waitFor();
    assert.match(await page.innerText('#sheetName'), /Sheet 2/);
    const aspect = await page.locator('#underlay').evaluate(img => +img.getAttribute('width') / +img.getAttribute('height'));
    near(aspect, 2.5, 0.01);
    await newPlan();
    await page.setViewportSize({ width: 390, height: 844 });
    await screenshot('mobile-home');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('Passed guided layout, doors, lights, canopy, unequal courts, exports, reopening, PNG, PDF and mobile checks.', out);
  } catch (error) {
    await screenshot('failure').catch(() => {});
    console.error('Browser errors and screenshots', errors, out);
    throw error;
  } finally {
    await browser.close();
  }
})();
