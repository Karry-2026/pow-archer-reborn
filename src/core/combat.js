/**
 * 路线 A 纯逻辑无头战斗引擎（零 DOM / 零 THREE 依赖）
 * 所有伤害、弹道、攻速、范围与冲刺参数 100% 源自 computeAttackSpec / computeHeroStats
 */
import { getWeapon } from '../config/weapons.js';
import {
  ARENA_RADIUS,
  MAX_ENEMIES,
  WAVE_COUNT,
  WAVE_DURATION,
  ENEMY_TYPES,
  ENEMY_KEYS,
  BOSS_DEFS,
  xpForLevel,
  getWaveCurve,
  waveUnlockTypes
} from '../config/waves.js';
import { computeAttackSpec, computeHeroStats, estimateEffectiveDps } from './stats.js';
import { rollLevelChoices, rollChestChoices, applyChoice } from './cards.js';

const TAU = Math.PI * 2;
export const HERO_BOUND_MARGIN = 1.65;
export function clampToArena(x, z, margin = HERO_BOUND_MARGIN) {
  const maxR = Math.max(1, ARENA_RADIUS - margin);
  const d = Math.hypot(x, z);
  if (d > maxR) {
    const k = maxR / d;
    return { x: x * k, z: z * k };
  }
  return { x, z };
}
const dist2 = (ax, az, bx, bz) => {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
};

export function refreshDerived(state) {
  const h = state.hero;
  state.heroStats = computeHeroStats(h.weaponId, h.affixes);
  state.spec = computeAttackSpec(h.weaponId, h.affixes, h.limitPlus);
  state.hero.maxhp = state.heroStats.maxhp;
  state.hero.hp = Math.min(state.hero.hp, state.hero.maxhp);
}

export function createGameState(classId = 'bow', rateMul = 1.0, rng = Math.random) {
  const w = getWeapon(classId);
  const state = {
    rng,
    mode: 'play', // 'play' | 'level' | 'chest' | 'pause' | 'over'
    victory: false,
    t: 0,
    wave: 1,
    waveTotal: WAVE_COUNT,
    waveLen: WAVE_DURATION,
    waveT: 0,
    rateMul,
    kills: 0,
    bossSpawned: false,
    spawnAcc: 0,
    hero: {
      weaponId: w.id,
      className: w.className,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      ang: 0,
      hp: w.baseHp,
      maxhp: w.baseHp,
      invuln: 0,
      hurtFlash: 0,
      shootCd: 0.12,
      bladePhase: 0,
      bladeDir: 1,
      dashCd: 0,
      dashActiveT: 0,
      dashDirX: 0,
      dashDirZ: 1,
      lv: 1,
      xp: 0,
      xpNext: xpForLevel(1),
      affixes: {},
      affixCount: 0,
      keystoneId: null,
      keystoneDry: 0,
      limitPlus: 0,
      ultCharge: 0,
      ultActiveT: 0,
      ultAng: 0,
      ultRainT: 0,
      ultBeamTick: 0,
      ultPullT: 0,
      pendingUpgrades: 0,
      pendingChests: 0
    },
    heroStats: null,
    spec: null,
    activeChoices: null,
    choiceSource: null, // 'level' | 'chest'
    enemies: [],
    bullets: [],
    eBullets: [],
    gems: [],
    chests: [],
    boss: null,
    burstQueue: [],
    ultQueue: [],
    events: []
  };
  refreshDerived(state);
  return state;
}

export function emitEvent(state, evt) {
  state.events.push(evt);
}

export function nearestEnemy(state, x, z, maxR = 26, exclude = null) {
  let best = null;
  let bestD = maxR * maxR;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.dead || e === exclude) continue;
    const d = dist2(x, z, e.x, e.z);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (state.boss && !state.boss.dead && state.boss !== exclude) {
    const db = dist2(x, z, state.boss.x, state.boss.z);
    if (db < bestD) {
      bestD = db;
      best = state.boss;
    }
  }
  return best;
}

export function spawnEnemy(state, type, x, z, opts = {}) {
  if (state.enemies.length >= MAX_ENEMIES && !opts.force) return null;
  const def = ENEMY_TYPES[type] || ENEMY_TYPES.blob;
  const curve = getWaveCurve(state.wave, state.waveLen ? state.waveT / state.waveLen : 0);
  const elite = Boolean(opts.elite);
  const hp = def.hp * curve.hp * (opts.hpMul || 1) * (elite ? 7.5 : 1);
  const dmg = def.dmg * curve.dmg * (elite ? 1.65 : 1);
  const e = {
    id: `${type}_${Math.floor(state.t * 1000)}_${state.enemies.length}`,
    t: type,
    x,
    z,
    y: 0,
    hp,
    maxhp: hp,
    spd: def.spd * (1 + (state.wave - 1) * 0.025) * (elite ? 0.88 : 1),
    r: def.r * (elite ? 1.30 : 1),
    dmg,
    xp: def.xp * (elite ? 6 : 1),
    ang: 0,
    hit: 0,
    cd: 0.8 + state.rng() * 1.5,
    phase: state.rng() * TAU,
    wind: 0,
    windMax: 0.45,
    chillT: 0,
    chillSlow: 0,
    elite,
    boss: false,
    dead: false
  };
  state.enemies.push(e);
  return e;
}

export function spawnBoss(state, kindOverride = null) {
  const kind = kindOverride || (state.wave >= 10 ? 'hands' : 'maw');
  const def = BOSS_DEFS[kind] || BOSS_DEFS.maw;

  // 清场小兵避免混战遮挡
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (state.rng() < 0.30) {
      state.gems.push({ x: e.x, z: e.z, val: 2, phase: state.rng() * TAU });
    }
  }
  state.enemies.length = 0;
  state.eBullets.length = 0;

  const fa = state.hero.ang || 0;
  const { x: bx, z: bz } = clampToArena(state.hero.x + Math.sin(fa) * 10, state.hero.z + Math.cos(fa) * 10, def.radius + 3.0);

  state.boss = {
    kind,
    name: def.name,
    x: bx,
    z: bz,
    y: kind === 'hands' ? 0.8 : 0,
    hp: def.fixedHp,
    maxhp: def.fixedHp,
    r: def.radius,
    spd: def.speed,
    dmg: def.contactDmg,
    ang: 0,
    hit: 0,
    invulnT: 0,
    shieldOn: false,
    phase2Done: false,
    rageDone: false,
    chargeCd: def.chargeCd || 4.5,
    chargeWind: 0,
    chargeDirX: 0,
    chargeDirZ: 0,
    chargeT: 0,
    novaCd: def.novaCd || 6.4,
    ringCd: def.ringCd || 3.3,
    aimCd: def.aimCd || 4.6,
    tpCd: def.tpCd || 7.4,
    tpFlash: 0,
    dead: false,
    boss: true
  };
  state.bossSpawned = true;
  emitEvent(state, { type: 'bossSpawn', kind, name: def.name, hp: def.fixedHp });
  return state.boss;
}

export function hurtHero(state, rawDmg) {
  const h = state.hero;
  if (h.invuln > 0 || state.mode !== 'play') return false;
  h.hp = Math.max(0, h.hp - rawDmg);
  h.invuln = 0.70;
  h.hurtFlash = 1.0;
  emitEvent(state, { type: 'hurt', x: h.x, z: h.z, amount: rawDmg });
  if (h.hp <= 0) {
    state.mode = 'over';
    state.victory = false;
    emitEvent(state, { type: 'over', win: false });
  }
  return true;
}

export function hurtEnemy(state, e, rawDmg, { spec = state.spec, allowNova = true, allowCrit = true } = {}) {
  if (!e || e.dead) return { dealt: 0, isCrit: false };
  if (e.boss && e.invulnT > 0) {
    emitEvent(state, { type: 'immune', x: e.x, z: e.z });
    return { dealt: 0, isCrit: false };
  }

  const vuln = e.chillT > 0 ? (spec.chillVuln || 1.0) : 1.0;
  const isCrit = allowCrit && (state.rng() < spec.critChance);
  const dmg = rawDmg * vuln * (isCrit ? spec.critMul : 1.0);

  if (spec.chillFactor > 0) {
    e.chillT = spec.chillDur;
    e.chillSlow = Math.max(e.chillSlow || 0, spec.chillFactor);
  }

  e.hp -= dmg;
  e.hit = 1.0;
  emitEvent(state, { type: 'dmg', x: e.x, y: (e.y || 0) + (e.boss ? 2.4 : 1.3), z: e.z, amount: Math.round(dmg), isCrit });

  if (isCrit && spec.critHeal > 0) {
    state.hero.hp = Math.min(state.hero.maxhp, state.hero.hp + spec.critHeal);
  }

  if (isCrit && allowNova && spec.critNovaMul > 0) {
    const novaDmg = dmg * spec.critNovaMul / spec.critMul;
    const r2 = spec.critNovaR * spec.critNovaR;
    emitEvent(state, { type: 'nova', x: e.x, z: e.z, r: spec.critNovaR });
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const o = state.enemies[i];
      if (!o.dead && o !== e && dist2(e.x, e.z, o.x, o.z) <= r2) {
        hurtEnemy(state, o, novaDmg, { spec, allowNova: false, allowCrit: false });
      }
    }
    if (state.boss && !state.boss.dead && state.boss !== e && dist2(e.x, e.z, state.boss.x, state.boss.z) <= r2) {
      hurtEnemy(state, state.boss, novaDmg, { spec, allowNova: false, allowCrit: false });
    }
  }

  if (e.hp <= 0) {
    killEnemy(state, e, spec);
  }
  return { dealt: dmg, isCrit };
}

export function killEnemy(state, e, spec = state.spec) {
  if (e.dead) return;
  e.dead = true;
  state.kills++;
  if (spec.killHeal > 0) {
    state.hero.hp = Math.min(state.hero.maxhp, state.hero.hp + spec.killHeal);
  }
  emitEvent(state, { type: 'kill', x: e.x, y: e.y || 0.6, z: e.z, boss: Boolean(e.boss), elite: Boolean(e.elite) });

  if (e.boss) {
    state.boss = null;
    for (let g = 0; g < 14; g++) {
      const gp = clampToArena(e.x + (state.rng() - 0.5) * 6, e.z + (state.rng() - 0.5) * 6, 2.0);
      state.gems.push({
        x: gp.x,
        z: gp.z,
        val: 6,
        phase: state.rng() * TAU
      });
    }
    const cp = clampToArena(e.x, e.z, 2.2);
    state.chests.push({ x: cp.x, z: cp.z, t: 0, opened: false });
    if (state.wave >= state.waveTotal) {
      state.mode = 'over';
      state.victory = true;
      emitEvent(state, { type: 'victory' });
    }
    return;
  }

  const gp = clampToArena(e.x, e.z, 1.8);
  state.gems.push({ x: gp.x, z: gp.z, val: e.xp, phase: state.rng() * TAU });
  if (state.rng() < (e.elite ? 1.0 : 0.055)) {
    const cp = clampToArena(e.x, e.z, 2.2);
    state.chests.push({ x: cp.x, z: cp.z, t: 0, opened: false });
  }
  const idx = state.enemies.indexOf(e);
  if (idx >= 0) state.enemies.splice(idx, 1);
}

export function explode(state, x, z, baseDmg, radius, knock = 0, spec = state.spec) {
  emitEvent(state, { type: 'explode', x, z, r: radius });
  const r2 = radius * radius;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.dead) continue;
    const dx = e.x - x;
    const dz = e.z - z;
    if (dx * dx + dz * dz <= (radius + e.r) * (radius + e.r)) {
      hurtEnemy(state, e, baseDmg, { spec, allowNova: true, allowCrit: true });
      if (!e.dead && knock > 0) {
        const d = Math.hypot(dx, dz) || 1;
        const kp = clampToArena(e.x + (dx / d) * knock, e.z + (dz / d) * knock, Math.max(1.5, e.r + 0.8));
        e.x = kp.x;
        e.z = kp.z;
      }
    }
  }
  if (state.boss && !state.boss.dead && dist2(x, z, state.boss.x, state.boss.z) <= (radius + state.boss.r) * (radius + state.boss.r)) {
    hurtEnemy(state, state.boss, baseDmg, { spec, allowNova: true, allowCrit: true });
  }
}

function pushBullet(state, opts) {
  state.bullets.push({
    kind: opts.kind,
    x: opts.x,
    y: opts.y || 1.05,
    z: opts.z,
    vx: opts.vx,
    vz: opts.vz,
    ang: opts.ang,
    dmg: opts.dmg,
    pierce: opts.pierce || 0,
    ricochet: opts.ricochet || 0,
    splitCount: opts.splitCount || 0,
    splitDmgRatio: opts.splitDmgRatio || 0.45,
    blastR: opts.blastR || 0,
    blastKnock: opts.blastKnock || 0,
    life: opts.life,
    maxLife: opts.life,
    r: opts.r || 0.4,
    isSplit: Boolean(opts.isSplit),
    hitSet: new Set()
  });
}

function spawnDirectionalShot(state, spec, angle, dmgMul) {
  const h = state.hero;
  const sx = Math.sin(angle);
  const cz = Math.cos(angle);
  pushBullet(state, {
    kind: spec.kind,
    x: h.x + sx * 0.72,
    y: spec.kind === 'bomb' ? 1.20 : 1.05,
    z: h.z + cz * 0.72,
    vx: sx * spec.projSpeed,
    vz: cz * spec.projSpeed,
    ang: angle,
    dmg: spec.dmg * dmgMul,
    pierce: spec.pierce,
    ricochet: spec.ricochet,
    splitCount: spec.splitCount,
    splitDmgRatio: spec.splitDmgRatio,
    blastR: spec.blastR,
    blastKnock: spec.blastKnock,
    life: spec.projLife,
    r: spec.projRadius,
    isSplit: false
  });
}

/**
 * 严格按 AttackSpec 发出一轮完整弹幕（单源唯一真相）
 */
export function fireVolley(state, baseAng, dmgMul = 1.0, queueBurst = true) {
  const spec = state.spec;
  if (spec.kind === 'blade') {
    bladeHit(state, dmgMul);
    if (queueBurst && spec.burstCount > 1) {
      state.burstQueue.push({ t: 0.09, kind: 'blade', ang: baseAng, mul: dmgMul * spec.burstDmgMul });
    }
    return 1;
  }

  let spawned = 0;
  // 1. 正前向弹道（frontCount 枚）
  const frontSpread = 0.11;
  for (let i = 0; i < spec.frontCount; i++) {
    const offset = (i - (spec.frontCount - 1) / 2) * frontSpread;
    spawnDirectionalShot(state, spec, baseAng + offset, dmgMul);
    spawned++;
  }

  // 2. 斜向翼矢（diagPairs 对左右对称弹道）
  for (let p = 1; p <= spec.diagPairs; p++) {
    const diagAng = p === 1 ? 0.42 : 0.77; // ±24° / ±44°
    spawnDirectionalShot(state, spec, baseAng + diagAng, dmgMul);
    spawnDirectionalShot(state, spec, baseAng - diagAng, dmgMul);
    spawned += 2;
  }

  // 3. 背向警戒（rearCount 枚）
  for (let r = 0; r < spec.rearCount; r++) {
    spawnDirectionalShot(state, spec, baseAng + Math.PI, dmgMul * spec.rearDmgMul);
    spawned++;
  }

  emitEvent(state, { type: 'fire', kind: spec.kind, x: state.hero.x, z: state.hero.z, ang: baseAng, count: spawned });

  if (queueBurst && spec.burstCount > 1) {
    state.burstQueue.push({ t: 0.09, kind: spec.kind, ang: baseAng, mul: dmgMul * spec.burstDmgMul });
  }
  return spawned;
}

export function bladeHit(state, mul = 1.0) {
  const h = state.hero;
  const spec = state.spec;
  const reach = h.bladeDir === 1 ? spec.bladeMaxR : spec.bladeMinR;
  const rSqBase = reach;
  let hits = 0;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.dead) continue;
    const dx = e.x - h.x;
    const dz = e.z - h.z;
    const rr = rSqBase + e.r;
    if (dx * dx + dz * dz <= rr * rr) {
      hurtEnemy(state, e, spec.dmg * mul, { spec, allowNova: true, allowCrit: true });
      hits++;
      if (!e.dead && spec.bladeKnock > 0) {
        const d = Math.hypot(dx, dz) || 1;
        const bp = clampToArena(e.x + (dx / d) * spec.bladeKnock, e.z + (dz / d) * spec.bladeKnock, Math.max(1.5, e.r + 0.8));
        e.x = bp.x;
        e.z = bp.z;
      }
    }
  }
  if (state.boss && !state.boss.dead) {
    const rr = rSqBase + state.boss.r;
    if (dist2(h.x, h.z, state.boss.x, state.boss.z) <= rr * rr) {
      hurtEnemy(state, state.boss, spec.dmg * mul, { spec, allowNova: true, allowCrit: true });
      hits++;
    }
  }
  if (hits > 0) {
    emitEvent(state, { type: 'bladeHit', x: h.x, z: h.z, reach });
  }
  return hits;
}

export function triggerDash(state, dirX, dirZ) {
  const h = state.hero;
  const hs = state.heroStats;
  if (state.mode !== 'play' || h.dashCd > 0) return false;
  let dx = dirX;
  let dz = dirZ;
  const len = Math.hypot(dx, dz);
  if (len > 0.05) {
    dx /= len;
    dz /= len;
  } else {
    dx = Math.sin(h.ang || 0);
    dz = Math.cos(h.ang || 0);
  }
  h.dashCd = hs.dashCd;
  h.dashActiveT = hs.dashDur;
  h.invuln = Math.max(h.invuln, hs.dashInvuln);
  h.dashDirX = dx;
  h.dashDirZ = dz;
  emitEvent(state, { type: 'dash', x: h.x, z: h.z, dx, dz });
  return true;
}

export function triggerUlt(state) {
  const h = state.hero;
  const spec = state.spec;
  if (state.mode !== 'play' || !spec.keystoneId || h.ultCharge < 1) return false;

  h.ultCharge = 0;
  h.ultActiveT = spec.ultDur;
  const tgt = nearestEnemy(state, h.x, h.z, 28);
  const ang = tgt ? Math.atan2(tgt.x - h.x, tgt.z - h.z) : (h.ang || 0);
  h.ultAng = ang;

  emitEvent(state, { type: 'ult', id: spec.keystoneId, name: spec.ultName, ang });

  if (spec.keystoneId === 'ks_arrow_rain') {
    h.ultRainT = 0;
  } else if (spec.keystoneId === 'ks_prism_overdrive') {
    h.ultBeamTick = 0;
  } else if (spec.keystoneId === 'ks_blood_moon') {
    h.ultPullT = 0.35;
    state.ultQueue.push({ type: 'slash', t: 0.38, dmg: spec.dmg * 4.2, r: 6.2 });
  } else if (spec.keystoneId === 'ks_carpet_bomb') {
    for (let i = 0; i < 10; i++) {
      const aa = state.rng() * TAU;
      const rr = Math.sqrt(state.rng()) * 7.5;
      state.ultQueue.push({
        type: 'air',
        x: h.x + Math.cos(aa) * rr,
        z: h.z + Math.sin(aa) * rr,
        t: 0.40 + state.rng() * 0.14,
        dmg: spec.dmg * 0.95,
        r: Math.max(2.1, spec.blastR * 0.78),
        big: false
      });
    }
    state.ultQueue.push({
      type: 'air',
      x: h.x + Math.sin(ang) * 4,
      z: h.z + Math.cos(ang) * 4,
      t: 0.68,
      dmg: spec.dmg * 4.5,
      r: Math.max(4.4, spec.blastR * 1.55),
      big: true
    });
  }
  return true;
}

export function chooseOption(state, idx) {
  if ((state.mode !== 'level' && state.mode !== 'chest') || !state.activeChoices) return false;
  const opt = state.activeChoices[idx];
  if (!opt) return false;
  applyChoice(state, opt, refreshDerived);
  if (state.choiceSource === 'level' && state.hero.pendingUpgrades > 0) {
    state.hero.pendingUpgrades--;
  } else if (state.choiceSource === 'chest' && state.hero.pendingChests > 0) {
    state.hero.pendingChests--;
  }
  state.activeChoices = null;
  state.choiceSource = null;

  if (state.hero.pendingUpgrades > 0) {
    openPendingModal(state, 'level');
  } else if (state.hero.pendingChests > 0) {
    openPendingModal(state, 'chest');
  } else {
    state.mode = 'play';
  }
  return true;
}

function openPendingModal(state, source) {
  state.choiceSource = source;
  if (source === 'chest') {
    state.mode = 'chest';
    state.activeChoices = rollChestChoices(state, state.rng);
    emitEvent(state, { type: 'chestModal' });
  } else {
    state.mode = 'level';
    state.activeChoices = rollLevelChoices(state, state.rng);
    emitEvent(state, { type: 'levelModal' });
  }
}

export function gainXP(state, amount) {
  const h = state.hero;
  h.xp += amount;
  while (h.xp >= h.xpNext) {
    h.xp -= h.xpNext;
    h.lv++;
    h.xpNext = xpForLevel(h.lv);
    h.pendingUpgrades++;
    emitEvent(state, { type: 'levelup', lv: h.lv, x: h.x, z: h.z });
  }
  if (state.mode === 'play' && h.pendingUpgrades > 0) {
    openPendingModal(state, 'level');
  }
}

function spawnSplitShards(state, b, impactX, impactZ, hitEnemyObj) {
  if (b.isSplit || b.splitCount <= 0) return;
  const baseAng = b.ang || Math.atan2(b.vx, b.vz);
  const shardKind = b.kind === 'bomb' ? 'arrow' : b.kind;
  for (let i = 0; i < b.splitCount; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const tier = Math.floor(i / 2) + 1;
    const a = baseAng + sign * (1.05 + tier * 0.35);
    const hitSet = new Set();
    if (hitEnemyObj) hitSet.add(hitEnemyObj);
    pushBullet(state, {
      kind: shardKind,
      x: impactX,
      y: 1.0,
      z: impactZ,
      vx: Math.sin(a) * 28,
      vz: Math.cos(a) * 28,
      ang: a,
      dmg: b.dmg * b.splitDmgRatio,
      pierce: 0,
      ricochet: 0,
      splitCount: 0,
      life: 0.40,
      r: 0.30,
      isSplit: true,
      hitSet
    });
  }
}

function tryRicochet(state, b, hitEnemyObj) {
  if (b.ricochet <= 0) return false;
  const nextTgt = nearestEnemy(state, b.x, b.z, 15, hitEnemyObj);
  b.ricochet--;
  b.dmg *= 0.85;
  const spd = Math.hypot(b.vx, b.vz) || 24;
  if (nextTgt) {
    const a = Math.atan2(nextTgt.x - b.x, nextTgt.z - b.z);
    b.vx = Math.sin(a) * spd;
    b.vz = Math.cos(a) * spd;
    b.ang = a;
  } else {
    b.vx = -b.vx;
    b.vz = -b.vz;
    b.ang = Math.atan2(b.vx, b.vz);
  }
  b.life = Math.max(b.life, 0.35);
  return true;
}

function stepBullets(state, dt) {
  const spec = state.spec;
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;

    // 寿命结束
    if (b.life <= 0) {
      if (b.kind === 'bomb') {
        explode(state, b.x, b.z, b.dmg, b.blastR, b.blastKnock, spec);
      }
      state.bullets.splice(i, 1);
      continue;
    }

    // 竞技场边界弹射或销毁
    const rad = Math.hypot(b.x, b.z);
    if (rad >= ARENA_RADIUS - 0.5) {
      if (b.ricochet > 0) {
        const nx = b.x / rad;
        const nz = b.z / rad;
        const dot = b.vx * nx + b.vz * nz;
        if (dot > 0) {
          b.vx -= 2 * dot * nx;
          b.vz -= 2 * dot * nz;
          b.ang = Math.atan2(b.vx, b.vz);
          b.x = nx * (ARENA_RADIUS - 0.6);
          b.z = nz * (ARENA_RADIUS - 0.6);
          b.ricochet--;
          b.dmg *= 0.85;
          emitEvent(state, { type: 'ricochet', x: b.x, z: b.z });
        }
      } else {
        if (b.kind === 'bomb') explode(state, b.x, b.z, b.dmg, b.blastR, b.blastKnock, spec);
        state.bullets.splice(i, 1);
        continue;
      }
    }

    // 与小怪 & BOSS 碰撞（炸弹当帧瞬爆！）
    let removeBullet = false;
    const targets = state.boss && !state.boss.dead ? [...state.enemies, state.boss] : state.enemies;
    for (let j = 0; j < targets.length; j++) {
      const e = targets[j];
      if (!e || e.dead || b.hitSet.has(e)) continue;
      const rr = b.r + e.r;
      if (dist2(b.x, b.z, e.x, e.z) <= rr * rr) {
        b.hitSet.add(e);
        if (b.kind === 'bomb') {
          explode(state, b.x, b.z, b.dmg, b.blastR, b.blastKnock, spec);
          if (b.splitCount > 0 && !b.isSplit) spawnSplitShards(state, b, b.x, b.z, e);
          if (!tryRicochet(state, b, e)) removeBullet = true;
          break;
        }

        hurtEnemy(state, e, b.dmg, { spec, allowNova: true, allowCrit: true });
        if (b.splitCount > 0 && !b.isSplit) spawnSplitShards(state, b, b.x, b.z, e);

        if (b.pierce > 0) {
          b.pierce--;
          b.dmg *= 0.88;
        } else if (tryRicochet(state, b, e)) {
          break;
        } else {
          removeBullet = true;
          break;
        }
      }
    }

    if (removeBullet) state.bullets.splice(i, 1);
  }
}

function stepBurstQueue(state, dt) {
  for (let i = state.burstQueue.length - 1; i >= 0; i--) {
    const q = state.burstQueue[i];
    q.t -= dt;
    if (q.t > 0) continue;
    state.burstQueue.splice(i, 1);
    const tgt = nearestEnemy(state, state.hero.x, state.hero.z, 26);
    const ang = tgt ? Math.atan2(tgt.x - state.hero.x, tgt.z - state.hero.z) : q.ang;
    fireVolley(state, ang, q.mul, false);
  }
}

function damageBeam(state, x, z, ang, halfW, dmg) {
  const dx = Math.sin(ang);
  const dz = Math.cos(ang);
  const checkTarget = (e) => {
    const rx = e.x - x;
    const rz = e.z - z;
    const along = rx * dx + rz * dz;
    if (along < 0 || along > 56) return;
    const perp = Math.abs(rx * dz - rz * dx);
    if (perp <= halfW + e.r) hurtEnemy(state, e, dmg, { spec: state.spec, allowNova: true, allowCrit: true });
  };
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    checkTarget(state.enemies[i]);
  }
  if (state.boss && !state.boss.dead) checkTarget(state.boss);
}

function stepUlt(state, dt) {
  const h = state.hero;
  const spec = state.spec;
  if (!spec.keystoneId) return;

  if (h.ultCharge < 1) {
    h.ultCharge = Math.min(1, h.ultCharge + dt / spec.ultCd);
  }
  if (h.ultActiveT > 0) h.ultActiveT = Math.max(0, h.ultActiveT - dt);

  if (h.ultActiveT > 0 && spec.keystoneId === 'ks_arrow_rain') {
    h.ultRainT -= dt;
    let guard = 0;
    while (h.ultRainT <= 0 && guard++ < 6) {
      h.ultRainT += 0.11;
      for (let k = 0; k < 3; k++) {
        const a = state.rng() * TAU;
        const r = Math.sqrt(state.rng()) * 11;
        const ax = h.x + Math.cos(a) * r;
        const az = h.z + Math.sin(a) * r;
        emitEvent(state, { type: 'skyArrow', x: ax, z: az });
        explode(state, ax, az, spec.dmg * 0.72, 1.8, 0, spec);
      }
    }
  }

  if (h.ultActiveT > 0 && spec.keystoneId === 'ks_prism_overdrive') {
    h.ultBeamTick -= dt;
    if (h.ultBeamTick <= 0) {
      h.ultBeamTick = 0.12;
      for (const off of [-0.26, 0, 0.26]) {
        damageBeam(state, h.x, h.z, h.ultAng + off, 1.5, spec.dmg * 0.72);
      }
      emitEvent(state, { type: 'ultBeam', x: h.x, z: h.z, ang: h.ultAng });
    }
  }

  if (h.ultPullT > 0) {
    h.ultPullT -= dt;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      const dx = h.x - e.x;
      const dz = h.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 9.5) {
        e.x += (dx / d) * 8.5 * dt;
        e.z += (dz / d) * 8.5 * dt;
      }
    }
  }

  for (let i = state.ultQueue.length - 1; i >= 0; i--) {
    const q = state.ultQueue[i];
    q.t -= dt;
    if (q.t > 0) continue;
    state.ultQueue.splice(i, 1);
    if (q.type === 'air') {
      explode(state, q.x, q.z, q.dmg, q.r, 2.0, spec);
    } else if (q.type === 'slash') {
      explode(state, h.x, h.z, q.dmg, q.r, 3.0, spec);
      h.hp = Math.min(h.maxhp, h.hp + 16);
    }
  }
}

function stepEnemiesAndBoss(state, dt) {
  const h = state.hero;

  // 小怪移动与攻击
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.dead) continue;
    if (e.hit > 0) e.hit = Math.max(0, e.hit - dt * 5);
    if (e.chillT > 0) {
      e.chillT -= dt;
      if (e.chillT <= 0) e.chillSlow = 0;
    }

    const dx = h.x - e.x;
    const dz = h.z - e.z;
    const d = Math.hypot(dx, dz) || 1;
    const moveSpd = e.spd * (e.chillT > 0 ? (1 - e.chillSlow) : 1);

    e.ang = Math.atan2(dx, dz);
    if (e.t === 'thrower') {
      if (d > 10.5) {
        e.x += (dx / d) * moveSpd * dt;
        e.z += (dz / d) * moveSpd * dt;
      } else if (d < 6.5) {
        e.x -= (dx / d) * moveSpd * 0.65 * dt;
        e.z -= (dz / d) * moveSpd * 0.65 * dt;
      }
      e.cd -= dt;
      if (e.cd <= 0 && d < 16) {
        if (e.wind <= 0) e.wind = e.windMax;
        e.wind -= dt;
        if (e.wind <= 0) {
          e.cd = 2.4 + state.rng() * 0.8;
          state.eBullets.push({
            x: e.x,
            z: e.z,
            vx: (dx / d) * 11,
            vz: (dz / d) * 11,
            dmg: e.dmg * 0.85,
            life: 2.3
          });
        }
      }
    } else {
      e.x += (dx / d) * moveSpd * dt;
      e.z += (dz / d) * moveSpd * dt;
    }

    const ep = clampToArena(e.x, e.z, Math.max(1.5, e.r + 0.8));
    e.x = ep.x;
    e.z = ep.z;

    if (d < e.r + 0.62) {
      hurtHero(state, e.dmg);
    }
  }

  // BOSS 状态机
  const b = state.boss;
  if (b && !b.dead) {
    const def = BOSS_DEFS[b.kind];
    if (b.hit > 0) b.hit = Math.max(0, b.hit - dt * 4);
    if (b.chillT > 0) {
      b.chillT -= dt;
      if (b.chillT <= 0) b.chillSlow = 0;
    }
    if (b.invulnT > 0) {
      b.invulnT -= dt;
      if (b.invulnT <= 0) b.shieldOn = false;
    }
    const ratio = b.hp / b.maxhp;
    if (!b.phase2Done && ratio <= def.phase2Ratio) {
      b.phase2Done = true;
      b.invulnT = def.phase2Invuln;
      b.shieldOn = true;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        const sp = clampToArena(b.x + Math.cos(a) * 4, b.z + Math.sin(a) * 4, 2.0);
        spawnEnemy(state, k % 2 === 0 ? 'blob' : 'spiker', sp.x, sp.z, { force: true });
      }
    }
    if (!b.rageDone && ratio <= def.rageRatio) {
      b.rageDone = true;
      b.invulnT = Math.max(b.invulnT, def.rageInvuln);
      b.spd *= 1.18;
    }

    const dx = h.x - b.x;
    const dz = h.z - b.z;
    const d = Math.hypot(dx, dz) || 1;
    b.ang = Math.atan2(dx, dz);
    const slowMul = b.chillT > 0 ? (1 - b.chillSlow * 0.5) : 1;

    if (b.kind === 'maw') {
      if (b.chargeT > 0) {
        b.chargeT -= dt;
        b.x += b.chargeDirX * 15 * slowMul * dt;
        b.z += b.chargeDirZ * 15 * slowMul * dt;
      } else if (b.chargeWind > 0) {
        b.chargeWind -= dt;
        if (b.chargeWind <= 0) b.chargeT = 0.55;
      } else {
        b.x += (dx / d) * b.spd * slowMul * dt;
        b.z += (dz / d) * b.spd * slowMul * dt;
        b.chargeCd -= dt;
        if (b.chargeCd <= 0 && d < 16) {
          b.chargeCd = def.chargeCd;
          b.chargeWind = 0.55;
          b.chargeDirX = dx / d;
          b.chargeDirZ = dz / d;
        }
        b.novaCd -= dt;
        if (b.novaCd <= 0) {
          b.novaCd = def.novaCd;
          for (let s = 0; s < 14; s++) {
            const a = (s / 14) * TAU;
            state.eBullets.push({ x: b.x, z: b.z, vx: Math.cos(a) * 9.5, vz: Math.sin(a) * 9.5, dmg: 18, life: 2.5 });
          }
        }
      }
    } else {
      const targetDist = 11;
      const moveSign = d > targetDist + 2 ? 1 : (d < targetDist - 2 ? -0.7 : 0);
      b.x += (dx / d) * b.spd * moveSign * slowMul * dt;
      b.z += (dz / d) * b.spd * moveSign * slowMul * dt;
      b.ringCd -= dt;
      if (b.ringCd <= 0) {
        b.ringCd = def.ringCd;
        for (let s = 0; s < 16; s++) {
          const a = (s / 16) * TAU + state.t * 0.3;
          state.eBullets.push({ x: b.x, z: b.z, vx: Math.cos(a) * 10, vz: Math.sin(a) * 10, dmg: 20, life: 2.7 });
        }
      }
      b.aimCd -= dt;
      if (b.aimCd <= 0) {
        b.aimCd = def.aimCd;
        const baseA = Math.atan2(dx, dz);
        for (const off of [-0.18, 0, 0.18]) {
          state.eBullets.push({ x: b.x, z: b.z, vx: Math.sin(baseA + off) * 13, vz: Math.cos(baseA + off) * 13, dmg: 22, life: 2.4 });
        }
      }
      b.tpCd -= dt;
      if (b.tpCd <= 0) {
        b.tpCd = def.tpCd;
        const ta = state.rng() * TAU;
        const tpPos = clampToArena(h.x + Math.cos(ta) * 11, h.z + Math.sin(ta) * 11, b.r + 1.5);
        b.x = tpPos.x;
        b.z = tpPos.z;
        b.tpFlash = 0.5;
      }
    }

    const bp = clampToArena(b.x, b.z, b.r + 1.2);
    b.x = bp.x;
    b.z = bp.z;
    if (dist2(b.x, b.z, h.x, h.z) < (b.r + 0.65) * (b.r + 0.65)) {
      hurtHero(state, b.dmg);
    }
  }

  // 敌方弹幕
  for (let i = state.eBullets.length - 1; i >= 0; i--) {
    const eb = state.eBullets[i];
    eb.life -= dt;
    eb.x += eb.vx * dt;
    eb.z += eb.vz * dt;
    if (eb.life <= 0 || Math.hypot(eb.x, eb.z) > ARENA_RADIUS + 2) {
      state.eBullets.splice(i, 1);
      continue;
    }
    if (dist2(eb.x, eb.z, h.x, h.z) < 0.90 * 0.90) {
      hurtHero(state, eb.dmg);
      state.eBullets.splice(i, 1);
    }
  }
}

function stepSpawnAndWave(state, dt) {
  if (state.boss && !state.boss.dead) return;

  state.waveT += dt;
  if (!state.bossSpawned && (state.wave === 5 || state.wave === 10) && state.waveT >= 1.5) {
    spawnBoss(state);
    return;
  }

  if (state.waveT >= state.waveLen && !state.boss) {
    if (state.wave < state.waveTotal) {
      state.wave++;
      state.waveT = 0;
      state.bossSpawned = false;
      emitEvent(state, { type: 'wave', wave: state.wave });
    } else if (state.bossSpawned) {
      state.mode = 'over';
      state.victory = true;
      emitEvent(state, { type: 'victory' });
      return;
    }
  }

  const curve = getWaveCurve(state.wave, state.waveT / state.waveLen);
  const cap = Math.min(MAX_ENEMIES, 24 + state.wave * 13);
  if (state.enemies.length >= cap) return;

  state.spawnAcc += curve.baseSpawnRate * curve.rate * state.rateMul * dt;
  const types = waveUnlockTypes(state.wave);
  while (state.spawnAcc >= 1) {
    state.spawnAcc -= 1;
    if (state.enemies.length >= cap) break;
    const a = state.rng() * TAU;
    const dist = 16 + state.rng() * 8;
    const sp = clampToArena(state.hero.x + Math.cos(a) * dist, state.hero.z + Math.sin(a) * dist, 2.0);
    const type = types[Math.floor(state.rng() * types.length)];
    const eliteChance = state.wave >= 3 ? Math.min(0.14, 0.035 + (state.wave - 3) * 0.018) : 0;
    spawnEnemy(state, type, sp.x, sp.z, { elite: state.rng() < eliteChance });
  }
}

function stepPickups(state, dt) {
  const h = state.hero;
  const pickR = state.heroStats.pickRadius;
  const pickR2 = pickR * pickR;

  for (let i = state.gems.length - 1; i >= 0; i--) {
    const g = state.gems[i];
    const dx = h.x - g.x;
    const dz = h.z - g.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < pickR2) {
      const d = Math.sqrt(d2) || 1;
      g.x += (dx / d) * 18 * dt;
      g.z += (dz / d) * 18 * dt;
    }
    if (d2 < 0.9 * 0.9) {
      state.gems.splice(i, 1);
      gainXP(state, g.val);
    }
  }

  for (let i = state.chests.length - 1; i >= 0; i--) {
    const c = state.chests[i];
    c.t += dt;
    if (dist2(c.x, c.z, h.x, h.z) < 1.35 * 1.35) {
      state.chests.splice(i, 1);
      h.hp = Math.min(h.maxhp, h.hp + h.maxhp * 0.20);
      h.pendingChests++;
      emitEvent(state, { type: 'chest', x: c.x, z: c.z });
      if (state.mode === 'play') openPendingModal(state, 'chest');
      break;
    }
  }
}

export function stepGame(state, input = {}, dt = 1 / 60) {
  state.events.length = 0;
  if (state.mode !== 'play') return state;

  const h = state.hero;
  const hs = state.heroStats;
  const spec = state.spec;

  state.t += dt;
  if (h.invuln > 0) h.invuln = Math.max(0, h.invuln - dt);
  if (h.hurtFlash > 0) h.hurtFlash = Math.max(0, h.hurtFlash - dt * 4);
  if (h.dashCd > 0) h.dashCd = Math.max(0, h.dashCd - dt);

  const mx = input.moveX || 0;
  const mz = input.moveZ || 0;
  if (input.dashPressed) triggerDash(state, mx, mz);
  if (input.ultPressed) triggerUlt(state);

  // 玩家位移（冲刺优先）
  if (h.dashActiveT > 0) {
    h.dashActiveT = Math.max(0, h.dashActiveT - dt);
    const spd = hs.speed * hs.dashSpeedMul;
    h.vx = h.dashDirX * spd;
    h.vz = h.dashDirZ * spd;
  } else {
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0.01) {
      h.vx = (mx / mLen) * hs.speed;
      h.vz = (mz / mLen) * hs.speed;
    } else {
      h.vx = 0;
      h.vz = 0;
    }
  }
  const hpPos = clampToArena(h.x + h.vx * dt, h.z + h.vz * dt, HERO_BOUND_MARGIN);
  h.x = hpPos.x;
  h.z = hpPos.z;

  // 朝向：按住鼠标左键走手动精确瞄准，否则自动锁定最近敌人或沿移动方向
  let aimAng = h.ang;
  if (input.aimActive && typeof input.aimX === 'number' && typeof input.aimZ === 'number') {
    aimAng = Math.atan2(input.aimX - h.x, input.aimZ - h.z);
  } else {
    const tgt = nearestEnemy(state, h.x, h.z, 26);
    if (tgt) aimAng = Math.atan2(tgt.x - h.x, tgt.z - h.z);
    else if (Math.hypot(h.vx, h.vz) > 0.1) aimAng = Math.atan2(h.vx, h.vz);
  }
  h.ang = aimAng;

  // 主武器开火（严格读取 spec）
  if (spec.kind === 'blade') {
    const halfPeriod = spec.cd / 2;
    h.bladePhase += dt;
    let guard = 0;
    while (h.bladePhase >= halfPeriod && guard++ < 4) {
      h.bladePhase -= halfPeriod;
      fireVolley(state, aimAng, 1.0, true);
      h.bladeDir = -h.bladeDir;
    }
  } else {
    h.shootCd -= dt;
    if (h.shootCd <= 0) {
      const hasTarget = input.aimActive || Boolean(nearestEnemy(state, h.x, h.z, 26));
      if (hasTarget) {
        fireVolley(state, aimAng, 1.0, true);
        h.shootCd = spec.cd;
      } else {
        h.shootCd = 0.08;
      }
    }
  }

  stepBurstQueue(state, dt);
  stepUlt(state, dt);
  stepBullets(state, dt);
  stepEnemiesAndBoss(state, dt);
  stepPickups(state, dt);
  stepSpawnAndWave(state, dt);

  return state;
}

export function getHeroSummary(state) {
  const dps = Math.round(estimateEffectiveDps(state.spec, { single: false }));
  const bossDps = Math.round(estimateEffectiveDps(state.spec, { single: true }));
  return { dps, bossDps, spec: state.spec, stats: state.heroStats };
}
