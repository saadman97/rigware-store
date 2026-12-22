// The 3D Nanocore in "Every angle". Units are millimetres. The front face is at z = 0,
// the body runs back to z = -DEPTH, and the ports are on the top (y = 27.75).
// Proportions were measured from the product photos and the published size.
import * as THREE from "./vendor/three.js";

const WIDTH = 90.5;
const HEIGHT = 55.5;
const DEPTH = 28;
const TOP = HEIGHT / 2;
const BEVEL = 0.8;

const standard = (color, roughness = 0.55, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const white = standard("#f3f3f3", 0.5);
const plate = standard("#dedede", 0.6);
const groove = standard("#9c9c9c", 0.7);
const grey = standard("#73736f", 0.5);
const metal = standard("#c4c4c4", 0.28, 0.9);
const rubber = standard("#2c2c2e", 0.85);
const glass = standard("#020202", 0.3);
glass.envMapIntensity = 0.25;
const dark = new THREE.MeshBasicMaterial({ color: "#050505", side: THREE.DoubleSide });

const roundRect = (target, w, h, r, x = 0, y = 0) => {
  const [l, t, b, k] = [x - w / 2, y + h / 2, y - h / 2, x + w / 2];
  target.moveTo(l + r, b).lineTo(k - r, b).absarc(k - r, b + r, r, -Math.PI / 2, 0)
    .lineTo(k, t - r).absarc(k - r, t - r, r, 0, Math.PI / 2)
    .lineTo(l + r, t).absarc(l + r, t - r, r, Math.PI / 2, Math.PI)
    .lineTo(l, b + r).absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5);
  return target;
};
const rect = (...size) => roundRect(new THREE.Shape(), ...size);
const circle = (x, y, r) => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true);

const ports = [
  { x: -36.2, z: -13, r: 1.9 },
  { x: -22.1, z: -16, r: 5.2, jack: true },
  { x: -4.7, z: -16, r: 5.2, jack: true },
];
const usb = { x: 12.1, z: -12, w: 9, h: 3.1 };

function build(texture) {
  const device = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    device.add(mesh);
    return mesh;
  };
  const flat = (shape, material, z) => add(new THREE.ShapeGeometry(shape, 24), material, 0, 0, z);
  const picture = (name, w, h, options) =>
    [new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture(name), toneMapped: false, ...options })];

  // Body. The flat strip along the top is left out, then filled by a plate with real holes.
  const radius = 5.2;
  const strip = WIDTH / 2 - radius;
  const body = new THREE.ExtrudeGeometry(rect(WIDTH - BEVEL * 2, HEIGHT - BEVEL * 2, radius - BEVEL), {
    depth: DEPTH - BEVEL * 2, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 5, curveSegments: 16,
  }).translate(0, 0, -DEPTH + BEVEL);
  const kept = { position: [], normal: [] };
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const inStrip = [i, i + 1, i + 2].every((v) => p.getY(v) > TOP - 0.001 && Math.abs(p.getX(v)) < strip + 0.01);
    if (inStrip) continue;
    for (const name of ["position", "normal"]) kept[name].push(...body.attributes[name].array.slice(i * 3, i * 3 + 9));
  }
  const shell = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) shell.setAttribute(name, new THREE.Float32BufferAttribute(kept[name], 3));
  add(shell, white);

  // A hair larger than the gap, so no light shows through the seam.
  const top = rect(strip * 2 + 0.1, DEPTH - BEVEL * 2 + 0.1, 0.001, 0, DEPTH / 2);
  ports.forEach(({ x, z, r }) => top.holes.push(circle(x, -z, r)));
  top.holes.push(roundRect(new THREE.Path(), usb.w, usb.h, usb.h / 2 - 0.01, usb.x, -usb.z));
  add(new THREE.ShapeGeometry(top, 32).rotateX(-Math.PI / 2), white, 0, TOP, 0).castShadow = false;

  // Ports
  for (const { x, z, r, jack } of ports) {
    const wall = jack ? [[3.5, -14], [3.5, -2.2]] : [[r, -10], [r, 0]];
    add(new THREE.LatheGeometry([[0, wall[0][1]], ...wall].map((v) => new THREE.Vector2(...v)), 40), dark, x, TOP, z);
    if (jack) {
      const ring = [[3.5, -2.2], [3.6, -1.9], [4.6, -0.5], [4.8, 0.12], [5.2, 0.12], [5.35, 0]];
      const mesh = add(new THREE.LatheGeometry(ring.map((v) => new THREE.Vector2(...v)), 64), metal.clone(), x, TOP, z);
      mesh.material.side = THREE.DoubleSide;
      mesh.castShadow = mesh.receiveShadow = false;
    }
  }
  const socket = new THREE.ExtrudeGeometry(rect(usb.w, usb.h, usb.h / 2 - 0.01), { depth: 6, bevelEnabled: false, curveSegments: 12 });
  add(socket.rotateX(Math.PI / 2), [dark, metal.clone()], usb.x, TOP - 0.02, usb.z).material[1].side = THREE.DoubleSide;
  // The front cap of that extrusion would close the opening, so sink a tongue and hide the cap.
  device.children.at(-1).geometry.groups.splice(0, 1, { start: socket.groups[0].count / 2, count: socket.groups[0].count / 2, materialIndex: 0 });
  add(new THREE.ExtrudeGeometry(rect(6.6, 0.7, 0.1), { depth: 4, bevelEnabled: false }).rotateX(Math.PI / 2), grey, usb.x, TOP - 1, usb.z);
  add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 20), groove, 4.4, TOP, -12);
  add(new THREE.CylinderGeometry(3, 3.1, 0.5, 40), grey, 27, TOP + 0.2, -12);
  add(new THREE.LatheGeometry([[0, 1.9], [2.3, 1.9], [2.6, 1.75], [2.75, 1.4], [2.75, 0]].map((v) => new THREE.Vector2(...v)), 40), grey, 27, TOP, -12);
  const topLabels = add(...picture("model-top", WIDTH, 28, { transparent: true }), 0, TOP + 0.03, -14);
  topLabels.rotation.set(-Math.PI / 2, 0, Math.PI);

  // Front
  const line = rect(86.6, 51.6, 4);
  line.holes.push(roundRect(new THREE.Path(), 86, 51, 3.7));
  flat(rect(86.2, 51.2, 3.8), plate, 0.02);
  flat(line, groove, 0.04);
  add(new THREE.ExtrudeGeometry(rect(58.7, 46.3, 1.3, -11.6, 0.3), { depth: 0.15, bevelEnabled: false }), glass);
  add(...picture("screen-candy", 52.9, 39.3), -11.85, 0.25, 0.17);
  add(...picture("model-front", 20, 14, { transparent: true }), 34, -0.4, 0.06);
  for (const y of [15.7, -14.9]) {
    flat(new THREE.Shape().absarc(21.8, y, 1.5, 0, Math.PI * 2), groove, 0.05);
    flat(new THREE.Shape().absarc(21.86, y - 0.06, 1.38, 0, Math.PI * 2), white, 0.06);
    // Knob: a wide foot, then a cap with cut grooves.
    const foot = [[7.8, 0], [7.8, 0.9], [7.5, 1.25], [6, 1.3]].map((v) => new THREE.Vector2(...v));
    add(new THREE.LatheGeometry(foot, 64).rotateX(Math.PI / 2), grey, 33.6, y);
    const cap = new THREE.Shape();
    const teeth = 26;
    for (let i = 0; i < teeth; i++) {
      [[0, 6.35], [0.62, 6.35], [0.66, 5.95], [0.96, 5.95]].forEach(([step, r], k) => {
        const a = ((i + step) / teeth) * Math.PI * 2;
        cap[i || k ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
      });
    }
    add(new THREE.ExtrudeGeometry(cap, { depth: 6.6, bevelEnabled: false }), grey, 33.6, y, 1.2);
    const lid = [[6.35, 7.4], [6.35, 8.2], [6.2, 8.5], [5.9, 8.65], [0, 8.65]].map((v) => new THREE.Vector2(...v));
    add(new THREE.LatheGeometry(lid, 64).rotateX(Math.PI / 2), grey, 33.6, y);
  }

  // Base: the straightened rear photo, with raised rubber feet over the ones in the picture.
  const base = rect(88.1, 53.1, 4.2);
  const baseGeometry = new THREE.ShapeGeometry(base, 16);
  const uv = baseGeometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 88.5 + 0.5, uv.getY(i) / 53.5 + 0.5);
  add(baseGeometry.rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: texture("model-base"), roughness: 0.8 }), 0, 0, -DEPTH - 0.03);
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      const at = (x, y) => [sx * (43.9 - x), sy * (26.4 - y)];
      const foot = new THREE.Shape().moveTo(...at(4, 0)).lineTo(...at(15.2, 0)).lineTo(...at(15.2, 7)).lineTo(...at(5.8, 7))
        .lineTo(...at(5.8, 17)).lineTo(...at(0, 17)).lineTo(...at(0, 4)).quadraticCurveTo(...at(0, 0), ...at(4, 0));
      add(new THREE.ExtrudeGeometry(foot, { depth: 0.8, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 2 }), rubber, 0, 0, -DEPTH - 0.9);
    }
  }
  return device;
}

const rad = Math.PI / 180;
// Same order as the small pictures: front right, front left, front, rear. [turn, tilt]
const angles = [[32, 30], [-35, 27], [0, 0], [180, 38]];

/** Draws the model into the `.view` inside `box`; dragging works anywhere on `box`. Calls `onAngle(n)` with the matching picture, or -1 after a free turn. */
export async function start(box, onAngle) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const loader = new THREE.TextureLoader();
  const loading = [];
  const texture = (name) => {
    let map;
    loading.push(new Promise((done, fail) => { map = loader.load(`img/${name}.webp`, done, undefined, fail); }));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return map;
  };
  const device = build(texture);
  await Promise.all(loading);

  const scene = new THREE.Scene();
  device.position.z = DEPTH / 2 - 3;
  scene.add(device);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.62;
  // The light travels with the camera, so every side is lit when it faces you.
  const camera = new THREE.PerspectiveCamera(24, 1, 10, 1000);
  const sun = new THREE.DirectionalLight("#fff", 1.35);
  sun.position.set(-50, 110, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.3;
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 10, far: 500 });
  camera.add(sun);
  scene.add(camera, sun.target);

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const now = { turn: angles[0][0] - (calm ? 0 : 70), tilt: angles[0][1] };
  const goal = { turn: angles[0][0], tilt: angles[0][1] };
  let frame = 0;
  let distance = 300;
  const draw = () => {
    frame = 0;
    const left = Math.abs(goal.turn - now.turn) + Math.abs(goal.tilt - now.tilt);
    const pace = calm || left < 0.05 ? 1 : 0.12;
    now.turn += (goal.turn - now.turn) * pace;
    now.tilt += (goal.tilt - now.tilt) * pace;
    const [a, b] = [now.turn * rad, now.tilt * rad];
    const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
    // Step back when a long side points at the camera, so no corner leaves the frame.
    let far = distance;
    for (const x of [-46, 46]) {
      for (const y of [-28.5, 28.5]) {
        for (const z of [-18, 20]) {
          const flat = x * sa + z * ca;
          const [across, up, near] = [x * ca - z * sa, y * cb - flat * sb, flat * cb + y * sb];
          far = Math.max(far, near + (Math.max(Math.abs(up), Math.abs(across) / camera.aspect) * 1.12) / Math.tan(12 * rad));
        }
      }
    }
    camera.position.set(sa * cb, sb, ca * cb).multiplyScalar(far);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (pace < 1) redraw();
  };
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  const canvas = renderer.domElement;
  const view = box.querySelector(".view");
  view.append(canvas);
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = view;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    distance = Math.max(88, 112 / camera.aspect) / 2 / Math.tan(12 * rad) + 20;
    redraw();
  }).observe(view);

  const turnBy = (turn, tilt) => {
    goal.turn += turn;
    goal.tilt = Math.min(88, Math.max(-88, goal.tilt + tilt));
    onAngle(-1);
    redraw();
  };
  // Dragging sideways turns the device. On touch screens, up and down still scrolls the page.
  let last = null;
  box.addEventListener("pointerdown", (e) => {
    if (e.button || last) return;
    last = { id: e.pointerId, x: e.clientX, y: e.clientY };
    box.setPointerCapture(e.pointerId);
    box.classList.add("held");
  });
  box.addEventListener("pointermove", (e) => {
    if (e.pointerId !== last?.id) return;
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
    Object.assign(last, { x: e.clientX, y: e.clientY });
    if (dx || dy) turnBy(-dx * 0.5, dy * 0.5);
  });
  for (const type of ["pointerup", "pointercancel"]) {
    box.addEventListener(type, (e) => {
      if (e.pointerId !== last?.id) return;
      last = null;
      box.classList.remove("held");
    });
  }
  box.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }[e.key];
    if (!step) return;
    e.preventDefault();
    turnBy(...step);
  });

  return {
    /** Turns to the angle of picture n, the short way round. */
    show(n) {
      const [turn, tilt] = angles[n];
      goal.turn = turn + Math.round((goal.turn - turn) / 360) * 360;
      goal.tilt = tilt;
      onAngle(n);
      redraw();
    },
  };
}
