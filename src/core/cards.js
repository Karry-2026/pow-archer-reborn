/**
 * 升级 / 宝箱三选一卡池状态机（0 跨职业废牌 · 0 重复 · 宝箱 Rare+ 保底 · 觉醒 ≥5 词条保底）
 */
import { AFFIXES, AFFIX_KEYS, RARITY_META, isAffixAllowedForWeapon } from '../config/affixes.js';

export const KEYSTONE_UNLOCK_AFFIXES = 5;
export const KEYSTONE_PITY_LEVELS = 3;

function weightedPick(items, rng) {
  let total = 0;
  for (let i = 0; i < items.length; i++) total += items[i].weight;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= items[i].weight;
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function collectPool(state, { minRarity = null, excludeKeystone = false } = {}) {
  const { weaponId, affixes, affixCount, keystoneId } = state.hero;
  const allowKeystone = !excludeKeystone && !keystoneId && affixCount >= KEYSTONE_UNLOCK_AFFIXES;
  const rarityRank = { common: 0, rare: 1, epic: 2, keystone: 3 };
  const minRank = minRarity ? rarityRank[minRarity] : 0;
  const list = [];

  for (const id of AFFIX_KEYS) {
    const def = AFFIXES[id];
    if (!isAffixAllowedForWeapon(def, weaponId)) continue;
    const cur = affixes[id] || 0;
    if (cur >= def.maxStack) continue;
    if (def.rarity === 'keystone' && !allowKeystone) continue;
    if (rarityRank[def.rarity] < minRank) continue;

    // 已经持有 1 级的常规/核心词条略微提升连续堆叠权重，鼓励成形构筑
    let weight = RARITY_META[def.rarity].weight;
    if (cur > 0 && def.rarity !== 'keystone') weight *= 1.25;
    list.push({ id, def, cur, nextLv: cur + 1, weight });
  }
  return list;
}

function makeAffixOption(entry) {
  return {
    type: 'affix',
    id: entry.id,
    name: entry.def.name,
    short: entry.def.short,
    rarity: entry.def.rarity,
    tag: entry.def.tag,
    curLv: entry.cur,
    nextLv: entry.nextLv,
    maxStack: entry.def.maxStack,
    desc: entry.def.desc(entry.nextLv)
  };
}

function makeFallbackOption(kind, limitPlus = 0) {
  if (kind === 'heal') {
    return {
      type: 'heal',
      id: '__heal__',
      name: '战地急救',
      short: 'HP',
      rarity: 'common',
      tag: '回复',
      curLv: 0,
      nextLv: 1,
      maxStack: 99,
      desc: '立即恢复 35% 最大生命值，稳住血线'
    };
  }
  return {
    type: 'limit',
    id: '__limit__',
    name: '极限超频',
    short: '极',
    rarity: 'epic',
    tag: '无限成长',
    curLv: limitPlus,
    nextLv: limitPlus + 1,
    maxStack: 99,
    desc: `主武器额外 +10% 伤害（累计已叠 +${(limitPlus + 1) * 10}%）`
  };
}

export function rollLevelChoices(state, rng = Math.random) {
  const { hero } = state;
  const pool = collectPool(state);
  const out = [];
  const pickedIds = new Set();

  // 觉醒保底逻辑：≥5 词条后若连续未见到，第 3 级必出
  const ksEntry = pool.find((p) => p.def.rarity === 'keystone');
  if (ksEntry && (hero.keystoneDry || 0) >= KEYSTONE_PITY_LEVELS - 1) {
    out.push(makeAffixOption(ksEntry));
    pickedIds.add(ksEntry.id);
  }

  // 从可用池无放回抽满 3 张（绝不重复，觉醒至多 1 张）
  while (out.length < 3) {
    const remain = pool.filter((p) => !pickedIds.has(p.id) && !(p.def.rarity === 'keystone' && out.some((o) => o.rarity === 'keystone')));
    if (!remain.length) break;
    const chosen = weightedPick(remain, rng);
    out.push(makeAffixOption(chosen));
    pickedIds.add(chosen.id);
  }

  // 低血量保护：HP < 40% 且未包含觉醒卡时，将最后一张替换为战地急救
  if (hero.hp < hero.maxhp * 0.40 && out.length >= 2) {
    const idx = out.findLastIndex ? out.findLastIndex((o) => o.rarity !== 'keystone') : (() => {
      for (let i = out.length - 1; i >= 0; i--) if (out[i].rarity !== 'keystone') return i;
      return -1;
    })();
    if (idx >= 0 && !out.some((o) => o.type === 'heal')) {
      out[idx] = makeFallbackOption('heal', hero.limitPlus || 0);
    }
  }

  // 兜底填满 3 张（卡池全满时进入极限超频 + 急救）
  while (out.length < 3) {
    if (out.length === 2 && !out.some((o) => o.type === 'heal')) {
      out.push(makeFallbackOption('heal', hero.limitPlus || 0));
    } else {
      out.push(makeFallbackOption('limit', hero.limitPlus || 0));
    }
  }

  // 更新保底计数：池中有觉醒却未刷出则 +1，刷出或尚未达标清零
  if (ksEntry && !out.some((o) => o.rarity === 'keystone')) {
    hero.keystoneDry = (hero.keystoneDry || 0) + 1;
  } else {
    hero.keystoneDry = 0;
  }

  return out;
}

export function rollChestChoices(state, rng = Math.random) {
  const { hero } = state;
  const out = [];
  const pickedIds = new Set();

  // 宝箱保证至少 1 张 Rare 或 Epic 词条（池中有高稀有度词条时 100% 兑现）
  const highPool = collectPool(state, { minRarity: 'rare', excludeKeystone: true });
  if (highPool.length) {
    const chosen = weightedPick(highPool, rng);
    out.push(makeAffixOption(chosen));
    pickedIds.add(chosen.id);
  }

  const allPool = collectPool(state);
  while (out.length < 3) {
    const remain = allPool.filter((p) => !pickedIds.has(p.id));
    if (!remain.length) break;
    const chosen = weightedPick(remain, rng);
    out.push(makeAffixOption(chosen));
    pickedIds.add(chosen.id);
  }

  while (out.length < 3) {
    out.push(makeFallbackOption('limit', hero.limitPlus || 0));
  }
  return out;
}

export function applyChoice(state, option, onRefreshDerived) {
  const { hero } = state;
  if (option.type === 'affix') {
    const def = AFFIXES[option.id];
    const prev = hero.affixes[option.id] || 0;
    const next = Math.min(def.maxStack, prev + 1);
    hero.affixes[option.id] = next;
    hero.affixCount = (hero.affixCount || 0) + 1;
    if (option.id === 'vitality' && next > prev) {
      hero.maxhp += 35;
      hero.hp = Math.min(hero.maxhp, hero.hp + 35);
    }
    if (def.rarity === 'keystone') {
      hero.keystoneId = option.id;
      hero.ultCharge = 1.0; // 获得觉醒瞬间满蓄力可直接体验
    }
  } else if (option.type === 'limit') {
    hero.limitPlus = (hero.limitPlus || 0) + 1;
  } else if (option.type === 'heal') {
    hero.hp = Math.min(hero.maxhp, hero.hp + hero.maxhp * 0.35);
  }
  if (typeof onRefreshDerived === 'function') onRefreshDerived(state);
}
