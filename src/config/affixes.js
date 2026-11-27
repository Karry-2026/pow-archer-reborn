/**
 * 词条注册表（单源真相）：按职业过滤、无废牌、接入 computeAttackSpec 与 combat.js
 */
export const RARITY_META = {
  common: { label: '常规改造', color: '#4a7fb8', weight: 1.45 },
  rare: { label: '稀有机制', color: '#7b2ff7', weight: 1.10 },
  epic: { label: '史诗质变', color: '#ff2e88', weight: 0.78 },
  keystone: { label: '终极觉醒', color: '#ffe600', weight: 1.40 }
};

export const AFFIXES = {
  // ── 弹道与形态改造 ──
  front_plus: {
    id: 'front_plus',
    name: '前向并射',
    short: '前+',
    rarity: 'rare',
    maxStack: 2,
    weapons: ['bow', 'laser', 'bomb'],
    tag: '弹道',
    desc: (lv) => `正前方额外发射 +${lv} 弹道`
  },
  diag_shots: {
    id: 'diag_shots',
    name: '斜向翼矢',
    short: '斜+',
    rarity: 'rare',
    maxStack: 2,
    weapons: ['bow', 'laser', 'bomb'],
    tag: '弹道',
    desc: (lv) => `左右对称追加 ${lv * 2} 道斜向弹道`
  },
  rear_shot: {
    id: 'rear_shot',
    name: '背向警戒',
    short: '背+',
    rarity: 'common',
    maxStack: 1,
    weapons: ['bow', 'bomb'],
    tag: '防绕后',
    desc: () => '开火时同步向正后方射出 1 道弹道'
  },
  ricochet: {
    id: 'ricochet',
    name: '弹射回响',
    short: '弹',
    rarity: 'rare',
    maxStack: 2,
    weapons: ['bow', 'bomb'],
    tag: '反弹',
    desc: (lv) => `命中或碰壁可弹射 +${lv} 次`
  },
  pierce_plus: {
    id: 'pierce_plus',
    name: '破甲穿透',
    short: '穿',
    rarity: 'common',
    maxStack: 2,
    weapons: ['bow'],
    tag: '穿透',
    desc: (lv) => `箭矢额外穿透 ${lv * 2} 名敌人`
  },
  split_shot: {
    id: 'split_shot',
    name: '裂片飞溅',
    short: '裂',
    rarity: 'epic',
    maxStack: 2,
    weapons: ['bow', 'laser', 'bomb'],
    tag: '分裂',
    desc: (lv) => `命中分裂出 ${lv + 1} 枚侧向碎片`
  },
  double_burst: {
    id: 'double_burst',
    name: '二段连发',
    short: '连',
    rarity: 'epic',
    maxStack: 1,
    weapons: 'all',
    tag: '连击',
    desc: () => '攻击时额外触发二段连发'
  },

  // ── 近战与爆破专属形态 ──
  blade_count: {
    id: 'blade_count',
    name: '飞刃增殖',
    short: '刃+',
    rarity: 'common',
    maxStack: 3,
    weapons: ['blade'],
    tag: '形态',
    desc: (lv) => `环绕刀刃增至 ${2 + lv * 2} 刃，伤害 +${lv * 28}%`
  },
  blade_reach: {
    id: 'blade_reach',
    name: '剑气震荡',
    short: '震',
    rarity: 'common',
    maxStack: 3,
    weapons: ['blade'],
    tag: '控场',
    desc: (lv) => `挥砍半径 +${lv * 24}%，附带击退`
  },
  blast_zone: {
    id: 'blast_zone',
    name: '高爆冲击',
    short: '爆',
    rarity: 'common',
    maxStack: 3,
    weapons: ['bomb'],
    tag: '范围',
    desc: (lv) => `爆炸半径 +${lv * 25}%、伤害 +${lv * 12}%`
  },

  // ── 元素、暴击与续航联动 ──
  frost_chill: {
    id: 'frost_chill',
    name: '极寒附魔',
    short: '寒',
    rarity: 'common',
    maxStack: 2,
    weapons: 'all',
    tag: '控场',
    desc: (lv) => `命中减速敌人 ${lv === 1 ? '35%' : '50%'} 并附带易伤`
  },
  crit_edge: {
    id: 'crit_edge',
    name: '致命锐度',
    short: '暴',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '暴击',
    desc: (lv) => `暴击率 +${lv * 14}%，暴击倍率提至 ${(2 + lv * 0.3).toFixed(1)}×`
  },
  crit_nova: {
    id: 'crit_nova',
    name: '爆裂新星',
    short: '星',
    rarity: 'epic',
    maxStack: 1,
    weapons: 'all',
    tag: '暴击联动',
    desc: () => '暴击时在目标处引爆范围震荡波'
  },
  lifesteal: {
    id: 'lifesteal',
    name: '嗜血收割',
    short: '吸',
    rarity: 'rare',
    maxStack: 2,
    weapons: 'all',
    tag: '续航',
    desc: (lv) => `击杀回复 ${lv === 1 ? '2' : '3.5'} HP，暴击额外回血`
  },

  // ── 高体感基础成长 ──
  power_up: {
    id: 'power_up',
    name: '火力超频',
    short: '伤+',
    rarity: 'common',
    maxStack: 4,
    weapons: 'all',
    tag: '伤害',
    desc: (lv) => `主武器伤害 +${lv * 30}%`
  },
  rapid_fire: {
    id: 'rapid_fire',
    name: '疾速装填',
    short: '速+',
    rarity: 'common',
    maxStack: 4,
    weapons: 'all',
    tag: '攻速',
    desc: (lv) => `攻击频率 +${lv * 25}%`
  },
  swift_dash: {
    id: 'swift_dash',
    name: '幻影步法',
    short: '步+',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '机动',
    desc: (lv) => `移速 +${lv * 12}%，冲刺冷却缩减 ${Math.round((1 - Math.pow(0.78, lv)) * 100)}%`
  },
  vitality: {
    id: 'vitality',
    name: '铁壁体魄',
    short: '血+',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '生存',
    desc: (lv) => `生命上限 +${lv * 35}，立即回复 35 点生命`
  },

  // ── 终极觉醒（Keystone · 累计 ≥5 词条进池 · 解锁空格/点击大招）──
  ks_arrow_rain: {
    id: 'ks_arrow_rain',
    name: '觉醒 · 暴雨天降',
    short: '雨',
    rarity: 'keystone',
    maxStack: 1,
    weapons: ['bow'],
    tag: '终极觉醒',
    ultName: '暴雨天降',
    ultCd: 7.0,
    ultDur: 1.8,
    desc: () => '全武器增伤 +20%，解锁空格大招：倾泻漫天高爆箭雨'
  },
  ks_prism_overdrive: {
    id: 'ks_prism_overdrive',
    name: '觉醒 · 棱镜湮灭',
    short: '棱',
    rarity: 'keystone',
    maxStack: 1,
    weapons: ['laser'],
    tag: '终极觉醒',
    ultName: '棱镜湮灭',
    ultCd: 6.5,
    ultDur: 0.70,
    desc: () => '全武器增伤 +20%，解锁空格大招：三束贯穿光柱持续灼烧'
  },
  ks_blood_moon: {
    id: 'ks_blood_moon',
    name: '觉醒 · 血月剑阵',
    short: '月',
    rarity: 'keystone',
    maxStack: 1,
    weapons: ['blade'],
    tag: '终极觉醒',
    ultName: '血月剑阵',
    ultCd: 6.0,
    ultDur: 1.1,
    desc: () => '全武器增伤 +20%，解锁空格大招：聚拢周身敌人并爆发吸血斩击'
  },
  ks_carpet_bomb: {
    id: 'ks_carpet_bomb',
    name: '觉醒 · 天火地毯',
    short: '核',
    rarity: 'keystone',
    maxStack: 1,
    weapons: ['bomb'],
    tag: '终极觉醒',
    ultName: '天火地毯',
    ultCd: 7.0,
    ultDur: 1.0,
    desc: () => '全武器增伤 +20%，解锁空格大招：召唤连环航弹地毯轰炸'
  }
};

export const AFFIX_KEYS = Object.keys(AFFIXES);

export function isAffixAllowedForWeapon(affix, weaponId) {
  return affix.weapons === 'all' || (Array.isArray(affix.weapons) && affix.weapons.includes(weaponId));
}
