/**
 * 波次、敌人、分段经验曲线与固定阶梯 BOSS 单源配置
 */
export const ARENA_RADIUS = 40;
export const MAX_ENEMIES = 160;
export const WAVE_COUNT = 10;
export const WAVE_DURATION = 34;

export const ENEMY_TYPES = {
  blob: { id: 'blob', name: '墨渍虫', hp: 8, spd: 3.5, dmg: 14, xp: 2, r: 0.70, scale: 1.25, role: '基础炮灰，直线追击' },
  spiker: { id: 'spiker', name: '尖刺兽', hp: 13, spd: 5.3, dmg: 18, xp: 3, r: 0.65, scale: 1.25, role: '高速突袭，逼迫冲刺走位' },
  chunk: { id: 'chunk', name: '肥球', hp: 40, spd: 2.2, dmg: 25, xp: 6, r: 1.12, scale: 1.20, role: '高血肉盾，封堵路线' },
  thrower: { id: 'thrower', name: '投掷手', hp: 19, spd: 2.9, dmg: 16, xp: 4, r: 0.76, scale: 1.25, role: '远程抛射墨弹，打断站桩' }
};

export const ENEMY_KEYS = Object.keys(ENEMY_TYPES);

/**
 * 10 波分段曲线：1-3 教学期，4-7 构筑考验期，8-10 终局收割期
 */
export const WAVE_TABLE = [
  { wave: 1, hpMul: 1.00, dmgMul: 1.00, rateMul: 1.00, baseSpawnRate: 1.75, label: '呼吸区 · 适应走位与冲刺' },
  { wave: 2, hpMul: 1.35, dmgMul: 1.08, rateMul: 1.06, baseSpawnRate: 2.15, label: '首次词条质变' },
  { wave: 3, hpMul: 1.85, dmgMul: 1.16, rateMul: 1.12, baseSpawnRate: 2.60, label: '投掷手入场' },
  { wave: 4, hpMul: 2.60, dmgMul: 1.24, rateMul: 1.18, baseSpawnRate: 3.05, label: '精英高频现身' },
  { wave: 5, hpMul: 3.60, dmgMul: 1.32, rateMul: 1.25, baseSpawnRate: 3.45, label: 'BOSS · 裂口巨兽' },
  { wave: 6, hpMul: 4.90, dmgMul: 1.40, rateMul: 1.32, baseSpawnRate: 3.90, label: '觉醒大招窗口' },
  { wave: 7, hpMul: 6.60, dmgMul: 1.48, rateMul: 1.40, baseSpawnRate: 4.35, label: '高密度围堵测试' },
  { wave: 8, hpMul: 9.00, dmgMul: 1.56, rateMul: 1.48, baseSpawnRate: 4.80, label: '肥球潮压境' },
  { wave: 9, hpMul: 12.20, dmgMul: 1.65, rateMul: 1.56, baseSpawnRate: 5.25, label: '终极构筑成型' },
  { wave: 10, hpMul: 16.00, dmgMul: 1.75, rateMul: 1.65, baseSpawnRate: 5.65, label: '终局 · 千手墨神' }
];

/**
 * 固定阶梯 BOSS 定义（彻底取消 100% 实时 DPS 膨胀）
 */
export const BOSS_DEFS = {
  maw: {
    kind: 'maw',
    wave: 5,
    name: '裂口巨兽',
    fixedHp: 3600,
    radius: 2.15,
    speed: 4.7,
    contactDmg: 28,
    phase2Ratio: 0.62,
    phase2Invuln: 3.2,
    rageRatio: 0.30,
    rageInvuln: 1.8,
    chargeCd: 4.5,
    novaCd: 6.4,
    desc: '第 5 波贴地猛兽，蓄力冲锋 + 十八向震地弹'
  },
  hands: {
    kind: 'hands',
    wave: 10,
    name: '千手墨神',
    fixedHp: 11500,
    radius: 2.35,
    speed: 3.7,
    contactDmg: 34,
    phase2Ratio: 0.62,
    phase2Invuln: 3.5,
    rageRatio: 0.30,
    rageInvuln: 2.0,
    ringCd: 3.3,
    aimCd: 4.6,
    tpCd: 7.4,
    desc: '第 10 波浮空邪神，十六向墨雨 + 三连追踪弹 + 瞬移'
  }
};

export const DENSITY_RATES = [
  { v: 0.65, n: '悠闲' },
  { v: 1.00, n: '标准' },
  { v: 1.55, n: '狂暴' },
  { v: 2.30, n: '地狱' }
];

/**
 * 分段二次经验曲线：Lv1->Lv2=14 迅速正反馈，中后期平滑抑制连续弹窗
 */
export function xpForLevel(lv) {
  return Math.round(8 + lv * 5 + lv * lv * 0.9);
}

export function getWaveCurve(wave, progress = 0) {
  const idx = Math.max(0, Math.min(WAVE_TABLE.length - 1, wave - 1));
  const row = WAVE_TABLE[idx];
  const p = Math.max(0, Math.min(1, progress));
  return {
    hp: row.hpMul * (1 + 0.06 * p),
    dmg: row.dmgMul * (1 + 0.05 * p),
    rate: row.rateMul,
    baseSpawnRate: row.baseSpawnRate
  };
}

export function waveUnlockTypes(wave) {
  const pool = ['blob', 'blob', 'blob', 'spiker', 'chunk'];
  if (wave >= 3) pool.push('thrower');
  if (wave >= 4) pool.push('spiker');
  if (wave >= 6) pool.push('thrower', 'chunk');
  if (wave >= 8) pool.push('chunk', 'spiker');
  return pool;
}
