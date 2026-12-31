// Procedural glass, rail hardware and light fixtures. The tool palette uses
// the same drawings as the table, scaled down to thumbnail size.
import { TAU, unit, add, sub, length, polygon, radii, trackPoint } from './optics.js';

export function gradient(ctx, a, b, colors) {
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  colors.forEach((c,i) => g.addColorStop(i / (colors.length-1), c));
  return g;
}

export function path(ctx, points, fill, stroke, weight=1) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x, points[i].y);
  if (points.length>2) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
}

function box(ctx, x, y, w, h, r, color, line) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (line) { ctx.strokeStyle=line; ctx.lineWidth=1; ctx.stroke(); }
}

export function glow(ctx, p, radius, color, strength=1) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.min(1,strength);
  const g = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
  g.addColorStop(0, color);
  g.addColorStop(0.13, color+'9c');
  g.addColorStop(0.4, color+'3d');
  g.addColorStop(1, color+'00');
  ctx.fillStyle = g;
  ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
  ctx.globalAlpha = a;
}

export function sparkle(ctx, p, size, color='#ffffff') {
  glow(ctx,p,size*1.1,color,0.42);
  for (const [r,w] of [[size,0.75],[size*0.68,0.7]]) {
    ctx.save();
    ctx.translate(p.x,p.y);
    if (r!==size) ctx.rotate(Math.PI/2);
    const g = gradient(ctx,{x:-r,y:0},{x:r,y:0},[color+'00',color+'55','#ffffff',color+'55',color+'00']);
    path(ctx,[{x:-r,y:0},{x:0,y:-w},{x:r,y:0},{x:0,y:w}],g);
    ctx.restore();
  }
}

const mix = (a,b,f) => add(a,sub(b,a),f);
const edgeColors = ['#d3fbff','#6ae2ff','#ffffff','#758de7','#e8faff','#a3acff','#8deeff','#fff6fa'];
function facets(ctx, outer, inner, colors, line) {
  for (let i=0;i<outer.length;i++) {
    const j=(i+1)%outer.length;
    const a=outer[i], b=outer[j], c=inner[j], d=inner[i];
    const g=gradient(ctx,a,b,colors[i % colors.length]);
    path(ctx,[a,b,c,d],g,line,0.8);
  }
}

function triangle(ctx, v, center) {
  const [a,b,c] = v;
  const wash = gradient(ctx,c,b,['#6dfaff60','#15336c44','#33398548','#6355c970','#fa8bff71']);
  path(ctx,v,wash);
  path(ctx,[a,b,center],gradient(ctx,a,b,['#bafcff80','#1c418720','#648ae04a','#ff87c172']));
  path(ctx,[center,b,c],gradient(ctx,center,c,['#89bfff26','#617df039','#5dbdfb33','#42eaff7b']));
  const inner = v.map(p=>mix(p,center,0.14));
  facets(ctx,v,inner,[
    ['#fcffffed','#89a3ff3a','#9b6bf340','#4996ffe9','#e2faff','#ae80ff'],
    ['#d5a5ff','#213773a1','#b7f4ff98','#443e9090','#78f6ff'],
    ['#efffff','#3adfff9c','#14499980','#b8e3fc','#618afc80','#ffffff']
  ],'#a6d9ffc0');
  // Fine, parallel internal edge reflections.
  for (let i=0;i<3;i++) {
    const p=v[i], q=v[(i+1)%3];
    for (const [t,alpha] of [[0.055,'dc'],[0.19,'77'],[0.225,'40'],[0.30,'26']]) {
      const col=[['#ff61d9','#73cbff'],['#9897ff','#76ffff'],['#5cf5ff','#e9edff']][i];
      path(ctx,[mix(p,center,t),mix(q,center,t)],null,gradient(ctx,p,q,
        [col[0]+alpha,'#ffffff00',col[1]+alpha]),t<0.1?1.5:0.9);
    }
    path(ctx,[p,inner[i],center],null,'#d7f0ff52',0.85);
  }
  path(ctx,[mix(a,c,0.07),mix(a,c,0.5),mix(a,b,0.86)],gradient(ctx,a,c,['#ecffff4b','#6c9fff00']));
  path(ctx,[mix(c,a,0.05),mix(c,b,0.18),mix(b,a,0.13)],gradient(ctx,c,b,['#f9ffff61','#b5f6ff00']));
}

function cube(ctx, v, center) {
  const colors=['#48e6ff','#9281ff','#ff67c9','#299bff'];
  for (let i=0;i<4;i++) {
    const a=v[i], b=v[(i+1)%4], m=mix(a,b,0.5);
    const dark=['#18428c','#7b1d75','#623fc9','#065e94'][i];
    path(ctx,[a,b,center],gradient(ctx,center,m,['#f5fffed8',dark+'ce',colors[i]+'cf']),'#d0f8ff70');
    path(ctx,[a,mix(a,b,0.48),center],gradient(ctx,a,center,['#a7ffff44','#02285928','#ffffff66']));
    path(ctx,[a,center],null,gradient(ctx,a,center,[colors[i],'#bdffff30','#ffffff']),3);
    path(ctx,[mix(a,b,0.055),mix(center,b,0.04)],null,'#ffffff98',0.7);
  }
  facets(ctx,v,v.map(p=>mix(p,center,0.12)),[
    ['#a7ffffcb','#94e8ff40','#ffffff99'],['#f5faff','#a08df689','#ec66c3ca'],
    ['#e198ffee','#49459499','#a5deff'],['#ffffffde','#59d9ff6b','#dafdffdc']
  ],'#bfedffb3');
  glow(ctx,center,length(sub(v[0],center))*0.6,'#e1ddff',0.46);
}

function crystal(ctx, v, center) {
  const r=length(sub(v[0],center));
  const ring=v.map((p,i)=>mix(center,mix(p,v[(i+1)%8],0.5),0.66));
  const colors=['#5b85de','#dbaaff','#6955c6','#4becec','#4588eb','#67cffe','#60fff1','#aeccff'];
  for (let i=0;i<8;i++) {
    const p=v[i], q=v[(i+1)%8], a=ring[i], b=ring[(i+7)%8];
    const high=colors[i], low=colors[(i+4)%8];
    path(ctx,[p,q,a],gradient(ctx,p,a,[high,'#cfffff9e','#092c64df']),'#ffffffb0',0.75);
    path(ctx,[p,a,b],gradient(ctx,p,b,[low+'ff','#0c277585','#b7fcffef']),'#ccf6ff97',0.8);
    path(ctx,[center,a,b],gradient(ctx,a,center,[high+'ce','#2a58bd79',low+'8c']),'#cbffffab',0.7);
    path(ctx,[center,mix(p,center,0.24),b],gradient(ctx,center,b,['#17375222',low+'bb']));
  }
  path(ctx,ring,gradient(ctx,ring[0],ring[4],['#dffcff5a','#73cfff00','#abfbffa0']),'#ffffffad',1.25);
  glow(ctx,ring[5],r*0.55,'#56f6ff',0.55);
}

function mirror(ctx,v) {
  const [a,b,c,d]=v;
  path(ctx,v,gradient(ctx,a,d,['#ffffff','#aedbff','#62779e','#263653','#b8e1ff']));
  path(ctx,[a,b],null,'#efffff',3.3);
  for(let i=0.1;i<1;i+=0.07) path(ctx,[mix(d,c,i),mix(a,b,i-0.045)],null,'#ffffff5a',1);
}

export function glass(ctx, o, light=0) {
  const v=polygon(o), r=radii[o.kind]*o.scale;
  const bottom=v.map(p=>add(p,{x:0.22, y:1}, r*0.13));
  ctx.save();
  ctx.lineJoin='round';
  glow(ctx,o,r*1.7,'#405ef1',0.18+light*0.17);
  path(ctx,bottom,'#060819ac','#4357b6dc',2);
  facets(ctx,v,bottom,[
    ['#a1ebff','#2e4371','#73b0fe','#85d4ff'],
    ['#c97bff','#5b55af','#b4cfff','#1b3072','#5adfff'],
    ['#a7f6ff','#01759d','#4359a6','#9eeaff']
  ],'#accaff9c');
  path(ctx,v,'#18244192');
  ({triangle,cube,crystal,mirror})[o.kind](ctx,v,o);
  for (let i=0;i<v.length;i++) {
    const p=v[i], q=v[(i+1)%v.length];
    path(ctx,[p,q],null,gradient(ctx,p,q,[edgeColors[i],'#ffffff','#a0dfff','#ffffff',edgeColors[(i+3)%8]]),1.6);
    if(i===0 || i===2 || (i===6 && o.kind==='crystal')) sparkle(ctx,p,r*(i===0?0.31:0.18),'#b3eeff');
  }
  ctx.restore();
}

const steel = ['#252a39','#7a859d','#dce9ff','#939db3','#3d465c','#151a23','#647186'];
const barrel = ['#141923','#6e7890','#b8c0ce','#576073','#292d37','#11121c','#474e62'];
function metal(ctx,x,w,h,colors=steel,r=2) {
  box(ctx,x,-h/2,w,h,r,gradient(ctx,{x:0,y:-h/2},{x:0,y:h/2},colors));
}

export function lamp(ctx, o) {
  ctx.save();
  ctx.translate(o.x,o.y);
  ctx.rotate(o.bearing);
  ctx.scale(1.13,1.13);
  // Knurled body, aluminium lens hood, three fine cooling rings.
  metal(ctx,-33,38,21,barrel,4);
  metal(ctx,-31,5,21);
  for(let x=-25;x<-4;x+=2.6) metal(ctx,x,1.3,21,['#000000','#313744','#0c0f1b','#353946'],0.2);
  metal(ctx,-6,5,23,steel);
  metal(ctx,-2,23,26,barrel);
  for(let x=0;x<9;x+=3.4) metal(ctx,x,1.8,28,steel,0.5);
  metal(ctx,9,13,31,barrel);
  metal(ctx,17,2,31,['#533815','#ffe7a7','#ffbf48','#975808','#ffc95a'],0);
  metal(ctx,21,5,32);
  ctx.fillStyle=o.power ? o.color : '#455266';
  ctx.beginPath();
  ctx.ellipse(25,0,3.8,14,0,0,TAU);
  ctx.fill();
  ctx.restore();
}

export function mount(ctx,o) {
  ctx.save();
  ctx.translate(o.x,o.y);
  ctx.rotate(o.tangent);
  // A low rail carriage with two axles and a rotating turntable.
  for (const x of [-25,14]) for (const y of [-16,9]) {
    box(ctx,x,y,11,7,2,'#0b0c11','#676e88');
  }
  box(ctx,-34,-16,68,34,6,'#090d16','#4a5162');
  metal(ctx,-32,64,28,['#989fb0','#43495c','#181c26','#141625','#575c6c'],4);
  for(const x of [-28,17]) {
    box(ctx,x,-12,11,24,2,'#242837','#707687');
    for(let i=0;i<4;i++) box(ctx,x+2,-9+i*5,7,2,0.7,'#0b0d12');
  }
  for(const x of [-31,29]) {
    box(ctx,x,-11,2,22,1,'#f3bf78');
    for(const y of [-10,6]) box(ctx,x-1,y,4,4,1,'#fff2b1');
  }
  ctx.beginPath(); ctx.arc(0,0,17,0,TAU);
  ctx.fillStyle='#252a3b'; ctx.fill();
  ctx.strokeStyle='#a1adc4';ctx.lineWidth=1.5;ctx.stroke();
  ctx.restore();
}

function sleeper(ctx,p,tangent) {
  ctx.save();
  ctx.translate(p.x,p.y);ctx.rotate(tangent);
  box(ctx,-3.3,-17,6.6,34,1.2,'#323440','#434656');
  box(ctx,-3,-16,1.3,32,0.5,'#505364');
  for(const y of [-10,10]) {
    box(ctx,-3.8,y-4,7.6,8,1,'#141923');
    box(ctx,-1,y+(y<0?-3:1.6),2,1.5,0.7,'#757786');
  }
  ctx.restore();
}

export function rails(ctx,t) {
  const n=700;
  const pts=[];
  let distance=0;
  for(let i=0;i<=n;i++) {
    const phase=i/n*TAU, p=trackPoint(t,phase);
    const normal=Math.atan2(t.rx*Math.sin(phase),t.ry*Math.cos(phase));
    if(i) distance+=length(sub(p,pts.at(-1).p));
    pts.push({p,normal,distance});
  }
  const pitch=distance / Math.round(distance/13.2);
  let next=0;
  for(let i=0;i<n;i++) {
    const a=pts[i], b=pts[i+1];
    if(b.distance>next) {
      sleeper(ctx,mix(a.p,b.p,(next-a.distance)/(b.distance-a.distance)),a.normal+Math.PI/2);
      next+=pitch;
    }
  }
  const shine=gradient(ctx,{x:-t.rx,y:0},{x:t.rx,y:0},
    ['#85899d','#d0d5e0','#8c94ad','#545767','#939cb7','#d8dfeb','#737b8b','#505664','#949bb2']);
  for(const side of [-1,1]) {
    const line=pts.map(({p,normal})=>add(p,unit(normal),side*9.5));
    path(ctx,line,null,'#04050be0',5.5);
    path(ctx,line,null,'#353848',4.1);
    path(ctx,line,null,shine,2.1);
    path(ctx,line.map(p=>({x:p.x,y:p.y-0.65})),null,'#eff2ff70',0.6);
  }
}

export function thumbnail(canvas, kind) {
  const ctx=canvas.getContext('2d');
  canvas.width=136;canvas.height=112;
  ctx.translate(68,56);
  if (kind==='track') {
    ctx.scale(1.65,1.65);
    ctx.rotate(-0.54);
    for(let i=-3;i<=3;i++) sleeper(ctx,{x:i*12,y:0},0);
    for(const y of [-10,10]) {
      path(ctx,[{x:-38,y},{x:38,y}],null,'#717a8e',4);
      path(ctx,[{x:-38,y:y-1},{x:38,y:y-1}],null,'#e2ecff',1.8);
    }
  } else if (kind==='light') {
    ctx.scale(1.34,1.34);
    ctx.rotate(-0.51);
    lamp(ctx,{x:-5,y:0,bearing:0,color:'#ffffff',power:1});
    glow(ctx,{x:22,y:0},28,'#ffecbb',1);
  } else {
    ctx.lineJoin='round';
    const scale=({triangle:55,cube:53,crystal:46,mirror:63})[kind]/radii[kind];
    const bearing=({triangle:0,cube:-0.24,crystal:0,mirror:-0.57})[kind];
    glass(ctx,{kind,x:0,y:kind==='triangle'?9:-3,bearing,scale});
  }
}
