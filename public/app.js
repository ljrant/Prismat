import { DEG, clamp, pose, radii, length, sub, add, wrap, phaseAt, polygon } from './optics.js';
import { aimAt, attach, detach, limits, makeItem, makeTrack, moveClock, names, nearTrack, preset, presets } from './scene.js';
import { Renderer, viewFor, handlePosition } from './renderer.js';
import { thumbnail } from './art.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const table=$('table'), inspector=$('inspector'), main=table.parentElement;
const renderer = new Renderer(table);
for(const el of document.querySelectorAll('[data-icon]')) el.outerHTML=icon(el.dataset.icon);
const tools = [...document.querySelectorAll('[data-tool]')];
for(const b of tools) if(b.querySelector('canvas')) thumbnail(b.querySelector('canvas'),b.dataset.tool);

const key='prismat.table.1';
function loadScene() {
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if (presets[saved?.index] && Array.isArray(saved.tracks) && Array.isArray(saved.items)) return saved;
  } catch { /* Storage is optional. */ }
  return preset();
}
let scene=loadScene(), selected=null, tool='select', playing=false, focus=false;
let zoom=1, pan={x:0,y:0}, view, available, gesture=null, popupButton=null;
const undoStack=[], redoStack=[];
function current() { return scene.items.find(o=>o.id===selected) || scene.tracks.find(o=>o.id===selected); }
function draw() { renderer.draw(scene,view,selected); }

function measure() {
  const w=table.clientWidth,h=table.clientHeight;
  const bottom=element => element.getBoundingClientRect().top - table.getBoundingClientRect().top;
  let areaW=w, areaH=h;
  if (!focus) {
    if ($('tools').offsetHeight) areaH=Math.min(bottom($('tools')),bottom($('controls')));
    if (!inspector.hidden) {
      if (inspector.offsetWidth>w*0.68 || bottom(inspector)>h*0.42) areaH=bottom(inspector);
      else areaW=inspector.offsetLeft-4;
    }
  }
  // Keep the table oriented the same way when opening a bottom sheet.
  const vertical=inspector.hidden || w!==available?.w || h!==available?.h
    ? areaH>w*1.12 : available.vertical;
  available={w,h,areaW,areaH,vertical};
  layout();
}
function layout() {
  const {w,h,areaW,areaH}=available;
  pan.x=clamp(pan.x,-areaW*zoom/2,areaW*zoom/2);
  pan.y=clamp(pan.y,-areaH*zoom/2,areaH*zoom/2);
  view=viewFor(areaW,areaH,zoom,pan,available.vertical);
  view.w=w;
  view.h=h;
  $('zoom').textContent=Math.round(zoom*100)+'%';
  $('minus').disabled=zoom<=0.6;
  $('plus').disabled=zoom>=3;
  draw();
}
measure();

function save() {
  try { localStorage.setItem(key,JSON.stringify(scene)); } catch { /* Private browsing can disable storage. */ }
}
function remember(snapshot=JSON.stringify(scene)) {
  if (undoStack.at(-1)!==snapshot) undoStack.push(snapshot);
  if (undoStack.length>60) undoStack.shift();
  redoStack.length=0;
  updateButtons();
}
function updateButtons() {
  $('undo').disabled=!undoStack.length;
  $('redo').disabled=!redoStack.length;
  $('sceneName').textContent=presets[scene.index];
  $('speed').firstElementChild.textContent=scene.speed+'×';
  for(const button of document.querySelectorAll('.play-toggle,#play')) {
    button.setAttribute('aria-label',playing?'Pause':'Play');
    button.innerHTML=icon(playing?'pause':'play');
  }
}
function historyStep(from,to) {
  if (!from.length) return;
  to.push(JSON.stringify(scene));
  scene=JSON.parse(from.pop());
  setPlaying(false);
  select(null);
  save();
}
function switchScene(index) {
  remember();
  scene=preset(index);
  zoom=1; pan={x:0,y:0};
  setPlaying(false);
  select(null);
  save();
}
function fit() { zoom=1; pan={x:0,y:0}; layout(); }
function zoomBy(factor, point={x:available.areaW/2,y:available.areaH/2}) {
  const z=clamp(zoom*factor,0.6,3);
  pan.x-=(point.x-view.cx)*(z/zoom-1);
  pan.y-=(point.y-view.cy)*(z/zoom-1);
  zoom=z;
  layout();
}

let raf=0, last;
function frame(now) {
  if (!playing) return;
  if (!gesture && !$('guide').open && !document.hidden && scene.items.some(o=>o.mount)) {
    moveClock(scene,clamp((now-last)/1000,0,0.09));
    draw();
  }
  last=now;
  raf=requestAnimationFrame(frame);
}
function setPlaying(value) {
  playing=value;
  cancelAnimationFrame(raf);
  if (value) {
    last=performance.now();
    raf=requestAnimationFrame(frame);
    if(!scene.items.some(o=>o.mount)) notice('Mount a light or prism on a track to move it.');
  } else save();
  updateButtons();
}
function setFocus(value) {
  focus=value;
  document.body.classList.toggle('focused',value);
  $('focus').innerHTML=icon(value?'collapse':'expand');
  $('focus').setAttribute('aria-label',value?'Exit focus mode':'Focus mode');
  select(null);
  fit();
}
function capture() {
  renderer.draw(scene,view,null);
  table.toBlob(blob=>{
    if(!blob) { notice('Could not save an image.'); return; }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='prismat.png';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  draw();
}

let hintTimer;
function notice(message,duration=2800) {
  clearTimeout(hintTimer);
  $('hint').textContent=message;
  $('hint').hidden=!message;
  if(message && duration) hintTimer=setTimeout(()=>notice(''),duration);
}
function setTool(kind) {
  tool=kind;
  for(const b of tools) b.setAttribute('aria-pressed',String(b.dataset.tool===kind));
  table.classList.toggle('placing',kind!=='select');
  notice(kind==='select'?'':'Tap the table or a rail to place a '+names[kind].toLowerCase()+'.',0);
}
function select(id) {
  setTool('select');
  selected=id;
  renderInspector();
  measure();
}
function edit(action) {
  remember(); action(); save(); select(selected);
}
const trackTitle=t=>'Track '+(scene.tracks.indexOf(t)+1);
const title=o=>o.kind==='track'? trackTitle(o):names[o.kind];
function allowAdd(kind) {
  const light=kind==='light';
  const limit=light?limits.lights:limits.pieces;
  if(scene.items.filter(o=>(o.kind==='light')===light).length<limit) return true;
  notice('Up to '+limit+(light?' lights':' optical pieces')+' per scene.');
  return false;
}
function duplicate() {
  const item=current();
  if (!item || item.kind==='track' || !allowAdd(item.kind)) return;
  edit(()=>{
    const copy={...item,id:scene.nextId++};
    if(copy.mount) copy.phase=wrap(copy.phase+0.53);
    else {
      copy.x+=copy.x>0?-68:68;
      copy.y+=copy.y>0?-48:48;
    }
    scene.items.push(copy);
    selected=copy.id;
  });
}
function remove() {
  if (!current()) return;
  edit(()=>{
    for(const o of scene.items) if(o.mount===selected) detach(o,scene.tracks);
    scene.tracks=scene.tracks.filter(t=>t.id!==selected);
    scene.items=scene.items.filter(i=>i.id!==selected);
    selected=null;
  });
}
function addTrack() {
  if(scene.tracks.length>=limits.tracks) return;
  edit(()=>{
    const t=makeTrack(scene.nextId++,scene.tracks.length?0.72:1);
    if(scene.tracks.length) {
      const first=scene.tracks[0];
      if(first.rx<390 && first.ry<221) { t.rx=445; t.ry=235; }
      else { t.rx=Math.max(200,first.rx-110); t.ry=Math.max(105,first.ry-63); }
      t.speed=-1;
    }
    scene.tracks.push(t);
    selected=t.id;
  });
}

// Inspector. Input events redraw the scene without replacing the active
// control. A whole slider gesture consumes one undo entry.
const swatches={
  White:'#ffffff', Red:'#ff253d', Orange:'#ff8a15', Yellow:'#ffdf00',
  Green:'#16ff70', Cyan:'#23eaff', Blue:'#425bff', Violet:'#ba43ff', Pink:'#ff45a5'
};
function renderInspector() {
  const o=current();
  main.classList.toggle('editing',!!o);
  inspector.hidden=!o;
  inspector.replaceChildren();
  if(!o) return;
  const isLight=o.kind==='light', isTrack=o.kind==='track';
  const btn=(id,label,name)=>'<button id="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(name)+'</button>';
  inspector.innerHTML='<div class="row"><h2><canvas></canvas>'+title(o)+'</h2>'+
    '<button class="play-toggle" aria-label="Play"></button>'+
    (isTrack?'':btn('copy','Duplicate','duplicate'))+btn('delete','Delete','trash')+
    btn('close','Close editor','close')+'</div><div class="settings"></div>';
  thumbnail(inspector.querySelector('canvas'),o.kind);
  inspector.querySelector('.play-toggle').onclick=()=>setPlaying(!playing);
  if(!isTrack) $('copy').onclick=duplicate;
  $('delete').onclick=remove;
  $('close').onclick=()=>select(null);
  // Chrome can suppress the click immediately after a quick swipe, even
  // when the next touch starts and ends on the editor's close button.
  $('close').onpointerup=e=>{
    if (e.pointerType==='touch' && e.currentTarget.contains(document.elementFromPoint(e.clientX,e.clientY))) {
      select(null);
    }
  };
  updateButtons();
  const settings=inspector.querySelector('.settings');
  function label(name,css='') {
    const row=document.createElement('div');
    row.className='setting '+css;
    row.textContent=name;
    settings.append(row);
    return row;
  }
  function options(name,items,css='') {
    const row=label(name,css), group=document.createElement('div');
    row.append(group);
    group.className='segments';
    for (const [text,active,action] of items) {
      const b=document.createElement('button');
      b.textContent=text;
      b.setAttribute('aria-pressed',String(active));
      b.onclick=()=>{ if(!active) edit(action); };
      group.append(b);
    }
  }
  function slider(name,prop,min,max,unit='',multiplier=1,step=1) {
    const row=document.createElement('label');
    row.innerHTML=name+'<output></output><input type="range" aria-label="'+name+'" data-property="'+prop+'">';
    const input=row.querySelector('input'), output=row.querySelector('output');
    input.min=min; input.max=max; input.step=step;
    const value=(prop==='speed'?Math.abs(o[prop]):o[prop])*multiplier;
    input.value=String(value);
    function show() { output.textContent=input.value+unit; }
    show();
    let modifying=false;
    input.oninput=()=>{
      if (!modifying) remember();
      modifying=true;
      const sign=prop==='speed' && o.speed<0?-1:1;
      o[prop]=sign*input.valueAsNumber/multiplier;
      show(); draw();
    };
    input.onchange=input.onblur=()=>{ modifying=false; save(); };
    settings.append(row);
  }
  if(isTrack) {
    const clockwise=o.speed>0;
    slider('Width','rx',200,465,'',1,1);
    slider('Height','ry',105,250,'',1,1);
    slider('Track speed','speed',0.25,2,'×',1,0.25);
    options('Direction',[
      ['Clockwise',clockwise,()=>o.speed*=-1],
      ['Reverse',!clockwise,()=>o.speed*=-1]
    ]);
    if(scene.tracks.length<limits.tracks) {
      const b=document.createElement('button');
      b.innerHTML=icon('plus')+'Add track';
      b.onclick=addTrack;
      settings.append(b);
    }
    return;
  }
  if(isLight) {
    const colors=label('Light color','colors'), list=document.createElement('div');
    list.className='swatches';
    colors.append(list);
    for(const [name,c] of Object.entries(swatches)) {
      const button=document.createElement('button');
      button.title=name;
      button.setAttribute('aria-label',name);
      button.setAttribute('aria-pressed',String(o.color===c));
      button.innerHTML='<span style="--color:'+c+'"></span>';
      button.onclick=()=>{ if(o.color!==c) edit(()=>o.color=c); };
      list.append(button);
    }
    slider('Brightness','power',0,160,'%',100);
    slider('Beam width','spread',0,45,'°');
  } else slider('Size','scale',40,160,'%',100);
  slider(isLight?'Aim':'Rotation','rotation',-180,180,'°',1/DEG);
  if(scene.tracks.length) {
    const modes=[['Free',!o.mount,()=>detach(o,scene.tracks)]];
    for(const t of scene.tracks) modes.push([trackTitle(t),o.mount===t.id,()=>attach(o,t,pose(o,scene.tracks))]);
    options('Mount',modes,'mount-options');
  }
}

function closeMenu() {
  $('popup').hidden=true;
  popupButton?.setAttribute('aria-expanded','false');
  popupButton=null;
}
function popup(button,rows,above=false) {
  const same=popupButton===button;
  closeMenu();
  if(same) return;
  popupButton=button;
  button.setAttribute('aria-expanded','true');
  const menu=$('popup');
  menu.replaceChildren();
  for(const row of rows) {
    if(!row) {
      const divider=document.createElement('span');
      divider.className='divider'; menu.append(divider); continue;
    }
    const [label,action,active,symbol]=row;
    const b=document.createElement('button');
    if(active) b.className='current';
    b.innerHTML=(symbol?icon(symbol):'')+label+(active?icon('check'):'');
    b.onclick=()=>{ closeMenu(); action(); };
    menu.append(b);
  }
  menu.hidden=false;
  const r=button.getBoundingClientRect(), m=main.getBoundingClientRect();
  const top=above?r.top-m.top-menu.offsetHeight-12:r.bottom-m.top+10;
  menu.style.top=clamp(top,6,m.height-menu.offsetHeight-6)+'px';
  menu.style.left=clamp(r.left-m.left,6,m.width-menu.offsetWidth-6)+'px';
}
function tracksMenu(b) {
  if(!scene.tracks.length) return addTrack();
  const rows=scene.tracks.map(t=>[trackTitle(t),()=>select(t.id),selected===t.id,'track']);
  if(scene.tracks.length<limits.tracks) rows.push(null,['Add track',addTrack,false,'plus']);
  popup(b,rows,true);
}
function help() {
  $('objects').replaceChildren();
  const counts={};
  for (const o of [...scene.tracks,...scene.items]) {
    const button=document.createElement('button');
    counts[o.kind]=(counts[o.kind]||0)+1;
    button.textContent=title(o)+(o.kind==='track'?'':' '+counts[o.kind]);
    button.onclick=()=>{ $('guide').close(); select(o.id); };
    $('objects').append(button);
  }
  $('guide').showModal();
}
$('dismiss').onclick=()=>$('guide').close();
$('play').onclick=()=>setPlaying(!playing);
$('undo').onclick=()=>historyStep(undoStack,redoStack);
$('redo').onclick=()=>historyStep(redoStack,undoStack);
$('minus').onclick=()=>zoomBy(1/1.2);
$('plus').onclick=()=>zoomBy(1.2);
$('zoom').onclick=fit;
$('focus').onclick=()=>setFocus(!focus);
$('capture').onclick=capture;
$('help').onclick=help;
$('reset').onclick=()=>switchScene(scene.index);
$('scenes').onclick=()=>popup($('scenes'),presets.map((name,i)=>[name,()=>switchScene(i),scene.index===i]));
$('speed').onclick=()=>popup($('speed'),[0.25,0.5,1,1.5,2].map(n=>[n+'×',()=>{
  scene.speed=n;updateButtons();save();
},n===scene.speed]),true);
$('more').onclick=()=>popup($('more'),[
  ['Reset scene',$('reset').onclick,false,'reset'],
  ['Save image',capture,false,'camera'],['Help',help,false,'help']
]);
document.addEventListener('pointerdown',e=>{
  if(popupButton && !popupButton.contains(e.target) && !$('popup').contains(e.target)) closeMenu();
});

// The pointer stays in screen coordinates during a gesture. A selection can
// resize the available table, so defer moving the editor until release.
function point(e) {
  const r=table.getBoundingClientRect();
  return {x:e.clientX-r.left,y:e.clientY-r.top};
}
function world(p) { return view.toWorld(p.x,p.y); }
function hit(p) {
  const target=20/view.scale;
  let closest=null, best=Infinity;
  for (const o of [...scene.items].reverse()) {
    const obj=pose(o,scene.tracks);
    const d=length(sub(p,obj));
    if (o.kind==='light') {
      if(d<Math.max(target,38)) return o;
    } else {
      const corners=polygon(obj);
      const inside=corners.every((a,i)=>{
        const b=corners[(i+1)%corners.length];
        return (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>=0;
      });
      if(inside) return o;
      if(o.kind==='mirror') {
        const {x,y}=sub(p,obj), c=Math.cos(obj.bearing), s=Math.sin(obj.bearing);
        if(Math.abs(x*c+y*s)<radii.mirror*o.scale && Math.abs(y*c-x*s)<target) return o;
      }
    }
    if(d<target && d<best) { best=d; closest=o; }
  }
  return closest || nearTrack(p,scene.tracks,Math.max(17,target));
}
function nearHandle(p) {
  const o=current();
  return o && o.kind!=='track' && length(sub(p,handlePosition(pose(o,scene.tracks),view)))<21/view.scale;
}
function position(o,p,canSnap=true) {
  const rail=canSnap && nearTrack(p,scene.tracks,Math.max(19,(o.mount?26:16)/view.scale));
  if(rail) {
    if(o.mount===rail.id) o.phase=wrap(phaseAt(rail,p)-rail.phase);
    else attach(o,rail,p);
  } else {
    if(o.mount) detach(o,scene.tracks);
    o.x=clamp(p.x,-480,480);o.y=clamp(p.y,-262,262);
  }
}
function newPiece(kind,p,id) {
  const o=makeItem(id,kind,0,0,kind==='mirror'?-35:0,kind==='triangle'?0.75:1);
  if(kind==='light') o.rotation=Math.atan2(-p.y,-p.x);
  position(o,p);
  return o;
}
function place(kind,p) {
  setTool('select');
  if (!allowAdd(kind)) return;
  edit(()=>{
    selected=scene.nextId++;
    scene.items.push(newPiece(kind,p,selected));
  });
}
const pointers=new Map();
function cancelGesture() {
  if(gesture?.before) scene=JSON.parse(gesture.before);
  gesture=null;
  pointers.clear();
  if (!current()) selected=null;
  renderInspector();measure();
}
table.addEventListener('pointerdown',e=>{
  if(e.button!==0) return;
  table.setPointerCapture(e.pointerId);
  const start=point(e), p=world(start);
  pointers.set(e.pointerId,start);
  if(pointers.size>=2) {
    if(gesture?.before) scene=JSON.parse(gesture.before);
    const [a,b]=pointers.values();
    gesture={mode:'pinch',span:length(sub(a,b)),center:add(a,sub(b,a),0.5)};
    return;
  }
  if(focus) {
    gesture={mode:'pan',start,origin:pan};
  } else if(tool!=='select') {
    gesture={mode:'place',start,kind:tool};
  } else if(nearHandle(p)) {
    gesture={mode:'rotate',start,item:current(),before:JSON.stringify(scene)};
  } else {
    const o=hit(p);
    if(o && o.kind!=='track') {
      gesture={mode:'move',item:o,start,offset:sub(pose(o,scene.tracks),p),before:JSON.stringify(scene)};
    } else {
      gesture={mode:'pan',start,origin:pan,item:o};
    }
  }
});
table.addEventListener('pointermove',e=>{
  const q=point(e), p=world(q), g=gesture;
  if (!g) {
    if (e.pointerType==='mouse' && tool==='select')
      table.style.cursor=!focus && nearHandle(p)?'crosshair':!focus && hit(p)?'grab':'default';
    return;
  }
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId,q);
  if(g.mode==='pinch') {
    if(pointers.size<2) return;
    const [a,b]=pointers.values();
    const span=length(sub(a,b)), center=add(a,sub(b,a),0.5);
    pan=add(pan,sub(center,g.center));
    zoomBy(span/Math.max(1,g.span),g.center);
    g.span=span;g.center=center;
    return;
  }
  const delta=sub(q,g.start);
  if (!g.moved && length(delta)<4) return;
  g.moved=true;
  if(g.mode==='move') {
    position(g.item,add(p,g.offset));
    renderer.draw(scene,view,g.item.id);
  } else if(g.mode==='rotate') {
    aimAt(g.item,p,scene.tracks);
    if(g.item.kind!=='light') g.item.rotation=wrap(g.item.rotation+Math.PI/2);
    draw();
  } else if(g.mode==='pan') {
    pan=add(g.origin,delta);
    layout();
  }
});
table.addEventListener('pointerup',e=>{
  if (!pointers.delete(e.pointerId) || !gesture || pointers.size) return;
  const g=gesture;
  gesture=null;
  if(g.mode==='pinch') { renderInspector(); measure(); return; }
  if(g.mode==='place') { place(g.kind,world(point(e))); return; }
  if(g.mode==='pan' && (g.moved || focus)) return;
  if(g.moved && g.before) { remember(g.before);save(); }
  select(g.item?.id ?? null);
});
table.addEventListener('pointercancel',cancelGesture);
table.addEventListener('wheel',e=>{
  e.preventDefault();
  zoomBy(Math.exp(clamp(-e.deltaY*0.002,-0.35,0.35)),point(e));
},{passive:false});
table.addEventListener('contextmenu',e=>e.preventDefault());

for (const b of tools) {
  const kind=b.dataset.tool;
  let dragged=false;
  b.onclick=e=>{
    if(dragged && e.detail) return;
    if(kind==='track') { setTool('select'); tracksMenu(b); return; }
    const next=tool===kind?'select':kind;
    select(null);
    setTool(next);
    table.style.cursor='';
    table.focus({preventScroll:true});
  };
  if(kind==='select'||kind==='track') continue;
  b.addEventListener('pointerdown',e=>{
    if(e.button!==0 || gesture) return;
    dragged=false;
    b.setPointerCapture(e.pointerId);
    gesture={mode:'tool',start:point(e),id:e.pointerId};
  });
  b.addEventListener('pointermove',e=>{
    const g=gesture;
    if(g?.mode!=='tool' || g.id!==e.pointerId) return;
    const q=point(e);
    if(!dragged && length(sub(q,g.start))<8) return;
    dragged=true;
    if(!allowAdd(kind)) return;
    // Preview the final pose at the finger. Crossing a track on the way
    // to the drop point must not change the angle of a new free piece.
    const piece=newPiece(kind,world(q),scene.nextId);
    renderer.draw({...scene,items:[...scene.items,piece]},view,piece.id);
  });
  b.addEventListener('pointerup',e=>{
    const g=gesture;
    if(g?.mode!=='tool'||g.id!==e.pointerId) return;
    gesture=null;
    if(!dragged) return;
    if(e.clientY>=$('tools').getBoundingClientRect().top || point(e).y<0) {
      draw();return;
    }
    place(kind,world(point(e)));
  });
  b.addEventListener('pointercancel',cancelGesture);
}

window.addEventListener('keydown',e=>{
  if($('guide').open || e.target.matches('input, select')) return;
  const key=e.key.toLowerCase();
  if(key==='escape') {
    if(gesture) cancelGesture();
    if(popupButton) closeMenu();
    else if(focus) setFocus(false);
    else select(null);
    return;
  }
  if(gesture) return;
  if((e.ctrlKey || e.metaKey) && key==='z') {
    e.preventDefault();
    (e.shiftKey?$('redo'):$('undo')).click();return;
  }
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  if(key===' ' && !e.target.matches('button')) { e.preventDefault();setPlaying(!playing); }
  if(key==='f') setFocus(!focus);
  if(key==='enter' && tool!=='select' && e.target===table) place(tool,{x:0,y:0});
  const item=current();
  if(!item) return;
  if(key==='delete' || key==='backspace') { e.preventDefault();remove();return; }
  if(item.kind==='track') return;
  if(key==='r') edit(()=>item.rotation=wrap(item.rotation+DEG*15));
  const delta={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[key];
  if(delta) {
    e.preventDefault();
    edit(()=>{
      if(item.mount) item.phase=wrap(item.phase+(delta[0]+delta[1])*0.04);
      else {
        const [x,y]=delta;
        position(item,add(item,view.vertical?{x:-y,y:x}:{x,y},e.shiftKey?15:4),false);
      }
    });
  }
});
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) save(); });
window.addEventListener('resize',()=>{ closeMenu();measure(); });
updateButtons();
