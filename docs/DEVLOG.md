# 开发复盘日志（DEVLOG）· `pow-archer-reborn` (v2.0.0)

本文档记录从 v1 单文件原型（`pow-archer` v0.20）向 v2 路线 A（回归《弓箭手大作战》单主武器 + 弹幕词条树）彻底重构的工程决策、架构演进与自动化验收全过程。

---

## 一、为什么选择推倒重构（v1 根因审计）

对 v1 单文件版（6,431 行）做代码与数值全量审计后，确认了 **5 项代码级静默缺陷** 与 **4 项核心玩法设计问题**，仅打补丁无法解决根因：

### 1. v1 代码级攻击与数值缺陷
1. **散射箭矢硬编码漂移**：长弓实际逻辑硬编码为 `[1, 2, 3, 3, 5]` 支箭，与对外展示的数值表 `[3, 4, 5, 6, 7]` 不一致。
2. **激光多束倍率失控**：激光逻辑硬编码至最多 4 束且叠加 `1.9×` 倍率，导致后期清怪/单体曲线偏离预期。
3. **远程暴击未贯通伤害结算**：部分远程分支计算出 `isCrit` 后未传入 `hurtEnemy()`，暴击词条出现“面板上涨、实弹未生效”的假收益。
4. **单武器职业无法触发套装加成**：近战剑圣单持武器无法凑齐 `SET_BONUS`，被动收益丢失。
5. **BOSS 血量 100% 跟随玩家 DPS 动态缩放**：玩家发育越强 BOSS 血量等比暴涨，叠加炸弹 1 帧延迟爆炸逻辑，直接削弱了构筑成长的正反馈。

### 2. v1 产品与系统设计缺陷
1. **4 武器槽稀释体验**：多武器杂糅削弱了职业特色与弹道可预期性。
2. **扁平数值卡片缺乏质变**：升级多为“伤害 +10%”，缺少前向/侧翼/背向/散射/反弹/穿透/爆炸/奇点等视觉可见的弹幕机制改造。
3. **宝箱与节奏割裂**：不暂停或无保底的随机宝箱容易在高压波次造成干扰。
4. **线性升级门槛与慢热开局**：前期 XP 门槛与怪物节奏不匹配，难以在 20 秒内进入核心弹幕体验。

---

## 二、路线 A 架构决策：单一真相源（Single Source of Truth）

为彻底消除“UI 写一套、逻辑算一套、文档写一套”的 AI 协作常见退化问题，v2 建立以下硬约束：

1. **配置层（`src/config/`）**：
   - `weapons.js`：4 大职业锁定主武器（`bow` / `laser` / `blade` / `bomb`），各自拥有差异化基础攻击模型。
   - `affixes.js`：18 个按武器标签自动过滤的机制词条 + 4 个职业基石技能（`ks_arrow_rain`、`ks_prism_overdrive`、`ks_blood_moon`、`ks_carpet_bomb`），确保每次三选一 **零废牌**。
   - `waves.js`：10 波分段怪物与精英参数表、二次成长经验公式 `xpForLevel(lv) = Math.round(8 + lv * 5 + lv * lv * 0.9)`，以及固定阶梯 BOSS 血量（Wave 5 吞噬巨口 `3,600 HP`、Wave 10 双手魔王 `11,500 HP`）。
2. **领域与计算层（`src/core/`）**：
   - `stats.js`：`computeHeroStats()`、`computeAttackSpec()`、`estimateEffectiveDps()` 唯一负责派生角色属性、完整攻击规格与估算 DPS。
   - `combat.js`：纯无头战斗引擎（不依赖 DOM / Three.js），严格只读 `state.spec` 与 `state.heroStats` 执行弹幕发射、近战旋斩、溅射爆炸、冲刺无敌帧与 BOSS 机制。
   - `cards.js`：升级与宝箱三选一发牌器，强制职业过滤、层数上限校验及宝箱 Rare+ 保底逻辑。
   - `sim.js`：确定性种子 RNG 与无头 30 秒自动跑测驱动，用于脱离浏览器批量验证四职业存活与升级曲线。
3. **表现层（`src/render/`, `src/audio/`, `src/main.js`）**：
   - 浏览器原生 ES Modules + Three.js r150，零打包工具链，直接兼容 GitHub Pages 静态部署。
   - WebAudio 实时合成攻击、命中、冲刺、升级、BOSS 预警音效与三态 BGM。

---

## 三、开发阶段与版本提交记录（Commit 历程）

| 提交节点 | 阶段目标 | 核心交付物 |
| :--- | :--- | :--- |
| `c9ee603` | 规范与架构立项 | `docs/PRD.md`、`docs/BALANCE.md`、`docs/ARCHITECTURE.md`、`README.md` |
| `7662039` | 数值域与词条发牌引擎 | `src/config/*`、`src/core/stats.js`、`src/core/cards.js`、`tests/audit-balance.mjs`、`tests/cards.test.mjs`、CI Workflow |
| `c2d0cf4` | 无头战斗引擎与行为验证 | `src/core/combat.js`、`src/core/sim.js`、`tests/combat.test.mjs` |
| `940521c` | 3D 渲染、合成音效与 E2E | `index.html`、`src/audio/sound.js`、`src/render/*`、`src/main.js`、`tests/e2e-playwright.py` |
| 发布提交 | 复盘文档与 `v2.0.0` 标签 | `docs/DEVLOG.md`、`README.md`、`v2.0.0` Tag 与 GitHub Pages 上线 |

---

## 四、量化验收结果（Verification）

1. **三段曲线数值均衡审计（`node tests/audit-balance.mjs`）**：
   - 裸装四职业清怪/单体 DPS 极差比：`1.23×` / `1.15×`
   - 中期（8 词条）极差比：`1.21×` / `1.33×`
   - 毕业（14 词条）极差比：`1.38×` / `1.20×`
   - Wave 5 BOSS（`3,600 HP`）理论 TTK：`20.4s ~ 26.1s`；Wave 10 BOSS（`11,500 HP`）理论 TTK：`15.2s ~ 17.6s`
2. **抽卡蒙特卡洛审计（`node tests/cards.test.mjs`）**：
   - 22,000 次升级抽卡 + 5,000 次宝箱抽卡：**0 失败**（无废牌、无越界层数、宝箱 100% 触发 Rare+ 保底）。
3. **无头战斗行为断言与 30 秒实机模拟（`node tests/combat.test.mjs`）**：
   - 7 项核心机制断言全绿（前向/侧翼/背向弹道读数一致、远程暴击透传、剑圣/爆破手词条生效、固定 BOSS 血量不随 DPS 膨胀、冲刺位移与无敌帧、基石技能触发）。
   - 四职业 30 秒确定性自动试玩均稳定击杀并升级（`bow` / `laser` / `blade` / `bomb` 全绿）。
4. **Playwright 桌面端 + 移动端 E2E（`python tests/e2e-playwright.py`）**：
   - 桌面端实测零控制台错误、冲刺位移触发、升级三选一零 UI 重叠、词条计数正常递增。
   - 移动端横屏（`844×390`）零 UI 重叠、零报错。
