// The table uses world units and clockwise angles in radians. All geometry is
// independent of the screen and of the renderer, including moving mounts.
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const unit = a => ({ x: Math.cos(a), y: Math.sin(a) });
export const add = (p, v, t = 1) => ({ x: p.x + t * v.x, y: p.y + t * v.y });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const angle = p => Math.atan2(p.y, p.x);
export const length = p => Math.hypot(p.x, p.y);
const cross = (a, b) => a.x * b.y - a.y * b.x;
const dot = (a, b) => a.x * b.x + a.y * b.y;

export const radii = { triangle: 100, cube: 66, crystal: 60, mirror: 74, light: 37 };
export const lightWhite = '#ffffff';

export function trackPoint(track, phase) {
  return { x: track.rx * Math.cos(phase), y: track.ry * Math.sin(phase) };
}
export function phaseAt(track, p) {
  return Math.atan2(p.y / track.ry, p.x / track.rx);
}
export function pose(item, tracks) {
  const track = tracks.find(t => t.id === item.mount);
  const phase = item.phase + (track?.phase ?? 0);
  const p = track ? trackPoint(track, phase) : item;
  const tangent = track ? Math.atan2(track.ry * Math.cos(phase), -track.rx * Math.sin(phase)) : 0;
  // A mounted light always aims toward the middle, plus its adjustable offset.
  const base = !track ? 0 : item.kind === 'light' ? angle({ x: -p.x, y: -p.y }) : tangent;
  return { ...item, x: p.x, y: p.y, bearing: base + item.rotation, tangent, track };
}

export function polygon(o) {
  const r = radii[o.kind] * o.scale;
  if (o.kind === 'mirror') {
    const x = unit(o.bearing), y = unit(o.bearing + Math.PI / 2);
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => add(add(o, x, r*u), y, r*v*0.095));
  }
  const n = { triangle: 3, cube: 4, crystal: 8 }[o.kind];
  const start = o.bearing - Math.PI / 2 + (n === 3 ? 0 : Math.PI / n);
  return Array.from({ length:n }, (_, i) => add(o, unit(start + TAU * i / n), r));
}

// Find the first positive intersection with a convex piece of glass. The
// normal always faces the incoming ray, whether it is inside or outside.
export function intersect(start, dir, vertices) {
  let nearest = null;
  let a = vertices.at(-1);
  for (const b of vertices) {
    const edge = sub(b, a), denom = cross(dir, edge);
    if (Math.abs(denom) > 1e-8) {
      const diff = sub(a, start), t = cross(diff, edge) / denom, u = cross(diff, dir) / denom;
      if (t > 0.001 && u >= -1e-8 && u <= 1.00000001 && (!nearest || t < nearest.t)) {
        const f = -Math.sign(denom) / length(edge);
        nearest = { t, p: add(start, dir, t), normal: { x: edge.y * f, y: -edge.x * f } };
      }
    }
    a = b;
  }
  return nearest;
}

export function reflect(dir, normal) {
  return add(dir, normal, -2 * dot(dir, normal));
}
export function refract(dir, normal, ratio) {
  const cos = -dot(dir, normal);
  const disc = 1 - ratio * ratio * (1 - cos * cos);
  if (disc < 0) return null;
  return add({ x: ratio * dir.x, y: ratio * dir.y }, normal, ratio * cos - Math.sqrt(disc));
}

// Wavelength samples from red to violet. The table exaggerates dispersion
// so a rainbow stays legible across a phone-sized viewing area.
export const spectrum = [
  '#ff122b', '#ff3110', '#ff6806', '#ffaf00', '#f7ef00', '#99ff04',
  '#21ff36', '#00ff88', '#00ffe1', '#00cfff', '#0085ff', '#1846ff',
  '#4b27ff', '#8834ff', '#c339ff'
];
const middle = (spectrum.length - 1) / 2;
const relativeBand = i => (i - middle) / middle;
const maxDepth = 5;

function glassPath(hit, dir, vertices, index) {
  let inside = refract(dir, hit.normal, 1/index);
  let p = hit.p;
  const points = [p];
  for (let i = 0; i < 6; i++) {
    const edge = intersect(p, inside, vertices);
    if (!edge) return null;
    p = edge.p;
    points.push(p);
    const out = refract(inside, edge.normal, index);
    if (out) return { points, out };
    inside = reflect(inside, edge.normal);
  }
  return null;
}

// A dichroic cube uses two crossed reflective planes. It routes the outer
// thirds of the spectrum sideways and passes the middle wavelengths through.
function cubePath(hit, dir, piece, band) {
  const { object, vertices } = piece;
  const local = wrap(angle(dir) - object.bearing);
  const face = object.bearing + Math.round(local / (Math.PI/2)) * Math.PI/2;
  const g = Math.floor(band / 5) - 1;
  const path = [hit.p];
  let out = dir;
  if (g) {
    const n = unit(face - g * Math.PI/4);
    const t = dot(sub(object, hit.p), n) / dot(dir, n);
    const far = intersect(hit.p, dir, vertices);
    if (far && t > 0 && t < far.t) {
      path.push(add(hit.p, dir, t));
      out = reflect(dir, n);
    }
  }
  const exit = intersect(path.at(-1), out, vertices);
  if (!exit) return null;
  path.push(exit.p);
  return { points:path, out:unit(angle(out) + (band % 5 - 2) * 0.035) };
}

export function trace(objects) {
  const pieces = objects.filter(o => o.kind !== 'light')
    .map(object => ({ object, vertices:polygon(object) }));
  const rays = [], glints = [];
  const hits = new Map();
  function cast(start, dir, color, band, power, width, spread, depth, previous) {
    if (power < 0.008 || depth > maxDepth || rays.length >= 3200) return;
    let hit = null, piece = null;
    for (const candidate of pieces) {
      if (candidate === previous) continue;
      const test = intersect(start, dir, candidate.vertices);
      if (test && (!hit || test.t < hit.t)) { hit = test; piece = candidate; }
    }
    const distance = hit?.t ?? 1800;
    const end = hit?.p ?? add(start, dir, distance);
    const endWidth = width + distance * spread;
    rays.push({ start, end, width, endWidth, power, color, depth });
    if (!hit) return;
    const { object, vertices } = piece;
    const w = Math.min(endWidth, radii[object.kind] * object.scale * 0.35);
    const energy = power * (depth ? 0.78 : 1);
    hits.set(object.id, (hits.get(object.id) ?? 0) + energy);
    if (energy > 0.15) glints.push({ p:end, color, power:energy });
    if (object.kind === 'mirror') {
      cast(end, reflect(dir, hit.normal), color, band, energy * 0.93, w, spread, depth+1, piece);
      return;
    }

    const splitting = band === null && color === lightWhite;
    const cube = object.kind === 'cube', crystal = object.kind === 'crystal';
    if (splitting && depth === 0 && !cube) {
      // A faint surface reflection can reach a second piece of glass.
      cast(end, reflect(dir, hit.normal), color, band, power*0.36, w*0.42, spread*0.64, depth+1, piece);
    }
    const central = cube ? null : glassPath(hit, dir, vertices, crystal ? 1.55 : 1.48);
    if (!cube && !central) return;
    const bend = central ? Math.sign(cross(dir, central.out)) || 1 : 1;
    const count = splitting ? spectrum.length : 1;
    for (let i = 0; i < count; i++) {
      const sample = splitting ? i : band;
      const c = splitting ? spectrum[sample] : color;
      const offset = sample === null ? 0 : relativeBand(sample);
      const path = cube ? cubePath(hit, dir, piece, sample ?? middle) : central;
      if (!path) continue;
      const { points, out } = path;
      const amp = energy * (splitting ? 0.52 : 0.9);
      if (cube || i === 0) {
        for (let j = 1; j < points.length; j++) {
          rays.push({ start:points[j-1], end:points[j], width:w, endWidth:w,
            color:cube ? c : color, power:cube ? amp * 0.22 : power * 0.58, depth, glass:true });
        }
        if (!cube && energy > 0.15) glints.push({ p:points.at(-1), color, power:energy });
      }
      const fan = cube ? 0 : (crystal ? 0.49 : 0.32) * (splitting ? 1 : 0.2);
      const a = angle(out) + bend * fan * offset;
      const diverge = splitting ? Math.max(spread, cube ? 0.023 : fan / 12) : spread;
      cast(points.at(-1), unit(a), c, sample, amp, w*0.42, diverge, depth+1, piece);
      if (crystal && depth < 2) {
        // Secondary reflections from the cut faces.
        for (const side of [-1, 1]) {
          cast(points.at(-1), unit(a + side * 1.18), c, sample,
            amp*0.43, w*0.42, diverge*0.85, depth+1, piece);
        }
      }
    }
  }

  for (const lamp of objects) {
    if (lamp.kind !== 'light' || !lamp.power) continue;
    const dir = unit(lamp.bearing);
    const origin = add(lamp, dir, 27);
    const n = Math.ceil(lamp.spread / 7) * 2 + 1;
    const width = lamp.spread === 0 ? 1.5 : 4;
    const cone = Math.tan(lamp.spread * DEG / 2);
    for (let i=0; i<n; i++) {
      const f = n > 1 ? i*2 / (n-1) - 1 : 0;
      const power = lamp.power * (1-0.8*Math.abs(f)) * Math.min(1, 5/n);
      cast(origin, unit(lamp.bearing + Math.atan(cone*f)), lamp.color,
        lamp.color === lightWhite ? null : nearestBand(lamp.color),
        power, width, cone * 1.55/n, 0, null);
    }
    glints.push({ p:origin, color:lamp.color, power:lamp.power });
  }
  return { rays, glints, hits };
}

function nearestBand(color) {
  const rgb = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
  const values = rgb(color);
  const diffs = spectrum.map(c => rgb(c).reduce((s,v,i) => s+(v-values[i])**2, 0));
  return diffs.indexOf(Math.min(...diffs));
}
