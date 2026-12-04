import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CubeController, MOVE_DEFS, createShuffle } from './cube-state.js';

const stage = document.querySelector('#cube-stage');
const controller = new CubeController();
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0d1117, 0.045);
const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
camera.position.set(7.1, 5.4, 8.1);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .07; controls.minDistance = 6; controls.maxDistance = 18;
controls.target.set(0, 0, 0); controls.update();
scene.add(new THREE.HemisphereLight(0xc9ddff, 0x747987, 2.25));
const keyLight = new THREE.DirectionalLight(0xffffff, 3.2); keyLight.position.set(4, 8, 7); keyLight.castShadow = true; scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x62e2c8, 1.5); rimLight.position.set(-6, 2, -5); scene.add(rimLight);

const floor = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64), new THREE.MeshBasicMaterial({ color: 0x141920, transparent: true, opacity: .55 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -2.15; scene.add(floor);

const STICKER_COLORS = {
  white: 0xffffff, yellow: 0xffdf00, red: 0xe52525,
  orange: 0xff8800, blue: 0x1764ef, green: 0x00b84a,
};
const stickerMaterials = Object.fromEntries(Object.entries(STICKER_COLORS).map(([name, color]) => [
  name, new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }),
]));
const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: .38, metalness: .02 });
const cubeRoot = new THREE.Group(); scene.add(cubeRoot);
const visuals = new Map();
const geometry = new THREE.BoxGeometry(.94, .94, .94, 2, 2, 2);

function makeMaterials(cubie) {
  return [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map((localNormal) => {
    const worldNormal = cubie.orientation.map((row) => row.reduce((sum, value, i) => sum + value * localNormal[i], 0)).join(',');
    return stickerMaterials[cubie.stickers[worldNormal]] ?? bodyMaterial;
  });
}

function buildCube() {
  for (const object of visuals.values()) cubeRoot.remove(object);
  visuals.clear();
  for (const cubie of controller.state.cubies) {
    const mesh = new THREE.Mesh(geometry, makeMaterials(cubie));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 18), new THREE.LineBasicMaterial({ color:0x050607 }));
    const group = new THREE.Group(); group.add(mesh, edges); cubeRoot.add(group); visuals.set(cubie.id, group);
  }
  syncVisuals();
}

function syncVisuals() {
  for (const cubie of controller.state.cubies) {
    const object = visuals.get(cubie.id);
    object.position.set(...cubie.pos.map((v) => v * 1.03));
    const m = cubie.orientation;
    object.setRotationFromMatrix(new THREE.Matrix4().set(
      m[0][0],m[0][1],m[0][2],0, m[1][0],m[1][1],m[1][2],0, m[2][0],m[2][1],m[2][2],0, 0,0,0,1
    ));
  }
}

const queue = [];
let animating = false;
const ease = (t) => 1 - Math.pow(1 - t, 3);

function enqueue(move, mode = 'move', duration = 240) {
  queue.push({ move, mode, duration });
  if (!animating) runNext();
}

function runNext() {
  const item = queue.shift();
  if (!item) { animating = false; updateUI(); return; }
  animating = true;
  const parsed = controller.state.constructor.parseMove(item.move);
  const def = MOVE_DEFS[parsed.face];
  const pivot = new THREE.Group(); cubeRoot.add(pivot);
  const selected = controller.state.cubies.filter((c) => c.pos[def.axis] === def.layer);
  selected.forEach((c) => pivot.attach(visuals.get(c.id)));
  const angle = -def.normal * parsed.direction * Math.PI / 2;
  const axisName = ['x','y','z'][def.axis];
  const started = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - started) / item.duration);
    pivot.rotation[axisName] = angle * ease(t);
    if (t < 1) return requestAnimationFrame(frame);
    selected.forEach((c) => cubeRoot.attach(visuals.get(c.id)));
    cubeRoot.remove(pivot);
    if (item.mode === 'undo') controller.undo();
    else if (item.mode === 'redo') controller.redo();
    else controller.move(item.move, { record: item.mode !== 'shuffle' });
    syncVisuals(); updateUI(); runNext();
  }
  requestAnimationFrame(frame);
}

function updateUI() {
  const solved = controller.state.isSolved();
  document.querySelector('#move-count').textContent = controller.moveCount;
  document.querySelector('#state-label').textContent = solved ? 'SOLVED' : 'IN PROGRESS';
  document.querySelector('#state-dot').classList.toggle('solved', solved);
  document.querySelector('#undo').disabled = !controller.undoStack.length || animating;
  document.querySelector('#redo').disabled = !controller.redoStack.length || animating;
  document.querySelector('#celebration').classList.toggle('show', solved && controller.moveCount > 0);
}

for (const face of Object.keys(MOVE_DEFS)) for (const prime of [false, true]) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'move-button'; button.dataset.move = face + (prime ? "'" : '');
  button.innerHTML = `<span class="face">${face}${prime ? '′' : ''}</span><span class="turn">${prime ? '↺' : '↻'}</span>`;
  button.addEventListener('click', () => enqueue(button.dataset.move));
  document.querySelector('#move-grid').appendChild(button);
}

document.querySelector('#undo').addEventListener('click', () => { const m = controller.undoStack.at(-1); if (m) enqueue(controller.state.constructor.inverse(m), 'undo'); });
document.querySelector('#redo').addEventListener('click', () => { const m = controller.redoStack.at(-1); if (m) enqueue(m, 'redo'); });
document.querySelector('#shuffle').addEventListener('click', () => {
  if (animating) return;
  controller.reset(); syncVisuals();
  createShuffle(24).forEach((move) => enqueue(move, 'shuffle', 75));
});
document.querySelector('#reset').addEventListener('click', () => {
  if (animating) return;
  queue.length = 0; controller.reset(); buildCube(); updateUI();
});
window.addEventListener('keydown', (event) => {
  if (/^[rludfb]$/i.test(event.key) && !event.ctrlKey && !event.metaKey) enqueue(event.key.toUpperCase() + (event.shiftKey ? "'" : ''));
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); document.querySelector(event.shiftKey ? '#redo' : '#undo').click(); }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); document.querySelector('#redo').click(); }
});

const desktopDistance = camera.position.length();
let framedDistance = desktopDistance;
let previousWidth = 0;
let previousHeight = 0;
let previousPixelRatio = 0;

function resize() {
  const { clientWidth: width, clientHeight: height } = stage;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  if (!width || !height || (width === previousWidth && height === previousHeight && pixelRatio === previousPixelRatio)) return;

  previousWidth = width;
  previousHeight = height;
  previousPixelRatio = pixelRatio;
  renderer.setDrawingBufferSize(width, height, pixelRatio);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const limitingHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.min(1, camera.aspect));
  // The bounding sphere covers all viewing angles and intermediate layer turns.
  const radiusWithPadding = Math.sqrt(3) * 1.50 * 1.12;
  const nextDistance = Math.max(desktopDistance, radiusWithPadding / Math.sin(limitingHalfFov));
  const scale = nextDistance / desktopDistance;
  controls.minDistance = 6 * scale;
  controls.maxDistance = 18 * scale;
  camera.position.sub(controls.target).multiplyScalar(nextDistance / framedDistance).add(controls.target);
  framedDistance = nextDistance;
  controls.update();
}
new ResizeObserver(resize).observe(stage);
window.addEventListener('resize', resize);
resize(); buildCube(); updateUI();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
