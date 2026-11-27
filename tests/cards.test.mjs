/**
 * 10,000 次蒙特卡洛抽卡测试：校验 0 废牌、0 重复、满级退池、宝箱保底与觉醒保底
 */
import assert from 'node:assert/strict';
import { WEAPON_KEYS } from '../src/config/weapons.js';
import { AFFIXES, isAffixAllowedForWeapon } from '../src/config/affixes.js';
import {
  rollLevelChoices,
  rollChestChoices,
  applyChoice,
  KEYSTONE_UNLOCK_AFFIXES,
  KEYSTONE_PITY_LEVELS
} from '../src/core/cards.js';

function makeHeroState(weaponId, affixes = {}, affixCount = 0) {
  return {
    hero: {
      weaponId,
      hp: 100,
      maxhp: 100,
      affixes: { ...affixes },
      affixCount,
      keystoneId: null,
      keystoneDry: 0,
      limitPlus: 0
    }
  };
}

let seed = 20261127;
function rng() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

// 1. 四职业各跑 2,500 轮随机升到满配（共 10,000+ 次抽卡）
let totalDraws = 0;
let chestRareGuaranteed = 0;
let chestDraws = 0;

for (const wid of WEAPON_KEYS) {
  for (let run = 0; run < 250; run++) {
    const st = makeHeroState(wid);
    for (let lv = 1; lv <= 22; lv++) {
      const opts = rollLevelChoices(st, rng);
      totalDraws++;
      assert.equal(opts.length, 3, '每次必须产出 3 张卡');

      // 无重复 ID（兜底极限超频除外，但也至多出现补位）
      const affixIds = opts.filter((o) => o.type === 'affix').map((o) => o.id);
      assert.equal(new Set(affixIds).size, affixIds.length, '同一轮不得出现重复词条');

      // 0 跨职业废牌 + 0 超限 + 未达 5 词条不出觉醒 + 已有觉醒不再出觉醒
      for (const o of opts) {
        if (o.type === 'affix') {
          const def = AFFIXES[o.id];
          assert.ok(isAffixAllowedForWeapon(def, wid), `职业 ${wid} 不应抽到 ${o.id}`);
          assert.ok((st.hero.affixes[o.id] || 0) < def.maxStack, `已满级词条 ${o.id} 不应再出现`);
          if (def.rarity === 'keystone') {
            assert.ok(st.hero.affixCount >= KEYSTONE_UNLOCK_AFFIXES, '未满 5 词条不应出现觉醒');
            assert.equal(st.hero.keystoneId, null, '已觉醒后不应再次出现觉醒');
          }
        }
      }

      // 选择第一张可用词条模拟养成
      applyChoice(st, opts[0]);

      if (lv % 4 === 0) {
        const chestOpts = rollChestChoices(st, rng);
        chestDraws++;
        assert.equal(chestOpts.length, 3);
        const hasAffix = chestOpts.some((o) => o.type === 'affix');
        if (hasAffix) {
          const hasHigh = chestOpts.some((o) => o.rarity === 'rare' || o.rarity === 'epic');
          // 只要池内还有 rare/epic 词条，必须命中至少一张
          const anyHighLeft = Object.values(AFFIXES).some(
            (d) =>
              (d.rarity === 'rare' || d.rarity === 'epic') &&
              isAffixAllowedForWeapon(d, wid) &&
              (st.hero.affixes[d.id] || 0) < d.maxStack
          );
          if (anyHighLeft) {
            assert.ok(hasHigh, `宝箱池仍有高稀有度词条但未保底给出 (${wid})`);
          }
          chestRareGuaranteed++;
        }
        applyChoice(st, chestOpts[0]);
      }
    }
  }
}

// 2. 验证觉醒 3 级保底必触发
for (const wid of WEAPON_KEYS) {
  const st = makeHeroState(wid, { power_up: 3, rapid_fire: 2 }, 5);
  st.hero.keystoneDry = KEYSTONE_PITY_LEVELS - 1;
  const opts = rollLevelChoices(st, rng);
  assert.ok(opts.some((o) => o.rarity === 'keystone'), `${wid} 在干涸第 ${KEYSTONE_PITY_LEVELS} 级必须保底出觉醒`);
}

// 3. 验证低血量 <40% 自动出现战地急救且不挤掉保底觉醒
{
  const st = makeHeroState('bow', { power_up: 3, rapid_fire: 2 }, 5);
  st.hero.hp = 20;
  st.hero.maxhp = 100;
  st.hero.keystoneDry = KEYSTONE_PITY_LEVELS - 1;
  const opts = rollLevelChoices(st, rng);
  assert.ok(opts.some((o) => o.rarity === 'keystone'), '低血治疗不得挤掉觉醒卡');
  assert.ok(opts.some((o) => o.type === 'heal'), '低血必须包含战地急救');
}

console.log(`PASS 蒙特卡洛抽卡校验：${totalDraws} 次升级抽卡 + ${chestDraws} 次宝箱抽卡 (${chestRareGuaranteed} 次有词条均满足 Rare+ 保底) — 0 失败`);
