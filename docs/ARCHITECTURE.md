# 爆裂弓箭手 v2（POW! ARCHER Reborn）系统架构文档

## 1. 设计准则

1. **单向数据流与关注点分离**：配置与领域计算完全脱离 `THREE` 和浏览器 `DOM`，任何节点均可脱离浏览器在 Node.js 20+ 中以毫秒级跑通全量数值检查与战斗仿真。
2. **唯一真相来源（Single Source of Truth）**：所有攻击参数由 `stats.js -> computeAttackSpec()` 输出；`combat.js`、`main.js` 结算与面板渲染均直接消费该结构体，不允许出现两份重复定义。
3. **无打包器原生 ES Modules**：浏览器与 GitHub Pages 零构建运行；Three.js r150 通过经典脚本双 CDN 挂载于全局，业务模块采用纯标准 ESM 导入。

---

## 2. 模块分层与依赖方向

```text
  src/config/ (weapons.js, affixes.js, waves.js)      [纯常量与纯函数公式]
         │
         ▼
  src/core/stats.js  ──► src/core/cards.js             [AttackSpec 解析与卡池状态机]
         │                     │
         └──────────┬──────────┘
                    ▼
           src/core/combat.js                          [纯逻辑战斗步进器 + 事件流输出]
                    │
         ┌──────────┼──────────┐
         ▼          ▼          ▼
     sim.js    audio/sound   render/{scene,models}     [压测驱动 / WebAudio / 3D 表现]
                    │          │
                    └────┬─────┘
                         ▼
                    src/main.js                        [浏览器输入采集、事件消费与 HUD DOM]
```

**依赖禁令**：
- `src/config/*` 禁止引用 `src/core/*`。
- `src/core/*` 严禁引用 `window`、`document` 或 `THREE`。
- `src/render/*` 只读 `state` 与 `state.events`，严禁修改游戏数值或血量/位置状态。

---

## 3. 核心数据结构（Data Shapes）

### 3.1 `AttackSpec`（`computeAttackSpec(weaponId, affixStacks)` 输出）
```js
{
  weaponId,           // 'bow' | 'laser' | 'blade' | 'bomb'
  kind,               // 'arrow' | 'laser' | 'blade' | 'bomb'
  dmg,                // 单道实际基础伤害（已含倍率与单发系数折算）
  cd,                 // 实际攻击冷却 (秒)
  frontCount,         // 正前向弹道数 (1 + front_plus)
  diagPairs,          // 斜向左右对数 (diag_shots)
  rearCount,          // 背向弹道数 (0 | 1)
  totalShots,         // 单轮实发总弹道数（等于各方向总和）
  burstCount,         // 连发轮次 (1 或 2)
  burstDmgMul,        // 第 2 轮伤害倍率 (0.72)
  pierce,             // 箭/激光穿透次数
  ricochet,           // 弹射次数
  splitCount,         // 命中分裂碎片数
  blastR,             // 炸弹爆破半径
  blastKnock,         // 爆炸击退力度
  bladeCount,         // 连刃数量
  bladeMinR,          // 连刃内圈半径
  bladeMaxR,          // 连刃外圈半径
  bladeKnock,         // 连刃击退力度
  chillFactor,        // 寒霜减速比例 (0 | 0.35 | 0.50)
  chillVuln,          // 寒霜易伤乘区 (1 | 1.10)
  critChance,         // 暴击率 (0.08..0.85)
  critMul,            // 暴击伤害倍率 (2.0..2.9)
  critNovaMul,        // 暴击新星伤害比例 (0 | 0.60)
  killHeal,           // 击杀回血量
  critHeal,           // 暴击回血量
  keystoneId          // 已解锁觉醒大招 ID 或 null
}
```

### 3.2 `GameState`（`createGameState(classId, rateMul)`）
全部运行时可变状态集中在单一树中：
- `mode`: `'play' | 'level' | 'chest' | 'pause' | 'over'`
- `hero`: `{ classId, x, z, vx, vz, ang, hp, maxhp, invuln, dashCd, dashMaxCd, dashActiveT, dashDirX, dashDirZ, lv, xp, xpNext, pendingUpgrades, pendingChests, affixes, affixCount, keystoneId, ultCharge, ultActiveT, ultAng, ultRainT, ultBeamTick, ultPullT }`
- `spec` / `heroStats`: 每次拿到词条调用 `refreshDerived(state)` 即时重算并缓存
- `wave`: 当前波次 1–10、波内计时、已出怪状态
- `enemies`, `bullets`, `eBullets`, `gems`, `chests`, `boss`, `ultQueue`, `burstQueue`
- `events`: 每帧清空重填的只读表现事件队列（`dmg`, `kill`, `explode`, `dash`, `levelup`, `chest`, `ult`, `hurt`, `bossSpawn`, `victory`）

---

## 4. 防回归契约（CI Automated Gates）

| 验证脚本 | 保护目标 |
| :--- | :--- |
| `tests/audit-balance.mjs` | 校验 `weapons`/`affixes`/`waves` 引用完整性、四职业各成长阶段 DPS 极差与固定 BOSS TTK 区间 |
| `tests/cards.test.mjs` | 10,000 次抽卡仿真，校验零废牌、无重复、满级退池、宝箱保底 Rare/Epic 与觉醒保底逻辑 |
| `tests/combat.test.mjs` | 无头引擎行为断言：实发弹数等于 `spec.totalShots`、暴击透传、炸弹当帧即爆、反弹/分裂/减速/冲刺无敌帧与固定 BOSS 血量 |
| `tests/e2e-playwright.py` | 浏览器加载、切换职业、移动与冲刺、HUD 无遮挡、升级抽卡与双端视觉截图验收 |
