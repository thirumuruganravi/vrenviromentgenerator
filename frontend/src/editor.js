import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/exporters/GLTFExporter.js';

const viewport = document.querySelector('#viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#111713');

const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
camera.position.set(3.2, 2.4, 4.3);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
viewport.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0, 0);

const vrButton = document.querySelector('#enter-vr');
const vrStatus = document.querySelector('#inspector-note');
const raycaster = new THREE.Raycaster();
const controllerLineGeometry = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, -1),
]);
const controllerLineMaterial = new THREE.LineBasicMaterial({ color: '#b6f26e', transparent: true, opacity: 0.8 });
const controllers = [0, 1].map((index) => {
  const controller = renderer.xr.getController(index);
  controller.visible = false;
  controller.add(new THREE.Line(controllerLineGeometry, controllerLineMaterial));
  scene.add(controller);
  controller.addEventListener('selectstart', () => {
    if (!modelRoot || controller.userData.grabbing) return;
    controller.updateWorldMatrix(true, false);
    const origin = new THREE.Vector3().setFromMatrixPosition(controller.matrixWorld);
    const direction = new THREE.Vector3(0, 0, -1).transformDirection(controller.matrixWorld);
    raycaster.set(origin, direction);
    if (raycaster.intersectObject(modelRoot, true).length === 0) return;
    undoHistory.push(getState());
    if (undoHistory.length > 80) undoHistory.shift();
    redoHistory = [];
    controller.attach(modelRoot);
    controller.userData.grabbing = true;
    refreshHistoryButtons();
  });
  controller.addEventListener('selectend', () => {
    if (!controller.userData.grabbing || !modelRoot) return;
    scene.attach(modelRoot);
    controller.userData.grabbing = false;
    setInputValues(getState());
    refreshHistoryButtons();
  });
  return controller;
});
renderer.xr.addEventListener('sessionstart', () => {
  controllers.forEach((controller) => { controller.visible = true; });
  prepareModelForVr();
  vrStatus.textContent = 'VR active. Point a controller at the model and hold its trigger to move it.';
});
renderer.xr.addEventListener('sessionend', () => {
  controllers.forEach((controller) => { controller.visible = false; });
  restoreModelFromVr();
  vrStatus.textContent = immersiveSupported
    ? 'VR session ended. The model remains in the desktop editor.'
    : 'VR preview ended. The model remains in the desktop editor.';
});

function prepareModelForVr() {
  if (!modelRoot || vrTransformSnapshot) return;
  vrTransformSnapshot = {
    position: modelRoot.position.clone(),
    rotation: modelRoot.rotation.clone(),
    scale: modelRoot.scale.clone(),
  };

  modelRoot.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(modelRoot);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z, 0.1);
  const vrScale = Math.min(1.5 / maxDimension, 3);
  modelRoot.scale.multiplyScalar(vrScale);
  modelRoot.updateMatrixWorld(true);

  const vrBounds = new THREE.Box3().setFromObject(modelRoot);
  const vrCenter = vrBounds.getCenter(new THREE.Vector3());
  modelRoot.position.x += -vrCenter.x;
  modelRoot.position.y += -vrBounds.min.y;
  modelRoot.position.z += -1.5 - vrCenter.z;
  modelRoot.updateMatrixWorld(true);
  setInputValues(getState());
}

function restoreModelFromVr() {
  if (!modelRoot || !vrTransformSnapshot) return;
  modelRoot.position.copy(vrTransformSnapshot.position);
  modelRoot.rotation.copy(vrTransformSnapshot.rotation);
  modelRoot.scale.copy(vrTransformSnapshot.scale);
  modelRoot.updateMatrixWorld(true);
  vrTransformSnapshot = null;
  setInputValues(getState());
}

async function enterDesktopVrPreview() {
  if (!modelRoot) return;
  document.body.classList.add('vr-preview-active');
  vrButton.textContent = 'Exit VR';
  vrStatus.textContent = 'VR preview active. Immersive headset controls are available in Meta Quest Browser.';

  const bounds = new THREE.Box3().setFromObject(modelRoot);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z, 0.1);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(0, maxDimension * 0.55, maxDimension * 2.3));
  camera.updateProjectionMatrix();
  controls.update();
  resizeRenderer();

  try {
    if (!document.fullscreenElement) await viewport.requestFullscreen();
  } catch {
    vrStatus.textContent = 'VR preview active. Press Escape or Exit VR to return.';
  }
}

function exitDesktopVrPreview() {
  document.body.classList.remove('vr-preview-active');
  vrButton.textContent = 'Enter VR';
  vrStatus.textContent = immersiveSupported
    ? 'VR-ready model. Select Enter VR to open the immersive headset session.'
    : 'VR preview available. Open in Meta Quest Browser for controller and headset tracking.';
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  resizeRenderer();
}

async function enterImmersiveMode() {
  if (!modelRoot) return;
  if (document.body.classList.contains('vr-preview-active')) {
    exitDesktopVrPreview();
    return;
  }
  if (!navigator.xr) {
    enterDesktopVrPreview();
    return;
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (!supported) {
      enterDesktopVrPreview();
      return;
    }
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor', 'hand-tracking'],
    });
    await renderer.xr.setSession(session);
    vrStatus.textContent = 'VR active. Point a controller at the model and hold its trigger to move it.';
  } catch (error) {
    vrStatus.textContent = `Could not enter VR: ${error.message}`;
  }
}
vrButton.addEventListener('click', enterImmersiveMode);

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('vr-preview-active')) {
    exitDesktopVrPreview();
  }
});

async function detectImmersiveSupport() {
  if (!navigator.xr) {
    vrButton.textContent = 'Enter VR';
    vrButton.title = 'Enter desktop VR preview or immersive VR in a headset';
    if (!modelRoot?.userData.proceduralDemo) {
      vrStatus.textContent = 'VR preview is available. Meta Quest Browser provides full headset tracking.';
    }
  } else {
    try {
      immersiveSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      immersiveSupported = false;
    }
    if (!immersiveSupported) {
      vrButton.textContent = 'Enter VR';
      vrButton.title = 'Enter VR preview';
    } else {
      vrButton.textContent = 'Enter VR';
      vrButton.title = 'Enter immersive VR';
    }
  }
  vrButton.disabled = !modelRoot;
}

scene.add(new THREE.HemisphereLight('#d8e8d8', '#222b25', 2.2));
const keyLight = new THREE.DirectionalLight('#ffffff', 3.2);
keyLight.position.set(4, 6, 5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight('#a9ce9d', 1.3);
fillLight.position.set(-4, 2, -3);
scene.add(fillLight);
const grid = new THREE.GridHelper(12, 24, '#4b5a4d', '#26312a');
grid.position.y = -0.001;
scene.add(grid);

let modelRoot = null;
let activeUrls = [];
let undoHistory = [];
let redoHistory = [];
let syncingControls = false;
let immersiveSupported = false;
let vrTransformSnapshot = null;

const inputs = [...document.querySelectorAll('[data-transform]')];
const materialColor = document.querySelector('#material-color');
const roughness = document.querySelector('#roughness');
const metalness = document.querySelector('#metalness');
const lockScale = document.querySelector('#lock-scale');
const editorButtons = [
  ...inputs,
  materialColor,
  roughness,
  metalness,
  lockScale,
  vrButton,
  document.querySelector('#reset-transform'),
  document.querySelector('#export-button'),
];

function resizeRenderer() {
  const bounds = viewport.getBoundingClientRect();
  const width = Math.max(bounds.width, 1);
  const height = Math.max(bounds.height, 1);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

new ResizeObserver(resizeRenderer).observe(viewport);
resizeRenderer();

function render() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

function enableEditor(enabled) {
  editorButtons.forEach((element) => { element.disabled = !enabled; });
  vrButton.disabled = !enabled;
  document.querySelector('#viewport-empty').hidden = enabled;
  document.querySelector('#export-button').disabled = !enabled;
  document.querySelector('#undo-button').disabled = !enabled || undoHistory.length === 0;
  document.querySelector('#redo-button').disabled = !enabled || redoHistory.length === 0;
  document.querySelector('#inspector-note').textContent = enabled
    ? immersiveSupported
      ? 'Changes apply locally. Export GLB to save an edited copy.'
      : 'VR preview available. Enter VR for fullscreen view or use Meta Quest Browser for headset controls.'
    : 'Import a model to enable editing controls.';
}

function materialsFor(root) {
  root.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    node.material = Array.isArray(node.material)
      ? node.material.map((material) => material.clone())
      : node.material.clone();
  });
}

function getState() {
  const materials = [];
  modelRoot.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    list.forEach((material, index) => {
      materials.push({
        id: `${node.uuid}:${index}`,
        color: material.color?.getHexString() ?? null,
        roughness: material.roughness ?? null,
        metalness: material.metalness ?? null,
      });
    });
  });
  return {
    position: modelRoot.position.toArray(),
    rotation: modelRoot.rotation.toArray(),
    scale: modelRoot.scale.toArray(),
    materials,
  };
}

function setInputValues(state) {
  syncingControls = true;
  for (const input of inputs) {
    const value = state[input.dataset.transform][Number(input.dataset.axis)];
    input.value = input.dataset.transform === 'rotation'
      ? String(Math.round(THREE.MathUtils.radToDeg(value) * 10) / 10)
      : String(Math.round(value * 1000) / 1000);
  }
  const firstMaterial = state.materials[0];
  if (firstMaterial?.color) materialColor.value = `#${firstMaterial.color}`;
  if (firstMaterial?.roughness !== null && firstMaterial?.roughness !== undefined) {
    roughness.value = String(firstMaterial.roughness);
    document.querySelector('#roughness-value').value = Number(firstMaterial.roughness).toFixed(2);
  }
  if (firstMaterial?.metalness !== null && firstMaterial?.metalness !== undefined) {
    metalness.value = String(firstMaterial.metalness);
    document.querySelector('#metalness-value').value = Number(firstMaterial.metalness).toFixed(2);
  }
  syncingControls = false;
}

function applyState(state) {
  modelRoot.position.fromArray(state.position);
  modelRoot.rotation.set(state.rotation[0], state.rotation[1], state.rotation[2], state.rotation[3]);
  modelRoot.scale.fromArray(state.scale);
  const savedMaterials = new Map(state.materials.map((entry) => [entry.id, entry]));
  modelRoot.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    list.forEach((material, index) => {
      const saved = savedMaterials.get(`${node.uuid}:${index}`);
      if (!saved) return;
      if (saved.color && material.color) material.color.set(`#${saved.color}`);
      if (saved.roughness !== null && 'roughness' in material) material.roughness = saved.roughness;
      if (saved.metalness !== null && 'metalness' in material) material.metalness = saved.metalness;
    });
  });
  setInputValues(state);
}

function refreshHistoryButtons() {
  const enabled = Boolean(modelRoot);
  document.querySelector('#undo-button').disabled = !enabled || undoHistory.length === 0;
  document.querySelector('#redo-button').disabled = !enabled || redoHistory.length === 0;
}

function commitEdit(update) {
  if (!modelRoot || syncingControls) return;
  undoHistory.push(getState());
  if (undoHistory.length > 80) undoHistory.shift();
  redoHistory = [];
  update();
  setInputValues(getState());
  refreshHistoryButtons();
}

function resetCamera(root) {
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z, 0.1);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(maxDimension * 1.2, maxDimension, maxDimension * 1.8));
  camera.near = Math.max(maxDimension / 1000, 0.001);
  camera.far = Math.max(maxDimension * 100, 100);
  camera.updateProjectionMatrix();
  controls.update();
}

function cleanOldModel() {
  if (!modelRoot) return;
  scene.remove(modelRoot);
  modelRoot.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const list = Array.isArray(node.material) ? node.material : [node.material];
      list.forEach((material) => material.dispose());
    }
  });
  activeUrls.forEach(URL.revokeObjectURL);
  activeUrls = [];
}

function loadModel(files) {
  const fileList = [...files];
  const modelFile = fileList.find((file) => /\.(glb|gltf)$/i.test(file.name));
  if (!modelFile) {
    document.querySelector('#inspector-note').textContent = 'Select a .glb or .gltf file to load a model.';
    return;
  }

  const fileByName = new Map(fileList.map((file) => [file.name.toLowerCase(), file]));
  const pendingUrls = [];
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    const cleanUrl = decodeURIComponent(url.split(/[?#]/)[0]);
    const basename = cleanUrl.split('/').pop().toLowerCase();
    const file = fileByName.get(basename);
    if (!file) return url;
    const objectUrl = URL.createObjectURL(file);
    pendingUrls.push(objectUrl);
    return objectUrl;
  });
  const loader = new GLTFLoader(manager);
  document.querySelector('#inspector-note').textContent = 'Loading model…';
  modelFile.arrayBuffer().then((data) => {
    loader.parse(data, '', (gltf) => {
      cleanOldModel();
      activeUrls = pendingUrls;
      modelRoot = gltf.scene;
      materialsFor(modelRoot);
      scene.add(modelRoot);
      undoHistory = [];
      redoHistory = [];
      enableEditor(true);
      setInputValues(getState());
      resetCamera(modelRoot);
      const meshes = [];
      modelRoot.traverse((node) => { if (node.isMesh) meshes.push(node); });
      const vertices = meshes.reduce((sum, mesh) => sum + (mesh.geometry.attributes.position?.count || 0), 0);
      document.querySelector('#model-name').textContent = modelFile.name.toUpperCase();
      document.querySelector('#model-stats').textContent = `${meshes.length} MESHES · ${vertices.toLocaleString()} VERTICES`;
      refreshHistoryButtons();
      document.querySelector('#export-button').disabled = false;
      vrButton.title = 'Enter immersive VR';
    }, (error) => {
      pendingUrls.forEach(URL.revokeObjectURL);
      document.querySelector('#inspector-note').textContent = `Could not load model: ${error.message || 'invalid GLB/GLTF file'}`;
    });
  }).catch((error) => {
    pendingUrls.forEach(URL.revokeObjectURL);
    document.querySelector('#inspector-note').textContent = `Could not read model: ${error.message}`;
  });
}

async function loadModelUrl(modelUrl) {
  document.querySelector('#inspector-note').textContent = 'Fetching generated GLB…';
  try {
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error(`Model download failed (${response.status})`);
    const blob = await response.blob();
    const file = new File([blob], 'generated-model.glb', { type: 'model/gltf-binary' });
    loadModel([file]);
  } catch (error) {
    document.querySelector('#inspector-note').textContent = `Could not fetch generated model: ${error.message}`;
  }
}

function makeProceduralModel(prompt) {
  const text = prompt.toLowerCase();
  const group = new THREE.Group();
  const addPart = (geometry, color, position, rotation = [0, 0, 0], materialOptions = {}) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.62, ...materialOptions });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    group.add(mesh);
  };

  if (/(house|home|building|cabin|hut)/.test(text)) {
    const haunted = /(horror|haunted|spooky|ghost|creepy)/.test(text);
    const wall = haunted ? '#39413b' : '#c9b99b';
    const roof = haunted ? '#202625' : '#604333';
    addPart(new THREE.BoxGeometry(3, 2.2, 2.5), wall, [0, 1.1, 0]);
    addPart(new THREE.ConeGeometry(2.45, 1.55, 4), roof, [0, 2.97, 0], [0, Math.PI / 4, 0]);
    addPart(new THREE.BoxGeometry(0.7, 1.3, 0.1), haunted ? '#211e20' : '#755238', [0, 0.65, 1.3]);
    const windowColor = haunted ? '#d69d4b' : '#b8d5c1';
    const windowMaterial = haunted ? { emissive: '#9c6124', emissiveIntensity: 0.55 } : {};
    for (const x of [-0.92, 0.92]) {
      addPart(new THREE.BoxGeometry(0.56, 0.62, 0.09), windowColor, [x, 1.48, 1.29], [0, 0, 0], windowMaterial);
      addPart(new THREE.BoxGeometry(0.07, 0.7, 0.12), roof, [x, 1.48, 1.35]);
      addPart(new THREE.BoxGeometry(0.64, 0.07, 0.12), roof, [x, 1.48, 1.35]);
    }
    addPart(new THREE.BoxGeometry(0.38, 0.9, 0.42), roof, [0.95, 3.35, -0.55]);
    addPart(new THREE.BoxGeometry(3.35, 0.16, 2.8), haunted ? '#272d2a' : '#7b6851', [0, 0.05, 0]);
  } else if (/(chair|seat|stool)/.test(text)) {
    addPart(new THREE.BoxGeometry(1.7, 0.16, 1.55), '#b6f26e', [0, 1.35, 0]);
    addPart(new THREE.BoxGeometry(1.7, 1.55, 0.14), '#627d4d', [0, 2.15, -0.7]);
    for (const x of [-0.66, 0.66]) {
      for (const z of [-0.58, 0.58]) addPart(new THREE.BoxGeometry(0.11, 1.25, 0.11), '#9aa89a', [x, 0.68, z]);
      addPart(new THREE.BoxGeometry(0.11, 0.78, 0.11), '#9aa89a', [x, 2.16, -0.7]);
    }
  } else if (/(car|vehicle|truck|auto)/.test(text)) {
    const body = text.includes('horror') ? '#7e3932' : '#a9bd73';
    addPart(new THREE.BoxGeometry(3.4, 0.72, 1.55), body, [0, 1.05, 0]);
    addPart(new THREE.BoxGeometry(1.75, 0.72, 1.35), '#51615d', [0.1, 1.72, -0.05]);
    for (const x of [-1.12, 1.12]) {
      for (const z of [-0.82, 0.82]) addPart(new THREE.CylinderGeometry(0.43, 0.43, 0.22, 16), '#25292a', [x, 0.58, z], [0, 0, Math.PI / 2]);
    }
    addPart(new THREE.BoxGeometry(0.3, 0.22, 0.12), '#f2d58a', [-1.72, 1.15, 0.48]);
    addPart(new THREE.BoxGeometry(0.3, 0.22, 0.12), '#f2d58a', [-1.72, 1.15, -0.48]);
  } else if (/(tree|pine|forest|fir)/.test(text)) {
    addPart(new THREE.CylinderGeometry(0.2, 0.32, 2.2, 10), '#71523c', [0, 1.1, 0]);
    for (let layer = 0; layer < 3; layer += 1) {
      addPart(new THREE.ConeGeometry(1.25 - layer * 0.22, 1.8, 10), layer === 1 ? '#668353' : '#526e47', [0, 2.05 + layer * 0.8, 0]);
    }
  } else if (/(dog|cat|animal|horse|lion|wolf|elephant|deer|bear)/.test(text)) {
    addPart(new THREE.SphereGeometry(0.82, 20, 14), '#7c5a40', [0, 1.15, 0], [0, 0, Math.PI / 2]);
    addPart(new THREE.SphereGeometry(0.55, 18, 12), '#8f704f', [1.12, 1.55, 0]);
    for (const x of [-0.34, 0.34]) {
      addPart(new THREE.CylinderGeometry(0.13, 0.16, 0.95, 10), '#7c5a40', [x, 0.45, 0.48]);
      addPart(new THREE.CylinderGeometry(0.13, 0.16, 0.95, 10), '#7c5a40', [x, 0.45, -0.48]);
    }
    addPart(new THREE.ConeGeometry(0.16, 0.42, 10), '#5b4637', [1.58, 1.65, 0], [0, 0, -Math.PI / 2]);
  } else if (/(mountain|hill|rock|terrain|volcano)/.test(text)) {
    addPart(new THREE.ConeGeometry(2.5, 4.1, 7), '#667269', [0, 2.05, 0]);
    addPart(new THREE.ConeGeometry(0.95, 1.55, 7), '#d5ddd2', [0, 3.32, 0]);
    addPart(new THREE.ConeGeometry(1.55, 2.2, 7), '#526157', [-1.7, 1.1, -0.7]);
    addPart(new THREE.ConeGeometry(1.35, 1.9, 7), '#4d5d52', [1.75, 0.95, -0.5]);
    addPart(new THREE.CylinderGeometry(2.8, 3.1, 0.12, 14), '#6f6854', [0, 0.06, 0]);
  } else if (/(teapot|kettle|pot)/.test(text)) {
    const glaze = text.includes('blue') ? '#5d8fa8' : text.includes('red') ? '#a64c3c' : '#537a5b';
    addPart(new THREE.SphereGeometry(0.92, 24, 16), glaze, [0, 1.05, 0], [0, 0, 0], { roughness: 0.28 });
    addPart(new THREE.CylinderGeometry(0.54, 0.62, 0.16, 24), '#d2ded0', [0, 1.97, 0]);
    addPart(new THREE.SphereGeometry(0.16, 16, 12), '#d2ded0', [0, 2.1, 0]);
    addPart(new THREE.CylinderGeometry(0.12, 0.26, 0.85, 16), glaze, [0, 1.35, 0.95], [Math.PI / 2, 0, 0]);
    addPart(new THREE.TorusGeometry(0.56, 0.09, 12, 24), '#d2ded0', [0.95, 1.1, 0], [0, Math.PI / 2, 0]);
  } else {
    addPart(new THREE.BoxGeometry(1.6, 1.6, 1.6), '#b6f26e', [0, 0.8, 0]);
    addPart(new THREE.SphereGeometry(0.56, 20, 14), '#728c6a', [0, 1.9, 0]);
    addPart(new THREE.CylinderGeometry(0.13, 0.13, 0.8, 12), '#a3b09e', [0.6, 2.6, 0]);
  }

  group.userData.proceduralDemo = true;
  group.userData.prompt = prompt;
  return group;
}

function showProceduralModel(prompt) {
  cleanOldModel();
  modelRoot = makeProceduralModel(prompt);
  materialsFor(modelRoot);
  scene.add(modelRoot);
  undoHistory = [];
  redoHistory = [];
  enableEditor(true);
  setInputValues(getState());
  resetCamera(modelRoot);
  document.querySelector('#model-name').textContent = 'LOCAL DEMO · NOT AI';
  document.querySelector('#model-stats').textContent = prompt.slice(0, 48).toUpperCase();
  document.querySelector('#inspector-note').textContent = 'Procedural local demo based on prompt keywords; not AI-generated. Export GLB to keep this model.';
  refreshHistoryButtons();
}

document.querySelector('#model-file').addEventListener('change', (event) => loadModel(event.target.files));

for (const input of inputs) {
  input.addEventListener('change', () => {
    const transform = input.dataset.transform;
    const axis = Number(input.dataset.axis);
    let value = Number(input.value);
    if (!Number.isFinite(value)) return;
    if (transform === 'rotation') value = THREE.MathUtils.degToRad(value);
    commitEdit(() => {
      if (transform === 'position') modelRoot.position.setComponent(axis, value);
      if (transform === 'rotation') modelRoot.rotation[['x', 'y', 'z'][axis]] = value;
      if (transform === 'scale') {
        if (lockScale.checked) modelRoot.scale.set(value, value, value);
        else modelRoot.scale.setComponent(axis, Math.max(value, 0.01));
      }
    });
  });
}

function updateMaterials(property, value) {
  commitEdit(() => {
    modelRoot.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      list.forEach((material) => {
        if (property === 'color' && material.color) material.color.set(value);
        if (property === 'roughness' && 'roughness' in material) material.roughness = value;
        if (property === 'metalness' && 'metalness' in material) material.metalness = value;
      });
    });
  });
}

materialColor.addEventListener('change', () => updateMaterials('color', materialColor.value));
roughness.addEventListener('input', () => {
  document.querySelector('#roughness-value').value = Number(roughness.value).toFixed(2);
});
roughness.addEventListener('change', () => updateMaterials('roughness', Number(roughness.value)));
metalness.addEventListener('input', () => {
  document.querySelector('#metalness-value').value = Number(metalness.value).toFixed(2);
});
metalness.addEventListener('change', () => updateMaterials('metalness', Number(metalness.value)));

document.querySelector('#reset-transform').addEventListener('click', () => {
  commitEdit(() => {
    modelRoot.position.set(0, 0, 0);
    modelRoot.rotation.set(0, 0, 0);
    modelRoot.scale.set(1, 1, 1);
  });
});

document.querySelector('#undo-button').addEventListener('click', () => {
  if (!modelRoot || undoHistory.length === 0) return;
  redoHistory.push(getState());
  applyState(undoHistory.pop());
  refreshHistoryButtons();
});
document.querySelector('#redo-button').addEventListener('click', () => {
  if (!modelRoot || redoHistory.length === 0) return;
  undoHistory.push(getState());
  applyState(redoHistory.pop());
  refreshHistoryButtons();
});

window.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault();
    document.querySelector('#undo-button').click();
  } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
    event.preventDefault();
    document.querySelector('#redo-button').click();
  }
});

document.querySelector('#export-button').addEventListener('click', () => {
  if (!modelRoot) return;
  document.querySelector('#inspector-note').textContent = 'Preparing GLB export…';
  new GLTFExporter().parse(modelRoot, (result) => {
    const blob = new Blob([result], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${document.querySelector('#model-name').textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'model'}.glb`;
    anchor.click();
    URL.revokeObjectURL(url);
    document.querySelector('#inspector-note').textContent = 'GLB exported. Your original file is unchanged.';
  }, (error) => {
    document.querySelector('#inspector-note').textContent = `Export failed: ${error.message || 'unsupported material or extension'}`;
  }, { binary: true });
});

const dropOverlay = document.querySelector('#drop-overlay');
viewport.addEventListener('dragenter', (event) => { event.preventDefault(); dropOverlay.hidden = false; });
viewport.addEventListener('dragover', (event) => event.preventDefault());
viewport.addEventListener('dragleave', (event) => {
  if (!viewport.contains(event.relatedTarget)) dropOverlay.hidden = true;
});
viewport.addEventListener('drop', (event) => {
  event.preventDefault();
  dropOverlay.hidden = true;
  loadModel(event.dataTransfer.files);
});

enableEditor(false);
void detectImmersiveSupport();
const savedModelUrl = sessionStorage.getItem('virtucraft-model-url');
const proceduralPrompt = sessionStorage.getItem('virtucraft-procedural-prompt');
const queryPrompt = new URLSearchParams(window.location.search).get('prompt');
if (new URLSearchParams(window.location.search).get('mode') === 'procedural' && (proceduralPrompt || queryPrompt)) {
  const prompt = proceduralPrompt || queryPrompt;
  sessionStorage.removeItem('virtucraft-procedural-prompt');
  showProceduralModel(prompt);
} else if (savedModelUrl) {
  void loadModelUrl(savedModelUrl);
}
