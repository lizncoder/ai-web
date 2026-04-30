import * as THREE from "three";

const canvas = document.getElementById("app");
const sceneSelect = document.getElementById("sceneSelect");
const hotbar = document.getElementById("hotbar");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#8fd3ff");
scene.fog = new THREE.Fog("#8fd3ff", 25, 220);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 450);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x4f5d3f, 0.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.05);
sun.position.set(35, 52, 18);
sun.castShadow = true;
scene.add(sun);

function mat(color) { return new THREE.MeshStandardMaterial({ color, roughness: 0.9 }); }
const MATERIALS = {
  grass: mat("#5ca941"), dirt: mat("#775335"), sand: mat("#e0c67e"), stone: mat("#8f8f93"),
  snow: mat("#f3f7ff"), trunk: mat("#7a5231"), leaf: mat("#459b47"), water: mat("#4f93d8"),
  planks: mat("#b88954"), roof: mat("#ab3b2f"), portal: mat("#662bbf")
};

const BUILDABLE_TYPES = ["grass", "dirt", "stone", "sand", "planks", "leaf"];
let selectedType = 0;

const blockGeo = new THREE.BoxGeometry(1, 1, 1);
const world = new THREE.Group();
scene.add(world);
const collisionObjects = [];
const blockMap = new Map();
const nonBreakable = new Set(["water", "portal"]);

const keyOf = (x, y, z) => `${x}|${y}|${z}`;

function addBlock(x, y, z, materialName, solid = true) {
  const key = keyOf(x, y, z);
  if (blockMap.has(key)) return blockMap.get(key).mesh;
  const material = MATERIALS[materialName];
  if (!material) return null;
  const mesh = new THREE.Mesh(blockGeo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { key, materialName, solid };
  world.add(mesh);
  blockMap.set(key, { mesh, materialName, solid, x, y, z });
  if (solid) collisionObjects.push(mesh);
  return mesh;
}

function removeBlockByMesh(mesh) {
  const { key, solid } = mesh.userData;
  world.remove(mesh);
  blockMap.delete(key);
  if (solid) {
    const i = collisionObjects.indexOf(mesh);
    if (i >= 0) collisionObjects.splice(i, 1);
  }
}

function fillColumn(x, z, fromY, toY, material) {
  for (let y = fromY; y <= toY; y++) addBlock(x, y, z, material, true);
}

function noise2(x, z, f1 = 0.08, f2 = 0.19) {
  return Math.sin(x * f1) * 0.6 + Math.cos(z * f1) * 0.6 + Math.sin((x + z) * f2) * 0.35;
}

function makeTree(x, baseY, z, tall = false) {
  const h = tall ? 5 : 3;
  for (let y = 1; y <= h; y++) addBlock(x, baseY + y, z, "trunk", true);
  const top = baseY + h;
  for (let lx = -2; lx <= 2; lx++) for (let lz = -2; lz <= 2; lz++) for (let ly = 0; ly <= 2; ly++) {
    if (Math.abs(lx) + Math.abs(lz) + ly < 5) addBlock(x + lx, top + ly, z + lz, "leaf", true);
  }
}

function buildPlainsRegion(offsetX, offsetZ, size = 34) {
  for (let x = -size; x <= size; x++) for (let z = -size; z <= size; z++) {
    const wx = x + offsetX, wz = z + offsetZ;
    const h = Math.floor(noise2(wx, wz) * 1.7 + 1);
    fillColumn(wx, wz, -4, h - 1, "dirt");
    addBlock(wx, h, wz, "grass", true);
    if (Math.random() < 0.03) makeTree(wx, h, wz);
  }
}
function buildDesertRegion(offsetX, offsetZ, size = 28) {
  for (let x = -size; x <= size; x++) for (let z = -size; z <= size; z++) {
    const wx = x + offsetX, wz = z + offsetZ;
    const h = Math.floor((Math.sin(wx * 0.16) + Math.cos(wz * 0.11)) * 1.1);
    fillColumn(wx, wz, -4, h, "sand");
  }
}
function buildSnowRegion(offsetX, offsetZ, size = 26) {
  for (let x = -size; x <= size; x++) for (let z = -size; z <= size; z++) {
    const wx = x + offsetX, wz = z + offsetZ;
    const h = Math.floor(noise2(wx, wz, 0.12, 0.25) * 1.8 + 3);
    fillColumn(wx, wz, -2, h - 1, "stone");
    addBlock(wx, h, wz, "snow", true);
  }
}
function buildMountainRegion(offsetX, offsetZ, size = 25) {
  for (let x = -size; x <= size; x++) for (let z = -size; z <= size; z++) {
    const wx = x + offsetX, wz = z + offsetZ;
    const r = Math.sqrt(x * x + z * z), h = Math.max(-1, Math.floor(16 - r * 0.5 + Math.sin(wx * 0.18) * 1.5));
    fillColumn(wx, wz, -3, h, "stone");
    if (h > 11) addBlock(wx, h + 1, wz, "snow", true);
  }
}
function buildLakeRegion(offsetX, offsetZ, size = 24) {
  const waterLevel = 1;
  for (let x = -size; x <= size; x++) for (let z = -size; z <= size; z++) {
    const wx = x + offsetX, wz = z + offsetZ;
    const bowl = Math.floor(4 - Math.sqrt(x * x + z * z) * 0.42);
    fillColumn(wx, wz, -5, bowl - 1, "dirt");
    addBlock(wx, bowl, wz, "grass", true);
    if (bowl < waterLevel) for (let y = bowl + 1; y <= waterLevel; y++) addBlock(wx, y, wz, "water", false);
  }
}
function house(x, y, z) {
  for (let fx = -2; fx <= 2; fx++) for (let fz = -2; fz <= 2; fz++) addBlock(x + fx, y, z + fz, "planks", true);
  for (let h = 1; h <= 3; h++) for (let w = -2; w <= 2; w++) {
    addBlock(x + w, y + h, z - 2, "planks", true); addBlock(x + w, y + h, z + 2, "planks", true);
    addBlock(x - 2, y + h, z + w, "planks", true); addBlock(x + 2, y + h, z + w, "planks", true);
  }
  removeIfExists(x, y + 1, z - 2);
  for (let rx = -3; rx <= 3; rx++) for (let rz = -3; rz <= 3; rz++) {
    if (Math.abs(rx) + Math.abs(rz) < 5) addBlock(x + rx, y + 4, z + rz, "roof", true);
  }
}
function removeIfExists(x, y, z) { const blk = blockMap.get(keyOf(x, y, z)); if (blk) removeBlockByMesh(blk.mesh); }
function buildVillageRegion(offsetX, offsetZ) {
  for (let x = -18; x <= 18; x++) for (let z = -18; z <= 18; z++) {
    fillColumn(x + offsetX, z + offsetZ, -2, 0, "dirt"); addBlock(x + offsetX, 1, z + offsetZ, "grass", true);
  }
  house(offsetX - 9, 2, offsetZ - 4); house(offsetX + 8, 2, offsetZ + 6); house(offsetX + 2, 2, offsetZ - 10);
}
function buildRuinsPortalRegion(offsetX, offsetZ) {
  for (let x = -18; x <= 18; x++) for (let z = -18; z <= 18; z++) {
    fillColumn(x + offsetX, z + offsetZ, -3, 0, "stone"); addBlock(x + offsetX, 1, z + offsetZ, "sand", true);
  }
  for (let y = 2; y <= 7; y++) { addBlock(offsetX - 2, y, offsetZ, "stone", true); addBlock(offsetX + 2, y, offsetZ, "stone", true); }
  for (let x = -2; x <= 2; x++) { addBlock(offsetX + x, 2, offsetZ, "stone", true); addBlock(offsetX + x, 7, offsetZ, "stone", true); }
  for (let x = -1; x <= 1; x++) for (let y = 3; y <= 6; y++) addBlock(offsetX + x, y, offsetZ, "portal", false);
}

const SCENES = [
  { name: "出生平原", pos: new THREE.Vector3(0, 6, 22), build: () => buildPlainsRegion(0, 0) },
  { name: "橡木森林", pos: new THREE.Vector3(90, 8, 16), build: () => buildPlainsRegion(90, 0, 30) },
  { name: "沙漠", pos: new THREE.Vector3(-95, 7, 10), build: () => buildDesertRegion(-95, 0) },
  { name: "雪原", pos: new THREE.Vector3(0, 14, -92), build: () => buildSnowRegion(0, -92) },
  { name: "高山", pos: new THREE.Vector3(96, 20, -88), build: () => buildMountainRegion(96, -88) },
  { name: "湖泊", pos: new THREE.Vector3(-96, 9, -84), build: () => buildLakeRegion(-96, -84) },
  { name: "村庄", pos: new THREE.Vector3(0, 7, 92), build: () => buildVillageRegion(0, 92) },
  { name: "遗迹传送门", pos: new THREE.Vector3(92, 8, 88), build: () => buildRuinsPortalRegion(92, 88) }
];
SCENES.forEach((s) => s.build());

SCENES.forEach((s, i) => {
  const op = document.createElement("option"); op.value = String(i); op.innerText = s.name; sceneSelect.appendChild(op);
});

function renderHotbar() {
  hotbar.innerHTML = "";
  BUILDABLE_TYPES.forEach((type, i) => {
    const div = document.createElement("div");
    div.className = `hotbar-item ${i === selectedType ? "active" : ""}`;
    div.textContent = `${i + 1}. ${type}`;
    hotbar.appendChild(div);
  });
}
renderHotbar();

const player = { position: SCENES[0].pos.clone(), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, speed: 9, jumpSpeed: 7, onGround: false };
const keys = new Set();
window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  const n = Number(e.key);
  if (n >= 1 && n <= BUILDABLE_TYPES.length) {
    selectedType = n - 1;
    renderHotbar();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));

canvas.addEventListener("click", async () => {
  if (document.pointerLockElement !== canvas) await canvas.requestPointerLock();
});
window.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  player.yaw -= e.movementX * 0.0025;
  player.pitch -= e.movementY * 0.0025;
  player.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, player.pitch));
});
sceneSelect.addEventListener("change", () => {
  const target = SCENES[Number(sceneSelect.value)].pos;
  player.position.copy(target); player.velocity.set(0, 0, 0);
});

const raycaster = new THREE.Raycaster();
function intersectsGround(origin) {
  raycaster.set(origin, new THREE.Vector3(0, -1, 0));
  const hits = raycaster.intersectObjects(collisionObjects, false);
  return hits.length > 0 && hits[0].distance < 1.9;
}

function blockInteract(destroy = true) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  raycaster.set(camera.position, dir);
  const hits = raycaster.intersectObjects(world.children, false);
  if (!hits.length) return;
  const hit = hits[0];
  const blk = hit.object;
  if (!blk.userData?.key) return;
  if (destroy) {
    if (nonBreakable.has(blk.userData.materialName)) return;
    if (Math.abs(blk.position.y - player.position.y) < 1.2 && blk.position.distanceTo(player.position) < 2) return;
    removeBlockByMesh(blk);
  } else {
    const normal = hit.face.normal.clone();
    const p = blk.position.clone().add(normal);
    const x = Math.round(p.x), y = Math.round(p.y), z = Math.round(p.z);
    if (blockMap.has(keyOf(x, y, z))) return;
    const targetPos = new THREE.Vector3(x, y, z);
    if (targetPos.distanceTo(player.position) < 1.5) return;
    addBlock(x, y, z, BUILDABLE_TYPES[selectedType], true);
  }
}

window.addEventListener("mousedown", (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) blockInteract(true);
  if (e.button === 2) blockInteract(false);
});
window.addEventListener("contextmenu", (e) => e.preventDefault());

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.03); last = now;
  const move = new THREE.Vector3();
  if (keys.has("KeyW")) move.z -= 1; if (keys.has("KeyS")) move.z += 1; if (keys.has("KeyA")) move.x -= 1; if (keys.has("KeyD")) move.x += 1;
  move.normalize();
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const desired = new THREE.Vector3().addScaledVector(forward, -move.z * player.speed * dt).addScaledVector(right, move.x * player.speed * dt);
  const nextPos = player.position.clone().add(desired);
  if (intersectsGround(nextPos)) player.position.copy(nextPos);

  player.velocity.y -= 18 * dt;
  if (player.onGround && keys.has("Space")) { player.velocity.y = player.jumpSpeed; player.onGround = false; }
  player.position.y += player.velocity.y * dt;
  if (intersectsGround(player.position.clone())) { player.onGround = true; player.velocity.y = Math.max(0, player.velocity.y); } else player.onGround = false;

  if (player.position.y < -20) { player.position.copy(SCENES[0].pos); player.velocity.set(0, 0, 0); }
  camera.position.copy(player.position);
  camera.rotation.order = "YXZ";
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight);
});
