import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';

const container = document.querySelector('#landing-stage');
try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101513');
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(4.2, 3.2, 6.4);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.append(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 10;
  controls.target.set(0, 1.1, 0);

  scene.add(new THREE.HemisphereLight('#e4ede3', '#202922', 2.4));
  const keyLight = new THREE.DirectionalLight('#ffffff', 3.5);
  keyLight.position.set(4, 7, 5);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#b6f26e', 2.2);
  rimLight.position.set(-4, 3, -3);
  scene.add(rimLight);

  const chair = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: '#b6f26e', roughness: 0.42, metalness: 0.06 });
  const greenDark = new THREE.MeshStandardMaterial({ color: '#627d4d', roughness: 0.5, metalness: 0.08 });
  const metal = new THREE.MeshStandardMaterial({ color: '#9aa89a', roughness: 0.26, metalness: 0.72 });
  const addBox = (size, position, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chair.add(mesh);
  };
  addBox([1.7, 0.16, 1.55], [0, 1.35, 0], green);
  addBox([1.7, 1.55, 0.14], [0, 2.15, -0.7], greenDark);
  for (const x of [-0.66, 0.66]) {
    for (const z of [-0.58, 0.58]) addBox([0.11, 1.25, 0.11], [x, 0.68, z], metal);
    addBox([0.11, 0.78, 0.11], [x, 2.16, -0.7], metal);
  }
  for (const x of [-0.66, 0.66]) addBox([0.12, 0.12, 1.45], [x, 1.62, 0], metal);
  chair.position.y = -0.03;
  scene.add(chair);

  const floor = new THREE.GridHelper(12, 24, '#52644f', '#26312a');
  floor.position.y = 0.03;
  scene.add(floor);

  function resize() {
    const bounds = container.getBoundingClientRect();
    const width = Math.max(bounds.width, 1);
    const height = Math.max(bounds.height, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function animate() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
} catch (error) {
  container.textContent = `3D preview unavailable: ${error.message}`;
  container.classList.add('landing-stage-error');
}
