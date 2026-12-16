const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.TEST_SHELL});
 try{
  const tab=await b.newPage({viewport:{width:1280,height:840}});
  const errors=[];tab.on('pageerror',e=>errors.push(e.message));
  tab.setDefaultTimeout(5000);
  await tab.goto(process.env.TEST_URL||'http://127.0.0.1:52831/');
  const click=id=>tab.click('#'+id);
  const tool=t=>tab.click('[data-tool="'+t+'"]');
  const fill=(k,v)=>tab.fill('#'+k,String(v));
  const choose=(k,v)=>tab.selectOption('#'+k,v);
  const state=()=>tab.evaluate(()=>({items:p.items,summary:Scope.summarize(p),checks:p.checks}));
  const draw=async(...pts)=>{
   for(const pair of pts)await tab.mouse.click(...await tab.locator('#board').evaluate((s,pair)=>{
    const q=new DOMPoint(...pair).matrixTransform(s.getScreenCTM());return [q.x,q.y]
   },pair))
  };
  const sample=async()=>{
    await click('sample');await draw([140,110],[860,110]);await click('setScale')
  };
  await sample();
  await tool('light');await fill('height',25);await fill('fixtures',3);await draw([550,85]);
  assert.ok(await tab.isEnabled('#review'));
  await click('undo');assert.equal((await state()).items.length,0);
  await tool('fence');await draw([140,170],[860,170]);
  await choose('material','Chain link');await fill('height',4);await draw([860,530]);
  assert.equal((await state()).summary.gross,180);
  await click('undo');assert.equal((await state()).summary.gross,120);
  await draw([860,530]);await click('finish');
  const [glass,chain]=(await state()).items;
  assert.equal(glass.height,10);assert.equal(chain.height,4);assert.equal(chain.material,'Chain link');
  await tool('door');await tab.check('#deduct');await draw([280,170]);await click('editLatest');
  await fill('offset',13.5);await fill('width',5);await click('apply');
  assert.equal((await state()).items.at(-1).offset,13.5);
  assert.equal((await state()).summary.net,175);
  await fill('offset',1);await click('apply');
  assert.equal((await state()).items.at(-1).offset,13.5);
  await tool('canopy');await choose('support','Glass integrated');await choose('parent',glass.id);
  await fill('height',22);await draw([140,170],[860,170],[860,530],[140,530]);await click('finish');
  const roof=(await state()).items.at(-1);
  assert.equal(roof.support,'Glass integrated');assert.equal(roof.parent,glass.id);
  assert.equal((await state()).summary.area,7200);
  await tool('check');await draw([910,170],[910,530]);await fill('distance',60);await click('setScale');
  assert.equal((await state()).checks[0].error,0);
  await tool('select');await click('review');
  const [file]=await Promise.all([tab.waitForEvent('download'),click('png')]);
  const png=await readFile(await file.path());assert.ok(png.length>30000);assert.equal(png[0],137);
  await click('close');await click('new');await click('discard');
  await sample();await tool('court');await draw([140,170],[860,170],[860,530]);await click('addCourt');
  await click('autoFence');await click('createEdges');
  assert.equal((await state()).summary.net,540);
  await click('autoFence');await click('createEdges');
  assert.match(await tab.innerText('#bulkError'),/overlaps/);
  assert.equal((await state()).summary.net,540);
  assert.deepEqual(errors,[]);
  console.log('Passed custom materials, undo, door validation and deductions, integrated shade, scale check, PNG, shared divider and duplicate tests.')
 }finally{await b.close()}
})();
