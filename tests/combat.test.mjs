/**
 * 无头战斗行为回归测试：逐一验证 v1 五大缺陷在路线 A 引擎中已彻底根除
 */
import assert from 'node:assert/strict';
import { WEAPON_KEYS } from '../src/config/weapons.js';
import { BOSS_DEFS } from '../src/config/waves.js';
import {
  ARENA_RADIUS
} from '../src/config/waves.js';
import {
  HERO_BOUND_MARGIN,
  createGameState,
  refreshDerived,
  spawnEnemy,
  spawnBoss,
  fireVolley,
  stepGame,
  triggerDash
} from '../src/core/combat.js';
import { runHeadlessPlaytest } from '../src/core/sim.js';

function check(name, fn) {
  fn();
  console.log(`PASS ${name}`);
}

// 1. 单源一致断言：弓叠加 front_plus(2) + diag_shots(2) + rear_shot(1) 后实发子弹 === spec.totalShots
check('弓箭实发子弹数严格等于 spec.totalShots (不再硬编码偷减)', () => {
  const st = createGameState('bow', 1.0, () => 0.99);
  st.hero.affixes = { front_plus: 2, diag_shots: 2, rear_shot: 1 };
  refreshDerived(st);
  // 3 front + 4 diag + 1 rear = 8
  assert.equal(st.spec.totalShots, 8);
  const count = fireVolley(st, 0, 1.0, false);
  assert.equal(count, st.spec.totalShots);
  assert.equal(st.bullets.length, st.spec.totalShots);
});

// 2. 激光一致断言：激光实发光束 === spec.totalShots
check('激光实发光束数严格等于 spec.totalShots (不再偷翻倍)', () => {
  const st = createGameState('laser', 1.0, () => 0.99);
  st.hero.affixes = { front_plus: 1, diag_shots: 1 };
  refreshDerived(st);
  // 2 front + 2 diag = 4
  assert.equal(st.spec.totalShots, 4);
  const count = fireVolley(st, 0, 1.0, false);
  assert.equal(count, st.spec.totalShots);
  assert.equal(st.bullets.length, st.spec.totalShots);
});

// 3. 暴击透传断言：强制 rng=0 必暴击时，弓/光/炸弹命中 100% 发出 isCrit=true 且伤害 >= 2×
check('暴击判定透传至所有远程弹体与爆炸 (isCrit: true 且 >=2× 伤害)', () => {
  for (const wid of ['bow', 'laser', 'bomb']) {
    const st = createGameState(wid, 1.0, () => 0.0); // rng 恒 0 < critChance
    const baseSpecDmg = st.spec.dmg;
    const e = spawnEnemy(st, 'chunk', 0, 2.5, { force: true });
    e.hp = 9999;
    fireVolley(st, 0, 1.0, false);
    let critEvents = [];
    for (let i = 0; i < 15; i++) {
      stepGame(st, { moveX: 0, moveZ: 0 }, 1 / 60);
      critEvents.push(...st.events.filter((ev) => ev.type === 'dmg'));
      if (critEvents.length > 0) break;
    }
    assert.ok(critEvents.length > 0, `${wid} 必须命中产生 dmg 事件`);
    assert.equal(critEvents[0].isCrit, true, `${wid} 必须产生 isCrit=true`);
    assert.ok(critEvents[0].amount >= Math.round(baseSpecDmg * 1.99), `${wid} 暴击伤害应为 >=2×`);
  }
});

// 4. 炸弹当帧瞬爆断言（消除 v1 的 1 帧延迟）
check('炸弹命中目标当帧立刻触发 explode 事件并扣血', () => {
  const st = createGameState('bomb', 1.0, () => 0.99);
  const e = spawnEnemy(st, 'chunk', 0, 2.0, { force: true });
  const hpBefore = e.hp;
  fireVolley(st, 0, 1.0, false);
  stepGame(st, {}, 1 / 30);
  const exps = st.events.filter((ev) => ev.type === 'explode');
  assert.ok(exps.length >= 1, '命中当步必须发出 explode 事件');
  assert.ok(e.hp < hpBefore, '命中当步必须扣除敌人血量');
});

// 5. 核心机制生效断言：弹射、分裂、寒霜减速、Dash 冲刺与无敌帧
check('弹射 / 分裂 / 寒霜减速 / Dash 冲刺无敌帧均实际生效', () => {
  // 5a 边界弹射
  const stRic = createGameState('bow', 1.0, () => 0.99);
  stRic.hero.affixes = { ricochet: 1 };
  refreshDerived(stRic);
  stRic.hero.z = 38.5;
  fireVolley(stRic, 0, 1.0, false);
  let bounced = false;
  for (let i = 0; i < 15; i++) {
    stepGame(stRic, {}, 1 / 60);
    if (stRic.events.some((e) => e.type === 'ricochet')) { bounced = true; break; }
  }
  assert.ok(bounced, '携带 ricochet 在边界必须触发弹射');

  // 5b 命中分裂
  const stSplit = createGameState('bow', 1.0, () => 0.99);
  stSplit.hero.affixes = { split_shot: 2 }; // 分裂 3 枚碎片
  refreshDerived(stSplit);
  const dummy = spawnEnemy(stSplit, 'chunk', 0, 1.5, { force: true });
  dummy.hp = 9999;
  fireVolley(stSplit, 0, 1.0, false);
  stepGame(stSplit, {}, 1 / 30);
  const shards = stSplit.bullets.filter((b) => b.isSplit);
  assert.equal(shards.length, 3, 'split_shot Lv2 命中后应生成 3 枚碎片子弹');

  // 5c 寒霜减速
  const stFrost = createGameState('bow', 1.0, () => 0.99);
  stFrost.hero.affixes = { frost_chill: 2 }; // 50% 减速
  refreshDerived(stFrost);
  const fe = spawnEnemy(stFrost, 'chunk', 0, 1.5, { force: true });
  fe.hp = 9999;
  fireVolley(stFrost, 0, 1.0, false);
  stepGame(stFrost, {}, 1 / 30);
  assert.ok(fe.chillT > 0 && fe.chillSlow === 0.5, '命中后敌人应进入 50% 寒霜减速状态');

  // 5d Dash 高速位移 + 无敌帧免疫
  const stDash = createGameState('bow', 1.0, () => 0.99);
  spawnEnemy(stDash, 'chunk', 0, 0.2, { force: true });
  assert.equal(triggerDash(stDash, 1, 0), true);
  const startHp = stDash.hero.hp;
  stepGame(stDash, { moveX: 1, moveZ: 0 }, 0.05);
  assert.ok(stDash.hero.x > 1.0, 'Dash 期间应产生高速位移');
  assert.equal(stDash.hero.hp, startHp, 'Dash 无敌帧期间接触敌人不得掉血');
});

// 6. 固定阶梯 BOSS 血量断言（低 DPS 与高 DPS 进入第 5 波均固定 3600 HP）
check('固定阶梯 BOSS 血量：高低 DPS 构筑生成 Wave 5 BOSS 均恒为 3600', () => {
  const stWeak = createGameState('bow', 1.0, () => 0.5);
  stWeak.wave = 5;
  const bWeak = spawnBoss(stWeak, 'maw');

  const stStrong = createGameState('bow', 1.0, () => 0.5);
  stStrong.wave = 5;
  stStrong.hero.affixes = { power_up: 4, front_plus: 2, double_burst: 1 };
  refreshDerived(stStrong);
  const bStrong = spawnBoss(stStrong, 'maw');

  assert.equal(bWeak.maxhp, BOSS_DEFS.maw.fixedHp);
  assert.equal(bStrong.maxhp, BOSS_DEFS.maw.fixedHp);
  assert.equal(bWeak.maxhp, 3600);
});

// 7. 4 职业 30 秒无头自动化试玩稳健性断言
check('4 职业 30 秒模拟运行：零 NaN、均获得击杀与升级正反馈', () => {
  for (const wid of WEAPON_KEYS) {
    const res = runHeadlessPlaytest(wid, 30, { seed: 999 });
    assert.ok(!Number.isNaN(res.hp) && res.kills >= 3 && res.lv >= 2, `模拟结果异常: ${JSON.stringify(res)}`);
    console.log(`   -> ${wid}: kills=${res.kills}, lv=${res.lv}, dmgEvents=${res.totalDmgEvents}, crits=${res.totalCrits}`);
  }
});

// 8. 严格圆形竞技场边界断言（含 45° 斜角走路与 Dash 冲刺均不可跨出圆环）
check('严格圆形竞技场边界：轴向与 45° 斜角移动/冲刺均严格限制在黑圈内', () => {
  const maxHeroR = ARENA_RADIUS - HERO_BOUND_MARGIN;
  for (const [dx, dz] of [[1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1]]) {
    const st = createGameState('bow', 1.0, () => 0.99);
    const len = Math.hypot(dx, dz);
    st.hero.x = (dx / len) * (maxHeroR - 0.5);
    st.hero.z = (dz / len) * (maxHeroR - 0.5);
    triggerDash(st, dx, dz);
    for (let i = 0; i < 90; i++) {
      stepGame(st, { moveX: dx, moveZ: dz }, 1 / 60);
      const r = Math.hypot(st.hero.x, st.hero.z);
      assert.ok(r <= maxHeroR + 1e-6, `英雄越界 (${dx},${dz}): r=${r} > max=${maxHeroR}`);
    }
  }
  const stBoss = createGameState('bow', 1.0, () => 0.5);
  stBoss.hero.x = 30;
  stBoss.hero.z = 26;
  const b = spawnBoss(stBoss, 'hands');
  assert.ok(Math.hypot(b.x, b.z) <= ARENA_RADIUS - b.r, `BOSS 初始生成越界: (${b.x}, ${b.z})`);
  stepGame(stBoss, { moveX: 1, moveZ: 1 }, 0.05);
  for (const e of stBoss.enemies) {
    assert.ok(Math.hypot(e.x, e.z) <= ARENA_RADIUS - 1.0, `小怪越界: (${e.x}, ${e.z})`);
  }
});

console.log('\nALL COMBAT BEHAVIOR TESTS PASSED');
