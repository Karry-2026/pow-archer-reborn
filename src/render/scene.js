/**
 * Three.js 美漫 3D 渲染桥接层（只读 GameState，消费 state.events 驱动视觉）
 */
import { ARENA_RADIUS, ENEMY_KEYS, ENEMY_TYPES } from '../config/waves.js';
import { getWeapon } from '../config/weapons.js';
import {
  OUTLINE_MAT,
  makeGradientMap,
  outlineGeo,
  buildHeroModel,
  buildEnemyGeos,
  buildBossModel
} from './models.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

function makeFloorTex(maxAniso) {
  const T = window.THREE;
  const S = 2048;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  const c = S / 2;

  g.fillStyle = '#c8deee';
  g.fillRect(0, 0, S, S);

  // 放射线构图
  g.save();
  g.translate(c, c);
  for (let i = 0; i < 48; i++) {
    g.rotate(TAU / 48);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, S * 0.56);
    g.strokeStyle = i % 2 ? 'rgba(92,150,198,.085)' : 'rgba(232,244,254,.17)';
    g.lineWidth = i % 2 ? 20 : 42;
    g.stroke();
  }
  g.restore();

  // 战术地砖网格 + 十字标
  const step = 128;
  g.strokeStyle = 'rgba(44,92,136,.11)';
  g.lineWidth = 2;
  for (let gx = step; gx < S; gx += step) {
    g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, S); g.stroke();
    g.beginPath(); g.moveTo(0, gx); g.lineTo(S, gx); g.stroke();
  }
  g.strokeStyle = 'rgba(26,56,88,.20)';
  g.lineWidth = 2.5;
  for (let cy = step; cy < S; cy += step * 2) {
    for (let cx = step; cx < S; cx += step * 2) {
      g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy + 9); g.stroke();
    }
  }

  // Ben-Day 印刷网点
  g.fillStyle = 'rgba(58,112,160,.115)';
  for (let y = 12; y < S; y += 20) {
    const off = (Math.floor(y / 20) % 2) * 10;
    for (let x = off; x < S; x += 20) {
      const dx = x - c;
      const dy = y - c;
      const rr = Math.sqrt(dx * dx + dy * dy) / c;
      if (rr > 0.16 && rr < 0.96) {
        g.beginPath();
        g.arc(x, y, 1.6 + rr * 1.4, 0, TAU);
        g.fill();
      }
    }
  }

  // 同心刻度环
  [140, 290, 460, 650, 845, 955].forEach((rad, idx) => {
    g.save();
    g.beginPath();
    if (idx % 2 === 1) g.setLineDash([22, 16]);
    g.arc(c, c, rad, 0, TAU);
    g.strokeStyle = idx === 5 ? 'rgba(18,36,62,.36)' : (idx % 2 === 0 ? 'rgba(255,255,255,.34)' : 'rgba(34,76,116,.18)');
    g.lineWidth = idx === 5 ? 7 : 3;
    g.stroke();
    g.restore();
  });

  // 中央靶标
  g.save();
  g.translate(c, c);
  g.beginPath();
  for (let sp = 0; sp < 16; sp++) {
    const sa = (sp / 16) * TAU;
    const sr = sp % 2 === 0 ? 66 : 34;
    if (sp === 0) g.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
    else g.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
  }
  g.closePath();
  g.fillStyle = 'rgba(255,46,136,.12)';
  g.fill();
  g.strokeStyle = 'rgba(26,48,78,.24)';
  g.lineWidth = 3;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 16, 0, TAU);
  g.fillStyle = 'rgba(255,46,136,.28)';
  g.fill();
  g.restore();

  const tex = new T.CanvasTexture(cv);
  tex.anisotropy = Math.min(8, maxAniso || 4);
  return tex;
}

export function createRendererBridge(canvas, fxEl, flashEl, sfx) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0xa9cbe4, 1);

  const scene = new T.Scene();
  scene.fog = new T.Fog(0xc4def2, 62, 108);
  const camera = new T.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 220);

  const hemi = new T.HemisphereLight(0xffffff, 0x8bb6dd, 0.88);
  scene.add(hemi);
  const dir = new T.DirectionalLight(0xfff6e5, 1.24);
  dir.position.set(-18, 34, 14);
  scene.add(dir);
  const rim = new T.DirectionalLight(0xff8ec4, 0.42);
  rim.position.set(20, 12, -22);
  scene.add(rim);

  const GRAD = makeGradientMap();
  const _dm = new T.Object3D();

  // ── 竞技场 ──
  const world = new T.Group();
  scene.add(world);
  {
    const ftex = makeFloorTex(renderer.capabilities.getMaxAnisotropy());
    const floor = new T.Mesh(
      new T.CircleGeometry(ARENA_RADIUS + 3, 96),
      new T.MeshBasicMaterial({ map: ftex })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    world.add(floor);

    const bRing = new T.Mesh(
      new T.RingGeometry(ARENA_RADIUS - 0.28, ARENA_RADIUS + 0.26, 96),
      new T.MeshBasicMaterial({ color: 0x0a0a12, side: T.DoubleSide })
    );
    bRing.rotation.x = -Math.PI / 2;
    bRing.position.y = 0.015;
    world.add(bRing);

    const yRing = new T.Mesh(
      new T.RingGeometry(ARENA_RADIUS - 0.54, ARENA_RADIUS - 0.34, 96),
      new T.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.65, side: T.DoubleSide })
    );
    yRing.rotation.x = -Math.PI / 2;
    yRing.position.y = 0.012;
    world.add(yRing);

    const rockGeo = new T.IcosahedronGeometry(1, 0);
    const pillarGeo = new T.CylinderGeometry(0.75, 1.05, 1.8, 6);
    const shGeo = new T.CircleGeometry(1, 14);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new T.MeshBasicMaterial({ color: 0x142a40, transparent: true, opacity: 0.26, depthWrite: false });
    const ROCKC = [0x7ac74f, 0xffa53d, 0x4fb3e8, 0xff7ab8, 0xf5d13e, 0x9b7bea];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const r = ARENA_RADIUS + 1.5 + (i % 3) * 0.45;
      const s = 1.45 + (i % 4) * 0.28;
      const isPillar = i % 4 === 0;
      const m = new T.Mesh(
        isPillar ? pillarGeo : rockGeo,
        new T.MeshToonMaterial({ color: ROCKC[i % ROCKC.length], gradientMap: GRAD })
      );
      m.add(new T.Mesh(outlineGeo(m.geometry, 0.09), OUTLINE_MAT));
      m.position.set(Math.cos(a) * r, isPillar ? s * 0.62 : 0.2, Math.sin(a) * r);
      m.scale.set(s, s * (isPillar ? 1.25 : 1.05), s);
      m.rotation.set(isPillar ? 0 : i * 0.7, i * 1.1, 0);
      world.add(m);
      const sh = new T.Mesh(shGeo, shMat);
      sh.position.set(Math.cos(a) * r + 0.35, 0.01, Math.sin(a) * r - 0.25);
      sh.scale.setScalar(s * 1.15);
      world.add(sh);
    }
  }

  function instPool(geo, mat, maxCount) {
    const m = new T.InstancedMesh(geo, mat, maxCount);
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }

  // ── 英雄与光环/瞄准指示/连刃视觉 ──
  let heroMesh = null;
  let currentClassId = null;

  const heroRing = new T.Group();
  {
    const a = new T.Mesh(
      new T.RingGeometry(0.72, 0.98, 28),
      new T.MeshBasicMaterial({ color: 0xfff8ee, transparent: true, opacity: 0.65, side: T.DoubleSide, depthWrite: false })
    );
    a.rotation.x = -Math.PI / 2;
    const b = new T.Mesh(
      new T.RingGeometry(1.02, 1.12, 28),
      new T.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false })
    );
    b.rotation.x = -Math.PI / 2;
    heroRing.add(a, b);
    heroRing.position.y = 0.07;
    scene.add(heroRing);
  }

  const aimArrow = new T.Mesh(
    new T.ConeGeometry(0.28, 0.65, 5),
    new T.MeshBasicMaterial({ color: 0xffe600 })
  );
  aimArrow.rotation.x = Math.PI / 2;
  scene.add(aimArrow);

  // 连刃绕身刀片池（最多 8 刃）
  const bladeMeshes = [];
  const bladeGeo = new T.BoxGeometry(0.18, 0.08, 1.15);
  const bladeMat = new T.MeshToonMaterial({ color: 0xb6ff3c, gradientMap: GRAD });
  for (let i = 0; i < 8; i++) {
    const bm = new T.Mesh(bladeGeo, bladeMat);
    bm.add(new T.Mesh(outlineGeo(bladeGeo, 0.03), OUTLINE_MAT));
    bm.visible = false;
    scene.add(bm);
    bladeMeshes.push(bm);
  }

  // 觉醒全屏贯穿光柱视觉
  const ultBeam = new T.Mesh(
    new T.CylinderGeometry(1.1, 1.1, 56, 12),
    new T.MeshBasicMaterial({ color: 0x4a7fb8, transparent: true, opacity: 0.48 })
  );
  ultBeam.visible = false;
  scene.add(ultBeam);

  // ── 敌人与投掷物/道具实例池 ──
  const enemyGeos = buildEnemyGeos();
  const enemyPools = {};
  for (const k of ENEMY_KEYS) {
    const g = enemyGeos[k];
    const mat = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, vertexColors: true });
    enemyPools[k] = {
      body: instPool(g, mat, 160),
      out: instPool(outlineGeo(g, k === 'chunk' ? 0.065 : 0.032), OUTLINE_MAT, 160)
    };
  }

  const shGeo = new T.CircleGeometry(1, 16);
  shGeo.rotateX(-Math.PI / 2);
  const shadowPool = instPool(shGeo, new T.MeshBasicMaterial({ color: 0x1a3552, transparent: true, opacity: 0.30, depthWrite: false }), 260);
  const warnGeo = new T.RingGeometry(0.78, 1, 20);
  warnGeo.rotateX(-Math.PI / 2);
  const warnPool = instPool(warnGeo, new T.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }), 50);
  const eliteRingPool = instPool(warnGeo, new T.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.65, side: T.DoubleSide, depthWrite: false }), 32);
  const frostRingPool = instPool(warnGeo, new T.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.62, side: T.DoubleSide, depthWrite: false }), 80);

  const arrowPool = instPool(new T.BoxGeometry(0.14, 0.14, 0.86), new T.MeshBasicMaterial({ color: 0x00e5ff }), 320);
  const laserPool = instPool(new T.BoxGeometry(0.24, 0.14, 2.4), new T.MeshBasicMaterial({ color: 0x4a7fb8 }), 240);
  const bombPool = instPool(new T.SphereGeometry(0.36, 10, 8), new T.MeshToonMaterial({ color: 0xff3b30, gradientMap: GRAD }), 140);
  const eBulletPool = instPool(new T.SphereGeometry(0.32, 8, 8), new T.MeshBasicMaterial({ color: 0xff2e88 }), 160);
  const gemPool = instPool(new T.OctahedronGeometry(0.28, 0), new T.MeshBasicMaterial({ color: 0x22d3ee }), 220);

  const chestGroup = new T.Group();
  {
    const box = new T.Mesh(new T.BoxGeometry(1.4, 0.95, 1.05), new T.MeshToonMaterial({ color: 0xffe600, gradientMap: GRAD }));
    box.position.y = 0.48;
    box.add(new T.Mesh(outlineGeo(box.geometry, 0.06), OUTLINE_MAT));
    const halo = new T.Mesh(new T.RingGeometry(1.2, 1.45, 24), new T.MeshBasicMaterial({ color: 0x00e5ff, side: T.DoubleSide, transparent: true, opacity: 0.7 }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    chestGroup.add(box, halo);
    chestGroup.visible = false;
    scene.add(chestGroup);
  }

  let bossMesh = null;
  let bossMeshKind = null;

  // ── 粒子与冲击波 ──
  const MAXP = 360;
  const partPool = instPool(new T.BoxGeometry(0.22, 0.22, 0.22), new T.MeshBasicMaterial({ color: 0xffffff }), MAXP);
  const parts = [];
  for (let i = 0; i < MAXP; i++) parts.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, col: new T.Color(0xffffff) });

  function burst(x, y, z, hex, cnt = 8, spd = 8, size = 1) {
    let left = cnt;
    for (let i = 0; i < MAXP && left > 0; i++) {
      const p = parts[i];
      if (p.on) continue;
      const a = Math.random() * TAU;
      const sp = spd * (0.4 + Math.random() * 0.8);
      p.on = true;
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * sp;
      p.vy = 2 + Math.random() * 5;
      p.vz = Math.sin(a) * sp;
      p.life = p.max = 0.28 + Math.random() * 0.25;
      p.size = size;
      p.col.setHex(hex);
      left--;
    }
  }

  const shockGeo = new T.RingGeometry(0.84, 1.0, 32);
  shockGeo.rotateX(-Math.PI / 2);
  const shocks = [];
  for (let i = 0; i < 14; i++) {
    const sm = new T.Mesh(shockGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, side: T.DoubleSide }));
    sm.visible = false;
    sm.frustumCulled = false;
    scene.add(sm);
    shocks.push({ mesh: sm, on: false, life: 0, max: 1, r1: 3 });
  }
  function shock(x, z, hex, r1 = 3, dur = 0.36) {
    for (const s of shocks) {
      if (s.on) continue;
      s.on = true;
      s.life = s.max = dur;
      s.r1 = r1;
      s.mesh.visible = true;
      s.mesh.position.set(x, 0.08, z);
      s.mesh.material.color.setHex(hex);
      return;
    }
  }

  let shakePow = 0;
  let flashAlpha = 0;
  let popBudget = 0;

  function toScreen(wx, wy, wz) {
    const v = new T.Vector3(wx, wy, wz).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  function popFloat(text, x, y, color, size, cls = 'dmg') {
    if (fxEl.children.length > 36) return;
    const d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    d.style.left = `${x + (Math.random() - 0.5) * 20}px`;
    d.style.top = `${y + (Math.random() - 0.5) * 12}px`;
    d.style.color = color;
    d.style.fontSize = `${size}px`;
    fxEl.appendChild(d);
    setTimeout(() => d.remove(), 680);
  }

  function consumeEvents(events) {
    if (!events || events.length === 0) return;
    popBudget = 6;
    for (const ev of events) {
      if (ev.type === 'fire') {
        if (ev.kind === 'arrow') sfx.shoot();
        else if (ev.kind === 'laser') sfx.laser();
        else if (ev.kind === 'bomb') sfx.shoot();
      } else if (ev.type === 'bladeHit') {
        sfx.blade();
        burst(ev.x, 0.9, ev.z, 0xb6ff3c, 4, 6, 0.6);
      } else if (ev.type === 'dmg') {
        if (ev.isCrit) {
          sfx.crit();
          burst(ev.x, ev.y, ev.z, 0xffe600, 5, 8, 0.8);
          const p = toScreen(ev.x, ev.y, ev.z);
          popFloat(`${ev.amount}!`, p.x, p.y, '#ffe600', 24, 'dmg crit');
        } else if (popBudget > 0) {
          popBudget--;
          sfx.hit();
          const p = toScreen(ev.x, ev.y, ev.z);
          popFloat(`${ev.amount}`, p.x, p.y, '#fff6e9', 15, 'dmg');
        }
      } else if (ev.type === 'nova') {
        shock(ev.x, ev.z, 0xffe600, ev.r, 0.30);
        burst(ev.x, 0.8, ev.z, 0xffe600, 10, 9, 0.9);
      } else if (ev.type === 'explode') {
        sfx.bomb();
        shock(ev.x, ev.z, 0xffe600, ev.r * 1.15, 0.38);
        burst(ev.x, 0.9, ev.z, 0xff3b30, 12, 10, 1.0);
        burst(ev.x, 0.9, ev.z, 0xffe600, 8, 9, 0.9);
        shakePow = Math.min(0.65, shakePow + 0.18);
      } else if (ev.type === 'kill') {
        sfx.kill();
        burst(ev.x, ev.y + 0.4, ev.z, ev.elite ? 0xffe600 : 0xff2e88, ev.boss ? 24 : 8, 8, ev.boss ? 1.4 : 0.85);
        if (ev.boss) {
          flashAlpha = 0.45;
          shakePow = 0.7;
          popFloat('K.O.!', window.innerWidth / 2, window.innerHeight * 0.38, '#ffe600', 64, 'word');
        } else if (Math.random() < 0.18) {
          const p = toScreen(ev.x, 1.4, ev.z);
          popFloat(['POW!', 'BAM!', 'CRASH!'][Math.floor(Math.random() * 3)], p.x, p.y, '#ffe600', 26, 'word');
        }
      } else if (ev.type === 'dash') {
        sfx.dash();
        burst(ev.x, 0.7, ev.z, 0x00e5ff, 10, 7, 0.85);
        shock(ev.x, ev.z, 0x00e5ff, 2.2, 0.25);
      } else if (ev.type === 'hurt') {
        sfx.hurt();
        flashAlpha = 0.28;
        shakePow = 0.35;
      } else if (ev.type === 'levelup') {
        sfx.level();
        shock(ev.x, ev.z, 0xffe600, 6.2, 0.65);
        flashAlpha = 0.22;
      } else if (ev.type === 'chest') {
        sfx.chest();
        shock(ev.x, ev.z, 0x00e5ff, 6.0, 0.60);
      } else if (ev.type === 'bossSpawn') {
        sfx.boss();
        flashAlpha = 0.40;
        shakePow = 0.85;
        popFloat(`警告 · ${ev.name}`, window.innerWidth / 2, window.innerHeight * 0.28, '#ff2e88', 30, 'word');
      } else if (ev.type === 'ult') {
        sfx.ult();
        flashAlpha = 0.26;
        shakePow = 0.45;
        popFloat(ev.name, window.innerWidth / 2, window.innerHeight * 0.24, '#ffe600', 32, 'word');
      } else if (ev.type === 'skyArrow') {
        burst(ev.x, 0.3, ev.z, 0x00e5ff, 4, 5, 0.65);
      }
    }
    events.length = 0;
  }

  function ensureHeroModel(weaponId) {
    if (currentClassId === weaponId && heroMesh) return;
    if (heroMesh) scene.remove(heroMesh);
    heroMesh = buildHeroModel(weaponId, GRAD);
    currentClassId = weaponId;
    scene.add(heroMesh);
  }

  function ensureBossModel(boss) {
    if (!boss) {
      if (bossMesh) bossMesh.visible = false;
      return;
    }
    if (bossMeshKind !== boss.kind) {
      if (bossMesh) scene.remove(bossMesh);
      bossMesh = buildBossModel(boss.kind, GRAD);
      bossMeshKind = boss.kind;
      scene.add(bossMesh);
    }
    bossMesh.visible = true;
    bossMesh.position.set(boss.x, boss.y || 0, boss.z);
    bossMesh.rotation.y = boss.ang;
    const s = 1 + (boss.hit || 0) * 0.16;
    bossMesh.scale.setScalar(s);
    if (bossMesh.userData.shield) bossMesh.userData.shield.visible = Boolean(boss.shieldOn);
  }

  function sync(state, dt, isTitle = false, mouseAimPos = null) {
    consumeEvents(state.events);

    const h = state.hero;
    ensureHeroModel(h.weaponId);

    // 相机硬跟随（移动端矮屏自动拉近保证主体清晰）
    const hRatio = window.innerHeight < 520 ? 0.68 : 1.0;
    const camH = (isTitle ? 11.5 : 19.5) * hRatio;
    const camZ = (isTitle ? 10.5 : 14.5) * hRatio;
    const sx = shakePow > 0 ? (Math.random() - 0.5) * shakePow : 0;
    const sz = shakePow > 0 ? (Math.random() - 0.5) * shakePow : 0;
    camera.position.set(h.x + sx, camH, h.z + camZ + sz);
    camera.lookAt(h.x, 0.6, h.z);
    if (shakePow > 0) shakePow = Math.max(0, shakePow - dt * 2.2);
    if (flashAlpha > 0) {
      flashAlpha = Math.max(0, flashAlpha - dt * 1.9);
      flashEl.style.opacity = flashAlpha.toFixed(2);
    } else {
      flashEl.style.opacity = '0';
    }

    heroMesh.position.set(h.x, isTitle ? Math.sin(performance.now() * 0.0025) * 0.1 : 0, h.z);
    heroMesh.rotation.y = isTitle ? Math.sin(performance.now() * 0.0012) * 0.45 : h.ang;
    heroMesh.rotation.z = state.mode === 'over' && !state.victory ? -1.2 : 0;
    heroRing.position.set(h.x, 0.07, h.z);

    aimArrow.visible = !isTitle && state.mode === 'play';
    if (aimArrow.visible) {
      const aAng = mouseAimPos ? Math.atan2(mouseAimPos.x - h.x, mouseAimPos.z - h.z) : h.ang;
      aimArrow.position.set(h.x + Math.sin(aAng) * 1.45, 0.45, h.z + Math.cos(aAng) * 1.45);
      aimArrow.rotation.set(Math.PI / 2, 0, -aAng);
    }

    // 呼吸连刃视觉（严格同步 spec.bladeCount 与 bladePhase）
    const showBlades = !isTitle && state.spec.kind === 'blade';
    const bCnt = showBlades ? state.spec.bladeCount : 0;
    const halfP = state.spec.cd / 2 || 0.36;
    const prog = Math.min(1, h.bladePhase / halfP);
    const curR = h.bladeDir === 1
      ? lerp(state.spec.bladeMinR, state.spec.bladeMaxR, prog)
      : lerp(state.spec.bladeMaxR, state.spec.bladeMinR, prog);
    for (let i = 0; i < bladeMeshes.length; i++) {
      const bm = bladeMeshes[i];
      if (i < bCnt) {
        bm.visible = true;
        const a = state.t * 4.6 + (i / bCnt) * TAU;
        bm.position.set(h.x + Math.cos(a) * curR, 0.85, h.z + Math.sin(a) * curR);
        bm.rotation.y = -a + Math.PI / 2;
      } else {
        bm.visible = false;
      }
    }

    // 棱镜激光觉醒光柱
    if (h.ultActiveT > 0 && state.spec.keystoneId === 'ks_prism_overdrive') {
      ultBeam.visible = true;
      ultBeam.position.set(h.x + Math.sin(h.ultAng) * 24, 1.0, h.z + Math.cos(h.ultAng) * 24);
      ultBeam.rotation.set(Math.PI / 2, 0, -h.ultAng);
    } else {
      ultBeam.visible = false;
    }

    // ── 敌人实例 + 阴影 + 预警圈 + 寒霜圈 ──
    const counts = { blob: 0, spiker: 0, chunk: 0, thrower: 0 };
    let shIdx = 0;
    let warnIdx = 0;
    let elIdx = 0;
    let frIdx = 0;

    if (!isTitle) {
      // 英雄影子
      _dm.position.set(h.x + 0.14, 0.035, h.z - 0.10);
      _dm.rotation.set(0, 0, 0);
      _dm.scale.set(0.75, 1, 0.65);
      _dm.updateMatrix();
      shadowPool.setMatrixAt(shIdx++, _dm.matrix);

      for (const e of state.enemies) {
        if (e.dead) continue;
        const def = ENEMY_TYPES[e.t];
        const sc = (1 + (e.hit || 0) * 0.28) * def.scale * (e.elite ? 1.25 : 1);
        const bob = Math.sin(state.t * 4 + e.phase) * 0.07;
        _dm.position.set(e.x, e.y + bob, e.z);
        _dm.rotation.set(e.t === 'spiker' ? Math.sin(state.t * 6 + e.phase) * 0.14 : 0, e.ang, 0);
        _dm.scale.setScalar(sc);
        _dm.updateMatrix();
        const idx = counts[e.t]++;
        if (idx < 160) {
          enemyPools[e.t].body.setMatrixAt(idx, _dm.matrix);
          enemyPools[e.t].out.setMatrixAt(idx, _dm.matrix);
        }
        if (shIdx < 260) {
          _dm.position.set(e.x + 0.14, 0.035, e.z - 0.10);
          _dm.rotation.set(0, 0, 0);
          _dm.scale.set(e.r * 1.05, 1, e.r * 0.86);
          _dm.updateMatrix();
          shadowPool.setMatrixAt(shIdx++, _dm.matrix);
        }
        if (e.elite && elIdx < 32) {
          _dm.position.set(e.x, 0.09, e.z);
          _dm.rotation.set(0, state.t * 2, 0);
          _dm.scale.setScalar(e.r * 1.35);
          _dm.updateMatrix();
          eliteRingPool.setMatrixAt(elIdx++, _dm.matrix);
        }
        if (e.chillT > 0 && frIdx < 80) {
          _dm.position.set(e.x, 0.10, e.z);
          _dm.rotation.set(0, 0, 0);
          _dm.scale.setScalar(e.r * 1.15);
          _dm.updateMatrix();
          frostRingPool.setMatrixAt(frIdx++, _dm.matrix);
        }
        if (e.wind > 0 && warnIdx < 50) {
          _dm.position.set(e.x, 0.08, e.z);
          _dm.rotation.set(0, 0, 0);
          _dm.scale.setScalar(1.2 + (e.wind / e.windMax) * 1.5);
          _dm.updateMatrix();
          warnPool.setMatrixAt(warnIdx++, _dm.matrix);
        }
      }
    }

    for (const k of ENEMY_KEYS) {
      enemyPools[k].body.count = counts[k];
      enemyPools[k].out.count = counts[k];
      enemyPools[k].body.instanceMatrix.needsUpdate = true;
      enemyPools[k].out.instanceMatrix.needsUpdate = true;
    }
    shadowPool.count = shIdx; shadowPool.instanceMatrix.needsUpdate = true;
    eliteRingPool.count = elIdx; eliteRingPool.instanceMatrix.needsUpdate = true;
    frostRingPool.count = frIdx; frostRingPool.instanceMatrix.needsUpdate = true;
    warnPool.count = warnIdx; warnPool.instanceMatrix.needsUpdate = true;

    // ── 投掷物与经验球 ──
    let ai = 0, li = 0, bi = 0, ebi = 0, gi = 0;
    for (const b of state.bullets) {
      _dm.position.set(b.x, b.y, b.z);
      _dm.rotation.set(0, b.ang, 0);
      _dm.scale.setScalar(b.isSplit ? 0.72 : 1.0);
      _dm.updateMatrix();
      if (b.kind === 'arrow' && ai < 320) arrowPool.setMatrixAt(ai++, _dm.matrix);
      else if (b.kind === 'laser' && li < 240) laserPool.setMatrixAt(li++, _dm.matrix);
      else if (b.kind === 'bomb' && bi < 140) bombPool.setMatrixAt(bi++, _dm.matrix);
    }
    arrowPool.count = ai; arrowPool.instanceMatrix.needsUpdate = true;
    laserPool.count = li; laserPool.instanceMatrix.needsUpdate = true;
    bombPool.count = bi; bombPool.instanceMatrix.needsUpdate = true;

    for (const eb of state.eBullets) {
      if (ebi >= 160) break;
      _dm.position.set(eb.x, 0.9, eb.z);
      _dm.rotation.set(0, 0, 0);
      _dm.scale.setScalar(1);
      _dm.updateMatrix();
      eBulletPool.setMatrixAt(ebi++, _dm.matrix);
    }
    eBulletPool.count = ebi; eBulletPool.instanceMatrix.needsUpdate = true;

    for (const g of state.gems) {
      if (gi >= 220) break;
      _dm.position.set(g.x, 0.42 + Math.sin(state.t * 4 + g.phase) * 0.1, g.z);
      _dm.rotation.set(0, state.t * 2.4 + g.phase, 0);
      _dm.scale.setScalar(g.val >= 5 ? 1.45 : 1.0);
      _dm.updateMatrix();
      gemPool.setMatrixAt(gi++, _dm.matrix);
    }
    gemPool.count = gi; gemPool.instanceMatrix.needsUpdate = true;

    if (!isTitle && state.chests.length > 0) {
      chestGroup.visible = true;
      chestGroup.position.set(state.chests[0].x, 0, state.chests[0].z);
      chestGroup.rotation.y = state.t * 1.1;
    } else {
      chestGroup.visible = false;
    }

    ensureBossModel(isTitle ? null : state.boss);

    // ── 粒子与冲击波步进 ──
    let pn = 0;
    for (const p of parts) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      _dm.position.set(p.x, p.y, p.z);
      _dm.rotation.set(p.life * 7, p.life * 5, 0);
      _dm.scale.setScalar(p.size * (p.life / p.max));
      _dm.updateMatrix();
      partPool.setMatrixAt(pn, _dm.matrix);
      partPool.setColorAt(pn, p.col);
      pn++;
    }
    partPool.count = pn;
    partPool.instanceMatrix.needsUpdate = true;
    if (partPool.instanceColor) partPool.instanceColor.needsUpdate = true;

    for (const s of shocks) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.life <= 0) { s.on = false; s.mesh.visible = false; continue; }
      const k = 1 - s.life / s.max;
      s.mesh.scale.setScalar(lerp(0.35, s.r1, Math.pow(k, 0.55)));
      s.mesh.material.opacity = (1 - k) * 0.9;
    }

    renderer.render(scene, camera);
  }

  return {
    sync,
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
    screenToWorldGround(clientX, clientY) {
      const ndc = new T.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
      const raycaster = new T.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
      const hit = new T.Vector3();
      return raycaster.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
    }
  };
}
