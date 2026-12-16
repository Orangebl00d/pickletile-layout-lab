'use strict';
const $=id=>document.getElementById(id);
const paths={
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3Q12 12.5 12 14M12 17v.2',
 folder:'M2 18V5h7l2 3h11v11H2Zm1-1 3-6h16',
 lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
 plus:'M12 4v16M4 12h16',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 arrow:'M3 12h18m-7-7 7 7-7 7',select:'M4 3l16 10-8 1-4 7z',
 court:'M2 5h20v14H2zM9 5v14m6-14v14M2 12h7m6 0h7M12 3v18',
 fence:'M4 20V6l2-3 2 3v14M16 20V6l2-3 2 3v14M2 9h20M2 16h20',
 door:'M3 21h18M5 21V4h14v17M5 4l10-2v20L5 21M12 13h.2',
 light:'M5 4h14v6H5zM8 10v3h8v-3m-4 3v8m-4 0h8M8 6v2m4-2v2m4-2v2',
 canopy:'M2 10l10-7 10 7zM5 10v11m14-11v11M12 3v7',
 check:'M3 16 16 3l5 5L8 21zM6 13l2 2m1-5 3 3m0-6 2 2',
 pan:'M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
 undo:'M8 5l-5 5 5 5M3 10h12a6 6 0 0 1 0 12'
};
function icon(name){return `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`}
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
$('uploadIcon').innerHTML=icon('upload');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=2)=>Number(v.toFixed(d)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), point=(x,y)=>({x,y});
const mix=(a,b,t)=>point(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
const fit=(v,min,max)=>Math.max(min,Math.min(max,v));
const sum=a=>a.reduce((s,n)=>s+n,0);
const data=(id,fn)=>{if($(id))$(id).onclick=fn};
const notes={select:'Select',court:'Courts',fence:'Fence',door:'Door',light:'Light',canopy:'Canopy',check:'Measure'};
const materials=['PickleGlass','Chain link','Other'],supports=['Standalone','Glass integrated'],sports=['Pickleball','Tennis','Padel'],doors=['Single','Double','Sliding','Other'],roles=['Perimeter','Divider','Other'];
const tools=Object.keys(notes);
const practiceImage=window.practiceImage||$('sample').querySelector('img').src;
let p=null,tool='scale',draft=[],selected='',historyList=[],view={},move=null,pan=false,dirty=false,toastTimer,loading=false;
let defaults,continuedRun=false;
const byID=id=>p.items.find(x=>x.id===id);
const kind=type=>p.items.filter(x=>x.type===type);
const svg=$('board'),panel=$('panel');
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4200)}
function modal(title,body){$('dialogTitle').textContent=title;$('body').innerHTML=body;if(!$('dialog').open)$('dialog').showModal();$('dialog').scrollTop=0}
function close(){ $('dialog').close() }
data('close',close);
data('help',()=>modal('How to use Layout Lab',`
<h3>Start with a description</h3>
<p>Type a scope, paste a few lines or choose Dictate. Try “Four pickleball courts, 30 by 60 feet. 10 ft PickleGlass perimeter, 4 ft chain link dividers, six light poles.” Check the preview and choose Use layout.</p>
<p>Use Describe changes to update existing court groups. Try “Make the perimeter 8 ft chain link.” Review the result before applying. Undo reverses the change.</p>
<p>The local phrase reader recognizes common court and equipment terms. Check the preview for anything it missed. You can also use your device’s keyboard dictation.</p>
<h3>Working directly on a drawing</h3>
<ol>
<li><b>Open the drawing.</b> Choose a PDF sheet, JPG or PNG. Start with the drawing alone. The app does not detect courts automatically.</li>
<li><b>Set scale.</b> Zoom in and click both ends of a printed dimension, then enter its length. Use Measure to check another horizontal and vertical dimension. Use Sketch only if the drawing is unscaled.</li>
<li><b>Outline the courts you need.</b> Click three corners in order, starting along the width. Enter one width for each court in a row. For example, enter 30, 32, 32 for three different footprints. Repeat for the next row if there is an aisle. Skip Courts if the work is only fencing or equipment.</li>
<li><b>Trace real fence runs.</b> Pick a material and height. Click the start, every bend and each change of product. Finish the run before starting a disconnected section. Draw a shared divider once.</li>
<li><b>Place the details.</b> Choose Door and click a fence exactly where the opening belongs. Adjust its center offset from A. Light places a pole at each click. Canopy follows the corners you click. Select a support type and height, then close the outline.</li>
<li><b>Review and save.</b> Select any item to edit it. Save project downloads the plan and edits for later. Review &amp; export gives you a marked image and scope CSV. Keep customer files private.</li>
</ol><div class="note">Use the wheel or + and − to zoom. Drag empty space to pan. Press Escape to cancel a drawing, or use Undo to step back.</div><button class="primary wide" id="got">Got it</button>`));
$('body').addEventListener('click',e=>{if(e.target.id==='got')close()});
function create(sheet,name,practice=false){
  start({version:1,name,practice,sheet,items:[],scale:null,mode:'pending',checks:[],reference:null,serial:1});
}
function start(project){
  p=project;historyList=[];dirty=false;pan=false;
  defaults={
    fence:{material:materials[0],height:10,role:roles[0]},court:{sport:sports[0],cols:1,rows:1,widths:null,depths:null},
    door:{width:4,height:7,kind:'Single',deduct:false},light:{height:20,fixtures:2,aim:90},
    canopy:{height:18,support:supports[0],parent:''}
  };
  $('home').hidden=$('open').hidden=true;
  $('desk').hidden=$('new').hidden=$('save').hidden=$('describe').hidden=false;
  $('sheetName').textContent=p.name;$('sheetName').title=p.name;
  $('underlay').setAttribute('href',p.practice?practiceImage:p.sheet.url);
  $('underlay').setAttribute('width',p.sheet.width);$('underlay').setAttribute('height',p.sheet.height);
  resetView();switchTo(p.mode==='pending'?'scale':'select');window.scrollTo(0,0);
  window.BriefUI?.entered(project)
}
function leave(){
  const quit=()=>{p=null;dirty=false;historyList=[];draft=[];selected='';move=null;$('toast').hidden=true;
    $('desk').hidden=$('new').hidden=$('save').hidden=$('describe').hidden=true;$('home').hidden=$('open').hidden=false;
    window.BriefUI?.reset();
    $('underlay').removeAttribute('href');$('panel').replaceChildren();$('marks').replaceChildren();close()};
  if(!dirty&&(!draft.length||p.mode==='pending'))return quit();
  modal('Start a new plan?',`<p>Save a copy to keep this plan and its changes. Unfinished drawing points are not saved.</p><div class="group"><button id="store">Save project</button><button id="discard" class="danger">Discard and start over</button></div>`);
  $('store').hidden=p.mode==='pending';
  data('discard',quit);data('store',()=>{saveProject();close()})
}
data('new',leave);
data('sample',()=>create({width:1000,height:700,url:''},'Four-court practice plan',true));
data('pick',()=>$('planFile').click());data('open',()=>$('savedFile').click());
const toFile=(id,cb)=>$(id).onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)cb(f)};
toFile('planFile',loadPlan);toFile('savedFile',restore);
for(const evt of ['dragenter','dragover','dragleave','drop'])document.addEventListener(evt,e=>{
  e.preventDefault();if(p||loading||$('dialog').open)return;
  $('pick').classList.toggle('drag',evt==='dragenter'||evt==='dragover');
  if(evt==='drop'&&e.dataTransfer.files.length){const f=e.dataTransfer.files[0];if(/\.json$/i.test(f.name))restore(f);else loadPlan(f)}
});
async function loadPlan(file){
 if(loading)return;loading=true;
 let doc,sheet,page=1;
 const done=()=>{doc?.destroy();loading=false};
 const use=()=>{create(sheet,file.name.slice(0,110)+(doc.pages>1?' · Sheet '+page:''));close()};
 try{
   modal('Opening your plan','<p>Reading this file on your device…</p>');
   doc=await openPlanFile(file);
   if(!$('dialog').open){done();return}
   if(doc.pages===1){sheet=await doc.render(1);if($('dialog').open)use();done();return}
   $('dialog').addEventListener('close',done,{once:true});
   async function show(n){
     if(!Number.isInteger(n)||n<1||n>doc.pages)return;
     page=n;
     modal('Choose the court sheet',`<p>Find the page with court outlines and a printed dimension.</p><div class="group"><button id="prev">Previous</button><input type="number" aria-label="Sheet number" id="page" min="1" max="${doc.pages}" value="${n}" style="width:68px"><span>of ${doc.pages}</span><button id="next">Next</button></div><p id="loadMsg">Loading preview…</p><img class="preview" id="preview" alt="Sheet preview" hidden><button class="wide primary" id="usePage" disabled>Use sheet ${n}</button>`);
     $('prev').disabled=n===1;$('next').disabled=n===doc.pages;
     data('prev',()=>show(n-1));data('next',()=>show(n+1));$('page').onchange=e=>show(+e.target.value);
     try{
       const result=await doc.render(n);
       if(n!==page||!$('preview'))return;
       sheet=result;$('preview').src=result.url;$('preview').hidden=false;$('loadMsg').hidden=true;
       $('usePage').disabled=false;data('usePage',use)
     }catch(e){if(n===page&&$('loadMsg'))$('loadMsg').textContent=e.message}
   }
   await show(1)
 }catch(e){done();modal('Could not open the plan',`<p>${esc(e.message)}</p><button class="wide primary" id="got">Back to files</button>`)}
}
function resetView(){const w=p.sheet.width,h=p.sheet.height;view={x:-.035*w,y:-.035*h,w:1.07*w,h:1.07*h}}
function pointAt(e){let q=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return point(q.x,q.y)}
function scaleUnit(){return 1/(svg.getScreenCTM()?.a||1)}
function zoom(f,c=point(view.x+view.w/2,view.y+view.h/2)){
 const w=fit(view.w*f,p.sheet.width/40,p.sheet.width*2);f=w/view.w;
 view={x:c.x+(view.x-c.x)*f,y:c.y+(view.y-c.y)*f,w,h:view.h*f};draw()
}
svg.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.2:1/1.2,pointAt(e))};
data('in',()=>zoom(.7));data('out',()=>zoom(1/.7));data('fit',()=>{resetView();draw()});
data('pan',()=>{pan=!pan;draw()});
function remember(){
 const {sheet,...rest}=p;historyList.push(JSON.stringify(rest));if(historyList.length>65)historyList.shift();dirty=true
}
function undo(){
 if(draft.length&&!(tool==='fence'&&continuedRun)){draft.pop();render();return}
 if(!historyList.length)return;
 const previous=tool==='fence'&&continuedRun?p.items.at(-1):null;
 p={...JSON.parse(historyList.pop()),sheet:p.sheet};dirty=true;
 if(previous?.type==='fence'){
  draft=[previous.a];const last=p.items.at(-1);
  continuedRun=last?.type==='fence'&&dist(last.b,previous.a)<.0001;
  render()
 }else switchTo(p.mode==='pending'?'scale':tool==='scale'?'select':tool)
}
function switchTo(t,id=''){
  draft=[];tool=t;selected=id;pan=false;move=null;continuedRun=false;panel.scrollTop=0;render()
}
function assign(type,props){const item={...props,id:({court:'C',canopy:'S',light:'L',door:'D',fence:'F'})[type]+p.serial++,type};p.items.push(item);return item}
function redrawTools(){
 const scale=tool==='scale';
 $('review').disabled=scale||!p.items.length;
 $('describe').textContent=kind('court').length?'Describe changes':'Describe layout';
 $('save').disabled=scale;
 $('steps').innerHTML=['Plan','Scale','Design','Review'].map((s,i)=>`<span class="${i===(scale?1:2)?'current':''}"><i>${i<(scale?1:2)?'✓':i+1}</i>${s}</span>`).join('');
 $('tools').hidden=scale;
 $('tools').innerHTML=tools.map(k=>`<button data-tool="${k}" class="${tool===k?'active':''}" aria-pressed="${tool===k}">${icon(k)}${notes[k]}</button>`).join('')+`<button id="undo">${icon('undo')}Undo</button>`;
 $('tools').querySelectorAll('[data-tool]').forEach(el=>el.onclick=()=>switchTo(el.dataset.tool));
 data('undo',undo);$('undo').disabled=!historyList.length&&!draft.length
}
function render(){redrawTools();showPanel();draw();window.BriefUI?.panel()}
function practicePrompt(){
 if(!p.practice)return '';
 const guide=(title,body,action,label)=>`<div class="task"><b>${title}</b>${body}<button class="wide" style="margin-top:10px" data-practice="${action}">${label} →</button></div>`;
 if(!kind('fence').length)return '';
 if(!kind('door').length){
   if(tool==='door')return '<div class="task"><b>Try an off-center door</b>Click the gold dot near the left end of the fence. Use Adjust to fine-tune the offset.</div>';
   return guide('Next, place a door','Put an opening on the fence you traced.','door','Place a door')
 }
 if(!kind('light').length){
   if(tool==='light')return '<div class="task"><b>Try a light pole</b>Click outside the top edge of a court. Each click places one pole.</div>';
   return guide('Next, add a light','Set the pole height, fixture count and direction.','light','Place lights')
 }
 if(!kind('canopy').length){
   if(tool==='canopy')return '<div class="task"><b>Try a standalone canopy</b>Click the four outer corners of the court area. Choose Finish to close the roof.</div>';
   return guide('Next, outline a canopy','Draw the roof over the courts you want to cover.','canopy','Add canopy')
 }
 return guide('Practice complete','Check the scope, then try your own plan with New plan.','review','Review practice')
}
panel.addEventListener('click',e=>{
 const next=e.target.closest('[data-practice]')?.dataset.practice;
 if(next==='review')review();else if(next)switchTo(next)
});
function scaleFinish(scale){
 remember();p.scale=scale;p.mode=scale?'scaled':'sketch';p.reference=scale?draft.slice():null;p.checks=[];
 if(p.practice)defaults.court.cols=4;
 switchTo(p.practice?'fence':'select')
}
const baseTip={
 select:'Click a mark to edit it. Drag a court, light or door to move it.',
 door:'Click the fence at the center of the new opening. Fine-tune the offset in Select.',
 light:'Click each pole location. Select a pole to move it or edit its settings.',
 canopy:'Click each roof corner. Click the first corner again to close the canopy.',
 fence:'Click the first fence post. Each turn or material change starts a new span.'
};
function tip(){
 if(pan)return 'Drag to pan. Click the hand again to resume drawing.';
 if(tool==='select'&&!p.items.length)return 'Choose what to add first. You can draw fences and equipment directly on the plan.';
 if(tool==='scale'||tool==='check')return [p.practice?'Click the gold 1 at the left end of the 120 ft dimension.':'Click the start of a long printed dimension.',p.practice?'Click the gold 2 at the other end.':'Click the other end of the same dimension.',tool==='scale'?'Enter the printed distance and choose Set scale.':'Compare this measurement with the printed length.'][draft.length];
 if(tool==='court')return ['Click the first corner of the court area.','Click the next corner along the width.','Click the far corner to set the depth.','Check the sizes, then choose Add courts.'][draft.length];
 if(tool==='fence'&&draft.length)return 'Click the next post. Continue around corners, or finish this run.';
 if(tool==='door'&&!kind('fence').length)return 'Trace a fence first. Doors attach to the exact point you click on that fence.';
 return baseTip[tool]
}

const field=(key,name,v,min=.1,max=999,step='any')=>`<label>${name}<input id="${key}" type="number" step="${step}" value="${v??''}" min="${min}" max="${max}"></label>`;
const textField=(key,name,v,ph='')=>`<label>${name}<input id="${key}" placeholder="${esc(ph)}" value="${esc(v)}" maxlength="180"></label>`;
const choices=(key,name,v,list)=>`<label>${name}<select id="${key}">${list.map(s=>`<option ${v===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`;
const pair=(a,b)=>`<div class="pair">${a+b}</div>`;
const check=(key,name,yes)=>`<label class="check"><input id="${key}" type="checkbox" ${yes?'checked':''}>${name}</label>`;
const button=(id,name,primary=false)=>`<button id="${id}" class="${primary?'primary':''}">${name}</button>`;
const line=(k,v)=>`<div class="summaryline"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
const head=(step,h,how)=>`<div class="eyebrow">${step}</div><h2>${h}</h2><p>${how}</p>`;
function value(k){
 const el=$(k);if(!el.value||!el.checkValidity())throw Error('Check '+el.parentElement.firstChild.textContent.trim()+'. Enter a value from '+el.min+' to '+el.max+'.');
 return +el.value
}
function safe(fn){return (...args)=>{try{fn(...args)}catch(e){toast(e.message)}}}
function showPanel(){
 if(tool==='scale'||tool==='check'){measurePanel();return}
 if(tool==='select'&&!selected){overview();return}
 const item=byID(selected),type=item?.type||tool,opt=item||defaults[type];
 const headers={
  court:['Outline courts','Click three consecutive corners of one court or group, starting along its width. Repeat for a separate row or angle.'],
  fence:['Trace a fence','Choose the material and height. Click the start and end of each span. Change settings at any post to start a different section.'],
  door:['Place a door','Click its center on a fence. Use Select to drag it or enter the exact offset from the start post.'],
  light:['Place light poles','Set one pole’s details, then click each location. Aim rotates clockwise from the top of the plan.'],
  canopy:['Outline a canopy','Choose the support and height, then click around the roof. Include every change of direction.']
 };
 const [name,how]=headers[type];
 let html=head(item?'Edit · '+item.id:'Design · '+notes[type],item?(type==='court'?'Court group':type.charAt(0).toUpperCase()+type.slice(1)):name,item?editTip(type):how);
 if(!item&&['door','light','canopy'].includes(type))html+=practicePrompt();
 const latest=kind(type).at(-1);
 if(!item&&['door','light'].includes(type)&&latest)html+=button('editLatest','Adjust '+latest.id+(type==='door'?' · '+num(latest.offset*(p.scale?1:100))+(p.scale?' ft':'%')+' from A':' position'));
 if(item&&type==='court')html+=button('repeat','Trace another group like this')+button('autoFence','Add fence along court edges');
 if(!item&&p.practice&&type==='fence'&&!kind('fence').length)html+=`<div class="task"><b>Try a 10 ft glass run</b>Click the two gold corners across the top of the courts. Choose Finish, then Door.</div>`;
 if(type==='fence'){
   html+=choices('material','Material',opt.material,materials)+pair(field('height','Height (ft)',opt.height),choices('role','Run type',opt.role,roles));
   if(item&&p.scale)html+=line('Gross length',num(dist(item.a,item.b)*p.scale)+' ft');
   if(!item&&draft.length)html+=button('endRun','Finish run',true);
   if(!item)html+=`<div class="note">A span is the line between two posts. Start a new span where height or product changes. End a run to start somewhere else.</div>`
 }
 if(type==='door'){
   if(!item&&!kind('fence').length){html+='<div class="warn">A door needs a fence. Trace one first.</div>'+button('traceFence','Draw a fence',true)}
   html+=pair(field('width','Opening (ft)',opt.width),field('height','Height (ft)',opt.height))+choices('kind','Door type',opt.kind,doors);
   if(item)html+=field('offset',p.scale?'Center from A (ft)':'Center from A (%)',num(opt.offset*(p.scale?1:100),4),0,p.scale?dist(byID(item.parent).a,byID(item.parent).b)*p.scale:100)+line('Attached to',item.parent);
   if(p.scale)html+=check('deduct','Subtract opening from fence length',opt.deduct);
   html+=`<div class="note">${p.scale?'Only checked openings reduce net footage.':'Unscaled drawing. Location is a percentage along the run. Verify clearances separately.'}</div>`;
 }
 if(type==='light')html+=pair(field('height','Pole height (ft)',opt.height),field('fixtures','Fixtures',opt.fixtures,1,50,1))+field('aim','Aim (° clockwise)',opt.aim,0,360)+`<div class="note">The arrow indicates aim. This plan shows locations only. Brightness and coverage require a photometric study.</div>`;
 if(type==='canopy'){
   const list=kind('fence').filter(f=>f.material==='PickleGlass').map(f=>f.id);
   html+=choices('support','Support type',opt.support,supports)+field('height','Canopy height (ft)',opt.height);
   if(opt.support===supports[1]){
     html+=list.length?choices('parent','Reference glass run',opt.parent,['Choose a run',...list]):'<div class="warn">Trace the supporting PickleGlass first.</div>'+button('traceFence','Draw a fence');
     html+='<small>Select the glass run the canopy connects to. Confirm support details with the design team.</small>'
   }
   if(!item)html+=button('closeRoof',draft.length<3?'Place at least 3 corners':'Finish canopy',true);
   if(item&&p.scale)html+=line('Roof footprint',num(Scope.summarize({items:[item],scale:p.scale}).area)+' sq ft')
 }
 if(type==='court'){
   html+=choices('sport','Sport',opt.sport,sports)+pair(field('cols','Courts across',opt.cols,1,30,1),field('rows','Rows deep',opt.rows,1,30,1));
   html+=textField('widths','Widths left to right (ft)',opt.widths?.join?.(', ')??opt.widths??'','e.g. 30, 32, 32')+textField('depths','Depth per row (ft)',opt.depths?.join?.(', ')??opt.depths??'','e.g. 60');
   html+='<small>Enter a single size to repeat it, or separate different sizes with commas. Leave blank to fit the outline.</small>';
   if(item)html+=field('angle','Angle (°)',num(item.angle,4),-360,360);
   if(!item)html+=button('addCourt','Add courts',true);
   html+=`<div class="note" id="courtInfo">Trace each side of an aisle as a separate group. Court outlines do not add fence footage. Hold Alt or Option to bypass snapping.</div>`;
 }
 html+=textField('note','Notes (optional)',opt.note||'','e.g. confirm with client');
 if(item){
   html+=button('apply','Apply edits',true);
   html+=`<button id="remove" class="danger">Delete ${item.id}</button>`
 }else if(type!=='court'&&type!=='canopy'){
   html+='<small>These settings apply to the next placement. Confirm all example values against your scope.</small>'
 }
 if(!item&&draft.length)html+=button('backPoint','Undo last point');
 if(!item&&p.items.length)html+=button('seeItems','View placed items ('+p.items.length+')');
 panel.innerHTML=html;
 data('editLatest',()=>switchTo('select',latest.id));
 data('backPoint',undo);data('seeItems',()=>switchTo('select'));data('endRun',finish);data('closeRoof',finish);data('traceFence',()=>switchTo('fence'));data('addCourt',finish);data('repeat',()=>{defaults.court={sport:item.sport,cols:item.cols,rows:item.rows,widths:item.widths,depths:item.depths};switchTo('court')});
 if($('addCourt'))$('addCourt').disabled=draft.length!==3;
 if($('closeRoof'))$('closeRoof').disabled=draft.length<3;
 if(type==='court')updateCourtPreview();
 if(!item){
  panel.querySelectorAll('select,input').forEach(el=>el.addEventListener('input',()=>{
    defaults[type][el.id]=el.type==='checkbox'?el.checked:el.value;
    if(type==='court'){updateCourtPreview();draw()}
    if(el.id==='support'){defaults.canopy.parent='';showPanel();draw()}
  }))
 }else{
  if(type==='canopy')$('support').onchange=()=>{
    if($('support').value===supports[1]&&!$('parent')){
      $('support').parentNode.insertAdjacentHTML('afterend',choices('parent','Reference glass run','',['Choose a run',...kind('fence').filter(f=>f.material===materials[0]).map(f=>f.id)]))
    }
    if($('parent'))$('parent').parentElement.hidden=$('support').value===supports[0]
  };
  data('apply',safe(()=>applyEdits(item)));data('remove',()=>removeItem(item));data('autoFence',()=>autoFence(item))
 }
}
function editTip(t){return ({court:'Adjust the court dimensions here. Fences are traced separately and stay in place.',door:'Drag the door along its fence or enter the offset from A.',light:'Drag the pole to reposition it. The arrow shows the direction of aim.',canopy:'Drag the white corner handles to reshape the canopy.',fence:'Move the endpoint handles to adjust the run. Connected runs follow the shared post.'})[t]}
function measurePanel(){
 const setting=tool==='scale',len=draft.length===2?dist(...draft):0;
 panel.innerHTML=head(setting?'Step 2 of 4':'Scale check',setting?'Set the scale':'Check a distance',p.practice&&setting?'Click 1 and 2 above the courts. This dimension is 120 feet.':'Click both ends of a dimension printed on the plan. Choose the longest clear one you can see.')+
 (setting||!p.scale?'':line('Measured distance',len?num(len*p.scale)+' ft':'Pick two points'))+
 (setting||p.scale?pair(field('distance','Printed length',p.practice&&setting?120:'',.01,100000),choices('units','Units','ft',['ft','m']))+button('setScale',setting?'Set scale':'Check distance',true):'<div class="warn">Sketch only. No lengths are inferred from this sheet.</div>')+
 button('redo','Clear points')+
 (setting?'<div class="separator"></div><h3>No reliable dimension?</h3><p>Use Sketch only for a diagram or rendering. Enter known court sizes by hand. Measured lengths and areas will stay blank.</p>'+button('skip','Use sketch only'):
 p.checks.slice(-3).map(c=>`<div class="${c.error>1?'warn':'note'}">${c.axis} · ${num(c.measured)} ft vs ${num(c.expected)} ft · ${num(c.error)}% difference</div>`).join('')+button('redoScale','Restart scale')+button('doneCheck','Back to design'));
 if($('setScale'))$('setScale').disabled=!len;
 data('redo',()=>{draft=[];render()});data('skip',()=>scaleFinish(null));data('doneCheck',()=>switchTo('select'));
 data('redoScale',()=>{
  if(!p.items.length){switchTo('scale');return}
  modal('Reset the drawing scale?',`<p>This clears your markups so incorrect details do not carry over. Save a copy first to keep them.</p>${button('saveFirst','Save project')+button('restart','Clear marks and set scale')}`);
  data('saveFirst',()=>{saveProject();close()});data('restart',()=>{remember();p.items=[];p.mode='pending';p.scale=null;p.checks=[];close();switchTo('scale')})
 });
 data('setScale',safe(()=>{
   const feet=value('distance')*($('units').value==='m'?1/.3048:1);
   if(setting){
     const distance=draft.length===2?dist(...draft):0;
     if(!(distance>0))throw Error('Choose two ends of the printed dimension.');
     return scaleFinish(feet/distance)
   }
   const measured=len*p.scale,error=Math.abs(measured-feet)/feet*100;
   const dx=Math.abs(draft[0].x-draft[1].x)/len;
   remember();p.checks.push({axis:dx>.94?'Horizontal':dx<.34?'Vertical':'Diagonal',measured,expected:feet,error});draft=[];render();
   toast(error>1?'Over 1% difference. Recheck the scale before using quantities.':'Check recorded.')
 }))
}
function itemTitle(i){
 return i.id+' · '+({door:i.kind+' door on '+i.parent,fence:i.height+' ft '+i.material,canopy:i.support+' canopy',court:(i.cols*i.rows)+' × '+i.sport,light:'Light · '+i.fixtures+' fixtures'})[i.type]
}
function overview(){
 if(!p.items.length){
  panel.innerHTML=head('Step 3 of 4','What are you adding?','Choose a tool. Use only the parts in your proposal.')+
   [['court','Courts','Outline one or several. Enter custom sizes.'],['fence','Fencing & doors','Trace the fence first, then place each opening.'],['light','Lights','Set the pole details and click the positions.'],['canopy','Canopy','Mark the roof corners and choose its supports.']].map(([key,label,description])=>
    `<button class="startTool" data-start="${key}">${icon(key)}<span><b>${label}</b><small>${description}</small></span></button>`).join('')+
   '<div class="note">'+(p.scale?'Use Measure to check a second dimension before relying on the scale.':'Sketch only. Enter known court sizes. The image will not generate measured totals.')+'</div>'+button('measure','Check plan scale');
  panel.querySelectorAll('[data-start]').forEach(e=>e.onclick=()=>switchTo(e.dataset.start));data('measure',()=>switchTo('check'));return
 }
 const itemRow=i=>`<button data-id="${i.id}">${icon(i.type)}${esc(itemTitle(i))}</button>`;
 const list=p.items.length<9?p.items.map(itemRow).join(''):['court','fence','door','light','canopy'].map(k=>{
  const items=kind(k);if(!items.length)return '';
  const name={court:'Court groups',fence:'Fence spans',light:'Light poles',door:'Doors',canopy:'Canopies'}[k];
  return `<details ${k==='court'&&items.length<=3?'open':''}><summary>${name} · ${items.length}</summary>${items.map(itemRow).join('')}</details>`
 }).join('');
 panel.innerHTML=head('Design','Your scope','Select an item to edit, or use Describe changes to update a whole group.')+practicePrompt()+list+(p.concept?'':button('measure','Check plan scale'));
 panel.querySelectorAll('[data-id]').forEach(e=>e.onclick=()=>switchTo('select',e.dataset.id));data('measure',()=>switchTo('check'))
}

function options(type){
 const base={note:$('note').value.trim()};
 if(type==='fence')return {...base,height:value('height'),role:$('role').value,material:$('material').value};
 if(type==='light')return {...base,height:value('height'),fixtures:value('fixtures'),aim:value('aim')};
 if(type==='door')return {...base,height:value('height'),kind:$('kind').value,width:value('width'),deduct:$('deduct')?.checked===true};
 if(type==='canopy'){
   const support=$('support').value,parent=support===supports[1]?$('parent')?.value:'';
   if(support===supports[1]&&byID(parent)?.material!==materials[0])throw Error('Select the supporting PickleGlass run.');
   return {...base,height:value('height'),support,parent}
 }
}
function dimensions(id,n){
 const s=$(id).value.trim();if(!s)return null;
 const a=s.split(/[,;\s]+/).map(Number);
 if(a.some(x=>!Number.isFinite(x)||x<=0||x>5000)||a.length!==1&&a.length!==n)throw Error('Enter one size or '+n+' positive values for '+id+'.');
 return a.length===1?Array(n).fill(a[0]):a
}
function rotate(b,x,y){
 const t=b.angle*Math.PI/180;return point(b.x+x*Math.cos(t)-y*Math.sin(t),b.y+x*Math.sin(t)+y*Math.cos(t))
}
function courtDetails(item){
 const cols=value('cols'),rows=value('rows');
 const widths=dimensions('widths',cols),depths=dimensions('depths',rows);
 const raw=item||LayoutGeometry.rectangle(draft);
 let bank={x:raw.x,y:raw.y,w:raw.w,h:raw.h,angle:item?value('angle'):raw.angle,
  sport:$('sport').value,cols,rows,widths,depths,note:$('note').value.trim()};
 if(p.scale){
  if(widths)bank.w=sum(widths)/p.scale;
  if(depths)bank.h=sum(depths)/p.scale
 }
 if(!item){
  const origin=rotate(bank,-bank.w/2,-raw.side*bank.h/2);
  bank.x+=draft[0].x-origin.x;bank.y+=draft[0].y-origin.y;
  if(raw.side===-1&&depths)depths.reverse()
 }
 LayoutGeometry.cells(bank);return bank
}
function updateCourtPreview(){
 if(!$('courtInfo'))return;
 try{
   if(!selected&&draft.length!==3)return;
   const b=courtDetails(byID(selected));
   const describe=(list,measured,count)=>list?.join(' + ')||(p.scale?num(measured*p.scale/count)+' each':'not entered');
   $('courtInfo').textContent=`${b.cols*b.rows} courts · Widths (ft) ${describe(b.widths,b.w,b.cols)}. Depths (ft) ${describe(b.depths,b.h,b.rows)}. ${p.scale?'Entered sizes adjust the outline.':'Sketch only. Sizes control proportions.'} Fences stay separate.`
 }catch(e){$('courtInfo').textContent=e.message}
}
function nearest(q,a,b){
 const len=dist(a,b),t=len?fit(((q.x-a.x)*(b.x-a.x)+(q.y-a.y)*(b.y-a.y))/(len*len),0,1):0;
 const hit=mix(a,b,t);return {hit,t,d:dist(q,hit)}
}
function nearFence(q){
 return kind('fence').map(f=>({f,...nearest(q,f.a,f.b)})).sort((a,b)=>a.d-b.d)[0]
}
function atDoor(i){
 const f=byID(i.parent);return mix(f.a,f.b,p.scale?i.offset/(dist(f.a,f.b)*p.scale):i.offset)
}
function checkDoor(i){
 const f=byID(i.parent);
 if(!f||f.type!=='fence')throw Error('Choose a fence first.');
 const limit=p.scale?dist(f.a,f.b)*p.scale:1;
 const pad=p.scale?i.width/2:0;
 if(i.offset-pad<-.00001||i.offset+pad>limit+.00001)throw Error('This opening crosses a post. Move it inward or reduce the width.');
 if(kind('door').some(d=>d.parent===f.id&&d.id!==i.id&&Math.abs(i.offset-d.offset)<(p.scale?(d.width+i.width)/2:.001)-.00001))throw Error('Two doors overlap on this run. Choose another position.')
}
function conflict(a,b,ignore=''){
 const len=dist(a,b);
 if(len<1e-6)return true;
 return kind('fence').some(f=>{
   if(f.id===ignore)return false;
   const u=point((b.x-a.x)/len,(b.y-a.y)/len);
   const along=q=>(q.x-a.x)*u.x+(q.y-a.y)*u.y;
   const off=q=>Math.abs((q.x-a.x)*u.y-(q.y-a.y)*u.x);
   const left=along(f.a),right=along(f.b);
   return Math.max(off(f.a),off(f.b))<.0001&&Math.min(len,Math.max(left,right))-Math.max(0,Math.min(left,right))>.0001
 })
}
function validRoof(pts){
 if(pts.length<3)return false;
 const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 let total=0;
 for(let i=0;i<pts.length;i++){
   const a=pts[i],b=pts[(i+1)%pts.length];total+=a.x*b.y-a.y*b.x;
   if(dist(a,b)<.00001)return false;
   for(let j=i+2;j<pts.length;j++){
     if(!i&&j===pts.length-1)continue;
     const c=pts[j],d=pts[(j+1)%pts.length];
     if(area(a,b,c)*area(a,b,d)<0&&area(c,d,a)*area(c,d,b)<0||[nearest(c,a,b),nearest(d,a,b),nearest(a,c,d),nearest(b,c,d)].some(k=>k.d<.00001))return false
   }
 }
 return Math.abs(total)>.0001
}
function applyEdits(item){
 const patch=item.type==='court'?courtDetails(item):options(item.type);
 if(item.type==='door'){patch.offset=value('offset')/(p.scale?1:100);checkDoor({...item,...patch})}
 if(item.type==='fence'&&patch.material!==materials[0]&&p.items.some(i=>i.type==='canopy'&&i.parent===item.id))throw Error('Reassign the integrated canopy before changing its supporting glass.');
 remember();Object.assign(item,patch);render();toast(item.id+' updated')
}
function removeItem(i){
 const deps=p.items.filter(x=>x.parent===i.id);
 if(deps.length)return toast('Move or remove '+deps.map(x=>x.id).join(', ')+' from this fence first.');
 remember();p.items=p.items.filter(x=>x!==i);switchTo('select')
}
function autoFence(bank){
 modal('Add fences for '+bank.id,`<p>Choose which lines to trace. The new runs can be edited separately from the courts. Existing fence runs stay in place.</p>
 ${check('perimeter','Perimeter',true)}${pair(choices('outerMat','Material',materials[0],materials),field('outerHt','Height (ft)',10))}
 ${check('division','Shared dividers',bank.cols*bank.rows>1)}${pair(choices('innerMat','Material',materials[1],materials),field('innerHt','Height (ft)',4))}
 <p id="bulkError" role="alert"></p>${button('createEdges','Add selected runs',true)}`);
 data('createEdges',()=>{
   try{
    const runs=[];
    for(const s of LayoutGeometry.spans(bank,1)){
     if(!$(s.outside?'perimeter':'division').checked)continue;
     const a=rotate(bank,s.x,s.y),b=rotate(bank,s.x+(s.vertical?0:s.len),s.y+(s.vertical?s.len:0));
     if(conflict(a,b))throw Error('An existing fence overlaps this selection. Trace only the missing runs with Fence.');
     const k=s.outside?'outer':'inner';
     runs.push({a,b,role:s.outside?'Perimeter':'Divider',material:$(k+'Mat').value,height:value(k+'Ht')})
    }
    if(!runs.length)throw Error('Choose at least one available set of runs.');
    remember();runs.forEach(r=>assign('fence',r));close();switchTo('select',bank.id);toast(runs.length+' fence spans added. Choose Door to place openings.')
   }catch(e){$('bulkError').textContent=e.message}
 })
}
const finish=safe(()=>{
 if(tool==='court'){
  if(draft.length!==3)throw Error('Click three corners of the group.');
  const b=courtDetails();remember();const i=assign('court',b);switchTo('select',i.id);
  toast('Court group added. Trace another group or add fencing.');return
 }
 if(tool==='canopy'){
   if(!validRoof(draft))throw Error('Use at least three corners and keep the roof edges from crossing.');
   const details=options('canopy');remember();const i=assign('canopy',{points:draft,...details});switchTo('select',i.id);toast('Canopy added. Select a corner to adjust it.');return
 }
 if(tool==='fence'){draft=[];switchTo('select');toast('Run finished. Choose Door to place an opening.')}
});
data('finish',finish);
const addPoint=safe(q=>{
 if(tool==='select')return;
 if(tool==='scale'||tool==='check'){
   if(draft.length===2)draft=[];
   if(draft.length&&dist(q,draft[0])<2*scaleUnit())throw Error('Choose two different points.');
   draft.push(q);
   if($('setScale'))$('setScale').disabled=draft.length!==2;
   if(tool==='check'){
     const old=$('distance')?.value,units=$('units')?.value;
     showPanel();if($('distance')){$('distance').value=old;$('units').value=units}
   }
 }else if(tool==='fence'){
   const opt=options('fence'),a=draft.at(-1);
   if(a){
    if(dist(q,a)<2*scaleUnit())return;
    if(conflict(a,q))throw Error('A fence already covers part of that run. Trace it only once.');
    remember();assign('fence',{a,b:q,...opt});continuedRun=true;
   }
   draft=[q];showPanel()
 }else if(tool==='court'){
   if(draft.length===3)throw Error('Choose Add courts or undo the last corner.');
   if(draft.length===2)LayoutGeometry.rectangle([...draft,q]);
   if(draft.length===1&&dist(draft[0],q)<.001)throw Error('Choose a different corner.');
   draft.push(q);showPanel()
 }else if(tool==='canopy'){
   if(draft.length>=3&&dist(q,draft[0])<10*scaleUnit())return finish();
   if(draft.length&&dist(q,draft.at(-1))<.001)return;
   draft.push(q);showPanel()
 }else if(tool==='door'){
   const hit=nearFence(q);if(!hit||hit.d>15*scaleUnit())throw Error('Click directly on a traced fence.');
   const item={...options('door'),parent:hit.f.id,offset:hit.t*(p.scale?dist(hit.f.a,hit.f.b)*p.scale:1)};
   checkDoor(item);remember();const i=assign('door',item);showPanel();toast(i.id+' placed on '+item.parent+' · '+(p.scale?num(item.offset)+' ft':num(item.offset*100)+'%')+' from A')
 }else if(tool==='light'){
   const item=options('light');remember();assign('light',{...q,...item});showPanel()
 }
 $('undo').disabled=false;$('review').disabled=tool==='scale'||!p.items.length;draw()
});
function snap(q){
 let candidates=[];
 if(p.practice&&tool==='door'&&!kind('door').length&&kind('fence').length===1)candidates=[mix(kind('fence')[0].a,kind('fence')[0].b,.2)];
 if(p.practice&&(tool==='scale'||tool==='check'))candidates=[point(140,110),point(860,110),point(910,170),point(910,530)];
 if(['fence','court','canopy'].includes(tool)){
   if(p.practice)for(let x=140;x<=860;x+=180)candidates.push(point(x,170),point(x,530));
   if(tool!=='court')for(const x of kind('fence'))candidates.push(x.a,x.b);
   if(tool!=='court')for(const b of kind('court'))for(const c of LayoutGeometry.cells(b))
    for(const x of [c.x,c.x+c.w])for(const y of [c.y,c.y+c.h])candidates.push(rotate(b,x,y))
 }
 if(tool==='canopy'&&draft.length>=3)candidates.unshift(draft[0]);
 const near=candidates.sort((a,b)=>dist(q,a)-dist(q,b))[0];
 return near&&dist(near,q)<10*scaleUnit()?point(near.x,near.y):q
}

const pathD=ps=>ps.map((v,i)=>(i?'L':'M')+v.x+' '+v.y).join(' ');
const poly=(ps,color,w,fill='none',attrs='')=>`<path d="${pathD(ps)}${fill==='none'?'':'Z'}" stroke="${color}" stroke-width="${w}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round" ${attrs}/>`;
function bubble(q,text,r,color='#104c46',size=12){
 const w= Math.max(20,text.length*6.6+11)*r;
 return `<g transform="translate(${q.x} ${q.y})" pointer-events="none"><rect x="${-w/2}" y="${-10*r}" width="${w}" height="${20*r}" rx="${5*r}" fill="${color}"/><text y="${4*r}" text-anchor="middle" fill="white" font-size="${size*r}" font-family="Arial,sans-serif" font-weight="bold">${esc(text)}</text></g>`
}
function dot(q,r,fill='#fff',attrs=''){return `<circle cx="${q.x}" cy="${q.y}" r="${r}" stroke="#0c4540" stroke-width="${r*.3}" fill="${fill}" ${attrs}/>`}
function mark(i,r,exporting=false){
 const chosen=selected===i.id&&!exporting;
 let s='',extra='',color=chosen?'#ce5a13':'#155e67';
 const drag='style="cursor:move"';
 if(i.type==='court'){
   for(const c of LayoutGeometry.cells(i)){
     const w=c.w,h=c.h,mid=point(c.x+w/2,c.y+h/2);
     s+=`<g transform="translate(${mid.x} ${mid.y})"><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="#0c9d86" fill-opacity=".12" stroke="${color}" stroke-width="${1.7*r}" stroke-dasharray="${5*r} ${2*r}"/>`;
     let W=i.widths?.[c.col]??(p.scale?num(w*p.scale,1):0),H=i.depths?.[c.row]??(p.scale?num(h*p.scale,1):0);
     if(p.concept)s+=window.BriefUI?.lines(i.sport,w,h,W,H,r)||'';
     const label=W&&H?W+' × '+H:i.id+'.'+(1+c.row*i.cols+c.col);
     if(w/r>30&&h/r>24)s+=bubble(point(0,p.concept?h*.30:0),label,Math.min(r,w/(label.length*7+18)),color);
     s+='</g>'
   }
   s=`<g transform="translate(${i.x} ${i.y}) rotate(${i.angle})">${s}</g>`
 }else if(i.type==='fence'){
   const {a,b}=i;const ink={'PickleGlass':'#0855c2','Chain link':'#08734e','Other':'#835834'}[i.material];
   s=poly([a,b],chosen?'#fabe51':'#fff',(chosen?9:6)*r)+poly([a,b],ink,3.7*r,'none',i.role==='Divider'?`stroke-dasharray="${7*r} ${3*r}"`:'');
   s+=dot(a,2.6*r,ink)+dot(b,2.6*r,ink);
   if(!exporting)s+=poly([a,b],'transparent',15*r);
   if(chosen||tool==='door'&&!exporting||exporting||defaults?.canopy.support===supports[1]&&tool==='canopy'||byID(selected)?.type==='canopy'){
     const m=mix(a,b,.5),q=point(m.x,m.y-14*r);
     s+=bubble(q,exporting?i.id+' · '+i.height+' ft':i.id,Math.min(r,dist(a,b)/(exporting?90:38)),ink)
   }
   if(chosen){
     extra=dot(a,6*r,'white',drag+' data-handle="a"')+dot(b,6*r,'white',drag+' data-handle="b"');
   }
   if(chosen||!exporting&&(byID(selected)?.parent===i.id||tool==='door'&&kind('door').at(-1)?.parent===i.id)){
    extra+=bubble(point(a.x,a.y-18*r),'A',r)+bubble(point(b.x,b.y-18*r),'B',r)
   }
 }else if(i.type==='door'){
   const f=byID(i.parent),q=atDoor(i),deg=Math.atan2(f.b.y-f.a.y,f.b.x-f.a.x)*180/Math.PI;
   const w=p.scale?i.width/p.scale:14*r,ink=chosen?'#af3600':'#a14412';
   s=`<g transform="translate(${q.x} ${q.y}) rotate(${deg})"><rect x="${-w/2}" y="${-4*r}" width="${w}" height="${8*r}" rx="${1.6*r}" fill="#fff5db" stroke="${ink}" stroke-width="${2*r}"/><path d="M${-w/2} 0v${-w}A${w} ${w} 0 0 1 ${w/2} 0" stroke="${ink}" stroke-width="${1.3*r}" fill="none" stroke-dasharray="${3*r} ${1.8*r}"/></g>`;
   s+=bubble(point(q.x,q.y+17*r),i.id,r,ink)+dot(q,r*3.5,'#ffab46');
   if(!exporting)s+=`<circle cx="${q.x}" cy="${q.y}" r="${11*r}" fill="transparent"/>`;
 }else if(i.type==='light'){
   if(tool==='preview')r*=.72;
   s=`<g transform="translate(${i.x} ${i.y}) scale(${r})"><g transform="rotate(${i.aim})"><path d="M0 0V-24m-4 5 4-5 4 5" stroke="#895b00" stroke-width="2.5" fill="none"/></g><circle r="10" fill="#ffcf48" stroke="${chosen?'#cf4e12':'#413720'}" stroke-width="2"/><path d="M-5 0H5M0 -5V5" stroke="#413720" stroke-width="2"/></g>`;
   if(tool!=='preview'&&(!i.owner||chosen||exporting))s+=bubble(point(i.x,i.y+22*r),i.id,r,'#754a07')
 }else if(i.type==='canopy'){
   color=chosen?'#9a3fad':'#6934a1';
   s=poly(i.points,color,2.8*r,'#9064cb',`fill-opacity=".17" stroke-dasharray="${8*r} ${3*r}"`);
   if(!exporting)s+=poly([...i.points,i.points[0]],'transparent',12*r);
   const pos=point(sum(i.points.map(a=>a.x))/i.points.length,sum(i.points.map(a=>a.y))/i.points.length);
   s+=bubble(pos,i.id+' · '+i.height+' ft',r,color);
   if(chosen)extra=i.points.map((q,j)=>dot(q,6*r,'white',drag+' data-handle="'+j+'"')).join('');
 }
 return `<g data-item="${i.id||''}" ${tool==='select'?'style="cursor:pointer"':''}>${s+extra}</g>`
}
function marks(r,exporting=false){
 return ['court','canopy','fence','door','light'].map(t=>kind(t).map(i=>mark(i,r,exporting)).join('')).join('')+
  (selected&&!exporting&&['canopy','fence'].includes(byID(selected)?.type)?mark(byID(selected),r):'')
}
function guides(hover){
 if(!p)return;
 const r=scaleUnit();
 let out='';
 if(p.practice&&!pan){
   let targets=[];
   if(tool==='door'&&kind('fence').length&&!kind('door').length)out+=dot(mix(kind('fence')[0].a,kind('fence')[0].b,.2),8*r,'#ffc455');
   if(tool==='scale')targets=[point(140,110),point(860,110)];
   if(tool==='fence'&&!kind('fence').length)targets=[point(140,170),point(860,170)];
   if(tool==='court'&&!kind('court').length)targets=[point(140,170),point(860,170),point(860,530)];
   if(tool==='check'&&!draft.length&&!p.checks.length)targets=[point(910,170),point(910,530)];
   targets.forEach((a,j)=>{
    if(j<draft.length)return;
    out+=dot(a,12*r,j===draft.length?'#ffc455':'#fff6d5')+`<text x="${a.x}" y="${a.y+4*r}" text-anchor="middle" font-size="${12*r}" font-weight="bold" fill="#073f37">${j+1}</text>`
   })
 }
 if(draft.length){
   let ps=[...draft];
   if(hover&&(!['scale','check','court'].includes(tool)||draft.length<(tool==='court'?3:2)))ps.push(hover);
   if(tool==='court'&&ps.length===3){
    try{
     if(draft.length===3)out+=mark({...courtDetails(),type:'court',id:'New'},r);
     else out+=poly(LayoutGeometry.rectangle(ps).corners,'#04746c',2*r,'#0cb380', 'fill-opacity=".12"')
    }catch{}
   }
   out+=poly(ps,'#b3570a',2.4*r,'none',`stroke-dasharray="${6*r} ${3*r}"`);
   for(const q of draft)out+=dot(q,5*r,'#ffc65f');
   if(hover&&p.scale&&['fence','canopy'].includes(tool))out+=bubble(point(hover.x,hover.y-20*r),num(dist(hover,draft.at(-1))*p.scale)+' ft',r)
 }
 if(hover&&tool==='door'){const h=nearFence(hover);if(h?.d<15*r)out+=dot(h.hit,6*r,'#ffc65f')}
 $('guides').innerHTML=out
}
function draw(){
 if(!p)return;
 svg.setAttribute('viewBox',[view.x,view.y,view.w,view.h].join(' '));
 $('pan').classList.toggle('active',pan);svg.style.cursor=pan?'grab':tool==='select'?'default':'crosshair';
 $('marks').innerHTML=marks(scaleUnit());guides();
 $('tip').textContent=tip();
 $('finish').hidden=!(tool==='canopy'&&draft.length>=3||tool==='fence'&&draft.length||tool==='court'&&draft.length===3);
 $('finish').textContent=tool==='court'?'Add courts':'Finish';
 const s=Scope.summarize(p);
 $('info').textContent=tool==='scale'?'Zoom in for precise clicks':p.scale?'Scaled · concept only':'Sketch only · no measured totals';
 $('summary').textContent=tool==='scale'?draft.length+' of 2 points':[s.courts+' courts',p.scale?num(s.net,1)+' net ft':kind('fence').length+' spans',s.doors+' doors',s.lights+' poles',s.canopies+' canopies'].join(' · ');
}
function sheetPoint(a){return point(fit(a.x,0,p.sheet.width),fit(a.y,0,p.sheet.height))}
function inside(a){return a.x>=0&&a.x<=p.sheet.width&&a.y>=0&&a.y<=p.sheet.height}
svg.onpointerdown=e=>{
 if(!p||move||e.button>1)return;
 const q=pointAt(e),id=e.target.closest('[data-item]')?.dataset.item;
 const item=byID(id),handle=e.target.dataset.handle;
 const drag=tool==='select'&&item&&(item.type==='light'||item.type==='door'||item.type==='court'||handle);
 move={pid:e.pointerId,q,px:e.clientX,py:e.clientY,id,handle,drag:drag&&!pan&&e.button===0,original:JSON.stringify(p.items),base:{...view},moved:false};
 svg.setPointerCapture(e.pointerId)
};
function adjust(q){
 const m=move;p.items=JSON.parse(m.original);
 const i=byID(m.id),dx=q.x-m.q.x,dy=q.y-m.q.y;
 if(i.type==='light'||i.type==='court'){i.x+=dx;i.y+=dy}
 if(i.type==='door'){
  const f=byID(i.parent);i.offset=nearest(q,f.a,f.b).t*(p.scale?dist(f.a,f.b)*p.scale:1)
 }
 if(i.type==='canopy')i.points[Number(m.handle)]=q;
 if(i.type==='fence'){
  const old=i[m.handle];
  for(const f of kind('fence'))for(const k of ['a','b'])if(dist(f[k],old)<.0001)f[k]=q
 }
}
svg.onpointermove=e=>{
 if(!move){if(!pan&&p)guides(snap(pointAt(e)));return}
 if(e.pointerId!==move.pid)return;
 const dx=e.clientX-move.px,dy=e.clientY-move.py;
 if(!move.moved&&Math.hypot(dx,dy)<4)return;
 move.moved=true;
 if(move.drag)adjust(sheetPoint(pointAt(e)));
 else {view.x=move.base.x-dx*scaleUnit();view.y=move.base.y-dy*scaleUnit()}
 draw()
};
svg.onpointerleave=()=>{if(!move&&p)guides()};
svg.onpointercancel=()=>{if(!move)return;p.items=JSON.parse(move.original);move=null;draw()};
svg.onpointerup=e=>{
 if(!move||move.pid!==e.pointerId)return;
 const m=move;move=null;
 if(m.moved){
  if(m.drag){
    const next=p.items;p.items=JSON.parse(m.original);
    try{
     p.items=next;
     for(const i of kind('door'))checkDoor(i);
     for(const i of kind('canopy'))if(!validRoof(i.points))throw Error('The canopy outline cannot cross itself.');
     for(const f of kind('fence'))if(conflict(f.a,f.b,f.id))throw Error('Fence spans cannot overlap.');
     p.items=JSON.parse(m.original);remember();p.items=next
    }catch(err){p.items=JSON.parse(m.original);toast(err.message)}
    switchTo('select',m.id)
  }
  return
 }
 if(pan)return;
 if(tool==='select')return switchTo('select',m.id);
 if(!inside(m.q))return toast('Click inside the plan sheet.');
 addPoint(e.altKey?m.q:snap(m.q))
};
window.addEventListener('resize',()=>{if(p)draw()});
document.addEventListener('keydown',e=>{
 if(!p||$('dialog').open||$('briefDialog').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 if(e.key==='Escape'){if(move)svg.onpointercancel();draft=[];pan=false;switchTo(tool==='scale'?'scale':'select')}
 if((e.metaKey||e.ctrlKey)&&e.key==='z'){e.preventDefault();undo()}
 if(e.key==='Enter'&&e.target===svg)finish()
});

function filename(ext){return (p.name.replace(/[^a-z0-9-]+/gi,'-').slice(0,90)||'Plan')+'-Layout.'+ext}
function download(data,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function saveProject(){
 download(new Blob([JSON.stringify(p)],{type:'application/json'}),filename('json'));dirty=false;
 toast('Saved this plan and placed items. Open the JSON file with Open project.')
}
data('save',saveProject);
function inspect(project){
 const allowed=(ok)=>{if(!ok)throw Error('The file is incomplete or invalid. Choose a project saved by Layout Lab.')};
 const number=v=>Number.isFinite(v)&&Math.abs(v)<1e9;
 const validPoint=q=>q&&number(q.x)&&number(q.y);
 const positive=n=>number(n)&&n>0;
 const idOK=v=>typeof v==='string'&&/^[CFDLS][1-9]\d{0,7}$/.test(v);
 allowed(project.version===1&&typeof project.name==='string'&&typeof project.practice==='boolean'&&Array.isArray(project.items)&&project.items.length<=10000);
 const sh=project.sheet;
 allowed(positive(sh.width)&&positive(sh.height)&&sh.width<=4000&&sh.height<=4000);
 allowed(project.practice?sh.url==='':typeof sh.url==='string'&&/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(sh.url));
 allowed(project.mode==='sketch'&&project.scale===null||project.mode==='scaled'&&positive(project.scale));
 allowed(Array.isArray(project.checks)&&project.checks.every(c=>['Horizontal','Vertical','Diagonal'].includes(c.axis)&&positive(c.expected)&&positive(c.measured)&&number(c.error)));
 const used=new Set();
 for(const i of project.items){
   allowed(idOK(i.id)&&!used.has(i.id)&&Number.isSafeInteger(project.serial)&&project.serial>Number(i.id.slice(1))&&project.serial<1e8);used.add(i.id);
   allowed(!i.note||typeof i.note==='string');
   if(i.type!=='court')allowed(positive(i.height));
   if(i.type==='court'){
     allowed(sports.includes(i.sport)&&validPoint(i)&&positive(i.w)&&positive(i.h)&&number(i.angle)&&i.cols<=30&&i.rows<=30);
     LayoutGeometry.cells(i)
   }else if(i.type==='fence')allowed(validPoint(i.a)&&validPoint(i.b)&&dist(i.a,i.b)>0&&materials.includes(i.material)&&roles.includes(i.role));
   else if(i.type==='light')allowed(validPoint(i)&&positive(i.fixtures)&&number(i.aim));
   else if(i.type==='canopy')allowed(supports.includes(i.support)&&Array.isArray(i.points)&&i.points.length<=2000&&i.points.every(validPoint)&&validRoof(i.points)&&(!i.parent||idOK(i.parent)));
   else if(i.type==='door')allowed(positive(i.width)&&number(i.offset)&&doors.includes(i.kind)&&idOK(i.parent));
   else allowed(false)
 }
 const prev=p;
 try{p=project;for(const i of kind('door'))checkDoor(i);
 for(const i of kind('canopy'))if(i.support===supports[1])allowed(byID(i.parent)?.material===materials[0])}finally{p=prev}
 return project
}
async function restore(f){
 try{
   if(f.size>140000000)throw Error('Choose a smaller project file.');
   const project=inspect(JSON.parse(await f.text()));
   if(!project.practice){const image=new Image();image.src=project.sheet.url;await image.decode()}
   start(project);toast('Project reopened. Select a mark to continue editing.')
 }catch{modal('Could not open project','<p>Choose the JSON file downloaded with Save project. To start from a drawing, choose a plan instead.</p>'+button('got','Close',true))}
}
function warning(){
 if(p.concept&&p.scale)return 'Concept based on entered or suggested dimensions. Confirm all sizes and locations before quoting.';
 if(!p.scale)return 'Sketch only. Court sizes come from your entries. Measured lengths and areas are omitted.';
 if(p.checks.some(c=>c.error>1))return 'A check differs by more than 1%. Resolve the scale before using any measured quantities.';
 if(!['Horizontal','Vertical'].every(axis=>p.checks.some(c=>c.axis===axis&&c.error<=1)))return 'Scale is provisional. Verify a separate horizontal and vertical dimension with Measure before using quantities.';
 return 'Scale checks recorded. Verify scope and dimensions against the source drawing before quoting.'
}
function review(){
 const s=Scope.summarize(p),groups=kind('court');
 const overlap=groups.some((a,j)=>groups.slice(j+1).some(b=>LayoutGeometry.overlaps(a,b)));
 let rows=[['Courts',s.courts],['Doors',s.doors],['Light poles / fixtures',s.lights+' / '+s.fixtures],['Canopies',s.canopies]];
 if(p.scale)rows.push(['Canopy footprint',num(s.area)+' sq ft'],['Gross fencing',num(s.gross)+' ft'],['Door deductions',num(s.deductions)+' ft'],['Net fencing',num(s.net)+' ft']);
 else rows.push(['Fence spans',kind('fence').length]);
 modal('Review & export',`<div class="warn">${warning()}${overlap?' Some court groups overlap. Check their placement.':''}</div>
 <div>${rows.map(r=>line(...r)).join('')}</div>
 ${groups.length?'<h3>Court footprints</h3>'+groups.map(g=>{
   const w=g.widths?.join(' + ')||(p.scale?num(g.w*p.scale/g.cols)+' each':'unspecified');
   const h=g.depths?.join(' + ')||(p.scale?num(g.h*p.scale/g.rows)+' each':'unspecified');
   return '<div class="note"><b>'+g.id+' · '+g.cols*g.rows+' '+g.sport+'</b>Widths (ft) '+w+'<br>Depths (ft) '+h+'</div>'
 }).join(''):''}
 ${s.materials.length&&p.scale?'<h3>Net length by material</h3><div>'+s.materials.map(m=>line(m.height+' ft '+m.material,num(m.net)+' ft')).join('')+'</div>':''}
 <p>Concept only. Check every run and door. Canopy areas are summed individually. Light locations do not predict illumination.</p>
 <div class="group">${button('png','Marked plan · PNG',true)}${button('csv','Scope list · CSV',true)}</div>
 ${button('saveCopy','Save editable project · JSON')}<small>Download locally. The marked plan and project include your drawing. No edits appear on the public link.</small>`);
 data('saveCopy',saveProject);
 data('csv',()=>download(new Blob([Scope.csv(p,warning())],{type:'text/csv;charset=utf-8'}),filename('csv')));
 data('png',renderPNG)
}
data('review',review);
async function renderPNG(){
 const btn=$('png');btn.disabled=true;btn.textContent='Drawing…';
 try{
  const {width:w,height:h}=p.sheet,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const factor=Math.min(4000/Math.max(w,h),Math.max(1,2200/w)),width=Math.round(w*factor),height=Math.round(h*factor);
  canvas.width=Math.max(1300,width);canvas.height=height+118;
  const bg=new Image();bg.src=p.practice?practiceImage:p.sheet.url;await bg.decode();
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bg,(canvas.width-width)/2,0,width,height);
  const layer=new Image();
  layer.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${h}">${marks(w/920,true)}</svg>`);await layer.decode();
  ctx.drawImage(layer,(canvas.width-width)/2,0);
  ctx.fillStyle='#113933';ctx.fillRect(0,height,canvas.width,118);
  ctx.fillStyle='#ffffff';ctx.font='bold 24px Arial';ctx.fillText('PICKLETILE    /    CONCEPT PLAN     ·     '+p.name,28,height+36,canvas.width-56);
  ctx.font='20px Arial';ctx.fillText('Blue  PickleGlass     Green  Chain link     Brown  Other     D  Door     L  Light     S  Canopy     Dashed fence  Divider',28,height+70,canvas.width-56);
  ctx.fillStyle='#d4e9df';ctx.font='18px Arial';ctx.fillText(warning()+'   •   Dimensions in feet. See scope CSV for details.',28,height+100,canvas.width-56);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));if(!blob)throw Error();
  download(blob,filename('png'));btn.textContent='Marked plan · PNG'
 }catch{btn.textContent='Retry PNG';btn.insertAdjacentHTML('afterend','<small>Could not draw this sheet. Try a smaller image.</small>')}
 finally{btn.disabled=false}
}
window.addEventListener('beforeunload',e=>{if(p&&dirty){e.preventDefault();e.returnValue=''}});
