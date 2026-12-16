'use strict';
const { chromium }=require('playwright-core');
const {mkdtemp,readFile}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const out=await mkdtemp(join(tmpdir(),'brief-preview-'));
 const b=await chromium.launch({executablePath:process.env.TEST_SHELL});
 const tab=await b.newPage({viewport:{width:1390,height:920}});
 const errors=[];
 tab.setDefaultTimeout(5100);
 tab.on('pageerror',e=>errors.push(e.message));
 const origin=process.env.TEST_URL||'http://127.0.0.1:52831/';
 const requests=[];
 tab.on('request',r=>{if(/^http/.test(r.url())&&!r.url().startsWith(origin))requests.push(r.url())});
 const shot=name=>tab.screenshot({path:join(out,name+'.png'),fullPage:true});
 const click=id=>tab.click('#'+id);
 const state=()=>tab.evaluate(()=>({count:Scope.summarize(p),items:p.items,mode:p.mode}));
 const type=async s=>{await tab.fill('#briefText',s);await tab.waitForTimeout(240)};
 const example=async n=>{await tab.click('[data-index="'+n+'"]');await tab.waitForTimeout(80)};
 const closePlan=async()=>{await click('new');if(await tab.isVisible('#discard'))await click('discard')};
 const apply=async()=>{await click('commitBrief');await tab.waitForFunction(()=>!document.querySelector('#briefDialog').open)};
 const upload=async(data)=>{await tab.setInputFiles('#planFile',{name:'plan.png',mimeType:'image/png',buffer:data});await tab.waitForSelector('#briefDialog[open]')};
 try{
  // This simulates the browser interface without activating any hardware.
  await tab.addInitScript(()=>{
   window.SpeechRecognition=class {
    processLocally=false;
    static async available(){return 'available'}
    start(){if(!this.processLocally)throw Error('Unexpected remote speech request');window.rec=this;this.onstart()}
    stop(){this.onend()}
    abort(){}
   };
   window.sayPhrase=text=>{const r=[{transcript:text}];r.isFinal=true;window.rec.onresult({results:[r]})}
  });
  await tab.goto(origin);
  const img=await tab.locator('#sample img').screenshot();
  await tab.evaluate(()=>scrollTo(0,0));await shot('home');
  await click('dictate');
  await tab.waitForFunction(()=>window.rec);
  await tab.evaluate(()=>window.sayPhrase('Eight pickleball courts in two rows of four. First court in each row 34 by 62 feet, the rest 33 by 62. 8 foot aisle. Ten foot pickle glass around the perimeter with four foot chain link dividers. Eight light poles. A four foot wide gate eight feet from the left.'));
  await click('dictate');
  await tab.waitForTimeout(260);await shot('speech');
  assert.equal(await tab.locator('#quickBoard [data-item^="C"]').count(),2);
  assert.equal(await tab.locator('#quickBoard [data-item^="L"]').count(),8);
  assert.equal(await tab.evaluate(()=>p===null),true);
  await apply();await shot('placed');
  let s=await state();
  assert.equal(s.count.courts,8);assert.equal(s.count.doors,1);
  assert.equal(s.count.lights,8);
  assert.equal(s.count.materials.length,2);
  for(const bank of s.items.filter(i=>i.type==='court'))assert.deepEqual(bank.widths,[34,33,33,33]);
  assert.ok(Math.abs(s.items.find(i=>i.type==='door').offset-8)<1e-6);
  await click('describe');await type('Make the perimeter 8 ft chain link.');await shot('editing');
  assert.equal((await state()).count.materials.some(m=>m.material==='PickleGlass'),true);
  await apply();
  assert.equal((await state()).count.materials.some(m=>m.material==='PickleGlass'),false);
  await click('undo');
  assert.equal((await state()).count.materials.some(m=>m.material==='PickleGlass'),true);
  await click('describe');await tab.selectOption('#briefTarget','C2');await type('Add a 19 ft glass integrated canopy.');await apply();
  assert.equal((await state()).count.canopies,1);
  assert.equal((await state()).items.find(i=>i.type==='canopy').owner,'C2');
  const [download]=await Promise.all([tab.waitForEvent('download'),click('save')]);
  const bytes=await readFile(await download.path());
  assert.equal(bytes.toString().includes('Eight pickleball'),false);
  await closePlan();await tab.setInputFiles('#savedFile',{name:'editable.json',mimeType:'application/json',buffer:bytes});
  await tab.waitForSelector('#desk');assert.equal((await state()).count.canopies,1);
  await closePlan();
  await type('Take out a tree');assert.equal(await tab.isEnabled('#commitBrief'),false);
  await example(1);await shot('roof');await apply();
  assert.equal((await state()).count.canopies,1);assert.equal((await state()).count.doors,1);
  await closePlan();
  await type('Four pickleball courts 30 by 60 feet. 10 foot PickleGlass perimeter and 4 foot chain link dividers.');
  await upload(img);await click('quickFit');
  const bb=await tab.locator('#quickBoard').boundingBox();
  for(const [x,y] of [[.19,.29],[.73,.31]])await tab.mouse.click(bb.x+bb.width*x,bb.y+bb.height*y);
  await shot('fit');await apply();
  const imported=await state();
  assert.equal(imported.count.courts,4);assert.equal(imported.mode,'sketch');
  assert.equal(imported.count.net,0);assert.ok(imported.items[0].angle>0);
  await closePlan();
  await tab.setViewportSize({width:390,height:844});
  await example(0);await shot('mobile');
  assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await apply();await click('describe');await example(0);await apply();await shot('mobile-edit');
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('Passed mock speech, draft review, custom sizes, adjustment, undo, selected group, canopy, save, reopen, plan fit, mobile.',out)
 }catch(e){console.error(out,errors);await shot('failure');throw e}
 finally{await b.close()}
})();
