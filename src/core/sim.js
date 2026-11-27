/**
 * 无头确定性仿真器：供 Node 回归与自动化试玩使用
 */
import { createGameState, stepGame, chooseOption } from './combat.js';

export function makeSeededRng(seed = 123456) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function runHeadlessPlaytest(classId, seconds = 30, { seed = 42, dt = 1 / 30 } = {}) {
  const rng = makeSeededRng(seed);
  const st = createGameState(classId, 1.0, rng);
  const steps = Math.floor(seconds / dt);
  let totalDmgEvents = 0;
  let totalCrits = 0;

  for (let i = 0; i < steps; i++) {
    if (st.mode === 'level' || st.mode === 'chest') {
      chooseOption(st, 0);
    }
    if (st.mode === 'over') break;
    const t = i * dt;
    const input = {
      moveX: Math.cos(t * 0.9),
      moveZ: Math.sin(t * 0.9),
      dashPressed: i % 100 === 20,
      ultPressed: st.hero.ultCharge >= 1
    };
    stepGame(st, input, dt);
    for (const ev of st.events) {
      if (ev.type === 'dmg') {
        totalDmgEvents++;
        if (ev.isCrit) totalCrits++;
      }
    }
  }
  return {
    classId,
    time: Number(st.t.toFixed(2)),
    lv: st.hero.lv,
    kills: st.kills,
    affixCount: st.hero.affixCount,
    totalDmgEvents,
    totalCrits,
    hp: st.hero.hp,
    mode: st.mode
  };
}
