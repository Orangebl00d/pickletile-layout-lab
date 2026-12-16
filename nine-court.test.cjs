const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const {readFile, mkdtemp} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');

(async () => {
  const out = await mkdtemp(join(tmpdir(), 'court-layout-'));
  const browser = await chromium.launch({executablePath:process.env.TEST_SHELL});
  try {
    const p = await browser.newPage({viewport:{width:1360,height:920}});
    p.setDefaultTimeout(4000);
    const errors = [];
    p.on('pageerror', error => errors.push(error.message));
    await p.goto(process.env.TEST_URL || pathToFileURL(join(__dirname,'nine-court.html')).href);
    const totals = () => p.locator('#totals').innerText();
    const first = await totals();
    assert.equal(await p.locator('.hit').count(),27);
    assert.match(first,/842\.8 LF/);
    assert.match(first,/390\.9 LF/);
    await p.screenshot({path:join(out,'demo.png'),fullPage:true});
    for (const n of ['41','-23','90']) {
      await p.fill('#deg',n);
      await p.press('#deg','Enter');
      assert.equal(await totals(),first);
    }
    await p.click('#reset');
    await p.click('[data-id="AV1-0"]');
    await p.selectOption('#mat',{label:'Chain link'});
    await p.fill('#start','5');
    await p.click('#apply');
    assert.match(await totals(),/55\.4 LF/);
    await p.click('#undo');
    assert.equal(await totals(),first);

    // A height-only edit must leave openings, doors and materials intact.
    await p.click('[data-id="AH0-0"]');
    await p.selectOption('#mat',{label:'Open'});
    await p.click('#apply');
    await p.click('[data-id="AH1-0"]');
    await p.selectOption('#mat',{label:'Chain link'});
    await p.fill('#height','6');
    await p.click('#apply');
    await p.click('#outer');
    assert.equal(await p.inputValue('#mat'),'');
    assert.equal(await p.inputValue('#height'),'');
    await p.fill('#height','10');
    await p.click('#apply');
    assert.match(await totals(),/10 ft Chain link/);
    assert.match(await totals(),/10 ft PickleGlass/);
    const [download] = await Promise.all([p.waitForEvent('download'),p.click('#save')]);
    const csv = (await readFile(await download.path(),'utf8')).trim().split('\n');
    assert.equal(csv.length,28);
    assert.match(csv.find(line=>line.startsWith('AH0-0,')),/,Open,,.*,0$/);
    assert.match(csv.find(line=>line.startsWith('AH1-0,')),/,Chain link,10,.*,1$/);
    await p.click('#undo');
    await p.selectOption('#mat',{label:'PickleGlass'});
    await p.click('#apply');
    assert.match(await totals(),/6 ft PickleGlass/);
    await p.click('#reset');
    assert.equal(await totals(),first);
    await p.setInputFiles('#file',join(out,'demo.png'));
    assert.match(await p.getAttribute('#plan image','href'),/^blob:/);
    await p.click('#clear');
    assert.equal(await p.locator('#plan image').count(),0);
    await p.setViewportSize({width:390,height:844});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('Passed rotation, footage, materials, openings, undo, CSV, local image and mobile width checks.',out);
  } finally {
    await browser.close();
  }
})();
