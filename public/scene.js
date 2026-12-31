import { DEG, TAU, pose, trackPoint, phaseAt, angle, sub, wrap, length, lightWhite } from './optics.js';

export const names = { triangle:'Triangle', cube:'Cube', crystal:'Crystal', mirror:'Mirror', light:'Light', track:'Track' };
export const presets = ['Spectrum Loop', 'Crystal Garden', 'Crossed Beams', 'Empty Track'];
export const limits = { lights:6, pieces:24, tracks:2 };

export function makeTrack(id, scale=1) {
  return { kind:'track', id, rx:445*scale, ry:235*scale, phase:0, speed:1 };
}

export function makeItem(id, kind, x=0, y=0, degrees=0, scale=1) {
  const item = { id, kind, x, y, rotation:degrees*DEG, scale, mount:null, phase:0 };
  if (kind === 'light') Object.assign(item, { color:lightWhite, power:1, spread:3 });
  return item;
}

export function attach(item, track, point) {
  item.mount = track.id;
  item.phase = wrap(phaseAt(track, point) - track.phase);
  item.rotation = 0;
}

export function detach(item, tracks) {
  const p = pose(item, tracks);
  Object.assign(item, { mount:null, x:p.x, y:p.y, rotation:wrap(p.bearing) });
}

export function nearTrack(p, tracks, tolerance) {
  let nearest;
  for (const t of tracks) {
    const d = length(sub(trackPoint(t, phaseAt(t,p)), p));
    if (d < tolerance) { nearest = t; tolerance = d; }
  }
  return nearest;
}

export function preset(index=0) {
  const tracks = [makeTrack(1)];
  const items = [];
  let nextId = 2;
  const add = (...args) => {
    const item = makeItem(nextId++, ...args);
    items.push(item);
    return item;
  };
  const lamp = (phase, track=1) => {
    const l = add('light');
    l.mount = track;
    l.phase = DEG*phase;
    return l;
  };
  if (index === 0) {
    lamp(148);
    add('triangle', 0, 0, 2, 1.06);
    add('cube', -128, -111, -12, 0.91);
    add('crystal', 184, 107, 12, 0.84);
  } else if (index === 1) {
    lamp(205).spread = 9;
    add('crystal', 0, 0, 15, 1.32);
    for (let i=0; i<6; i++) {
      const t = TAU*i/6+0.55;
      add(i % 2 ? 'triangle' : 'cube', 210*Math.cos(t), 136*Math.sin(t), i*14, 0.65);
    }
  } else if (index === 2) {
    tracks.push(makeTrack(nextId++, 0.73));
    tracks[1].speed = -0.5;
    lamp(164);
    lamp(63, 2);
    add('cube', 0, 0, 8, 1.35);
    add('mirror', -165, -70, -34);
    add('triangle', 174, 26, 20, 0.69);
  }
  return { index, tracks, items, nextId, speed:1 };
}

export function moveClock(scene, seconds) {
  for (const track of scene.tracks) {
    track.phase = wrap(track.phase + TAU * seconds * scene.speed * track.speed / 20);
  }
}

export function aimAt(item, point, tracks) {
  const p = pose(item, tracks);
  item.rotation = wrap(angle(sub(point,p)) - p.bearing + item.rotation);
}
