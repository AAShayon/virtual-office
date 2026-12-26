import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const COLORS = { md: '#d9dde0', ceo: '#f2b544', pm: '#8fb8ea', ba: '#c7a6e8', designer: '#f29ab2', swe: '#b9d65c', dev: '#6fcf97', qa: '#f0a36b', reviewer: '#7fd1cf' };
const SKIN = ['#c68e63', '#a8714a', '#d8a57c', '#8f5d3c'];
const HAIR = ['#1c1613', '#2b1d15', '#120f0e'];
const CORRIDOR = -1.1;
const DOORS = { md: -10.4, ceo: -4.2, meeting: 0, coffee: 11.4 };
const DESKS = [-11, -6, -1, 4].flatMap((x) => [[x, 2.2], [x, 6.6]]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const SEATS = [[4.6, -8.1, 0], [2.6, -8.1, 0], [6.6, -8.1, 0], [3.6, -4.5, Math.PI], [5.6, -4.5, Math.PI], [1.6, -4.5, Math.PI], [7.6, -4.5, Math.PI], [8.3, -6.3, -Math.PI / 2], [1.1, -6.3, Math.PI / 2]];
const COFFEE = [[11.2, -4.6], [13, -4.4], [14.6, -4.8], [12, -5.6], [13.9, -5.7], [15, -3.9], [10.9, -3.6], [12.6, -3.6]];

// Security cameras: where each one hangs and what it looks at.
export const CAMERAS = [
  { key: 'md', name: 'MD room', from: [-8, 5.2, 1.2], at: [-12.6, 0.9, -7.2] },
  { key: 'ceo', name: 'CEO room', from: [-1.6, 5.2, 1.2], at: [-6.2, 0.9, -7.2] },
  { key: 'meeting', name: 'Meeting room', from: [-1.4, 6.8, 2.4], at: [4.4, 0.7, -6.4] },
  { key: 'floor', name: 'Work floor', from: [8.6, 9.5, 14.5], at: [-3.6, 0.3, 3.4] },
  { key: 'reception', name: 'Reception', from: [7.6, 4.6, 10.6], at: [12.9, 1.2, 2.6] },
  { key: 'coffee', name: 'Coffee shop', from: [9.4, 5, 1], at: [13.4, 0.9, -6] },
];

/** Named places: position, facing, whether you sit there, and the way in from the corridor. */
export function spot(kind, n = 0) {
  if (kind === 'md') return { p: [-12.6, -8], face: 0, sit: true, via: [[DOORS.md, -3.9], [-10.2, -8]] };
  if (kind === 'visitor') return { p: [-12.2, -4.9], face: Math.PI, via: [[DOORS.md, -3.9]] };
  if (kind === 'ceo') return { p: [-6.2, -8], face: 0, sit: true, via: [[DOORS.ceo, -3.9], [-4, -8]] };
  if (kind === 'meeting') {
    const [x, z, face] = SEATS[n % SEATS.length];
    const via = [[DOORS.meeting, -3.6]];
    if (z < -7) via.push([0.1, -8.9], [x, -8.9]); else if (z > -5) via.push([x, -3.6]); else if (x > 5) via.push([9, -3.6], [9, z]);
    return { p: [x, z], face, sit: true, via };
  }
  if (kind === 'coffee') { const [x, z] = COFFEE[n % COFFEE.length]; return { p: [x, z], face: n * 2.1, via: [[DOORS.coffee, -3]] }; }
  if (kind === 'entrance') return { p: [12.5, 8.8], face: Math.PI, via: [[9.2, CORRIDOR], [9.2, 8.8]] };
  const [x, z] = DESKS[n % DESKS.length];
  return { p: [x, z - 1.05], face: 0, sit: true, via: [[x + 2.4, z - 1.6], [x, z - 1.6]] };
}

export function createScene(stage, labels, company) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b9d3da');
  scene.fog = new THREE.Fog('#b9d3da', 75, 190);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  stage.prepend(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 320);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, maxPolarAngle: 1.42, minPolarAngle: 0.15, minDistance: 3.5, maxDistance: 105, zoomToCursor: true, maxTargetRadius: 26 });
  const HOME = { at: new THREE.Vector3(0, 0, 0.6), dir: new THREE.Vector3(0.1, 1, 1.08).normalize() };
  controls.target.copy(HOME.at);
  let goal = null;
  controls.addEventListener('start', () => { goal = null; });

  scene.add(new THREE.HemisphereLight('#fff4e0', '#4c5a50', 1.5));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.6);
  sun.position.set(-18, 36, 21);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -26, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  for (const [x, z] of [[-12.6, -6.5], [-6.2, -6.5], [4.6, -6.3], [13, -6.5]]) {
    const l = new THREE.PointLight('#ffc27a', 22, 10, 1.8); l.position.set(x, 3.6, z); scene.add(l);
  }

  const mats = new Map();
  const mat = (color, opts = {}) => {
    const key = color + JSON.stringify(opts);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts }));
    return mats.get(key);
  };
  const add = (parent, geo, material, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const box = (w, h, d, color, x, y, z, parent = scene, opts) => add(parent, new THREE.BoxGeometry(w, h, d), mat(color, opts), x, y, z);
  const soft = (w, h, d, color, x, y, z, parent = scene) => add(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.3), mat(color), x, y, z);
  const tube = (r1, r2, h, color, x, y, z, parent = scene, opts) => add(parent, new THREE.CylinderGeometry(r1, r2, h, 24), mat(color, opts), x, y, z);
  const WOOD = '#8a5a36', DARK = '#2a2724', WALL = '#e6dfd2';

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const redraw = (...a) => { draw(c.getContext('2d'), w, h, ...a); tex.needsUpdate = true; };
    return { tex, redraw };
  }
  const screen = (w, h, tex, x, y, z) => add(scene, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), x, y, z, false);

  // Floors
  const tiles = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#b9b0a1'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `hsl(37 14% ${66 + ((i * 7 + j * 5) % 5)}%)`; g.fillRect(i * 128 + 1, j * 128 + 1, 126, 126); }
  });
  tiles.redraw(); tiles.tex.wrapS = tiles.tex.wrapT = THREE.RepeatWrapping; tiles.tex.repeat.set(6, 4);
  const floor = add(scene, new THREE.BoxGeometry(33, 0.4, 21), new THREE.MeshStandardMaterial({ map: tiles.tex, roughness: 0.55 }), 0, -0.2, 0, false);
  floor.receiveShadow = true;
  const rug = (w, d, color, x, z) => box(w, 0.03, d, color, x, 0.015, z);
  rug(6.6, 6.8, '#7a5236', -12.7, -6.5); rug(5.9, 6.8, '#4e5f57', -6.25, -6.5); rug(10, 6.8, '#51606b', 4.6, -6.5); rug(6, 6.8, '#8d6444', 13.1, -6.5);
  rug(19.5, 9.4, '#6d776f', -3.2, 4.6);

  // Walls: solid at the back, glass towards the open floor
  box(33, 3.4, 0.25, WALL, 0, 1.7, -10.3);
  box(0.25, 3.4, 7.4, WALL, -16.4, 1.7, -6.6); box(0.25, 3.4, 7.4, WALL, 16.4, 1.7, -6.6);
  const glass = new THREE.MeshStandardMaterial({ color: '#bfe0da', transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false });
  const pane = (w, d, x, z) => {
    const m = add(scene, new THREE.BoxGeometry(w, 2.5, d), glass, x, 1.25, z, false); m.receiveShadow = false;
    box(w + 0.04, 0.09, d + 0.04, DARK, x, 2.52, z); box(w + 0.04, 0.09, d + 0.04, DARK, x, 0.05, z);
  };
  const post = (x, z) => box(0.12, 2.6, 0.12, DARK, x, 1.3, z);
  for (const x of [-9.4, -3.1, 9.8]) { pane(0.08, 7.2, x, -6.6); post(x, -3); }
  // Glass fronts leave a gap at each door
  for (const [from, to, door] of [[-16.3, -9.4, DOORS.md], [-9.4, -3.1, DOORS.ceo], [-1, 9.8, DOORS.meeting]]) {
    const l = door - 0.75, r = door + 0.75;
    if (l - from > 0.3) pane(l - from, 0.08, (from + l) / 2, -3);
    if (to - r > 0.3) pane(to - r, 0.08, (r + to) / 2, -3);
    post(l, -3); post(r, -3);
  }
  pane(0.08, 7.2, -1, -6.6); post(-1, -3);

  const ON = new THREE.Color('#9fe3c0'), OFF = new THREE.Color('#20302a');
  // Furniture
  const glow = [];
  function chair(x, z, face, parent = scene, color = '#33403a') {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; parent.add(g);
    soft(0.72, 0.14, 0.7, color, 0, 0.52, 0, g); soft(0.7, 0.85, 0.12, color, 0, 1, -0.36, g);
    tube(0.05, 0.05, 0.45, DARK, 0, 0.28, 0, g); tube(0.32, 0.36, 0.06, DARK, 0, 0.05, 0, g);
  }
  function desk(x, z, w = 2.6, color = WOOD, big = false) {
    box(w, 0.1, 1.15, color, x, 0.92, z);
    if (big) box(w - 0.2, 0.85, 0.08, color, x, 0.46, z + 0.5);
    for (const s of [-1, 1]) box(0.09, 0.9, 1, DARK, x + s * (w / 2 - 0.1), 0.45, z);
    box(0.95, 0.56, 0.05, DARK, x, 1.42, z + 0.12); box(0.07, 0.25, 0.07, DARK, x, 1.08, z + 0.14); box(0.35, 0.03, 0.22, DARK, x, 0.98, z + 0.14);
    const face = add(scene, new THREE.PlaneGeometry(0.88, 0.5), new THREE.MeshBasicMaterial({ color: '#20302a' }), x, 1.42, z + 0.09, false);
    face.rotation.y = Math.PI;
    box(0.6, 0.03, 0.2, '#e8e4da', x, 0.985, z - 0.25);
    tube(0.06, 0.05, 0.14, '#f7f3ea', x + 0.75, 1.04, z - 0.15);
    glow.push(face); return face;
  }
  function plant(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    tube(0.32, 0.24, 0.55, '#d8cfc0', 0, 0.28, 0, g);
    for (let i = 0; i < 9; i++) {
      const leaf = add(g, new THREE.SphereGeometry(0.3, 10, 8), mat(i % 2 ? '#3f7a52' : '#55936a'), Math.cos(i * 2.4) * 0.28, 0.85 + i * 0.09, Math.sin(i * 2.4) * 0.28);
      leaf.scale.set(0.55, 1.25, 0.55); leaf.rotation.set(Math.sin(i) * 0.6, i, Math.cos(i * 2.4) * -0.6);
    }
  }
  function shelf(x) {
    box(2, 2.5, 0.4, '#5a3a24', x, 1.25, -9.95);
    const hues = ['#a8443a', '#3f6b8a', '#d9a441', '#4d7a58', '#e6dfd2', '#6b4a7a'];
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) box(0.13, 0.34 + ((i * 3 + r) % 3) * 0.05, 0.2, hues[(i * 5 + r * 2) % 6], x - 0.82 + i * 0.2, 0.42 + r * 0.58, -9.7);
  }
  const screens = { md: desk(-12.6, -6.9, 3.2, '#5f3a22', true), ceo: desk(-6.2, -6.9, 3, '#6d4a2f', true) };
  chair(-12.6, -8, 0, scene, '#5a3325'); chair(-6.2, -8, 0, scene, '#40382f');
  shelf(-14.7); shelf(-10.7); shelf(-7.9);
  const deskScreens = DESKS.map(([x, z]) => { chair(x, z - 1.05, 0); return desk(x, z, 2.5, '#b98a5c'); });
  soft(6.2, 0.14, 2.1, '#6d4a2f', 4.6, 0.95, -6.3); box(3.6, 0.85, 0.5, DARK, 4.6, 0.43, -6.3);
  for (const [x, z, f] of SEATS) chair(x, z, f, scene, '#4a5651');

  // Coffee shop
  soft(5, 1.15, 0.8, '#5f3a22', 13.2, 0.58, -7.6); box(5.2, 0.08, 1, '#efe7d8', 13.2, 1.2, -7.6);
  box(0.9, 0.7, 0.55, '#b9bfc0', 12, 1.6, -7.6, scene, { metalness: 0.7, roughness: 0.3 });
  for (let i = 0; i < 4; i++) tube(0.08, 0.06, 0.16, '#fbf8f0', 13.2 + i * 0.35, 1.33, -7.5);
  const menu = canvasTexture(512, 220, (g, w, h) => {
    g.fillStyle = '#20302a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2b544'; g.font = '700 58px Georgia, serif'; g.fillText('Cha & Coffee', 36, 84);
    g.fillStyle = '#edf1ea'; g.font = '34px Georgia, serif'; g.fillText('Dudh cha   Rong cha', 36, 142); g.fillText('Espresso   Latte', 36, 188);
  });
  menu.redraw(); screen(3.8, 1.6, menu.tex, 13.2, 2.4, -10.15);
  for (const [x, z] of [[12.4, -4.5], [14.4, -4.2]]) { tube(0.5, 0.5, 0.06, '#efe7d8', x, 1.02, z); tube(0.05, 0.05, 1, DARK, x, 0.5, z); tube(0.3, 0.34, 0.05, DARK, x, 0.03, z); }

  // Reception
  for (let i = 0; i < 16; i++) box(0.34, 3, 0.16, i % 2 ? '#7b4e2e' : '#6b4327', 10.2 + i * 0.36, 1.5, 1.2);
  const sign = canvasTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#fbf4e4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 150; do g.font = `700 ${size}px ui-sans-serif, system-ui, sans-serif`; while (g.measureText(company).width > w - 40 && --size > 40);
    g.fillText(company, w / 2, h / 2);
  });
  sign.redraw();
  const signMesh = screen(4.8, 1.2, sign.tex, 12.9, 2.1, 1.3); signMesh.material.transparent = true;
  const counter = add(scene, new THREE.CylinderGeometry(2, 2, 1.1, 40, 1, true, -1.1, 2.2), new THREE.MeshStandardMaterial({ color: '#efe7d8', side: THREE.DoubleSide, roughness: 0.6 }), 12.9, 0.55, 2);
  counter.scale.z = 0.8;
  soft(3.2, 0.5, 1, '#3d5a68', 13.4, 0.4, 7); soft(3.2, 0.75, 0.3, '#3d5a68', 13.4, 0.8, 7.5); tube(0.6, 0.6, 0.08, WOOD, 13.4, 0.42, 5.6);
  for (const [x, z, s] of [[-15.6, -3.8, 1.1], [-3.8, -9.5, 1], [9.1, -9.5, 1.1], [15.8, -3.6, 1], [-15.4, 1, 1.4], [-15.4, 8.6, 1.4], [7.6, 9, 1.4], [15.6, 3, 1.2], [10.2, 8.9, 1.1], [7.4, 0.6, 1.1]]) plant(x, z, s);

  // Things that make it feel lived in
  const lamp = (x, z, y = 2.7) => { tube(0.015, 0.015, 0.8, DARK, x, y + 0.5, z); add(scene, new THREE.ConeGeometry(0.34, 0.26, 24, 1, true), mat('#d99a3c', { side: THREE.DoubleSide }), x, y, z, false); };
  lamp(3.2, -6.3); lamp(4.6, -6.3); lamp(6, -6.3); lamp(12.4, -4.5); lamp(14.4, -4.2);
  const picture = (x, w, tint, tint2) => { box(w, 1, 0.06, DARK, x, 2.1, -10.14); box(w - 0.12, 0.88, 0.02, tint, x, 2.1, -10.1); box(w * 0.4, 0.4, 0.02, tint2, x - w * 0.12, 1.95, -10.08); };
  picture(-12.7, 1.5, '#d8c39a', '#a8443a'); picture(-5, 1.3, '#b7c9c4', '#3f6b8a');
  DESKS.forEach(([x, z], i) => {
    box(0.32, 0.02, 0.42, '#f4f0e6', x - 0.85, 0.98, z - 0.1); box(0.07, 0.03, 0.12, DARK, x + 0.42, 0.985, z - 0.25);
    if (i % 2) tube(0.07, 0.06, 0.14, '#d8cfc0', x - 0.95, 1.04, z + 0.35); else box(0.26, 0.12, 0.2, ['#a8443a', '#3f6b8a', '#d9a441', '#4d7a58'][i / 2], x - 0.9, 1.03, z + 0.3);
    box(0.42, 0.6, 0.6, '#d9d4c8', x + 0.85, 0.32, z);
  });
  box(0.9, 0.85, 0.7, '#dedad0', 8.8, 0.43, 5.2); box(0.86, 0.3, 0.66, '#59625e', 8.8, 1, 5.2); box(0.5, 0.03, 0.3, '#fbf8f0', 8.8, 1.17, 5.3);
  box(0.42, 1, 0.42, '#e8e6df', 8.9, 0.5, 2.6); tube(0.18, 0.18, 0.5, '#9fc9dc', 8.9, 1.26, 2.6);
  box(0.9, 0.5, 0.05, DARK, 12.3, 1.45, 3.15); box(0.5, 0.05, 0.3, '#f4f0e6', 13.7, 1.12, 3.4); tube(0.09, 0.07, 0.2, '#d8cfc0', 14.3, 1.2, 3.1);
  soft(0.95, 0.42, 0.95, '#c98b4d', 10.7, 0.3, 5.8);

  // The neighbourhood
  const ground = (w, d, color, x, z, y) => { const m = add(scene, new THREE.PlaneGeometry(w, d), mat(color, { roughness: 1 }), x, y, z, false); m.rotation.x = -Math.PI / 2; };
  ground(460, 460, '#8fae7c', 0, 0, -0.46);
  ground(46, 33, '#c9c4b8', 0, 1.5, -0.42);
  box(33.6, 0.42, 21.6, '#9a9284', 0, -0.23, 0);
  ground(460, 11, '#565c60', 0, 25.5, -0.41); ground(460, 2.4, '#c9c4b8', 0, 18.8, -0.4); ground(460, 2.4, '#c9c4b8', 0, 32.2, -0.4);
  for (let x = -90; x <= 90; x += 6) ground(2.8, 0.22, '#eeeadd', x, 25.5, -0.39);
  for (let i = 0; i < 7; i++) ground(0.8, 9.6, '#eeeadd', 9.2 + i * 1.3, 25.5, -0.385);
  ground(5, 8, '#d8d2c4', 12.6, 14.5, -0.4);
  const tree = (x, z, s = 1) => {
    tube(0.16 * s, 0.24 * s, 2.2 * s, '#6e5038', x, 0.7 * s, z);
    [[0, 2.7, 0, 1.25], [0.6, 2.2, 0.3, 0.9], [-0.6, 2.35, -0.2, 0.95], [0.1, 3.5, -0.1, 0.85]].forEach(([a, b, c, r], i) =>
      add(scene, new THREE.IcosahedronGeometry(r * s, 2), mat(i % 2 ? '#5c8f58' : '#4c7f50'), x + a * s, b * s, z + c * s));
  };
  for (let x = -66; x <= 66; x += 11) { if (Math.abs(x - 12) > 4) tree(x, 16.6, 1); tree(x + 5, 35, 1.15); }
  for (const [x, z, s] of [[-21, -8, 1.3], [-21.5, 2, 1.1], [-21, 10, 1.2], [21, -9, 1.2], [21.5, 1, 1.35], [21, 9, 1.05], [-10, -14.5, 1.2], [3, -14.8, 1.35], [13, -14.4, 1.1]]) tree(x, z, s);
  for (let x = -16; x <= 16; x += 2) if (x < 8 || x > 15) soft(1.9, 0.75, 0.7, '#4f8052', x, -0.05, 11.8);
  for (let x = -60; x <= 60; x += 20) { tube(0.07, 0.1, 5, '#3a4044', x + 3, 2.1, 19.6); box(0.12, 0.1, 1.7, '#3a4044', x + 3, 4.6, 20.3); box(0.3, 0.1, 0.6, '#fff0c4', x + 3, 4.52, 21); }
  const facade = (wall, seed) => {
    const t = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 5; c++) { g.fillStyle = (r * 7 + c * 5 + seed) % 6 ? '#5d7a88' : '#f3d9a0'; g.fillRect(16 + c * 48, 18 + r * 50, 32, 30); }
    });
    t.redraw(); return new THREE.MeshStandardMaterial({ map: t.tex, roughness: 0.85 });
  };
  const walls = ['#c9a58a', '#d9cdb8', '#a9b3b0', '#b98f7a', '#cfc6a8'].map(facade);
  const building = (x, z, w, h, d, i) => { add(scene, new THREE.BoxGeometry(w, h, d), walls[i % 5], x, h / 2 - 0.45, z); box(w + 0.5, 0.5, d + 0.5, '#8b857a', x, h - 0.3, z); };
  [[-44, -27, 13, 17], [-28, -30, 12, 24], [-12, -29, 14, 15], [5, -31, 13, 27], [21, -29, 12, 19], [37, -28, 13, 23], [54, -30, 14, 16], [-60, -30, 13, 21],
    [-42, -4, 12, 14], [42, -5, 12, 18], [-56, 5, 11, 19], [57, 6, 12, 13], [-52, 47, 14, 11], [-32, 48, 13, 15], [-12, 47, 14, 9], [9, 48, 13, 13], [30, 47, 14, 10], [50, 48, 13, 16],
    [-78, -12, 14, 25], [78, -14, 14, 27], [-74, 48, 13, 18], [74, 47, 13, 14]].forEach(([x, z, w, h], i) => building(x, z, w, h, 12, i));
  const cars = [['#c9483c', -30, 23, 1], ['#e6b23c', 14, 23, 1], ['#4b7da3', 40, 28, -1], ['#ece9e0', -8, 28, -1], ['#4c8a68', -62, 28, -1]].map(([color, x, z, dir], i) => {
    const g = new THREE.Group(); g.position.set(x, -0.4, z); g.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(g);
    soft(4, 0.8, 1.8, color, 0, 0.75, 0, g); soft(2.2, 0.75, 1.6, '#33424a', -0.15, 1.4, 0, g); soft(2, 0.12, 1.55, color, -0.15, 1.8, 0, g);
    for (const a of [-1.25, 1.25]) for (const b of [-0.85, 0.85]) { const w = tube(0.36, 0.36, 0.22, '#1c1f21', a, 0.36, b, g); w.rotation.x = Math.PI / 2; }
    g.userData = { moving: true, speed: dir * (5 + i * 0.7) }; return g;
  });

  // Screens that follow the project
  const wrap = (g, text, x, y, width, line, max) => {
    let row = '', n = 0;
    for (const word of text.split(/\s+/)) {
      if (g.measureText(row + word).width > width && row) { g.fillText(row, x, y + n++ * line); row = ''; if (n >= max) return; }
      row += word + ' ';
    }
    g.fillText(row, x, y + n * line);
  };
  const meetingScreen = canvasTexture(1024, 384, (g, w, h, title = company, text = '') => {
    g.fillStyle = '#16211d'; g.fillRect(0, 0, w, h); g.textBaseline = 'top';
    g.fillStyle = '#f2b544'; g.font = '700 46px ui-sans-serif, system-ui, sans-serif'; g.fillText(title.slice(0, 40), 44, 36);
    g.fillStyle = '#edf1ea'; g.font = '36px ui-sans-serif, system-ui, sans-serif'; wrap(g, text, 44, 112, w - 88, 48, 5);
  });
  meetingScreen.redraw(); box(5.7, 2.2, 0.08, DARK, 4.6, 2.15, -10.14); screen(5.5, 2.05, meetingScreen.tex, 4.6, 2.15, -10.08);
  const COLS = [['todo', 'To do', '#a9b8af'], ['doing', 'Doing', '#f2b544'], ['review', 'Review', '#8fb8ea'], ['done', 'Done', '#6fcf97']];
  const wallBoard = canvasTexture(1024, 420, (g, w, h, tasks = []) => {
    g.fillStyle = '#f6f1e6'; g.fillRect(0, 0, w, h); g.textBaseline = 'top';
    COLS.forEach(([key, label, color], i) => {
      const x = 24 + i * 250;
      g.fillStyle = '#3b4741'; g.font = '700 28px ui-sans-serif, system-ui, sans-serif'; g.fillText(label, x, 20);
      tasks.filter((t) => t.status === key || (key === 'done' && t.status === 'failed')).slice(0, 5).forEach((t, n) => {
        g.fillStyle = t.status === 'failed' ? '#f08a7a' : color; g.fillRect(x, 64 + n * 68, 226, 58);
        g.fillStyle = '#17201c'; g.font = '21px ui-sans-serif, system-ui, sans-serif'; g.fillText(t.title.slice(0, 20), x + 10, 82 + n * 68);
      });
    });
  });
  wallBoard.redraw();
  const boardGroup = new THREE.Group(); boardGroup.position.set(-15.9, 0, 4.8); boardGroup.rotation.y = Math.PI / 2; scene.add(boardGroup);
  box(5.4, 2.4, 0.1, DARK, 0, 1.75, 0, boardGroup); for (const s of [-2.4, 2.4]) box(0.1, 1.8, 0.1, DARK, s, 0.6, 0, boardGroup);
  const boardFace = add(boardGroup, new THREE.PlaneGeometry(5.2, 2.15), new THREE.MeshBasicMaterial({ map: wallBoard.tex, toneMapped: false }), 0, 1.75, 0.06, false);
  boardFace.receiveShadow = false;

  // Everything that never moves is joined into a few large pieces, which keeps six camera feeds smooth.
  scene.updateMatrixWorld(true);
  const groups = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial || o.material.transparent) return;
    for (let p = o; p; p = p.parent) if (p.userData.moving) return;
    const key = `${o.material.uuid}${o.castShadow}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  for (const list of groups.values()) {
    const geo = mergeGeometries(list.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld)));
    const joined = new THREE.Mesh(geo, list[0].material);
    joined.castShadow = list[0].castShadow; joined.receiveShadow = true;
    for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
    scene.add(joined);
  }

  // People
  const people = new Map(), extras = new Map();
  function makePerson(id, role, name, look = {}) {
    const hash = [...name].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
    const skin = SKIN[hash % 4], shirt = look.shirt ?? COLORS[role], pants = role === 'md' || role === 'ceo' ? '#23272b' : '#37424a';
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root);
    const limb = (color, r, len, x, y, tip) => {
      const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g);
      add(g, new THREE.CapsuleGeometry(r, len, 4, 10), mat(color), 0, -len / 2 - r / 2, 0);
      if (tip) add(g, new THREE.SphereGeometry(r * 1.05, 10, 8), mat(tip), 0, -len - r * 1.2, 0);
      return g;
    };
    const suit = role === 'md' ? '#2c3440' : role === 'ceo' ? '#3a322a' : shirt;
    const legs = [limb(pants, 0.115, 0.5, -0.14, 0.78, '#17191b'), limb(pants, 0.115, 0.5, 0.14, 0.78, '#17191b')];
    const torso = add(body, new THREE.CapsuleGeometry(0.27, 0.42, 6, 14), mat(suit), 0, 1.13, 0); torso.scale.z = 0.72;
    if (suit !== shirt) { box(0.17, 0.42, 0.04, '#f5f2ea', 0, 1.24, 0.185, body); box(0.06, 0.36, 0.05, role === 'md' ? '#a8443a' : shirt, 0, 1.22, 0.195, body); }
    const arms = [limb(suit, 0.085, 0.42, -0.35, 1.42, skin), limb(suit, 0.085, 0.42, 0.35, 1.42, skin)];
    const head = new THREE.Group(); head.position.y = 1.78; body.add(head);
    add(head, new THREE.SphereGeometry(0.25, 20, 16), mat(skin), 0, 0, 0);
    const hair = add(head, new THREE.SphereGeometry(0.268, 20, 12, 0, Math.PI * 2, 0, 1.55), mat(HAIR[hash % 3]), 0, 0.035, -0.035); hair.rotation.x = -0.32;
    if (look.long ?? (hash % 5 < 2 && role !== 'md' && role !== 'ceo')) add(head, new THREE.CapsuleGeometry(0.2, 0.26, 6, 14), mat(HAIR[hash % 3]), 0, -0.17, -0.12).scale.z = 0.6;
    for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.028, 8, 6), mat('#15181a'), s * 0.09, 0.01, 0.235, false);
    if (hash % 3 === 0 && role !== 'md') for (const s of [-1, 1]) add(head, new THREE.TorusGeometry(0.065, 0.011, 6, 16), mat('#1d2224'), s * 0.09, 0.01, 0.245, false);
    const tag = document.createElement('div'); tag.className = 'tag';
    const bubble = document.createElement('div'); bubble.className = 'bubble';
    const label = document.createElement('div'); label.className = 'name'; label.textContent = name;
    tag.append(bubble, label); if (!look.quiet) labels.append(tag);
    return { id, name, root, body, legs, arms, head, tag, bubble, label, path: [], at: null, busy: false, phase: hash % 7, bubbleUntil: 0 };
  }
  function ensure(id, role, name) {
    let p = people.get(id);
    if (!p) { p = makePerson(id, role, name); people.set(id, p); }
    return p;
  }
  function place(id, to, instant = false) {
    const p = people.get(id); if (!p) return;
    const key = JSON.stringify(to.p);
    if (p.key === key && !instant) return;
    if (instant || !p.at) { p.root.position.set(to.p[0], 0, to.p[1]); p.root.rotation.y = to.face; p.path = []; }
    else {
      const out = p.path.length ? [[p.root.position.x, CORRIDOR]] : [...p.at.via].reverse().concat([[p.at.via[0][0], CORRIDOR]]);
      p.path = [...out, [to.via[0][0], CORRIDOR], ...to.via, to.p].map(([x, z]) => new THREE.Vector3(x, 0, z));
    }
    p.at = to; p.key = key;
  }
  // Extras are scenery. They carry no name and never call an AI model.
  const SHIRTS = ['#6f8fa8', '#b98a72', '#8c9b6b', '#a57f9c', '#c9b27a', '#6d8f8a', '#b0716a', '#7c84a6'];
  const extra = (key, name, at, look = {}) => {
    const p = makePerson(`x-${key}`, 'dev', name, { quiet: true, shirt: SHIRTS[extras.size % 8], ...look });
    p.at = at; p.busy = Boolean(look.busy); p.root.position.set(at.p[0], at.y ?? 0, at.p[1]); p.root.rotation.y = at.face;
    extras.set(key, p); return p;
  };
  extra('reception', 'Reception', { p: [12.9, 2.45], face: 0 }, { shirt: '#a8443a', long: true, quiet: false });
  extra('barista', 'Barista', { p: [13.4, -8.6], face: 0 }, { shirt: '#4d6a55' });
  extra('guest1', 'Guest A', { p: [12.6, 6.95], face: Math.PI, sit: true }); extra('guest2', 'Guest B', { p: [14.2, 6.95], face: Math.PI, sit: true }, { long: true });
  extra('walk1', 'Walker A', { p: [-30, 18.8], face: Math.PI / 2, y: -0.4 }).stroll = 1.5; extra('walk2', 'Walker B', { p: [26, 32.2], face: -Math.PI / 2, y: -0.4 }, { long: true }).stroll = -1.3;
  /** Desks the project team does not use are filled with extras. */
  function fillDesks(taken) {
    DESKS.forEach((_, i) => {
      const key = `desk${i}`, p = extras.get(key);
      if (i < taken && p) { drop(p); extras.delete(key); deskScreens[i].material.color.copy(OFF); }
      if (i >= taken && !p) { extra(key, `Staff ${i * 13}`, spot('desk', i), { busy: true, shirt: SHIRTS[i], long: i % 3 === 1 }); deskScreens[i].material.color.copy(ON); }
    });
  }
  const drop = (p) => { p.root.traverse((o) => o.geometry?.dispose()); scene.remove(p.root); p.tag.remove(); };
  function remove(id) {
    const p = people.get(id); if (!p) return;
    drop(p); people.delete(id);
  }
  const say = (id, text, ms) => {
    const p = people.get(id); if (!p) return;
    for (const o of people.values()) if (o !== p) o.bubbleUntil = 0;
    p.bubble.textContent = text.length > 150 ? `${text.slice(0, 147)}…` : text;
    p.bubbleUntil = performance.now() + (ms ?? Math.min(14000, 3500 + text.length * 45));
  };
  const setBusy = (id, on, label) => {
    const p = people.get(id); if (!p) return;
    p.busy = on; p.tag.classList.toggle('busy', on); p.label.textContent = on && label ? `${p.name}: ${label}` : p.name;
  };

  let width = 0, height = 0;
  function distance() { return Math.max(34, 18.2 / (Math.tan(THREE.MathUtils.degToRad(18)) * (width / height))); }
  function home(jump) {
    goal = { at: HOME.at.clone(), pos: HOME.at.clone().addScaledVector(HOME.dir, distance()) };
    if (jump) { camera.position.copy(goal.pos); controls.target.copy(goal.at); goal = null; }
  }
  const VIEWS = { md: [-12.4, -6, 15], meeting: [4.6, -6, 17], floor: [-3.4, 3, 25] };
  let follow = true, wall = false;
  function focus(name) {
    if (!follow) return;
    if (!VIEWS[name]) return home();
    const [x, z, d] = VIEWS[name], at = new THREE.Vector3(x, 0.6, z);
    goal = { at, pos: at.clone().addScaledVector(HOME.dir, d * Math.max(1, 1.45 / (width / height))) };
  }
  function resize() {
    width = stage.clientWidth || 1; height = stage.clientHeight || 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The request box covers the bottom of the stage, so the picture sits a little higher.
    camera.setViewOffset(width, height, 0, height * 0.07, width, height);
    camera.updateProjectionMatrix();
  }
  /** 'auto' follows the project, 'all' shows the whole site, 'wall' shows every feed, or a camera key. */
  function setCamera(key) {
    follow = key === 'auto'; wall = key === 'wall'; controls.enabled = !wall; labels.hidden = wall;
    const cam = CAMERAS.find((c) => c.key === key);
    if (cam) {
      const at = new THREE.Vector3(...cam.at), pos = new THREE.Vector3(...cam.from);
      goal = { at, pos: at.clone().add(pos.sub(at).multiplyScalar(Math.max(1, 1.3 / (width / height)))) };
    } else if (key === 'all') goal = { at: new THREE.Vector3(0, 0, 6), pos: new THREE.Vector3(14, 46, 78) };
    else if (!wall) home();
  }
  function zoom(step) {
    const at = controls.target, d = camera.position.clone().sub(at);
    const len = Math.min(controls.maxDistance, Math.max(controls.minDistance, (goal ? goal.pos.distanceTo(goal.at) : d.length()) * step));
    goal = { at: (goal?.at ?? at).clone(), pos: (goal?.at ?? at).clone().addScaledVector(d.normalize(), len) };
  }
  const feeds = CAMERAS.map((c) => { const f = new THREE.PerspectiveCamera(52, 1.6, 0.3, 320); f.position.set(...c.from); f.lookAt(...c.at); return f; });
  /** Draws every feed into the cell its button occupies. */
  function drawWall(now) {
    const cells = document.querySelectorAll('#cctv button'), origin = renderer.domElement.getBoundingClientRect();
    renderer.setScissorTest(true);
    feeds.forEach((f, i) => {
      const r = cells[i]?.getBoundingClientRect(); if (!r?.width) return;
      const x = r.left - origin.left, y = origin.bottom - r.bottom;
      f.aspect = r.width / r.height; f.updateProjectionMatrix();
      f.lookAt(CAMERAS[i].at[0] + (calm ? 0 : Math.sin(now / 5200 + i) * 0.7), CAMERAS[i].at[1], CAMERAS[i].at[2]);
      renderer.setViewport(x, y, r.width, r.height); renderer.setScissor(x, y, r.width, r.height);
      renderer.shadowMap.autoUpdate = i === 0;
      renderer.render(scene, f);
    });
    renderer.shadowMap.autoUpdate = true; renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height);
  }
  let sized = false;
  new ResizeObserver(() => { resize(); if (!sized && width > 1) { sized = true; home(true); } }).observe(stage);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const v = new THREE.Vector3();
  const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
  let last = performance.now();
  function animate(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (goal) {
      const k = calm ? 1 : 1 - Math.exp(-dt * 2.2);
      camera.position.lerp(goal.pos, k); controls.target.lerp(goal.at, k);
      if (camera.position.distanceTo(goal.pos) < 0.05) goal = null;
    }
    controls.update();
    if (!calm) {
      for (const c of cars) { c.position.x += c.userData.speed * dt; if (Math.abs(c.position.x) > 95) c.position.x = -Math.sign(c.userData.speed) * 95; }
      for (const p of extras.values()) if (p.stroll) { p.root.position.x += p.stroll * dt; if (Math.abs(p.root.position.x) > 60) p.root.position.x = -Math.sign(p.stroll) * 60; }
    }
    for (const p of [...people.values(), ...extras.values()]) {
      const t = now / 1000 + p.phase, pos = p.root.position;
      let left = dt * (calm ? 100 : 4.4);
      const walking = p.path.length > 0 || Boolean(p.stroll && !calm);
      while (p.path.length && left > 0) {
        const next = p.path[0], d = v.subVectors(next, pos), len = d.length();
        if (len > 0.01) p.root.rotation.y = turn(p.root.rotation.y, Math.atan2(d.x, d.z), 1 - Math.exp(-dt * 14));
        if (len <= left) { pos.copy(next); p.path.shift(); left -= len; } else { pos.addScaledVector(d, left / len); left = 0; }
      }
      const sit = !p.path.length && p.at?.sit, ease = 1 - Math.exp(-dt * 10);
      if (!p.path.length && p.at) p.root.rotation.y = turn(p.root.rotation.y, p.at.face, ease);
      const talk = p.bubbleUntil > now, swing = walking ? Math.sin(t * (p.stroll ? 6 : 11)) * (p.stroll ? 0.45 : 0.65) : 0;
      p.body.position.y = THREE.MathUtils.lerp(p.body.position.y, sit ? -0.18 : walking ? Math.abs(Math.sin(t * 11)) * 0.05 : 0, ease);
      p.legs.forEach((l, i) => { l.rotation.x = THREE.MathUtils.lerp(l.rotation.x, sit ? -1.45 : i ? swing : -swing, ease); });
      const typing = sit && p.busy && !calm;
      p.arms.forEach((a, i) => {
        const to = sit ? -1.05 + (typing ? Math.sin(t * 17 + i * 2) * 0.1 : 0) : talk && i ? -0.9 + Math.sin(t * 5) * 0.3 : i ? -swing : swing;
        a.rotation.x = THREE.MathUtils.lerp(a.rotation.x, to, ease);
      });
      p.head.rotation.x = talk && !calm ? Math.sin(t * 6) * 0.07 : sit && p.busy ? 0.12 : 0;
      p.head.rotation.y = calm ? 0 : Math.sin(t * 0.7) * 0.18;
      if (!talk && p.bubble.textContent) p.bubble.textContent = '';
      v.set(pos.x, 2.3 + p.body.position.y, pos.z).project(camera);
      p.tag.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${Math.max(talk ? p.bubble.offsetHeight + 34 : 0, ((1 - v.y) / 2) * height)}px)`;
      p.tag.style.zIndex = talk ? 5000 : Math.round((1 - v.z) * 4000);
      p.tag.style.visibility = v.z < 1 ? 'visible' : 'hidden';
    }
    if (wall) drawWall(now); else renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(animate);

  return {
    ensure, place, remove, say, setBusy, focus, fillDesks, setCamera, zoom,
    clear() { for (const id of [...people.keys()]) remove(id); meetingScreen.redraw(); wallBoard.redraw(); for (const m of glow) m.material.color.copy(OFF); for (let i = 0; i < DESKS.length; i++) if (extras.has(`desk${i}`)) deskScreens[i].material.color.copy(ON); },
    deskLight(n, on) { deskScreens[n % deskScreens.length].material.color.copy(on ? ON : OFF); },
    roomLight(room, on) { screens[room]?.material.color.copy(on ? ON : OFF); },
    meeting: (title, text) => meetingScreen.redraw(title, text),
    board: (tasks) => wallBoard.redraw(tasks),
    get moving() { return [...people.values()].some((p) => p.path.length); },
  };
}
