# 💥 爆裂弓箭手 v2 · POW ARCHER REBORN

**路线 A 彻底重构版**：回归《弓箭手大作战》式的「**职业锁定单主武器 + 可视化弹幕/机制词条树 + 主动冲刺微操 + 固定阶梯 BOSS 血量**」爽快割草体验。  
零构建工具、零外部贴图与音频资源依赖，纯原生 ES Modules + Three.js r150 + WebAudio 实时音频合成，支持开箱即玩与无头自动化数值验证。

- **在线试玩（GitHub Pages）**：[https://karry-2026.github.io/pow-archer-reborn/](https://karry-2026.github.io/pow-archer-reborn/)
- **v1 单文件对比基线**：[Karry-2026/pow-archer](https://github.com/Karry-2026/pow-archer)

---

## 核心特性（v2.0.0）

### 1. 四大职业锁定主武器 × 18 项弹幕机制词条树
放弃 v1 繁杂的 4 槽副武器稀释设计，每个职业专注单一机制鲜明的主武器，并通过「18 项职业过滤词条 + 4 个职业基石」改造真实弹道与战斗表现：
- **猎魔弓手（`bow`）**：高速弹道 × 前向并射 / 侧翼扇射 / 背向警戒 / 弹射 / 穿透 / 连射。
- **棱镜激光（`laser`）**：贯穿光束 × 折射分叉 / 充能超载 / 聚能暴击。
- **猩红剑圣（`blade`）**：环绕飞刃 + 突进旋斩 × 刀阵扩展 / 吸血狂乱 / 血月基石。
- **战术爆破（`bomb`）**：抛物炸弹 + 即时范围爆破 × 二次分裂 / 重力奇点 / 地毯轰炸。

### 2. 「单一真相源」无头架构（UI 预览 = 战斗逻辑）
战斗引擎（[`src/core/combat.js`](src/core/combat.js)）与数值面板严格从 [`computeAttackSpec()`](src/core/stats.js) 和 [`computeHeroStats()`](src/core/stats.js) 读取派生属性，杜绝 v1 中的硬编码散射偏移、暴击漏传和跨系统口径冲突。

### 3. 固定阶梯 BOSS 血量 × 主动微操
- Wave 5 吞噬巨口（`3,600 HP`）与 Wave 10 双手魔王（`11,500 HP`）采用固定血量，发育良好的构筑能打出真正的爆发秒杀爽感。
- 主动 `Space` 冲刺提供短暂无敌帧与瞬时位移，搭配 `Q` 职业终极技与暂停保底宝箱三选一，兼顾割草爽感与走位上限。

---

## 操作指南

| 操作 | 桌面端 | 移动端 |
| :--- | :--- | :--- |
| 移动走位 | `W A S D` / 方向键 | 左侧虚拟摇杆 |
| 锁定 / 自动瞄准 | 鼠标瞄准（自动射击） | 自动索敌 + 摇杆方向 |
| 战术冲刺（无敌帧） | `Space` | 右下角「冲刺」按钮 |
| 职业大招 | `Q` | 右下角「大招」按钮 |
| 词条图鉴 / 背包 | `Tab` | 右侧功能按钮 |

---

## 项目结构

```text
pow-archer-reborn/
├── index.html                  # 主页面、美漫风格 HUD 与三选一/图鉴界面
├── docs/
│   ├── PRD.md                  # 路线 A 产品需求文档（v1 根因审计与 v2 目标）
│   ├── BALANCE.md              # 数值曲线、经验公式与四职业三段 DPS 对账单
│   ├── ARCHITECTURE.md         # 模块边界与“单一真相源”架构约束
│   └── DEVLOG.md               # v1 -> v2 重构工程复盘日志
├── src/
│   ├── config/                 # 静态配置（weapons.js / affixes.js / waves.js）
│   ├── core/                   # 脱离 DOM 的核心引擎（stats / cards / combat / sim）
│   ├── audio/sound.js          # WebAudio 实时 SFX 与三态 BGM 合成器
│   ├── render/                 # Three.js r150 美漫 3D 模型库与场景渲染器
│   └── main.js                 # 客户端主循环、输入系统与 UI 绑定
└── tests/
    ├── audit-balance.mjs       # 四职业裸装/中期/毕业 DPS 极差与 BOSS TTK 审计
    ├── cards.test.mjs          # 22,000 次升级 + 5,000 次宝箱发牌校验
    ├── combat.test.mjs         # 无头战斗机制断言与 30 秒确定性模拟测试
    └── e2e-playwright.py       # 桌面端 + 移动端（844x390）真实渲染与布局 E2E
```

---

## 本地运行与自动化验证

### 本地试玩
由于采用原生 ES Modules，通过任意静态文件服务器启动即可：

```bash
python -m http.server 8080
# 打开浏览器访问 http://localhost:8080
```

### 运行全量测试与 E2E（Node 20+ & Python 3 + Playwright）

```bash
node tests/audit-balance.mjs
node tests/cards.test.mjs
node tests/combat.test.mjs
python tests/e2e-playwright.py
```

---

## 文档导航

- [产品需求文档（PRD）](docs/PRD.md)
- [数值平衡台账（BALANCE）](docs/BALANCE.md)
- [系统架构设计（ARCHITECTURE）](docs/ARCHITECTURE.md)
- [工程复盘日志（DEVLOG）](docs/DEVLOG.md)
