/**
 * 自动化数值审计脚本：校验单源配置完整性、4 职业平衡极差、固定 BOSS TTK 与经验曲线
 */
import assert from 'node:assert/strict';
import { WEAPONS, WEAPON_KEYS } from '../src/config/weapons.js';
import { AFFIXES, AFFIX_KEYS, isAffixAllowedForWeapon } from '../src/config/affixes.js';
import { BOSS_DEFS, WAVE_TABLE, xpForLevel } from '../src/config/waves.js';
import { computeAttackSpec, estimateEffectiveDps } from '../src/core/stats.js';

function check(name, cond, detail = '') {
  if (!cond) {
    console.error(`FAIL ${name} ${detail}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`PASS ${name}${detail ? ' — ' + detail : ''}`);
  return true;
}

// 1. 配置引用完整性
for (const wid of WEAPON_KEYS) {
  const w = WEAPONS[wid];
  const ks = AFFIXES[w.keystoneId];
  check(`职业 ${wid} 觉醒引用合法`, Boolean(ks && ks.rarity === 'keystone' && isAffixAllowedForWeapon(ks, wid)), w.keystoneId);
}

for (const aid of AFFIX_KEYS) {
  const a = AFFIXES[aid];
  if (a.weapons !== 'all') {
    const valid = a.weapons.every((id) => Boolean(WEAPONS[id]));
    check(`词条 ${aid} 适用武器有效`, valid, JSON.stringify(a.weapons));
  }
}

// 2. 四职业 3 阶段 DPS 与极差检查
const MID_PRESETS = {
  bow: { front_plus: 1, diag_shots: 1, pierce_plus: 1, power_up: 2, rapid_fire: 2, crit_edge: 1 },
  laser: { front_plus: 1, diag_shots: 1, power_up: 2, rapid_fire: 2, crit_edge: 2 },
  blade: { blade_count: 2, blade_reach: 1, power_up: 2, rapid_fire: 2, crit_edge: 1 },
  bomb: { front_plus: 1, blast_zone: 2, power_up: 2, rapid_fire: 2, crit_edge: 1 }
};

const LATE_PRESETS = {
  bow: { front_plus: 2, diag_shots: 2, pierce_plus: 2, split_shot: 1, double_burst: 1, power_up: 2, rapid_fire: 2, crit_edge: 2, ks_arrow_rain: 1 },
  laser: { front_plus: 2, diag_shots: 2, split_shot: 1, double_burst: 1, power_up: 3, rapid_fire: 2, crit_edge: 2, ks_prism_overdrive: 1 },
  blade: { blade_count: 3, blade_reach: 3, double_burst: 1, power_up: 3, rapid_fire: 2, crit_edge: 2, frost_chill: 1, ks_blood_moon: 1 },
  bomb: { front_plus: 2, diag_shots: 1, blast_zone: 3, split_shot: 1, double_burst: 1, power_up: 2, rapid_fire: 2, crit_edge: 2, ks_carpet_bomb: 1 }
};

function evaluateStage(stageName, presets, maxRatio) {
  const cleave = {};
  const single = {};
  for (const wid of WEAPON_KEYS) {
    const spec = computeAttackSpec(wid, presets ? presets[wid] : {});
    cleave[wid] = Number(estimateEffectiveDps(spec, { single: false }).toFixed(1));
    single[wid] = Number(estimateEffectiveDps(spec, { single: true }).toFixed(1));
  }
  const cVals = Object.values(cleave);
  const sVals = Object.values(single);
  const cRatio = Math.max(...cVals) / Math.min(...cVals);
  const sRatio = Math.max(...sVals) / Math.min(...sVals);
  console.log(`\n[${stageName}] 清怪 DPS:`, cleave, `| 极差=${cRatio.toFixed(2)}×`);
  console.log(`[${stageName}] 单体 DPS:`, single, `| 极差=${sRatio.toFixed(2)}×`);
  check(`${stageName} 清怪 DPS 极差 <= ${maxRatio}×`, cRatio <= maxRatio, `${cRatio.toFixed(2)}×`);
  check(`${stageName} 单体 DPS 极差 <= ${maxRatio + 0.10}×`, sRatio <= maxRatio + 0.10, `${sRatio.toFixed(2)}×`);
  return { cleave, single };
}

evaluateStage('裸装 0 词条', null, 1.35);
const mid = evaluateStage('中期 8 词条 (Wave 5 前 Lv8)', MID_PRESETS, 1.45);
const late = evaluateStage('成型 14 词条 (Wave 10)', LATE_PRESETS, 1.45);

// 3. 固定 BOSS 血量与三档 TTK 区间验证
console.log('\n[固定 BOSS TTK 验证]');
for (const wid of WEAPON_KEYS) {
  const w5Ttk = BOSS_DEFS.maw.fixedHp / mid.single[wid] + BOSS_DEFS.maw.phase2Invuln;
  const w10Ttk = BOSS_DEFS.hands.fixedHp / late.single[wid] + BOSS_DEFS.hands.phase2Invuln;
  console.log(`  ${wid}: Wave5(3600 HP) 预计=${w5Ttk.toFixed(1)}s | Wave10(11500 HP) 预计=${w10Ttk.toFixed(1)}s`);
  check(`${wid} Wave5 BOSS TTK 落在 [14s, 32s]`, w5Ttk >= 14 && w5Ttk <= 32, `${w5Ttk.toFixed(1)}s`);
  check(`${wid} Wave10 BOSS TTK 落在 [14s, 36s]`, w10Ttk >= 14 && w10Ttk <= 36, `${w10Ttk.toFixed(1)}s`);
}

// 4. 分段经验曲线单调性检查
let prevXp = 0;
let okXp = true;
for (let lv = 1; lv <= 20; lv++) {
  const need = xpForLevel(lv);
  if (need <= prevXp) okXp = false;
  prevXp = need;
}
check('经验曲线严格单调递增 (Lv1..20)', okXp, `Lv1=${xpForLevel(1)}, Lv8=${xpForLevel(8)}, Lv15=${xpForLevel(15)}`);
check('Wave 表完整覆盖 10 波', WAVE_TABLE.length === 10 && WAVE_TABLE[9].wave === 10);

if (process.exitCode) process.exit(process.exitCode);
console.log('\nALL BALANCE AUDITS PASSED');
