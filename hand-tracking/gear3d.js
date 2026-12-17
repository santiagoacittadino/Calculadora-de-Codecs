// 3D safety gear. World units are video pixels: x right, y up, z towards the camera.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// A real helmet can replace the built-in one: put a file at models/hardhat.glb.
// Any size or origin works, it is rescaled. If it comes in facing the wrong way, change turn (in degrees).
const HAT_MODEL = { file: "models/hardhat.glb", width: 1.3, turn: 0, down: 0, forward: 0 };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---- Materials ----
function fabricTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const v = 70 + Math.random() * 130;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + (y % 8) / 4, y, 3, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

const std = options => new THREE.MeshStandardMaterial(options);
const physical = options => new THREE.MeshPhysicalMaterial(options);

function materials() {
  const fabric = fabricTexture();
  return {
    shell: physical({ color: 0xe9ebe8, roughness: .34, clearcoat: .8, clearcoatRoughness: .15, side: THREE.DoubleSide }),
    blue: physical({ color: 0x1456a8, roughness: .35 }),
    red: physical({ color: 0xa8151b, roughness: .35, clearcoat: .6 }),
    black: std({ color: 0x17181a, roughness: .55 }),
    foam: std({ color: 0x101012, roughness: .95 }),
    metal: std({ color: 0x8a8f96, roughness: .3, metalness: .9 }),
    lens: physical({ color: 0xbfe3f5, roughness: .04, clearcoat: 1, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5 }),
    knit: std({ color: 0xd9560f, roughness: .92, bumpMap: fabric, bumpScale: 4 }),
    nitrile: std({ color: 0x1d1e21, roughness: .62, bumpMap: fabric, bumpScale: 3, side: THREE.DoubleSide }),
    cuff: std({ color: 0x232428, roughness: .9, bumpMap: fabric, bumpScale: 5 })
  };
}

const mesh = (geometry, material, parent) => {
  const m = new THREE.Mesh(geometry, material);
  parent.add(m);
  return m;
};
const tube = (points, radius, material, parent) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, radius, 10), material, parent);

// Invisible shape that hides whatever goes behind the head
function occluder() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshBasicMaterial({ colorWrite: false }));
  m.renderOrder = -1;
  return m;
}

// ---- Head gear. Built in "face widths": 1 unit = distance between the sides of the face ----
function hardHat(M) {
  const hat = new THREE.Group();
  const RX = .64, RY = .6, RZ = .74;

  // dome: near-vertical walls, rounded top, raised centre section
  const wall = [new THREE.Vector2(1, 0)];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32 * Math.PI / 2;
    wall.push(new THREE.Vector2(Math.max(0, Math.cos(t)) ** .74, .07 + .93 * Math.sin(t)));
  }
  const dome = new THREE.LatheGeometry(wall, 128);
  const d = dome.attributes.position;
  for (let i = 0; i < d.count; i++) {
    const x = Math.abs(d.getX(i)), y = d.getY(i);
    const ridge = 1 - THREE.MathUtils.smoothstep(x, .27, .36);
    d.setY(i, y + .06 * ridge * THREE.MathUtils.smoothstep(y, .3, .75));
  }
  dome.computeVertexNormals();
  mesh(dome, M.shell, hat).scale.set(RX, RY, RZ);

  // rim all around, longer at the front to make the short visor
  const profile = [[.98, .05], [1.04, .04], [1.11, .008], [1.125, -.018], [1.11, -.034], [1.02, -.012], [.96, -.004]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const brim = new THREE.LatheGeometry(profile, 128);
  const p = brim.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    const front = Math.max(0, z / r) ** 6 * Math.max(0, r - .97) * 1.9;
    p.setZ(i, z + front);
    p.setY(i, p.getY(i) - front * .16);
  }
  brim.computeVertexNormals();
  mesh(brim, M.shell, hat).scale.set(RX, 1, RZ);

  // accessory slots on both sides
  for (const side of [-1, 1]) {
    mesh(new THREE.BoxGeometry(.045, .085, .19), M.shell, hat).position.set(side * RX * 1.01, .07, -.04);
    mesh(new THREE.BoxGeometry(.012, .035, .11), M.black, hat).position.set(side * (RX * 1.01 + .022), .07, -.04);
  }

  // inner suspension: headband, rear straps and adjustment ratchet
  const band = Array.from({ length: 33 }, (_, i) => {
    const a = Math.PI * (.42 + 1.16 * i / 32);
    return V(Math.sin(a) * .5, .03 - .1 * Math.max(0, -Math.cos(a)), Math.cos(a) * .6);
  });
  tube(band, .012, M.black, hat);
  for (const side of [-1, 1]) {
    tube([V(side * .5, .02, -.2), V(side * .42, -.34, -.52), V(side * .15, -.42, -.66)], .028, M.black, hat);
  }
  mesh(new THREE.BoxGeometry(.3, .14, .07), M.black, hat).position.set(0, -.42, -.68);
  mesh(new THREE.BoxGeometry(.17, .09, .02), M.blue, hat).position.set(0, -.42, -.725);
  return hat;
}

function earmuff(side, M) {
  const muff = new THREE.Group();
  const profile = [[0, -.09], [.12, -.085], [.175, -.055], [.19, 0], [.18, .045], [.14, .07], [0, .075]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const cup = mesh(new THREE.LatheGeometry(profile, 48), M.red, muff);
  cup.rotation.z = -side * Math.PI / 2;
  cup.scale.z = .8;
  cup.scale.x = 1.28;
  const cushion = mesh(new THREE.TorusGeometry(.14, .055, 20, 48), M.foam, muff);
  cushion.rotation.y = Math.PI / 2;
  cushion.scale.y = 1.3;
  cushion.scale.x = .8;
  cushion.position.x = -side * .095;
  const button = mesh(new THREE.CylinderGeometry(.04, .04, .03, 24), M.black, muff);
  button.rotation.z = Math.PI / 2;
  button.position.x = side * .085;
  return muff;
}

function headSet(M) {
  const root = new THREE.Group();
  const head = occluder();
  const hat = new THREE.Group();
  const builtIn = hardHat(M);
  hat.add(builtIn);
  hat.userData.builtIn = builtIn;
  const muffs = [-1, 1].map(side => earmuff(side, M));
  const arms = [-1, 1].map(() => new THREE.Group());

  const glasses = new THREE.Group();
  const lensPoint = (u, v) => {
    // u: -1..1 across the face, v: 0 top .. 1 bottom
    const top = .095 - .02 * u * u;
    const bottom = -.095 + .08 * Math.exp(-u * u * 45) + .03 * u ** 4;
    return V(u * .47, top + (bottom - top) * v, -.24 * u * u);
  };
  const lens = new THREE.PlaneGeometry(1, 1, 64, 10);
  const lp = lens.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const q = lensPoint(lp.getX(i) * 2, .5 - lp.getY(i));
    lp.setXYZ(i, q.x, q.y, q.z);
  }
  lens.computeVertexNormals();
  mesh(lens, M.lens, glasses);
  const across = v => Array.from({ length: 33 }, (_, i) => lensPoint(i / 16 - 1, v));
  tube(across(0), .017, M.black, glasses);
  tube(across(1), .006, M.black, glasses);
  for (const side of [-1, 1]) {
    tube([lensPoint(side, 0), V(side * .515, .075, -.34), V(side * .53, .05, -.6), V(side * .51, -.06, -.74)], .016, M.black, glasses);
  }

  root.add(head, hat, glasses, ...muffs, ...arms);

  function update(p, place) {
    const left = place(p[234]), right = place(p[454]), top = place(p[10]), chin = place(p[152]);
    const x = right.clone().sub(left);
    const width = x.length();
    if (x.x < 0) x.negate();
    x.normalize();
    const y = top.clone().sub(chin);
    y.addScaledVector(x, -y.dot(x)).normalize();
    const z = x.clone().cross(y);

    root.position.copy(left).add(right).multiplyScalar(.5);
    root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    root.scale.setScalar(width);

    const toHead = q => place(q).sub(root.position).applyQuaternion(root.quaternion.clone().invert()).divideScalar(width);
    const eyes = [33, 133, 362, 263].reduce((sum, i) => sum.add(toHead(p[i])), V()).divideScalar(4);
    const brow = toHead(p[105]).add(toHead(p[334])).multiplyScalar(.5);
    const brimY = brow.y + .115;
    const centre = brow.z + .13 - .74;

    hat.position.set(0, brimY, centre);
    hat.rotation.x = -.02;
    head.position.set(0, .03, centre + .04);
    head.scale.set(.49, brimY + .2, .55);
    glasses.position.set(0, eyes.y, eyes.z + .13);

    muffs.forEach((muff, i) => {
      const side = i ? 1 : -1;
      muff.position.set(side * .605, -.05, -.14);
      arms[i].clear();
    });
    [-1, 1].forEach((side, i) => {
      tube([V(side * .66, brimY + .05, centre - .04), V(side * .685, (brimY + .2) / 2, -.09), V(side * .675, .13, -.14)], .016, M.metal, arms[i]);
    });
  }

  // the arms are rebuilt each frame, so free the old geometry
  function updateAndClean(p, place) {
    for (const arm of arms) arm.children.forEach(c => c.geometry.dispose());
    update(p, place);
  }
  return { root, hat, update: updateAndClean };
}

// ---- Gloves. Radii are relative to the hand size (wrist to middle knuckle) ----
const FINGERS = [
  [[1, 2, 3, 4], [.215, .17, .14, .11]],
  [[5, 6, 7, 8], [.15, .13, .115, .095]],
  [[9, 10, 11, 12], [.155, .135, .12, .098]],
  [[13, 14, 15, 16], [.148, .128, .112, .093]],
  [[17, 18, 19, 20], [.135, .115, .1, .085]]
];
const PALM = [
  [0, 1, .27, .215], [0, 5, .25, .16], [0, 9, .26, .165], [0, 13, .25, .155], [0, 17, .24, .14],
  [1, 5, .15, .14], [2, 5, .13, .12], [5, 9, .15, .155], [9, 13, .155, .148], [13, 17, .148, .135]
];

function glove(M) {
  const root = new THREE.Group();
  const ball = new THREE.SphereGeometry(1, 24, 16);

  // a capsule with a different radius at each end
  function bone(a, b, ra, rb, material) {
    const side = mesh(new THREE.CylinderGeometry(rb, ra, 1, 24, 1, true), material, root);
    const ends = [ra, rb].map(r => [mesh(ball, material, root), r]);
    return (points, size) => {
      const from = points[a], to = points[b];
      const direction = to.clone().sub(from);
      const length = direction.length();
      side.position.copy(from).add(to).multiplyScalar(.5);
      side.quaternion.setFromUnitVectors(UP, direction.divideScalar(length || 1));
      side.scale.set(size, length, size);
      ends.forEach(([end, r], i) => {
        end.position.copy(i ? to : from);
        end.scale.setScalar(r * size);
      });
    };
  }

  const bones = [];
  for (const [joints, radius] of FINGERS) {
    for (let i = 0; i < 3; i++) bones.push(bone(joints[i], joints[i + 1], radius[i], radius[i + 1], i === 2 ? M.nitrile : M.knit));
  }
  for (const [a, b, ra, rb] of PALM) bones.push(bone(a, b, ra, rb, M.knit));

  // flat surfaces that close the palm: knit underneath, black coating on the grip side
  const OUTLINE = [0, 1, 5, 9, 13, 17];
  const sheet = material => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(OUTLINE.length * 3), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([.5,0, 0,.3, 0,1, .35,1, .65,1, 1,1]), 2));
    geometry.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,5]);
    const m = mesh(geometry, material, root);
    m.frustumCulled = false;
    return m;
  };
  const back = sheet(M.knit), grip = sheet(M.nitrile);
  M.knit.side = THREE.DoubleSide;

  const cuff = mesh(new THREE.CylinderGeometry(1, 1.04, 1, 40, 1, true), M.cuff, root);
  const rim = mesh(new THREE.TorusGeometry(1.04, .07, 12, 40), M.cuff, root);

  function update(points, palmSign) {
    const size = Math.max(points[0].distanceTo(points[9]), points[5].distanceTo(points[17]) * 1.3);
    bones.forEach(place => place(points, size));

    const across = points[17].clone().sub(points[5]);
    const normal = points[5].clone().sub(points[0]).cross(points[17].clone().sub(points[0])).normalize().multiplyScalar(palmSign);
    // the coating rests just above the padding, whose thickness varies from joint to joint
    const RIDE = [.285, .23, .175, .18, .17, .155];
    [[back, () => -.05], [grip, i => RIDE[i]]].forEach(([m, offset]) => {
      const position = m.geometry.attributes.position;
      OUTLINE.forEach((joint, i) => {
        const q = points[joint].clone().addScaledVector(normal, offset(i) * size);
        position.setXYZ(i, q.x, q.y, q.z);
      });
      position.needsUpdate = true;
      m.geometry.computeVertexNormals();
    });

    const axis = points[0].clone().sub(points[9]).normalize();
    const x = across.addScaledVector(axis, -across.dot(axis)).normalize();
    const z = x.clone().cross(axis);
    const length = size * .42;
    cuff.position.copy(points[0]).addScaledVector(axis, length / 2);
    cuff.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, axis, z));
    cuff.scale.set(size * .29, length, size * .21);
    rim.position.copy(points[0]).addScaledVector(axis, length);
    rim.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z, axis.clone().negate()));
    rim.scale.set(size * .29, size * .21, size * .24);
  }
  return { root, update };
}

// Steadies the points: smooths small jitter, follows fast moves closely
function smoother() {
  let previous = [];
  return (sets, width) => (previous = sets.map((points, n) => points.map((q, i) => {
    const old = previous[n]?.[i];
    if (!old) return { ...q };
    const speed = Math.hypot(q.x - old.x, q.y - old.y) / width;
    const k = Math.min(1, .35 + speed * 30);
    return { x: old.x + (q.x - old.x) * k, y: old.y + (q.y - old.y) * k, z: old.z + (q.z - old.z) * k };
  })));
}

// Loads the optional helmet once and returns a fitted copy for each head
async function loadHat() {
  try {
    const { scene } = await new GLTFLoader().loadAsync(HAT_MODEL.file);
    const fitted = () => {
      const inner = scene.clone(true);
      inner.rotation.y = THREE.MathUtils.degToRad(HAT_MODEL.turn);
      const box = new THREE.Box3().setFromObject(inner);
      const size = box.getSize(V()), centre = box.getCenter(V());
      const outer = new THREE.Group();
      outer.add(inner);
      const k = HAT_MODEL.width / size.x;
      inner.position.set(-centre.x, -box.min.y, -centre.z).multiplyScalar(k);
      inner.scale.setScalar(k);
      outer.position.set(0, -.04 - HAT_MODEL.down, HAT_MODEL.forward);
      return outer;
    };
    return fitted;
  } catch {
    return null; // no file: keep the built-in helmet
  }
}

export function createGear() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 20000);
  camera.position.z = 8000;

  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .75;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-.5, 1, .8);
  scene.add(sun);

  const M = materials();
  const heads = [headSet(M), headSet(M)];
  const hands = Array.from({ length: 4 }, () => glove(M));
  scene.add(...[...heads, ...hands].map(o => o.root));

  loadHat().then(fitted => {
    if (!fitted) return;
    for (const set of heads) {
      const hat = set.hat;
      hat.remove(hat.userData.builtIn);
      hat.add(fitted());
    }
  });

  const smoothFaces = smoother(), smoothHands = smoother();
  const meter = document.createElement("canvas");
  meter.width = meter.height = 8;
  const metering = meter.getContext("2d", { willReadFrequently: true });
  let frame = 0;

  // Dim or brighten the gear to match the scene
  function matchLight(picture) {
    metering.drawImage(picture, 0, 0, 8, 8);
    const d = metering.getImageData(0, 0, 8, 8).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722;
    renderer.toneMappingExposure = Math.min(1.25, Math.max(.6, .5 + sum / 64 / 255));
  }

  // faces and handList hold points in picture pixels (y down). Returns a transparent canvas.
  function render(picture, faces, handList, sides, mirrored) {
    const { width, height } = picture;
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
      renderer.setSize(width, height, false);
      camera.right = width;
      camera.top = height;
      camera.updateProjectionMatrix();
    }
    if (frame++ % 15 === 0) matchLight(picture);

    const place = q => V(q.x, height - q.y, -q.z * width);
    const f = smoothFaces(faces, width), h = smoothHands(handList, width);
    heads.forEach((set, i) => {
      set.root.visible = i < f.length;
      if (i < f.length) set.update(f[i], place);
    });
    hands.forEach((set, i) => {
      set.root.visible = i < h.length;
      if (i < h.length) set.update(h[i].map(place), (sides[i] === "Right" ? -1 : 1) * (mirrored ? -1 : 1));
    });
    renderer.render(scene, camera);
    return renderer.domElement;
  }
  return { render };
}
