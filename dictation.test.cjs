// These tests only use a fake browser and scripted transcripts.
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('./dictation.js'), 'utf8');

function setup({support='local', availability='available', approvals=[], denied=false} = {}) {
  const prompts = [], mics = [], checks = [];
  const doc = Object.assign(new EventTarget(), {defaultView:new EventTarget(), hidden:false});
  const dialog = Object.assign(new EventTarget(), {open:true});
  const field = Object.assign(new EventTarget(), {
    value:'Existing text', isConnected:true, ownerDocument:doc,
    closest(selector){return selector==='dialog' ? dialog : this.hidden ? this : null;}
  });
  const icon = {}, caption = {textContent:'Dictate'};
  const button = Object.assign(new EventTarget(), {
    childNodes:[icon, caption], hidden:false, isConnected:true,
    getAttribute(){return null;}, setAttribute(){}, removeAttribute(){},
    replaceChildren(...nodes){this.childNodes=nodes;this.textContent=nodes[1].textContent;}
  });
  const status = {setAttribute(){}};
  let inputs = 0, observeRemoval;
  field.addEventListener('input', e => {if (e.bubbles) inputs++;});
  class MockRecognition {
    static async available({langs, processLocally}) {
      checks.push([langs[0], processLocally]);
      return availability;
    }
    constructor() {
      if (support==='local') this.processLocally = false;
      mics.push(this);
    }
    start() {
      if (denied) throw new DOMException('No mic', 'NotAllowedError');
      this.running = true;
      this.onstart();
    }
    abort(){this.aborted = true;this.running = false;}
    stop(){this.stopped = true;}
    results(...values) {
      this.onresult?.({results:values.map(([transcript,isFinal])=>Object.assign([{transcript}],{isFinal}))});
    }
  }
  class MutationObserver {
    constructor(callback){observeRemoval=callback;}
    observe(){}
    disconnect(){observeRemoval=null;}
  }
  const env = {MutationObserver,Event,clearTimeout,setTimeout,
    confirm(message){prompts.push(message);return approvals.shift();}
  };
  if (support==='local') env.SpeechRecognition=MockRecognition;
  if (support==='prefixed') env.webkitSpeechRecognition=MockRecognition;
  vm.runInNewContext(source,env);
  const cleanup=env.LabDictation.attach({button,field,status});
  async function click() {
    const e=new Event('click',{cancelable:true});
    button.dispatchEvent(e);
    await new Promise(resolve=>setImmediate(resolve));
    return e.defaultPrevented;
  }
  return {click,button,dialog,doc,field,status,prompts,mics,checks,cleanup,icon,
    afterInput:()=>inputs,remove(){field.isConnected=false;observeRemoval?.();},
    hidePanel(){field.hidden=true;observeRemoval?.();}};
}

test('on-device preview, cumulative final phrases, manual edits and stopping',async()=>{
  const s=setup();
  assert.equal(s.mics.length,0);
  assert.ok(await s.click());
  const [mic]=s.mics;
  assert.deepEqual(s.checks,[['en-US',true]]);
  assert.equal(mic.processLocally,true);
  assert.equal(mic.interimResults,true);
  assert.equal(mic.continuous,true);
  assert.equal(s.prompts.length,0);
  assert.equal(s.button.textContent,'Stop');
  mic.results(['four',false]);
  assert.match(s.status.textContent,/four/);
  assert.equal(s.field.value,'Existing text');
  mic.results(['four courts',true],['two',false]);
  assert.equal(s.field.value,'Existing text four courts');
  s.field.value+=' plus';
  await s.click();
  assert.ok(mic.stopped);
  mic.results(['four courts',true],['two lights',true]);
  mic.onend();
  assert.equal(s.field.value,'Existing text four courts plus two lights');
  assert.equal(s.afterInput(),2);
  assert.equal(s.button.childNodes[0],s.icon);
  assert.equal(s.button.textContent,'Dictate');
  s.cleanup();
});

test('prefixed browser recognition needs approval at every start',async()=>{
  const s=setup({support:'prefixed',approvals:[false,true,false]});
  await s.click();
  assert.equal(s.mics[0].running,undefined);
  assert.match(s.prompts[0],/send audio.*provider/);
  assert.match(s.prompts[0],/confidential/);
  await s.click();
  assert.ok(s.mics[1].running);
  s.mics[1].onend();
  await s.click();
  assert.equal(s.mics[2].running,undefined);
  assert.equal(s.prompts.length,3);
  s.cleanup();
});

test('uninstalled language packs never trigger silent recognition',async()=>{
  const s=setup({availability:'downloadable'});
  await s.click();
  assert.equal(s.mics[0].running,undefined);
  assert.equal(s.prompts.length,1);
  s.cleanup();
});

test('unsupported and permission-denied browsers show keyboard guidance',async()=>{
  for (const options of [{support:'none'},{denied:true},{}]) {
    const s=setup(options);
    await s.click();
    s.mics[0]?.onerror?.({error:'not-allowed'});
    assert.ok(s.button.hidden);
    assert.match(s.status.textContent,/keyboard/);
    assert.equal(s.afterInput(),0);
    assert.deepEqual(s.prompts,[]);
    s.cleanup();
  }
});

test('close, navigation, hidden tab and panel removal release the microphone',async()=>{
  for (const reason of ['close','pagehide','hide','remove','hidePanel','cleanup']) {
    const s=setup();
    await s.click();
    const [mic]=s.mics;
    if (reason==='close') s.dialog.dispatchEvent(new Event('close'));
    if (reason==='pagehide') s.doc.defaultView.dispatchEvent(new Event('pagehide'));
    if (reason==='hide') {s.doc.hidden=true;s.doc.dispatchEvent(new Event('visibilitychange'));}
    if (reason==='remove') s.remove();
    if (reason==='hidePanel') s.hidePanel();
    if (reason==='cleanup') s.cleanup();
    assert.ok(mic.aborted);
    mic.results(['late phrase',true]);
    assert.equal(s.field.value,'Existing text');
    s.cleanup();
    await s.click();
    assert.equal(s.mics.length,1);
  }
});

test('phrases longer than the available room preserve the current description',async()=>{
  const s=setup();
  s.field.maxLength=s.field.value.length+2;
  await s.click();
  s.mics[0].results(['another phrase',true]);
  assert.equal(s.field.value,'Existing text');
  assert.equal(s.afterInput(),0);
  assert.ok(s.mics[0].aborted);
  s.cleanup();
});

test('late availability result after cancel cannot start recognition or prompt',async()=>{
  let release;
  const s=setup({availability:new Promise(resolve=>{release=resolve;})});
  await s.click();
  await s.click();
  release('available');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.mics[0].running,undefined);
  assert.deepEqual(s.prompts,[]);
  s.cleanup();
});
