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
    desc: (lv) => `正前向弹道 +${lv}（单发伤害折算 82%/层，大幅强化正面压制）`
  },
  diag_shots: {
    id: 'diag_shots',
    name: '斜向翼矢',
    short: '斜+',
    rarity: 'rare',
    maxStack: 2,
    weapons: ['bow', 'laser', 'bomb'],
    tag: '弹道',
    desc: (lv) => `左右对称追加 ${lv * 2} 道斜向弹道（${lv === 1 ? '±24°' : '±24° / ±44°'}）`
  },
  rear_shot: {
    id: 'rear_shot',
    name: '背向警戒',
    short: '背+',
    rarity: 'common',
    maxStack: 1,
    weapons: ['bow', 'bomb'],
    tag: '防绕后',
    desc: () => '开火时向正后方同步射出 1 道 80% 伤害弹道，反制追兵'
  },
  ricochet: {
    id: 'ricochet',
    name: '弹射回响',
    short: '弹',
    rarity: 'rare',
    maxStack: 2,
    weapons: ['bow', 'bomb'],
    tag: '反弹',
    desc: (lv) => `弹体碰壁或命中后弹射 +${lv} 次（保留 85% 伤害）`
  },
  pierce_plus: {
    id: 'pierce_plus',
    name: '破甲穿透',
    short: '穿',
    rarity: 'common',
    maxStack: 2,
    weapons: ['bow'],
    tag: '穿透',
    desc: (lv) => `箭矢可穿透人数 +${lv * 2}（贯穿后保留 88% 伤害）`
  },
  split_shot: {
    id: 'split_shot',
    name: '裂片飞溅',
    short: '裂',
    rarity: 'epic',
    maxStack: 2,
    weapons: ['bow', 'laser', 'bomb'],
    tag: '分裂',
    desc: (lv) => `首次命中目标分裂出 ${lv + 1} 枚 45% 伤害能量碎片射向两侧`
  },
  double_burst: {
    id: 'double_burst',
    name: '二段连发',
    short: '连',
    rarity: 'epic',
    maxStack: 1,
    weapons: 'all',
    tag: '连击',
    desc: () => '攻击后 90ms 追加第 2 轮 72% 伤害攻击（近战为额外回响斩）'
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
    desc: (lv) => `环绕刀刃数 +${lv * 2}（总 ${2 + lv * 2} 刃），斩击伤害 +${lv * 28}%`
  },
  blade_reach: {
    id: 'blade_reach',
    name: '剑气震荡',
    short: '震',
    rarity: 'common',
    maxStack: 3,
    weapons: ['blade'],
    tag: '控场',
    desc: (lv) => `连刃外扩半径 +${lv * 24}%、伤害 +${lv * 10}%，附带强力击退`
  },
  blast_zone: {
    id: 'blast_zone',
    name: '高爆冲击',
    short: '爆',
    rarity: 'common',
    maxStack: 3,
    weapons: ['bomb'],
    tag: '范围',
    desc: (lv) => `炸弹爆炸半径 +${lv * 25}%、伤害 +${lv * 12}%，击退范围敌人`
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
    desc: (lv) => `命中减速敌人 ${lv === 1 ? '35%' : '50%'}（持续 2.2s）并附加 10% 易伤`
  },
  crit_edge: {
    id: 'crit_edge',
    name: '致命锐度',
    short: '暴',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '暴击',
    desc: (lv) => `暴击率 +${lv * 14}%，暴击伤害倍率提至 ${(2 + lv * 0.3).toFixed(1)}×`
  },
  crit_nova: {
    id: 'crit_nova',
    name: '爆裂新星',
    short: '星',
    rarity: 'epic',
    maxStack: 1,
    weapons: 'all',
    tag: '暴击联动',
    desc: () => '任意攻击暴击时在目标点引爆半径 2.4、60% 伤害震荡波'
  },
  lifesteal: {
    id: 'lifesteal',
    name: '嗜血收割',
    short: '吸',
    rarity: 'rare',
    maxStack: 2,
    weapons: 'all',
    tag: '续航',
    desc: (lv) => `击杀恢复 ${lv === 1 ? '2.0' : '3.5'} HP，暴击命中额外恢复 1 HP`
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
    desc: (lv) => `主武器最终伤害 +${lv * 30}%`
  },
  rapid_fire: {
    id: 'rapid_fire',
    name: '疾速装填',
    short: '速+',
    rarity: 'common',
    maxStack: 4,
    weapons: 'all',
    tag: '攻速',
    desc: (lv) => `主武器攻击频率 +${lv * 25}%`
  },
  swift_dash: {
    id: 'swift_dash',
    name: '幻影步法',
    short: '步+',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '机动',
    desc: (lv) => `移动速度 +${lv * 12}%，Dash 冲刺冷却缩减 ${Math.round((1 - Math.pow(0.78, lv)) * 100)}%`
  },
  vitality: {
    id: 'vitality',
    name: '铁壁体魄',
    short: '血+',
    rarity: 'common',
    maxStack: 3,
    weapons: 'all',
    tag: '生存',
    desc: (lv) => `生命上限 +${lv * 35}（立即恢复 35 点生命）`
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
    desc: () => '全武器增伤 +20%，并解锁主动大招：1.8s 内战场降下 48 支高爆箭雨'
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
    desc: () => '全武器增伤 +20%，并解锁主动大招：扇形 3 束粗光柱持续贯穿灼烧'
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
    desc: () => '全武器增伤 +20%，并解锁主动大招：聚拢 9 单位敌人爆发 4.2× 血月斩并吸血'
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
    desc: () => '全武器增伤 +20%，并解锁主动大招：10 颗连环航弹覆盖 + 中央 4.5× 核爆'
  }
};

export const AFFIX_KEYS = Object.keys(AFFIXES);

export function isAffixAllowedForWeapon(affix, weaponId) {
  return affix.weapons === 'all' || (Array.isArray(affix.weapons) && affix.weapons.includes(weaponId));
}
