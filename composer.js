// Build a reversible draft. The submitted transcript stays out of project exports.
(() => {
 'use strict';
 const prompts=[
  ['Mixed widths','Eight pickleball courts in two rows of four. First court in each row 34 by 62 feet, the rest 33 by 62. 8 ft aisle. 10 ft PickleGlass perimeter, 4 ft chain link dividers. 8 lights.'],
  ['Door + shade','Four pickleball courts, 30 by 60 feet. 10 ft PickleGlass perimeter and 4 ft chain link dividers. A 4 ft door 8 feet from the left. 18 ft standalone canopy.'],
  ['Tennis','Two tennis courts, 60 by 120 feet. 10 foot chain link perimeter. 6 light poles.']
 ];
 const edits=[
  ['Change perimeter','Make the perimeter 8 ft chain link.'],
  ['Add lights','Add six light poles.'],
  ['Cover courts','Add a 20 foot standalone canopy.']
 ];
 const field=$('briefText'),box=$('composer'),dialog=$('briefDialog'),board=$('quickBoard');
 let anchors=[],placing=false,target='',preview=null,detach=()=>{},pending='',onFile=false,scheduled;
 const pairPoint=(b,x,y)=>rotate(b,b.w*x/2,b.h*y/2);
 const courts=doc=>doc?.items.filter(i=>i.type==='court')||[];
 function need(ok,msg){if(!ok)throw Error(msg)}
 function count(v,max){return Number.isInteger(v)&&v>=1&&v<=max}
 function underlay(){
  const c=document.createElement('canvas');c.width=1600;c.height=1080;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#f5f9f5';ctx.fillRect(0,0,1600,1080);
  for(let x=0;x<=c.width;x+=25)for(let y=0;y<=c.height;y+=25){
    ctx.fillStyle=x%100===0&&y%100===0?'#b9cec4':'#d7e6dc';
    ctx.fillRect(x,y,2,2)
  }
  return {width:c.width,height:c.height,url:c.toDataURL()}
 }
 let blank;
 function plain(){
  blank??=underlay();
  return {version:1,name:'Court concept',practice:false,concept:true,sheet:blank,items:[],scale:null,mode:'scaled',checks:[],reference:null,serial:1}
 }
 function createBanks(doc,s,assumed){
   const sport=s.sport||'Pickleball';
   const typical={Pickleball:[30,60],Tennis:[60,120],Padel:[32.81,65.62]}[sport];
   if(!s.sport)assumed.push('pickleball');
   const total=s.count||s.cols*(s.rows||1)||(s.widths?.length>1?s.widths.length*(s.rows||1):0);
   need(count(total,120),'How many courts? Try “eight pickleball courts in two rows of four.”');
   const rows=s.rows||(s.cols?total/s.cols:s.widths?.length>1?total/s.widths.length:total>=6&&total%2===0?2:1);
   const cols=s.cols||total/rows;
   need(count(rows,30)&&count(cols,30)&&rows*cols===total,'Check the group size. Say how many rows and how many courts in each.');
   if(!s.rows&&!s.cols)assumed.push(rows===1?'one row':rows+' rows of '+cols);
   const aisle=rows===1?0:s.aisle??0;
   if(rows>1&&s.aisle==null)assumed.push('adjacent rows, no aisle');
   const widths=s.widths?.length>1?[...s.widths]:Array(cols).fill(s.widths?.[0]??typical[0]);
   const depth=s.depth??typical[1];
   need(widths.length===cols,'List one repeated width or one width per column, from left to right.');
   need(widths.every(n=>n>=1&&n<=500)&&depth>=1&&depth<=500&&aisle>=0&&aisle<=500,'Check the court dimensions and walkway in feet.');
   if(!s.widths)assumed.push(typical[0]+' ft wide');
   if(!s.depth)assumed.push(typical[1]+' ft deep');
   const groupWidth=sum(widths),groupHeight=rows*depth+(rows-1)*aisle;
   let units=Math.min(doc.sheet.width*.82/groupWidth,doc.sheet.height*.79/groupHeight);
   if(doc.concept){
     doc.scale=1/units;doc.name=total+' '+sport.toLowerCase()+' '+(total===1?'court':'courts');
   }else if(doc.scale)units=1/doc.scale;
   else doc.mode='sketch';
   let angle=0,corner=point((doc.sheet.width-groupWidth*units)/2,(doc.sheet.height-groupHeight*units)/2);
   if(anchors.length===2){
     const [a,b]=anchors;angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
     if(!doc.scale)units=dist(a,b)/groupWidth;
     corner=a;
   }
   if(!doc.concept&&doc.practice&&!anchors.length&&total===4&&rows===1){
     corner=point(140,170);
     if(!doc.scale)units=720/groupWidth
   }
   const bankRows=aisle?1:rows;
   const groups=[];
   for(let k=0;k<rows/bankRows;k++){
     const w=groupWidth*units,h=bankRows*depth*units;
     const center=rotate({...corner,angle},w/2,h/2+k*(h+aisle*units));
     const bank={id:'C'+doc.serial++,type:'court',...center,w,h,angle,cols,rows:bankRows,sport,widths:widths.slice(),depths:Array(bankRows).fill(depth),note:'Proposed layout. Verify dimensions and placement.'};
     doc.items.push(bank);groups.push(bank)
   }
   return groups
 }
 function resolve(s,doc,banks,assumed,flags){
   const spec={};
   const targetIds=new Set(banks.map(b=>b.id));
   for(const [key,role,style,h] of [['perimeter','Perimeter','PickleGlass',10],['dividers','Divider','Chain link',4]]){
    if(!s[key])continue;
    const old=doc.items.filter(i=>i.type==='fence'&&i.role===role&&targetIds.has(i.owner));
    const unique=k=>new Set(old.map(f=>f[k])).size===1?old[0][k]:null;
    const material=s[key].material||unique('material')||style;
    const height=s[key].height||unique('height')||h;
    if((!s[key].material&&!unique('material'))||(!s[key].height&&!unique('height')))assumed.push(height+' ft '+material+' '+key);
    spec[key]={material,height,keepHeight:!s[key].height,keepMaterial:!s[key].material}
   }
   if(s.lights){
    need(!s.lights.count||count(s.lights.count,200),'Use a whole number of light poles, from 1 to 200.');
    if(s.lights.count){
     spec.lights={height:s.lights.height||20,count:s.lights.count};
     assumed.push((s.lights.height?'':'20 ft poles, ')+'two fixtures per pole, locations suggested')
    }else flags.push('How many lights? Add a number such as “6 light poles.”')
   }
   if(s.canopy){
     spec.canopy={support:s.canopy.support||'Standalone',height:s.canopy.height||18};
     const roof=spec.canopy;
     assumed.push((s.canopy.height?'':roof.height+' ft ')+(s.canopy.support?'':'standalone ')+(banks.length>1?'one roof per group':'full court footprint')+(roof.support==='Glass integrated'?', first bordering glass run as support':''))
   }
   if(s.door){
     if(s.door.offset){
       spec.door={width:s.door.width??4,offset:s.door.offset,from:s.door.from||'left',side:s.door.side||'top'};
       assumed.push((s.door.width?'':'4 ft wide, ')+'7 ft single door on '+(banks.length>1?'the first group’s ':'the ')+spec.door.side+' edge, no footage deducted')
     }else flags.push('Door needs a location. Try “4 ft door 8 feet from the left.”')
   }
   for(const x of Object.values(spec))need(!x.height||x.height<=999,'Check equipment and fence heights in feet.');
   return spec
 }
 function plan(text,base){
   const doc=base?{...base,items:structuredClone(base.items)}:plain();
   const s=parseBrief(text),flags=[...s.warnings],assumed=[];
   let groups=courts(doc),fresh=!groups.length;
   if(fresh){
     need(!flags.some(t=>/different court sizes manually|multiple values for (sport|count|rows|cols|widths|depth)|mixed sports|metric/i.test(t)),'Describe one court arrangement in feet. Try “two rows of four, widths 34, 33, 33, 33. Depth 62 ft.”');
     groups=createBanks(doc,s,assumed)
   }else{
     if(target)groups=groups.filter(g=>g.id===target);
     if(s.widths||s.depth||s.count||s.rows||s.cols||s.aisle||s.sport)flags.push('Existing court positions, sizes and sport stay as drawn. Edit a court group to resize it.');
   }
   const spec=resolve(s,doc,groups,assumed,flags);
   const result=proposeDetails(doc,groups,spec);
   doc.items=result.items;doc.serial=result.serial;
   flags.push(...result.warnings);
   const outside=groups.some(g=>[-1,1].some(a=>[-1,1].some(b=>{
    const q=pairPoint(g,a,b);return q.x<-.01||q.y<-.01||q.x>doc.sheet.width+.01||q.y>doc.sheet.height+.01
   })));
   if(outside)flags.unshift('The layout extends past the sheet. Reposition the top edge or check the dimensions.');
   if(!fresh&&!result.added&&!result.changed&&!flags.length)flags.push('No changes found. Specify a perimeter, dividers, a door, lights or a canopy.');
   if(!fresh&&result.changed)flags.push('Updating '+result.changed+' existing fence spans. Check their materials and heights before applying.');
   if(s.lights&&spec.lights)doc.placementNote='Suggested pole positions only. Confirm photometrics and installation details.';
   inspect(doc);
   return {doc,groups,spec,flags,assumed,fresh,outside,count:result.added+result.changed+(fresh?groups.length:0)}
 }
 function lines(sport,w,h,width,depth,r){
   // The stripes are schematic. Court dimensions come from the footprint.
   const t=sport==='Tennis',padel=sport==='Padel';
   const [playW,playH]=t?[36,78]:padel?[32.81,65.62]:[20,44];
   const W=w*Math.min(.94,playW/width),H=h*Math.min(.97,playH/depth);
   const x=W/2,y=H/2,n=y*(t?21/39:padel?.7:7/22),s=Math.min(r*.95,W/35);
   const shade=padel?'#2168ae':t?'#137962':'#236492';
   let str=`<rect x="${-w/2+s}" y="${-h/2+s}" width="${w-2*s}" height="${h-2*s}" fill="#7ebda7"/>
   <rect x="${-x}" y="${-y}" width="${W}" height="${H}" fill="${shade}" stroke="#fff" stroke-width="${s}"/>`;
   if(!t&&!padel)str+=`<rect x="${-x+s/2}" y="${-n}" width="${W-s}" height="${2*n}" fill="#448aa2"/>`;
   const sides=t?.75*x:x;
   const d=`M${-sides} ${-n}H${sides}M${-sides} ${n}H${sides}`+
     (t||padel?`M0 ${-n}V${n}`:`M0 ${-y}V${-n}M0 ${n}V${y}`)+
     (t?`M${-sides} ${-y}V${y}M${sides} ${-y}V${y}`:'');
   return str+`<path d="${d}" stroke="white" stroke-width="${s}" fill="none"/><path d="M${-x*1.04} 0H${x*1.04}" stroke="#142f38" stroke-width="${s*1.85}"/>`
 }
 function illustration(doc){
   // Reuse the editor's renderer without mutating the draft or live project.
   const original={p,selected,tool};let art='';
   try{
    p=doc;tool='preview';selected='';
    const r=Math.max(doc.sheet.width/490,doc.sheet.height/330);
    art=marks(r)
   }finally{p=original.p;selected=original.selected;tool=original.tool}
   return art
 }


 function showPicture(doc){
  const {width:w,height:h}=doc.sheet;
  const img=doc.practice?practiceImage:doc.sheet.url;
  const pad=doc.concept?0:Math.max(w,h)*.015;
  board.setAttribute('viewBox',[-pad,-pad,w+2*pad,h+2*pad].join(' '));
  board.classList.toggle('aligning',placing);
  let layer=`<image href="${esc(img)}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
  if(!placing)layer+=illustration(doc);
  board.innerHTML=layer+anchors.map(q=>dot(q,Math.max(w,h)/65,'#f6be38')).join('');
 }
 function describe(doc){
  const s=Scope.summarize(doc),groups=courts(doc);
  const label=(color,v)=>`<span><i style="background:${color}"></i>${esc(v)}</span>`;
  $('quickCount').textContent=s.courts?`${s.courts} ${s.courts===1?'court':'courts'}`:'';
  let keys='';
  for(const m of s.materials){
   const roles=[...new Set(doc.items.filter(i=>i.type==='fence'&&i.height===m.height&&i.material===m.material).map(i=>i.role==='Divider'?'dividers':i.role.toLowerCase()))];
   keys+=label(m.material==='PickleGlass'?'#0855c2':m.material==='Chain link'?'#08734e':'#835834',m.height+' ft '+m.material+' '+roles.join(' + '))
  }
  const lamps=doc.items.filter(i=>i.type==='light'),roofs=doc.items.filter(i=>i.type==='canopy');
  if(s.lights)keys+=label('#d49402',s.lights+' light '+(s.lights===1?'pole':'poles')+' · '+[...new Set(lamps.map(l=>l.height))].join(' / ')+' ft');
  if(s.doors)keys+=label('#b64a10',s.doors+' '+(s.doors===1?'door':'doors'));
  if(roofs.length)keys+=label('#7b4bad',roofs.length+' × '+[...new Set(roofs.map(i=>i.height+' ft '+i.support.toLowerCase()))].join(' / ')+' '+(roofs.length===1?'canopy':'canopies'));
  if(groups.length){
    const bank=groups[0],cols=new Set(groups.map(i=>i.cols)),size=new Set(groups.map(i=>[i.widths,i.depths].join('|')));
    let dims='';
    if(size.size===1&&bank.widths&&bank.depths){
      const unique=a=>[...new Set(a)].join(' / ');
      dims=' · '+unique(bank.widths)+' × '+unique(bank.depths)+' ft'
    }
    const order=cols.size===1?sum(groups.map(i=>i.rows))+' × '+bank.cols+' layout':groups.length+' groups';
    keys=`<b style="width:100%">${esc([...new Set(groups.map(i=>i.sport))].join(' / '))} · ${esc(order+dims)}</b>`+keys;
  }
  $('understood').innerHTML=keys
 }
 function alignUI(canPlace){
   $('align').hidden=!canPlace;
   if(!canPlace)return;
   $('align').innerHTML=placing?
    `<strong>${anchors.length?'2. Click the top right corner of the whole row.':'1. Click the top left corner of the first row.'}</strong> <button id="stopFit">Cancel</button>`:
    `<span>${p.scale?'The scale is locked. Two points set position and angle.':'Sketch only. Two points position the entire layout. No measurements taken.'}</span><br><button id="quickFit">${anchors.length===2?'Realign':'Align to plan'} · 2 clicks</button>`;
   data('quickFit',()=>{anchors=[];placing=true;refresh()});
   data('stopFit',()=>{anchors=[];placing=false;refresh()})
 }
 board.addEventListener('click',e=>{
   if(!placing||!p)return;
   const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse());
   if(q.x<0||q.y<0||q.x>p.sheet.width||q.y>p.sheet.height)return;
   if(anchors.length&&dist(q,anchors[0])<p.sheet.width/60)return;
   anchors.push(point(q.x,q.y));placing=anchors.length<2;refresh()
 });
 function refresh(){
  clearTimeout(scheduled);
  if(p&&!dialog.open)return;
  preview=null;
  const text=field.value.trim(),editing=courts(p).length>0,example=!p&&!text;
  const btn=$('commitBrief');
  btn.disabled=true;
  btn.textContent=example?'Try this layout':editing?'Apply changes':'Use layout';
  $('previewTitle').textContent=example?'Example layout':editing&&!text?'Current layout':'Live preview';
  $('assume').classList.remove('alert');$('assume').replaceChildren();
  alignUI(false);
  if(p&&!text){
    showPicture(p);describe(p);
    $('assume').textContent=editing?'Choose a suggestion or describe what to change. You’ll see a preview here.':'Include the number of courts. Add dimensions, fencing or equipment in the same description.';
    return
  }
  try{
   const proposal=plan(text||field.placeholder,p);
   preview=proposal;
   const {doc,assumed,flags,count,fresh,outside,spec}=proposal;
   if(fresh&&p&&!doc.concept)alignUI(true);
   showPicture(doc);describe(doc);
   const out=[];
   if(flags.length){
     $('assume').classList.add('alert');
     out.push(`<p><b>Check before applying</b></p>${[...new Set(flags)].map(f=>'<p>'+esc(f)+'</p>').join('')}`)
   }
   if(assumed.length)out.push(`<p><b>Suggested details</b> · ${esc(assumed.join(' · '))}</p>`);
   if(spec.door&&doc.items.some(i=>i.type==='door'))out.push(`<p>Door request · ${spec.door.width} ft wide, center ${spec.door.offset} ft from ${spec.door.from}.</p>`);
   if(editing&&count&&!flags.length)out.push(`<p>${count} ${count===1?'item':'items'} to add or update. Undo reverses the whole change.</p>`);
   $('assume').innerHTML=out.join('');
   btn.disabled=placing||outside||!count;
  }catch(e){
   $('assume').classList.add('alert');$('assume').textContent=e.message;
   if(e.message.startsWith('How many courts?')){
     const group=document.createElement('div');group.className='fastCount';
     for(const n of [2,4,6,8]){
       const b=document.createElement('button');b.textContent=n+' courts';
       b.onclick=()=>{field.value=n+' courts. '+field.value;refresh()};group.append(b)
     }
     $('assume').append(group)
   }
   if(p){showPicture(p);describe(p)}
   else{board.replaceChildren();$('quickCount').textContent='';$('understood').textContent='Try the Mixed widths example to see a complete description.'}
  }
 }
 function suggestions(){
   const editing=courts(p).length>0,list=editing?edits:prompts;
   $('starters').innerHTML='<span>Try</span>'+list.map(([title],i)=>`<button data-index="${i}">${title}</button>`).join('');
   $('starters').querySelectorAll('button').forEach(el=>el.onclick=()=>{
     field.value=list[+el.dataset.index][1];field.focus();refresh()
   });
   $('briefLabel').textContent=editing?'Change request':'Project description';
   field.placeholder=editing?'Change the perimeter to 8 ft chain link. Add six light poles.':'Eight pickleball courts in two rows of four. 10 ft PickleGlass perimeter, 4 ft chain link dividers and six lights.';
   $('briefPrivacy').textContent=editing?'Existing courts stay in place. Check the preview for any changes the phrase reader missed.':'Try a short description in feet. Check the preview for any details the phrase reader missed.';
   $('attach').hidden=!!p;
   const b=courts(p);target=b.some(i=>i.id===selected)?selected:'';
   $('targetBox').hidden=b.length<2;
   if(b.length>1){
    $('targetBox').innerHTML=`<label>Apply to<select id="briefTarget"><option value="">All groups</option>${b.map(i=>`<option value="${i.id}">${i.id} · ${i.cols*i.rows} ${i.sport}</option>`).join('')}</select></label>`;
    $('briefTarget').value=target;
    $('briefTarget').onchange=()=>{target=$('briefTarget').value;refresh()}
   }
 }
 function listen(){
   detach();$('speechInfo').textContent='';
   detach=LabDictation.attach({field,button:$('dictate'),status:$('speechInfo')})
 }
 function openBrief(text=''){
  if(!p||dialog.open)return;
  anchors=[];placing=false;field.value=text;
  $('briefHeading').textContent=courts(p).length?'Describe changes':'Describe the layout';
  $('briefMount').append(box);dialog.showModal();suggestions();listen();refresh();field.focus()
 }
 function reset(){
  detach();$('briefHome').append(box);field.value='';anchors=[];target='';pending='';placing=false;preview=null;onFile=false;
  if(!p){suggestions();listen();refresh()}
 }
 function entered(project){
  const userText=field.value.trim();
  detach();
  if(project.mode==='pending'&&!project.practice&&(onFile||userText)){
    pending=userText;onFile=false;
    setTimeout(()=>{if(p===project)openBrief(pending)},0)
  }
 }
 function panelUpdate(){
   if(!p||$('instant'))return;
   if(tool==='scale'&&!p.practice||tool==='select'&&!selected&&!courts(p).length){
     panel.insertAdjacentHTML('afterbegin',`<button id="instant" class="instant">${courts(p).length?'Describe changes':'Start with a description'} →</button>`);
     data('instant',()=>openBrief())
   }
 }
 data('attach',()=>{onFile=true;detach();listen();$('planFile').click()});
 $('planFile').addEventListener('cancel',()=>onFile=false);
 data('describe',()=>openBrief());
 data('cancelBrief',()=>dialog.close());
 dialog.addEventListener('close',()=>{detach();$('briefHome').append(box);field.value='';preview=null;board.replaceChildren();if(!p)reset()});
 field.addEventListener('input',()=>{
   $('commitBrief').disabled=true;
   clearTimeout(scheduled);scheduled=setTimeout(refresh,180)
 });
 data('commitBrief',()=>{
   refresh();if(!preview||$('commitBrief').disabled)return;
   const next=preview.doc,isEdit=!!p;
   detach();
   if(isEdit){
    remember();p=next;dialog.close();switchTo('select')
   }else{
    start(next);dirty=true;field.value='';preview=null
   }
   toast(isEdit?'Updated the plan. Use Undo to revert.':'Layout created. Choose Describe changes or select a mark to adjust it.')
 });
 window.BriefUI={entered,reset,panel:panelUpdate,lines,openBrief};
 reset();
 const exampleIndex=['#mixed','#shade','#tennis'].indexOf(location.hash);
 if(exampleIndex>=0){field.value=prompts[exampleIndex][1];refresh()}
})();
