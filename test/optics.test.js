import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TAU, reflect, refract, intersect, unit, length, sub, polygon, pose, spectrum,
  trace, trackPoint, wrap
} from '../public/optics.js';
import { aimAt, attach, detach, makeTrack, makeItem, moveClock, nearTrack, preset } from '../public/scene.js';
import { viewFor } from '../public/renderer.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b);
const near=(a,b)=>close(length(sub(a,b)),0);
const run=s=>trace(s.items.map(o=>pose(o,s.tracks)));

test('a square returns the nearest edge and an inward ray exits on the far side',()=>{
  const v=polygon(pose(makeItem(1,'cube'),[]));
  const first=intersect({x:-200,y:0},unit(0),v);
  assert.ok(first.p.x<0);
  near(first.normal,{x:-1,y:0});
  const exit=intersect(first.p,unit(0),v);
  close(exit.p.x,-first.p.x);
  assert.equal(intersect(exit.p,unit(0),v),null);
  assert.equal(intersect({x:-200,y:100},unit(0),v),null);
});

test('refraction follows Snell’s law, including total internal reflection',()=>{
  const normal={x:-1,y:0}, dir=unit(Math.PI/6);
  const transmitted=refract(dir,normal,1/1.5);
  close(transmitted.y,1/3);
  near(refract(transmitted,normal,1.5),dir);
  const grazing=unit(Math.PI/3);
  assert.equal(refract(grazing,normal,1.5),null);
  near(reflect(grazing,normal),unit(2*Math.PI/3));
});

test('a white source produces a spectrum, a colored source stays colored, and zero power is dark',()=>{
  const s=preset();
  const colors=new Set(run(s).rays.map(r=>r.color));
  for (const c of spectrum) assert.ok(colors.has(c));
  s.items[0].color='#ff253d';
  assert.ok(run(s).rays.every(r=>r.color==='#ff253d'));
  s.items[0].power=0;
  assert.equal(run(s).rays.length,0);
});

test('a cube sends red and blue in opposite directions and passes green',()=>{
  const lamp=makeItem(1,'light',-200,0);
  lamp.spread=0;
  const {rays}=trace([lamp,makeItem(2,'cube')].map(o=>pose(o,[])));
  const out=i=>rays.find(r=>!r.glass && r.color===spectrum[i]);
  assert.ok(out(2).end.y*out(12).end.y<0);
  assert.ok(out(7).end.x>1000);
  close(out(7).end.y,0);
});

test('mirror reflects the light back without splitting',()=>{
  const lamp=makeItem(1,'light',-200,0);
  lamp.spread=0;
  const {rays}=trace([lamp,makeItem(2,'mirror',0,0,90)].map(o=>pose(o,[])));
  assert.equal(rays.length,2);
  assert.ok(rays[1].end.x<-1000);
  assert.equal(rays[1].color,lamp.color);
});

test('a moving mount keeps its aim offset, and releasing it preserves pose',()=>{
  const t=makeTrack(3), s={tracks:[t],speed:1};
  const item=makeItem(1,'light');
  t.phase=0.6;
  const p=trackPoint(t,2);
  attach(item,t,p);
  near(pose(item,[t]),p);
  assert.equal(nearTrack(p,[t],1),t);
  assert.equal(nearTrack({x:0,y:0},[t],20),undefined);
  aimAt(item,{x:p.x,y:p.y+10},[t]);
  close(wrap(pose(item,[t]).bearing),Math.PI/2);
  const offset=item.rotation;
  moveClock(s,3);
  const after=pose(item,[t]);
  close(wrap(after.bearing-Math.atan2(-after.y,-after.x)),offset);
  t.speed=-1;
  moveClock(s,3);
  near(pose(item,[t]),p);
  detach(item,[t]);
  moveClock(s,5);
  near(pose(item,[t]),p);
  close(pose(item,[t]).bearing,Math.PI/2);
});

test('two carriages can run in opposite directions at independent speeds',()=>{
  const s=preset(2);
  moveClock(s,1);
  close(s.tracks[0].phase,TAU/20);
  close(s.tracks[1].phase,-TAU/40);
  s.speed=2;
  moveClock(s,0.5);
  close(s.tracks[0].phase,TAU/10);
});

test('phone and desktop screen coordinates round-trip with zoom and pan',()=>{
  for(const [w,h] of [[390,655],[998,510],[320,380],[1800,1020]]) {
    const view=viewFor(w,h,1.2,{x:-50,y:13});
    for(const o of preset().items) {
      const p=view.toScreen(o);
      near(view.toWorld(p.x,p.y),o);
    }
  }
});

test('every starter show produces finite rays and colored light throughout a lap',()=>{
  for(let i=0;i<3;i++) {
    const s=preset(i);
    for(let d=0;d<360;d++) {
      const {rays}=run(s);
      assert.ok(rays.some(r=>!r.glass && spectrum.includes(r.color)), 'scene '+i+' at '+d+' degrees');
      for(const r of rays) {
        assert.ok(Number.isFinite(r.start.x+r.start.y+r.end.x+r.end.y));
        assert.ok(r.width>0 && r.endWidth>0 && Number.isFinite(r.power));
      }
      moveClock(s,20/360);
    }
    close(s.tracks[0].phase,0);
  }
});

test('empty setup has no lights and no beams',()=>{
  const s=preset(3);
  assert.equal(s.items.length,0);
  assert.equal(run(s).rays.length,0);
});
