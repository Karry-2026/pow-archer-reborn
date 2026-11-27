/**
 * 美漫风格 3D 程序化模型库（基于 window.THREE，保持单 Draw Call + 均匀法线描边）
 */
import { getWeapon } from '../config/weapons.js';

const INK = 0x0a0a12;
const WHITE = 0xfff6e9;

export const OUTLINE_MAT = (() => {
  const T = window.THREE;
  return new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
})();

export function makeGradientMap() {
  const T = window.THREE;
  const data = new Uint8Array([54, 128, 206, 255]);
  const tex = new T.DataTexture(data, 4, 1, T.RedFormat);
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export function outlineGeo(geo, dist) {
  const g = geo.clone();
  const p = g.attributes.position;
  const nr = g.attributes.normal;
  if (!nr) return g;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) + nr.getX(i) * dist, p.getY(i) + nr.getY(i) * dist, p.getZ(i) + nr.getZ(i) * dist);
  }
  p.needsUpdate = true;
  return g;
}

export function mergeParts(parts) {
  const T = window.THREE;
  const pos = [];
  const nor = [];
  const col = [];
  const v = new T.Vector3();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const s = new T.Vector3();
  const m = new T.Matrix4();
  const c = new T.Color();

  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    v.set(p.x || 0, p.y || 0, p.z || 0);
    e.set(p.rx || 0, p.ry || 0, p.rz || 0);
    q.setFromEuler(e);
    s.set(p.sx == null ? 1 : p.sx, p.sy == null ? 1 : p.sy, p.sz == null ? 1 : p.sz);
    m.compose(v, q, s);
    g.applyMatrix4(m);
    const pa = g.attributes.position.array;
    const na = g.attributes.normal ? g.attributes.normal.array : null;
    c.set(p.color);
    for (let j = 0; j < pa.length; j += 3) {
      pos.push(pa[j], pa[j + 1], pa[j + 2]);
      if (na) nor.push(na[j], na[j + 1], na[j + 2]);
      else nor.push(0, 1, 0);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}

const gSphere = (r, w = 10, h = 8) => new window.THREE.SphereGeometry(r, w, h);
const gIco = (r, d = 0) => new window.THREE.IcosahedronGeometry(r, d);
const gOcta = (r) => new window.THREE.OctahedronGeometry(r, 0);
const gCone = (r, h, seg = 6) => new window.THREE.ConeGeometry(r, h, seg);
const gBox = (w, h, d) => new window.THREE.BoxGeometry(w, h, d);
const gCyl = (rt, rb, h, seg = 10) => new window.THREE.CylinderGeometry(rt, rb, h, seg);

export function buildHeroModel(weaponId, GRAD) {
  const T = window.THREE;
  const w = getWeapon(weaponId);
  const body = w.bodyColor;
  const acc = w.accentColor;
  const P = [];

  if (weaponId === 'bomb') {
    P.push({ geo: gSphere(0.60, 16, 12), color: body, y: 0.76, sy: 1.02 });
    P.push({ geo: gCyl(0.57, 0.57, 0.12, 14), color: INK, y: 0.62 });
    P.push({ geo: gBox(0.22, 0.14, 0.10), color: 0xffe600, y: 0.62, z: 0.55 });
    P.push({ geo: gCyl(0.32, 0.40, 0.22, 12), color: acc, y: 1.16 });
  } else {
    P.push({ geo: gCyl(0.34, 0.53, 0.86, 14), color: body, y: 0.55 });
    P.push({ geo: gCyl(0.45, 0.48, 0.12, 14), color: INK, y: 0.44 });
    P.push({ geo: gBox(0.20, 0.13, 0.10), color: 0xffe600, y: 0.44, z: 0.45 });
    P.push({ geo: gCyl(0.39, 0.35, 0.14, 12), color: acc, y: 0.96 });
    P.push({ geo: gBox(0.56, 0.58, 0.08), color: acc, y: 0.64, z: -0.42, rx: 0.34 });
  }

  // 头、凶眉、赛璐珞高光与战靴
  P.push({ geo: gSphere(0.41, 16, 12), color: 0xfff0d0, y: 1.28 });
  P.push({ geo: gSphere(0.08, 8, 8), color: INK, x: -0.14, y: 1.31, z: 0.37 });
  P.push({ geo: gSphere(0.08, 8, 8), color: INK, x: 0.14, y: 1.31, z: 0.37 });
  P.push({ geo: gBox(0.16, 0.045, 0.06), color: INK, x: -0.14, y: 1.41, z: 0.37, rz: -0.26 });
  P.push({ geo: gBox(0.16, 0.045, 0.06), color: INK, x: 0.14, y: 1.41, z: 0.37, rz: 0.26 });
  P.push({ geo: gSphere(0.06, 6, 6), color: WHITE, x: -0.15, y: 1.58, z: 0.18 });
  P.push({ geo: gSphere(0.17, 10, 8), color: INK, x: -0.21, y: 0.13, z: 0.05 });
  P.push({ geo: gSphere(0.17, 10, 8), color: INK, x: 0.21, y: 0.13, z: 0.05 });

  if (weaponId === 'bow') {
    P.push({ geo: gCone(0.45, 0.36, 10), color: acc, y: 1.60, rx: -0.15, ry: 0.3 });
    P.push({ geo: gCyl(0.44, 0.46, 0.07, 14), color: INK, y: 1.44 });
    P.push({ geo: gIco(0.22), color: acc, x: -0.44, y: 0.88 });
    P.push({ geo: gIco(0.22), color: acc, x: 0.44, y: 0.88 });
    P.push({ geo: gCyl(0.11, 0.09, 0.56, 8), color: 0x4a2c6b, x: -0.20, y: 0.86, z: -0.42, rz: 0.32 });
    P.push({ geo: gCone(0.06, 0.14, 5), color: 0x00e5ff, x: -0.30, y: 1.18, z: -0.42, rz: 0.32 });
    P.push({ geo: gBox(0.11, 0.24, 0.13), color: INK, x: 0.68, y: 1.01, z: 0.22 });
    P.push({ geo: gBox(0.10, 0.48, 0.12), color: 0x4a2c6b, x: 0.68, y: 1.28, z: 0.16, rx: -0.48, rz: -0.22 });
    P.push({ geo: gBox(0.10, 0.48, 0.12), color: 0x4a2c6b, x: 0.68, y: 0.74, z: 0.16, rx: 0.48, rz: 0.22 });
    P.push({ geo: gBox(0.07, 0.22, 0.09), color: 0x00e5ff, x: 0.64, y: 1.50, z: 0.03, rx: -0.85 });
    P.push({ geo: gBox(0.07, 0.22, 0.09), color: 0x00e5ff, x: 0.64, y: 0.52, z: 0.03, rx: 0.85 });
    P.push({ geo: gBox(0.03, 1.02, 0.03), color: WHITE, x: 0.58, y: 1.01, z: -0.02 });
  } else if (weaponId === 'blade') {
    P.push({ geo: gSphere(0.44, 16, 12), color: acc, y: 1.33, sy: 0.76 });
    P.push({ geo: gBox(0.10, 0.24, 0.48), color: 0xffe600, y: 1.66, z: 0.04 });
    P.push({ geo: gCyl(0.52, 0.48, 0.09, 14), color: INK, y: 1.15 });
    P.push({ geo: gBox(0.32, 0.16, 0.30), color: 0x0f2c1e, x: -0.52, y: 0.94, rz: 0.22 });
    P.push({ geo: gBox(0.32, 0.16, 0.30), color: 0x0f2c1e, x: 0.52, y: 0.94, rz: -0.22 });
    P.push({ geo: gBox(0.08, 1.15, 0.08), color: 0x4a2c6b, x: -0.46, y: 1.32, z: -0.32, rz: 0.36 });
    P.push({ geo: gBox(0.48, 0.10, 0.14), color: 0xb6ff3c, x: -0.66, y: 1.86, z: -0.32, rz: -0.42 });
    P.push({ geo: gBox(0.08, 1.15, 0.08), color: 0x4a2c6b, x: 0.46, y: 1.32, z: -0.32, rz: -0.36 });
    P.push({ geo: gBox(0.48, 0.10, 0.14), color: 0xb6ff3c, x: 0.66, y: 1.86, z: -0.32, rz: 0.42 });
  } else if (weaponId === 'laser') {
    P.push({ geo: gCyl(0.30, 0.50, 0.10, 14), color: acc, y: 1.52 });
    P.push({ geo: gCyl(0.30, 0.32, 0.08, 14), color: w.glowColor, y: 1.60 });
    P.push({ geo: gCone(0.30, 0.56, 12), color: acc, y: 1.88, rx: -0.14 });
    P.push({ geo: gBox(0.56, 0.12, 0.08), color: INK, y: 1.34, z: 0.36 });
    P.push({ geo: gBox(0.44, 0.06, 0.05), color: w.glowColor, y: 1.34, z: 0.41 });
    P.push({ geo: gCyl(0.055, 0.055, 1.56, 8), color: 0x2f3b4a, x: 0.64, y: 0.92, z: 0.12 });
    P.push({ geo: gCyl(0.16, 0.16, 0.05, 12), color: 0xffe600, x: 0.64, y: 1.56, z: 0.12 });
    P.push({ geo: gOcta(0.20), color: w.glowColor, x: 0.64, y: 1.78, z: 0.12 });
  } else {
    P.push({ geo: gBox(0.50, 0.13, 0.09), color: 0x3a2a18, y: 1.33, z: 0.36 });
    P.push({ geo: gSphere(0.11, 10, 8), color: w.glowColor, x: -0.16, y: 1.33, z: 0.43 });
    P.push({ geo: gSphere(0.11, 10, 8), color: w.glowColor, x: 0.16, y: 1.33, z: 0.43 });
    P.push({ geo: gBox(0.58, 0.54, 0.34), color: 0x6d3a12, y: 0.80, z: -0.45 });
    P.push({ geo: gSphere(0.15, 8, 8), color: INK, x: -0.52, y: 0.64, z: 0.18 });
    P.push({ geo: gSphere(0.15, 8, 8), color: INK, x: 0.52, y: 0.64, z: 0.18 });
    P.push({ geo: gCyl(0.035, 0.035, 0.30, 6), color: INK, x: 0.18, y: 1.36, z: -0.42 });
    P.push({ geo: gOcta(0.11), color: 0xffc400, x: 0.18, y: 1.54, z: -0.42 });
  }

  const geo = mergeParts(P);
  const mat = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, vertexColors: true });
  const mesh = new T.Mesh(geo, mat);
  mesh.add(new T.Mesh(outlineGeo(geo, 0.036), OUTLINE_MAT));
  mesh.scale.setScalar(1.16);
  const g = new T.Group();
  g.add(mesh);
  return g;
}

export function buildEnemyGeos() {
  const blob = mergeParts([
    { geo: gSphere(0.56, 14, 10), color: 0x7b2ff7, y: 0.52, sy: 0.84 },
    { geo: gSphere(0.09, 6, 6), color: 0xd8b8ff, x: -0.18, y: 0.92, z: -0.08 },
    { geo: gSphere(0.21, 10, 8), color: WHITE, x: -0.19, y: 0.70, z: 0.40 },
    { geo: gSphere(0.21, 10, 8), color: WHITE, x: 0.19, y: 0.70, z: 0.40 },
    { geo: gSphere(0.10, 8, 8), color: INK, x: -0.19, y: 0.70, z: 0.56 },
    { geo: gSphere(0.10, 8, 8), color: INK, x: 0.19, y: 0.70, z: 0.56 },
    { geo: gBox(0.24, 0.06, 0.08), color: INK, x: -0.20, y: 0.91, z: 0.42, rz: -0.32 },
    { geo: gBox(0.24, 0.06, 0.08), color: INK, x: 0.20, y: 0.91, z: 0.42, rz: 0.32 },
    { geo: gCone(0.08, 0.50, 5), color: 0xff2e88, x: 0, y: 0.20, z: -0.45, rx: 1.48 },
    { geo: gCone(0.07, 0.44, 5), color: 0xff2e88, x: -0.30, y: 0.17, z: -0.36, rx: 1.18, rz: 0.44 },
    { geo: gCone(0.07, 0.44, 5), color: 0xff2e88, x: 0.30, y: 0.17, z: -0.36, rx: 1.18, rz: -0.44 }
  ]);

  const spiker = mergeParts([
    { geo: gOcta(0.48), color: 0x12a6c4, y: 0.62 },
    { geo: gBox(0.20, 0.24, 0.56), color: 0x0b4b63, y: 0.76, z: -0.04 },
    { geo: gCone(0.11, 0.48, 4), color: 0xffe600, x: -0.32, y: 0.88, rz: 0.9 },
    { geo: gCone(0.11, 0.48, 4), color: 0xffe600, x: 0.32, y: 0.88, rz: -0.9 },
    { geo: gCone(0.11, 0.48, 4), color: 0xffe600, x: -0.32, y: 0.38, rz: -0.9 },
    { geo: gCone(0.11, 0.48, 4), color: 0xffe600, x: 0.32, y: 0.38, rz: 0.9 },
    { geo: gCone(0.13, 0.48, 4), color: 0xffe600, y: 1.06 },
    { geo: gBox(0.50, 0.11, 0.11), color: INK, y: 0.66, z: 0.41 },
    { geo: gBox(0.11, 0.10, 0.06), color: 0xff2e88, x: -0.14, y: 0.66, z: 0.46 },
    { geo: gBox(0.11, 0.10, 0.06), color: 0xff2e88, x: 0.14, y: 0.66, z: 0.46 }
  ]);

  const chunk = mergeParts([
    { geo: gSphere(0.89, 16, 12), color: 0xffe600, y: 0.86, sy: 0.92 },
    { geo: gBox(0.70, 0.12, 0.16), color: INK, y: 1.45, z: 0.64, rx: 0.25 },
    { geo: gBox(0.66, 0.34, 0.36), color: INK, y: 1.05, z: 0.80 },
    { geo: gBox(0.10, 0.20, 0.10), color: WHITE, x: -0.21, y: 1.06, z: 0.99 },
    { geo: gBox(0.10, 0.16, 0.10), color: WHITE, x: 0.00, y: 1.03, z: 1.01 },
    { geo: gBox(0.10, 0.20, 0.10), color: WHITE, x: 0.21, y: 1.06, z: 0.99 },
    { geo: gSphere(0.17, 10, 8), color: 0xff3b30, x: -0.30, y: 1.30, z: 0.70 },
    { geo: gSphere(0.17, 10, 8), color: 0xff3b30, x: 0.30, y: 1.30, z: 0.70 },
    { geo: gSphere(0.08, 8, 8), color: INK, x: -0.30, y: 1.31, z: 0.84 },
    { geo: gSphere(0.08, 8, 8), color: INK, x: 0.30, y: 1.31, z: 0.84 },
    { geo: gSphere(0.21, 10, 8), color: 0x7b2ff7, x: -0.44, y: 0.11, z: 0.06 },
    { geo: gSphere(0.21, 10, 8), color: 0x7b2ff7, x: 0.44, y: 0.11, z: 0.06 }
  ]);

  const thrower = mergeParts([
    { geo: gCyl(0.32, 0.45, 0.82, 10), color: 0xff3b30, y: 0.42 },
    { geo: gCyl(0.41, 0.43, 0.10, 10), color: INK, y: 0.34 },
    { geo: gSphere(0.31, 14, 10), color: 0xff3b30, y: 1.02 },
    { geo: gSphere(0.095, 8, 8), color: WHITE, x: -0.11, y: 1.06, z: 0.25 },
    { geo: gSphere(0.095, 8, 8), color: WHITE, x: 0.11, y: 1.06, z: 0.25 },
    { geo: gSphere(0.052, 6, 6), color: INK, x: -0.11, y: 1.06, z: 0.32 },
    { geo: gSphere(0.052, 6, 6), color: INK, x: 0.11, y: 1.06, z: 0.32 },
    { geo: gBox(0.13, 0.44, 0.13), color: 0x8a1a12, x: 0.37, y: 0.72, z: 0.10, rz: -0.25 },
    { geo: gSphere(0.17, 10, 8), color: 0xffe600, x: 0.45, y: 0.98, z: 0.15 },
    { geo: gCone(0.36, 0.30, 8), color: 0xff2e88, y: 1.34, rz: 0.18 }
  ]);

  return { blob, spiker, chunk, thrower };
}

export function buildBossModel(kind, GRAD) {
  const T = window.THREE;
  const g = new T.Group();
  const P = [];
  if (kind === 'maw') {
    P.push({ geo: gSphere(1.75, 16, 12), color: 0x4b126b, y: 1.25, sy: 0.78 });
    P.push({ geo: gBox(1.55, 0.70, 0.85), color: INK, y: 1.25, z: 1.28 });
    P.push({ geo: gBox(1.42, 0.45, 0.75), color: 0xff3b30, y: 1.18, z: 1.36 });
    for (let i = -3; i <= 3; i++) {
      P.push({ geo: gCone(0.14, 0.36, 4), color: WHITE, x: i * 0.20, y: 1.48, z: 1.65, rx: Math.PI });
    }
    P.push({ geo: gSphere(0.34, 10, 8), color: 0xffe600, x: -0.78, y: 1.95, z: 0.95 });
    P.push({ geo: gSphere(0.34, 10, 8), color: 0xffe600, x: 0.78, y: 1.95, z: 0.95 });
    P.push({ geo: gSphere(0.15, 8, 8), color: INK, x: -0.78, y: 1.98, z: 1.23 });
    P.push({ geo: gSphere(0.15, 8, 8), color: INK, x: 0.78, y: 1.98, z: 1.23 });
  } else {
    P.push({ geo: gOcta(1.55), color: 0x24134d, y: 1.80 });
    P.push({ geo: gSphere(0.55, 12, 10), color: 0xff2e88, y: 1.85, z: 1.10 });
    P.push({ geo: gSphere(0.24, 10, 8), color: INK, y: 1.85, z: 1.56 });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      P.push({ geo: gBox(0.26, 0.26, 2.2), color: 0x12a6c4, x: Math.cos(a) * 1.9, y: 1.70, z: Math.sin(a) * 1.9, ry: -a });
      P.push({ geo: gCone(0.24, 0.60, 5), color: 0xffe600, x: Math.cos(a) * 2.9, y: 1.70, z: Math.sin(a) * 2.9, rz: Math.PI / 2, ry: -a });
    }
  }
  const geo = mergeParts(P);
  const mat = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, vertexColors: true });
  const mesh = new T.Mesh(geo, mat);
  mesh.add(new T.Mesh(outlineGeo(geo, 0.06), OUTLINE_MAT));
  g.add(mesh);

  const shield = new T.Mesh(
    new T.SphereGeometry(2.6, 18, 14),
    new T.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.26, wireframe: true })
  );
  shield.position.y = 1.4;
  shield.visible = false;
  g.add(shield);
  g.userData.shield = shield;
  return g;
}
