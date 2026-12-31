import { add, sub, length, unit, TAU, pose, radii, trace, clamp } from './optics.js';
import { rails, glass, mount, lamp, path, glow, sparkle } from './art.js';

export function viewFor(w, h, zoom, pan, vertical = h > w * 1.12) {
  const fit = vertical ? Math.min(h/1030, w/597) : Math.min(w/1090, h/622);
  const scale = fit * zoom;
  const cx=w/2+pan.x, cy=h/2+pan.y;
  return { w, h, cx, cy, scale, vertical,
    toWorld: (x,y) => vertical ? {x:(cy-y)/scale,y:(x-cx)/scale} : {x:(x-cx)/scale, y:(y-cy)/scale},
    toScreen: o => vertical ? {x:cx+o.y*scale,y:cy-o.x*scale} : {x:cx+o.x*scale, y:cy+o.y*scale}
  };
}

function drawUnderlay(ctx, view, tracks) {
  const { w,h,scale,cx,cy }=view;
  ctx.fillStyle='#070910';
  ctx.fillRect(0,0,w,h);
  glow(ctx,{x:cx,y:cy},610*scale,'#2d3658',0.45);
  const pitch=clamp(23*scale,17,44);
  for (let x=cx%pitch; x<w; x+=pitch) {
    for(let y=cy%pitch; y<h; y+=pitch) {
      ctx.fillStyle='#a1b5ed38';
      ctx.fillRect(x-0.7,y-0.7,1.4,1.4);
    }
  }
  ctx.save();
  ctx.translate(cx,cy);
  if (view.vertical) ctx.rotate(-Math.PI/2);
  ctx.scale(scale,scale);
  for (const t of tracks) {
    ctx.beginPath();ctx.ellipse(0,2,t.rx,t.ry,0,0,TAU);
    ctx.strokeStyle='#0101068c';ctx.lineWidth=28;ctx.stroke();
    rails(ctx,t);
  }
  ctx.restore();
}

function beam(ctx,r,detail) {
  const { start, end, width, endWidth, power, color, depth }=r;
  const d=sub(end,start), len=length(d);
  if (len < 0.001) return;
  const normal={x:-d.y/len,y:d.x/len};
  const white=color==='#ffffff';
  const base=power * (white?0.86:0.83) * (r.glass && depth ? 0.5 : 1);
  const fade = ctx.createLinearGradient(start.x,start.y,end.x,end.y);
  fade.addColorStop(0,color);
  if(len>150) {
    fade.addColorStop(130/len,color+(depth?'f0':'ff'));
    if(len>440) fade.addColorStop(430/len,color+(depth?'ba':'ee'));
  }
  const opacity = len<=150 ? 1 : Math.max(0, 1-(len-150)/(depth ? 920:1230));
  fade.addColorStop(1,color+Math.round(opacity*255).toString(16).padStart(2,'0'));
  ctx.fillStyle=fade;
  function layer(f, intensity, extra=0) {
    const near=width*f+extra, far=endWidth*f+extra;
    ctx.globalAlpha=Math.min(1,base*intensity);
    ctx.beginPath();
    ctx.moveTo(start.x-normal.x*near,start.y-normal.y*near);
    ctx.lineTo(end.x-normal.x*far,end.y-normal.y*far);
    ctx.lineTo(end.x+normal.x*far,end.y+normal.y*far);
    ctx.lineTo(start.x+normal.x*near,start.y+normal.y*near);
    ctx.fill();
  }
  if (detail || !depth) {
    layer(3.2,0.038,10);
    layer(2,0.088,4);
    layer(1.34,0.16,1.5);
    layer(0.90,0.34);
    layer(0.60,0.35);
    layer(0.34,0.28);
    layer(0.10,0.24);
  } else {
    layer(1.75,0.16,2);
    layer(0.86,0.64);
    layer(0.37,0.38);
  }
}

export function handlePosition(item, view) {
  const r=radii[item.kind]*item.scale;
  const distance = item.kind==='light' ? Math.max(101,65/view.scale) : r+29/view.scale;
  const a = item.kind==='light' ? item.bearing : item.bearing - Math.PI/2;
  return add(item,unit(a),distance);
}

function selection(ctx,o,view) {
  const s = 1/view.scale;
  ctx.save();ctx.translate(o.x||0,o.y||0);
  ctx.lineWidth=s*1.5;
  ctx.strokeStyle='#c2b9ff';
  ctx.setLineDash([5*s,5*s]);
  ctx.beginPath();
  if (o.kind==='track') {
    ctx.ellipse(0,0,o.rx+23,o.ry+23,0,0,TAU);
    ctx.stroke();
  } else {
    const r=radii[o.kind]*o.scale + 8*s;
    const h=sub(handlePosition(o,view),o);
    ctx.arc(0,0,r,0,TAU);ctx.stroke();
    const p=add({x:0,y:0},h,r/length(h));
    path(ctx,[p,h],null,'#ddd6ff',1.8*s);
    ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(h.x,h.y,9*s,0,TAU);
    ctx.fillStyle='#c2b9ff';ctx.fill();
    ctx.lineWidth=2*s;ctx.strokeStyle='#15182b';ctx.stroke();
    ctx.beginPath();ctx.arc(h.x,h.y,3*s,0,TAU);
    ctx.fillStyle='#191831';ctx.fill();
  }
  ctx.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.background=document.createElement('canvas');
    this.under=this.background.getContext('2d',{alpha:false});
  }
  draw(scene,view,selected) {
    const {ctx,canvas,background,under}=this;
    const {w,h,cx,cy,scale,vertical}=view;
    const dpr=Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(3200000/(w*h)));
    const width=Math.round(w*dpr), height=Math.round(h*dpr);
    const key=[width,height,cx,cy,scale,vertical,...scene.tracks.flatMap(t=>[t.rx,t.ry])].join();
    if(key!==this.key) {
      if(width!==canvas.width || height!==canvas.height) {
        canvas.width=background.width=width;
        canvas.height=background.height=height;
      }
      under.setTransform(dpr,0,0,dpr,0,0);
      drawUnderlay(under,view,scene.tracks);
      this.key=key;
    }
    ctx.drawImage(background,0,0);
    ctx.save();
    ctx.scale(dpr,dpr);ctx.translate(cx,cy);
    if(vertical) ctx.rotate(-Math.PI/2);
    ctx.scale(scale,scale);
    const objects=scene.items.map(o=>pose(o,scene.tracks));
    const {rays, glints, hits}=trace(objects);
    for(const o of objects) {
      const r=radii[o.kind]*o.scale;
      glow(ctx,{x:o.x+1,y:o.y+7},r*1.45,'#000000',0.8);
      if (o.track) mount(ctx,o);
      if (o.kind!=='light') glass(ctx,o,Math.min(1,hits.get(o.id)||0));
    }
    ctx.globalCompositeOperation='lighter';
    for (const r of rays) beam(ctx,r,rays.length<300);
    ctx.globalAlpha=1;
    for (const {p,color,power} of glints) {
      glow(ctx,p,74,color,power*0.28);
      glow(ctx,p,30,color,power*0.32);
      if (power>0.62) sparkle(ctx,p,48,color);
    }
    ctx.globalCompositeOperation='source-over';
    for(const o of objects) {
      if(o.kind!=='light') continue;
      lamp(ctx,o);
      if(o.power) {
        const p=add(o,unit(o.bearing),29);
        ctx.globalCompositeOperation='lighter';
        glow(ctx,p,38,o.color,o.power*0.8);
        sparkle(ctx,p,25,o.color);
        ctx.globalCompositeOperation='source-over';
      }
    }
    const current=objects.find(o=>o.id===selected)||scene.tracks.find(t=>t.id===selected);
    if(current) selection(ctx,current,view);
    ctx.restore();
  }
}
