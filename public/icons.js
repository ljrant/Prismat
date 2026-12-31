// The same stroke size and view box are shared by every interface icon.
const icons = {
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12.2l10 5 10-5M2 16.4l10 5 10-5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  undo: '<path d="m8 4-5 5 5 5M3 9h12a6 6 0 0 1 0 12h-2"/>',
  redo: '<path d="m16 4 5 5-5 5m5-5H9a6 6 0 0 0 0 12h2"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2.3 8M3 4v6h6"/>',
  camera: '<path d="M3 7h3l2.5-3h7L18 7h3a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.5 2.6C12.2 12.4 12 13 12 14m0 3v.1"/>',
  more:'<path stroke-width="3.4" d="M12 5h0m0 7h0m0 7h0"/>',
  pointer:'<path d="M4 3.5 20.5 11l-7 2.3-2.8 7.3z" fill="currentColor"/>',
  play:'<path d="M7 4.6a1 1 0 0 1 1.6-.9l12 7.5a1 1 0 0 1 0 1.6l-12 7.5a1 1 0 0 1-1.6-.9Z" stroke="none" fill="currentColor"/>',
  pause:'<path d="M8.5 5.5v13m7-13v13" stroke-width="4" stroke-linecap="round"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
  expand:'<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5"/>',
  collapse:'<path d="M8 4v5H3m18 0h-5V4M8 20v-5H3m18 0h-5v5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m5 12 5 5 10-11"/>',
  duplicate:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3m-10 0 1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
  track:'<ellipse cx="12" cy="12" rx="10" ry="7"/><ellipse cx="12" cy="12" rx="6" ry="3"/>'
};
export function icon(name) {
  return '<svg class="icon '+name+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
}
