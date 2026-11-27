# 爆裂弓箭手 v2（POW! ARCHER Reborn）

[![CI](https://github.com/Karry-2026/pow-archer-reborn/actions/workflows/ci.yml/badge.svg)](https://github.com/Karry-2026/pow-archer-reborn/actions/workflows/ci.yml)

**路线 A 彻底重构版**：从 v1 单文件多武器拼盘回归《弓箭手大作战（Arrow.io）》本心——**4 职业锁定单主武器 + 22 种弹幕与机制改造词条树 + 主动 Dash 冲刺微操 + 固定阶梯 BOSS**。采用无打包器原生 ES Modules 分层架构，所有数值与战斗逻辑脱离 Three.js，可在 Node.js 中直接跑通平衡审计与行为回归测试。

- **在线试玩**：https://karry-2026.github.io/pow-archer-reborn/
- **v1 原型对照（重构前）**：[Karry-2026/pow-archer](https://github.com/Karry-2026/pow-archer)

---

## 为什么做这次重构（v1 vs v2 对照）

| 维度 | v1 (`pow-archer` 单文件) | v2 (`pow-archer-reborn` 路线 A) |
| :--- | :--- | :--- |
| **核心玩法** | 4 把武器开 4 槽拼盘，后期全部沦为同质自动炮塔 | **1 职业锁定 1 把主武器**，通过词条叠加实现弹幕与机制肉眼质变 |
| **真相来源** | 配置表与 `fireWeapon()` 各自硬编码，导致弓少射 2 箭、激光偷翻 3 倍 | **`stats.js` 唯一 `AttackSpec`**，配置、战斗、面板与模拟 100% 同源 |
| **打击感与暴击** | 远程未透传 `isCrit`、平时零飘字、炸弹延迟 1 帧引爆 | 独立暴击判定与 `isCrit` 透传，命中即爆，全武器白/黄字伤害飘字 |
| **升级与宝箱** | 经验纯线性前慢后炸；宝箱不暂停且随机塞废被动 | 分段二次经验曲线；宝箱暂停 3 选 1（保底 Rare/Epic），按职业过滤 0 废牌 |
| **BOSS 与微操** | 100% 实时 DPS 等比血量抹平构筑差距；无闪避技能 | **固定阶梯 BOSS 血量（3,600 / 11,500）** + `Shift`/右键 **Dash 冲刺** + 可选左键瞄准 |
| **工程架构** | 6,431 行单 HTML，逻辑与 WebGL 强耦合 | 原生 ESM 分层（`config / core / audio / render`），Node CI 自动审计 |

---

## 文档与目录

- [需求文档 docs/PRD.md](docs/PRD.md)
- [数值账本 docs/BALANCE.md](docs/BALANCE.md)
- [系统架构 docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [重构日志 docs/DEVLOG.md](docs/DEVLOG.md)

## 本地运行与验证

```bash
# 1. 运行数值审计、卡池测试与战斗回归（需 Node 20+）
node tests/audit-balance.mjs
node tests/cards.test.mjs
node tests/combat.test.mjs

# 2. 本地试玩（ES Modules 需通过 HTTP 访问）
python -m http.server 8899
# 打开 http://127.0.0.1:8899/index.html
```
