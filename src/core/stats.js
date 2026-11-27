/**
 * 唯一属性与攻击规格解析器（Single Source of Truth）
 * 禁止 combat.js 与 UI 自行硬编码任何弹数、伤害或冷却系数
 */
import { getWeapon } from '../config/weapons.js';
import { AFFIXES } from '../config/affixes.js';

export const BASE_CRIT_CHANCE = 0.08;
export const BASE_CRIT_MUL = 2.0;
export const BASE_PICK_RADIUS = 5.0;
export const BASE_DASH_CD = 2.8;
export const BASE_DASH_DUR = 0.18;
export const BASE_DASH_INVULN = 0.24;
export const BASE_DASH_SPEED_MUL = 2.9;

export function computeHeroStats(weaponId, affixes = {}) {
  const w = getWeapon(weaponId);
  const swift = affixes.swift_dash || 0;
  const vit = affixes.vitality || 0;

  return {
    weaponId: w.id,
    maxhp: w.baseHp + vit * 35,
    speed: w.baseSpeed * (1 + swift * 0.12),
    pickRadius: BASE_PICK_RADIUS + swift * 0.4,
    dashCd: Math.max(1.0, BASE_DASH_CD * Math.pow(0.78, swift)),
    dashDur: BASE_DASH_DUR,
    dashInvuln: BASE_DASH_INVULN,
    dashSpeedMul: BASE_DASH_SPEED_MUL
  };
}

export function computeAttackSpec(weaponId, affixes = {}, limitPlus = 0) {
  const w = getWeapon(weaponId);
  const frontPlus = affixes.front_plus || 0;
  const diagPairs = affixes.diag_shots || 0;
  const rearCount = affixes.rear_shot || 0;
  const ricochet = affixes.ricochet || 0;
  const piercePlus = affixes.pierce_plus || 0;
  const splitLv = affixes.split_shot || 0;
  const burstLv = affixes.double_burst || 0;
  const bladeCountLv = affixes.blade_count || 0;
  const bladeReachLv = affixes.blade_reach || 0;
  const blastZoneLv = affixes.blast_zone || 0;
  const frostLv = affixes.frost_chill || 0;
  const critLv = affixes.crit_edge || 0;
  const critNovaLv = affixes.crit_nova || 0;
  const stealLv = affixes.lifesteal || 0;
  const powerLv = affixes.power_up || 0;
  const rapidLv = affixes.rapid_fire || 0;

  const keystoneId = w.keystoneId && (affixes[w.keystoneId] || 0) > 0 ? w.keystoneId : null;
  const keystoneMul = keystoneId ? 1.20 : 1.0;

  // 伤害乘区：基础 × 火力超频 × 连刃/爆破专属 × 觉醒 × 极限超频 × 多弹道折算
  const powerMul = 1 + powerLv * 0.30;
  const limitMul = 1 + limitPlus * 0.10;
  const meleeWeaponMul = w.kind === 'blade' ? (1 + bladeCountLv * 0.28 + bladeReachLv * 0.10) : 1.0;
  const bombWeaponMul = w.kind === 'bomb' ? (1 + blastZoneLv * 0.12) : 1.0;
  const frontVolleyAtten = Math.pow(0.82, frontPlus);
  const diagAtten = Math.pow(0.84, diagPairs);

  const dmg = w.baseDmg * powerMul * meleeWeaponMul * bombWeaponMul * keystoneMul * limitMul * frontVolleyAtten * diagAtten;
  const cd = w.baseCd / (1 + rapidLv * 0.25);

  const frontCount = w.kind === 'blade' ? 0 : 1 + frontPlus;
  const diagCount = w.kind === 'blade' ? 0 : diagPairs * 2;
  const rearFinal = (w.id === 'bow' || w.id === 'bomb') ? rearCount : 0;
  const totalShots = w.kind === 'blade' ? 1 : frontCount + diagCount + rearFinal;

  const splitCount = splitLv > 0 ? splitLv + 1 : 0;
  const splitDmgRatio = 0.45;
  const burstCount = burstLv > 0 ? 2 : 1;
  const burstDmgMul = 0.72;

  const critChance = Math.min(0.85, BASE_CRIT_CHANCE + critLv * 0.14);
  const critMul = BASE_CRIT_MUL + critLv * 0.30;

  const ksDef = keystoneId ? AFFIXES[keystoneId] : null;

  return {
    weaponId: w.id,
    kind: w.kind,
    dmg,
    rearDmgMul: 0.80,
    cd,
    frontCount,
    diagPairs,
    rearCount: rearFinal,
    totalShots,
    burstCount,
    burstDmgMul,
    projSpeed: w.projSpeed || 0,
    projLife: w.projLife || 0,
    projRadius: w.projRadius || 0.4,
    pierce: (w.basePierce || 0) + piercePlus * 2,
    ricochet,
    splitCount,
    splitDmgRatio,
    blastR: (w.blastR || 0) * (1 + blastZoneLv * 0.25),
    blastKnock: w.kind === 'bomb' ? 1.2 + blastZoneLv * 2.2 : 0,
    bladeCount: (w.bladeCount || 0) + bladeCountLv * 2,
    bladeMinR: w.bladeMinR || 1.15,
    bladeMaxR: (w.bladeMaxR || 2.75) * (1 + bladeReachLv * 0.24),
    bladeKnock: w.kind === 'blade' ? bladeReachLv * 1.8 : 0,
    chillFactor: frostLv === 0 ? 0 : (frostLv === 1 ? 0.35 : 0.50),
    chillDur: frostLv > 0 ? 2.2 : 0,
    chillVuln: frostLv > 0 ? 1.10 : 1.0,
    critChance,
    critMul,
    critNovaMul: critNovaLv > 0 ? 0.60 : 0,
    critNovaR: 2.4,
    killHeal: stealLv === 0 ? 0 : (stealLv === 1 ? 2.0 : 3.5),
    critHeal: stealLv > 0 ? 1.0 : 0,
    keystoneId,
    ultName: ksDef ? ksDef.ultName : null,
    ultCd: ksDef ? ksDef.ultCd : 0,
    ultDur: ksDef ? ksDef.ultDur : 0,
    cleaveFactor: w.cleaveFactor * (w.kind === 'blade' ? (1 + bladeCountLv * 0.15 + bladeReachLv * 0.16) : (w.kind === 'bomb' ? (1 + blastZoneLv * 0.14) : 1.0)),
    singleFactor: w.singleFactor,
    hitMul: w.hitMul || 1
  };
}

/**
 * 统一清怪与单体有效 DPS 估算（用于 HUD 面板、平衡审计与图鉴）
 */
export function estimateEffectiveDps(spec, { single = false } = {}) {
  const critAvg = 1 + spec.critChance * (spec.critMul - 1);
  const burstAvg = spec.burstCount === 2 ? (1 + spec.burstDmgMul) : 1;
  const novaAvg = 1 + (spec.critNovaMul > 0 ? spec.critChance * spec.critNovaMul * 0.65 : 0);
  const splitAvg = 1 + (spec.splitCount > 0 ? spec.splitCount * spec.splitDmgRatio * (single ? 0.35 : 0.75) : 0);
  const chillAvg = spec.chillVuln || 1;
  const ksUltAvg = spec.keystoneId ? 1.22 : 1.0;

  if (spec.kind === 'blade') {
    const baseRate = (spec.dmg * spec.hitMul) / spec.cd;
    const targetFactor = single ? spec.singleFactor : spec.cleaveFactor;
    return baseRate * targetFactor * burstAvg * critAvg * novaAvg * chillAvg * ksUltAvg;
  }

  // 远程弹道对清怪和单体的有效命中折算
  const diagHitWeight = single ? 0.42 : 0.78;
  const rearHitWeight = single ? 0.08 : 0.40;
  const effectiveProjectiles = spec.frontCount + spec.diagPairs * 2 * diagHitWeight + spec.rearCount * rearHitWeight;
  const targetFactor = single ? spec.singleFactor : spec.cleaveFactor;
  const pierceBonus = (!single && spec.kind === 'arrow' && spec.pierce > 0) ? (1 + Math.min(1.6, spec.pierce * 0.14)) : 1.0;
  const ricochetBonus = spec.ricochet > 0 ? (1 + spec.ricochet * (single ? 0.12 : 0.28)) : 1.0;

  const baseRate = (spec.dmg * effectiveProjectiles) / spec.cd;
  return baseRate * targetFactor * pierceBonus * ricochetBonus * burstAvg * splitAvg * critAvg * novaAvg * chillAvg * ksUltAvg;
}
