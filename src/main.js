/**
 * 浏览器端总控模块：连接输入/HUD/DOM 与无头 combat.js + Three.js 渲染桥
 */
import { WEAPONS, WEAPON_KEYS } from './config/weapons.js';
import { AFFIXES, AFFIX_KEYS, RARITY_META } from './config/affixes.js';
import { DENSITY_RATES, ENEMY_TYPES, BOSS_DEFS } from './config/waves.js';
import {
  createGameState,
  stepGame,
  chooseOption,
  getHeroSummary,
  triggerDash,
  triggerUlt
} from './core/combat.js';
import { createSoundEngine } from './audio/sound.js';
import { createRendererBridge } from './render/scene.js';

const $ = (id) => document.getElementById(id);

const sfx = createSoundEngine();
const bridge = createRendererBridge($('gl'), $('fx'), $('flash'), sfx.sfx);

let chosenClass = 'bow';
let chosenRate = 1.0;
let uiScreen = 'boot'; // 'boot' | 'title' | 'play'
let state = createGameState(chosenClass, chosenRate);
let manualPaused = false;
let codexReturnScreen = 'title';

// 测试只读观测与调试接口
window.__GAME_DEBUG = {
  getState: () => state,
  getScreen: () => uiScreen,
  forceGainXP: (xp) => {
    import('./core/combat.js').then((m) => m.gainXP(state, xp));
  }
};

// ── 输入状态 ──
const keys = new Set();
let mouseAimActive = false;
let mouseClientX = 0;
let mouseClientY = 0;
let touchMove = { active: false, id: null, sx: 0, sy: 0, dx: 0, dz: 0 };

window.addEventListener('keydown', (e) => {
  const k = e.code;
  keys.add(k);
  if (k === 'ShiftLeft' || k === 'ShiftRight') {
    if (uiScreen === 'play' && state.mode === 'play') {
      const { mx, mz } = readMoveVector();
      triggerDash(state, mx, mz);
    }
  } else if (k === 'Space') {
    if (uiScreen === 'play' && state.mode === 'play') {
      e.preventDefault();
      triggerUlt(state);
    }
  } else if (k === 'Tab') {
    if (uiScreen === 'play' && (state.mode === 'play' || state.mode === 'pause')) {
      e.preventDefault();
      toggleBag();
    }
  } else if (k === 'Escape') {
    if (uiScreen === 'play') togglePause();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

const glEl = $('gl');
glEl.addEventListener('pointerdown', (e) => {
  if (uiScreen !== 'play' || state.mode !== 'play') return;
  if (e.button === 2) {
    e.preventDefault();
    const { mx, mz } = readMoveVector();
    triggerDash(state, mx, mz);
    return;
  }
  if (e.pointerType === 'mouse' && e.button === 0) {
    mouseAimActive = true;
    mouseClientX = e.clientX;
    mouseClientY = e.clientY;
  } else if (e.pointerType !== 'mouse') {
    touchMove = { active: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dz: 0 };
  }
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    mouseClientX = e.clientX;
    mouseClientY = e.clientY;
  } else if (touchMove.active && e.pointerId === touchMove.id) {
    const dx = e.clientX - touchMove.sx;
    const dy = e.clientY - touchMove.sy;
    const len = Math.hypot(dx, dy);
    if (len > 6) {
      touchMove.dx = dx / Math.max(len, 24);
      touchMove.dz = dy / Math.max(len, 24);
    }
  }
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && e.button === 0) mouseAimActive = false;
  if (touchMove.active && e.pointerId === touchMove.id) touchMove.active = false;
});
glEl.addEventListener('contextmenu', (e) => e.preventDefault());

function readMoveVector() {
  let mx = 0;
  let mz = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (touchMove.active && mx === 0 && mz === 0) {
    mx = touchMove.dx;
    mz = touchMove.dz;
  }
  return { mx, mz };
}

// ── 标题选单渲染 ──
function renderTitle() {
  const hb = $('heroes');
  hb.innerHTML = '';
  for (const id of WEAPON_KEYS) {
    const w = WEAPONS[id];
    const d = document.createElement('div');
    d.className = 'pick' + (id === chosenClass ? ' on' : '');
    d.style.setProperty('--pcol', w.color);
    d.dataset.hero = id;
    d.innerHTML = `<div class="pico" style="background:${w.color};color:#0a0a12">${w.short}</div>
      <div><b>${w.className} · ${w.name}</b><s>${w.tag} · HP ${w.baseHp} · 移速 ${w.baseSpeed}</s></div>`;
    d.onclick = () => {
      chosenClass = id;
      state = createGameState(chosenClass, chosenRate);
      renderTitle();
    };
    hb.appendChild(d);
  }
  const cw = WEAPONS[chosenClass];
  $('hero-detail').textContent = `${cw.className}（锁定主武器：${cw.name}）— ${cw.desc}`;

  const rb = $('rates');
  rb.innerHTML = '';
  for (const r of DENSITY_RATES) {
    const b = document.createElement('button');
    b.className = r.v === chosenRate ? 'on' : '';
    b.textContent = `${r.n} (${r.v}×)`;
    b.onclick = () => { chosenRate = r.v; renderTitle(); };
    rb.appendChild(b);
  }
}

// ── 升级 / 宝箱三选一渲染 ──
let renderedModalRef = null;
function syncChoiceModal() {
  const scr = $('scr-level');
  if (uiScreen !== 'play' || (state.mode !== 'level' && state.mode !== 'chest') || !state.activeChoices) {
    scr.classList.add('hide');
    renderedModalRef = null;
    return;
  }
  if (renderedModalRef === state.activeChoices) return;
  renderedModalRef = state.activeChoices;

  $('lvl-title').textContent = state.mode === 'chest' ? 'TREASURE CHEST' : `LEVEL UP · LV.${state.hero.lv}`;
  $('lvl-sub').textContent = state.mode === 'chest'
    ? '宝箱已暂停战斗并回复 20% 生命，选择 1 项高阶改造'
    : '选择 1 项词条改造你的主武器（零废牌，全部按当前职业生效）';

  const box = $('cards');
  box.innerHTML = '';
  state.activeChoices.forEach((opt, idx) => {
    const rm = RARITY_META[opt.rarity] || RARITY_META.common;
    const card = document.createElement('div');
    card.className = 'card' + (opt.rarity === 'keystone' ? ' keystone' : '');
    card.dataset.cardIdx = String(idx);
    card.innerHTML = `
      <div class="top-strip">
        <span class="ic" style="background:${rm.color};color:${opt.rarity === 'keystone' ? '#0a0a12' : '#fff'}">${opt.short}</span>
        <span class="rar" style="color:${opt.rarity === 'keystone' ? '#b45309' : rm.color}">${rm.label} · ${opt.tag}</span>
      </div>
      <div class="nm">${opt.name}</div>
      <div class="lvline">${opt.type === 'affix' ? `层数 ${opt.curLv} → ${opt.nextLv} / ${opt.maxStack}` : '即时强化'}</div>
      <div class="ds">${opt.desc}</div>
    `;
    card.onclick = () => {
      sfx.sfx.chest();
      chooseOption(state, idx);
      renderedModalRef = null;
      syncChoiceModal();
    };
    box.appendChild(card);
  });

  const { dps, spec } = getHeroSummary(state);
  $('spec-preview').textContent = `当前主武器火力：单发 ${Math.round(spec.dmg)} · 每次 ${spec.totalShots} 弹道 · 冷却 ${spec.cd.toFixed(2)}s · 预估清怪 DPS ${dps}`;
  scr.classList.remove('hide');
}

// ── 实时 HUD 与面板同步 ──
function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function syncHUD() {
  if (uiScreen !== 'play') {
    $('hud').classList.add('hide');
    return;
  }
  $('hud').classList.remove('hide');
  const h = state.hero;
  const { dps, spec } = getHeroSummary(state);

  $('hptxt').textContent = `${Math.ceil(h.hp)} / ${h.maxhp}`;
  $('hpfill').style.width = `${Math.max(0, Math.min(100, (h.hp / h.maxhp) * 100))}%`;
  $('lvtxt').textContent = `LV.${h.lv}`;
  $('hud-spec').textContent = `${WEAPONS[h.weaponId].name} · ${spec.totalShots} 弹道 · 暴击 ${Math.round(spec.critChance * 100)}% · DPS ${dps}`;

  $('timertxt').textContent = fmtTime(state.t);
  $('wavetxt').textContent = `第 ${state.wave} 波 / ${state.waveTotal}`;
  $('wavefill').style.width = `${Math.min(100, (state.waveT / state.waveLen) * 100)}%`;
  $('killstxt').textContent = `KILLS ${state.kills}`;

  const bb = $('bossbar');
  if (state.boss && !state.boss.dead) {
    bb.classList.add('on');
    $('bossname').textContent = `${state.boss.name}${state.boss.shieldOn ? '（护盾无敌）' : ''}`;
    $('bosshp').textContent = `${Math.ceil(state.boss.hp)} / ${state.boss.maxhp}`;
    $('bossfill').style.width = `${Math.max(0, (state.boss.hp / state.boss.maxhp) * 100)}%`;
  } else {
    bb.classList.remove('on');
  }

  // Dash 与觉醒大招按钮状态
  const dashBox = $('dashbox');
  if (h.dashCd <= 0) {
    dashBox.classList.add('ready');
    $('dashtxt').textContent = 'SHIFT 就绪';
  } else {
    dashBox.classList.remove('ready');
    $('dashtxt').textContent = `${h.dashCd.toFixed(1)}s`;
  }

  const ultBox = $('ultbox');
  if (!spec.keystoneId) {
    ultBox.classList.add('locked');
    ultBox.classList.remove('ready');
    $('ulttxt').textContent = `${Math.min(5, h.affixCount)}/5 词条解锁`;
  } else if (h.ultCharge >= 1) {
    ultBox.classList.remove('locked');
    ultBox.classList.add('ready');
    $('ulttxt').textContent = `${spec.ultName} 就绪`;
  } else {
    ultBox.classList.remove('locked', 'ready');
    $('ulttxt').textContent = `${Math.round(h.ultCharge * 100)}%`;
  }

  // 底部 XP 条与词条快捷徽章
  $('xpfill').style.width = `${Math.min(100, (h.xp / h.xpNext) * 100)}%`;
  $('xptxt').textContent = `等级 ${h.lv} · ${Math.floor(h.xp)} / ${h.xpNext} XP`;

  const strip = $('affix-strip');
  const keysList = Object.keys(h.affixes);
  if (strip.dataset.sig !== JSON.stringify(h.affixes)) {
    strip.dataset.sig = JSON.stringify(h.affixes);
    strip.innerHTML = keysList.map((id) => {
      const def = AFFIXES[id];
      return `<div class="abadge" style="border-color:${RARITY_META[def.rarity].color}"><span>${def.name}</span><i>×${h.affixes[id]}</i></div>`;
    }).join('');
  }
}

function toggleBag() {
  const scr = $('scr-bag');
  if (!scr.classList.contains('hide')) {
    scr.classList.add('hide');
    manualPaused = false;
    sfx.setPaused(false);
    return;
  }
  manualPaused = true;
  sfx.setPaused(true);
  const { dps, bossDps, spec, stats } = getHeroSummary(state);
  $('bag-stats').innerHTML = [
    ['清怪预估 DPS', dps],
    ['单体打 BOSS DPS', bossDps],
    ['单发基础伤害', spec.dmg.toFixed(1)],
    ['每次实发弹道', `${spec.totalShots}${spec.burstCount === 2 ? ' × 2 连发' : ''}`],
    ['攻击冷却', `${spec.cd.toFixed(2)}s`],
    ['暴击率 / 暴伤', `${Math.round(spec.critChance * 100)}% / ${spec.critMul.toFixed(1)}×`],
    ['穿透 / 弹射 / 分裂', `${spec.pierce} / ${spec.ricochet} / ${spec.splitCount}`],
    ['移动速度 / 冲刺CD', `${stats.speed.toFixed(1)} / ${stats.dashCd.toFixed(2)}s`]
  ].map(([k, v]) => `<div class="stat-cell"><s>${k}</s><b>${v}</b></div>`).join('');

  const list = Object.keys(state.hero.affixes);
  $('bag-affixes').innerHTML = list.length
    ? list.map((id) => {
        const d = AFFIXES[id];
        const lv = state.hero.affixes[id];
        return `<div class="cx-item"><b>${d.name} (${lv}/${d.maxStack})</b>${d.desc(lv)}</div>`;
      }).join('')
    : '<div class="cx-item"><b>暂无词条</b>击败敌人拾取经验球升级即可选择词条改造。</div>';
  scr.classList.remove('hide');
}

function togglePause() {
  if (!$('scr-bag').classList.contains('hide')) {
    toggleBag();
    return;
  }
  if (!$('scr-codex').classList.contains('hide')) {
    $('scr-codex').classList.add('hide');
    return;
  }
  if (state.mode !== 'play') return;
  manualPaused = !manualPaused;
  sfx.setPaused(manualPaused);
  $('scr-pause').classList.toggle('hide', !manualPaused);
}

function renderCodex(tab = 'affixes') {
  const body = $('codex-body');
  if (tab === 'affixes') {
    body.innerHTML = `<div class="codex-grid">${AFFIX_KEYS.map((id) => {
      const a = AFFIXES[id];
      const wTxt = a.weapons === 'all' ? '全职业通用' : a.weapons.map((w) => WEAPONS[w].name).join('/');
      return `<div class="cx-item" style="border-color:${RARITY_META[a.rarity].color}">
        <b>${a.name} · [${RARITY_META[a.rarity].label}]</b>
        <div style="color:#64748b;margin-bottom:4px">适用：${wTxt} · 上限 ${a.maxStack}</div>
        ${a.desc(1)}
      </div>`;
    }).join('')}</div>`;
  } else if (tab === 'enemies') {
    body.innerHTML = `<div class="codex-grid">${Object.values(ENEMY_TYPES).map((e) => `
      <div class="cx-item"><b>${e.name}</b>HP ${e.hp} · 速度 ${e.spd} · 伤害 ${e.dmg} · 经验 ${e.xp}<br>${e.role}</div>
    `).join('')}</div>`;
  } else {
    body.innerHTML = `<div class="codex-grid">${Object.values(BOSS_DEFS).map((b) => `
      <div class="cx-item"><b>${b.name}（第 ${b.wave} 波）</b>固定血量 ${b.fixedHp} · 62% 触发护盾召唤<br>${b.desc}</div>
    `).join('')}</div>`;
  }
}

let overRendered = false;
function syncOverScreen() {
  if (uiScreen !== 'play' || state.mode !== 'over') {
    $('scr-over').classList.add('hide');
    overRendered = false;
    return;
  }
  if (overRendered) return;
  overRendered = true;
  sfx.setMode('menu');
  const win = state.victory;
  $('overtitle').textContent = win ? '全场清理完毕！' : '防线失守';
  const score = state.kills + state.hero.lv * 12 + (state.wave - 1) * 45 + (win ? 200 : 0);
  $('grade').textContent = win ? 'S' : (score >= 280 ? 'A' : (score >= 160 ? 'B' : 'C'));
  const w = WEAPONS[state.hero.weaponId];
  $('reslist').innerHTML = [
    ['职业与主武器', `${w.className} · ${w.name}`],
    ['存活时间', fmtTime(state.t)],
    ['抵达波次', `第 ${state.wave} 波`],
    ['击杀总数', `${state.kills}`],
    ['最终等级 / 词条数', `Lv.${state.hero.lv} / ${state.hero.affixCount} 项`],
    ['综合评分', `${score}`]
  ].map(([k, v]) => `<div class="resrow"><span>${k}</span><b>${v}</b></div>`).join('');
  $('scr-over').classList.remove('hide');
}

function startBattle() {
  uiScreen = 'play';
  manualPaused = false;
  overRendered = false;
  renderedModalRef = null;
  state = createGameState(chosenClass, chosenRate);
  $('scr-title').classList.add('hide');
  $('scr-pause').classList.add('hide');
  $('scr-bag').classList.add('hide');
  $('scr-over').classList.add('hide');
  sfx.unlock();
  sfx.setPaused(false);
  sfx.setMode('battle');
}

// ── UI 事件绑定 ──
$('bootbtn').onclick = () => {
  sfx.unlock();
  sfx.setMode('menu');
  $('boot').classList.add('hide');
  uiScreen = 'title';
  $('scr-title').classList.remove('hide');
  renderTitle();
};

$('playbtn').onclick = startBattle;
$('retrybtn').onclick = startBattle;
$('homebtn').onclick = () => {
  uiScreen = 'title';
  manualPaused = false;
  $('scr-over').classList.add('hide');
  $('scr-pause').classList.add('hide');
  $('scr-title').classList.remove('hide');
  state = createGameState(chosenClass, chosenRate);
  renderTitle();
  sfx.setMode('menu');
};
$('quitbtn').onclick = $('homebtn').onclick;
$('resumebtn').onclick = togglePause;
$('pausehint').onclick = togglePause;
$('bagbtn').onclick = toggleBag;
$('bagclose').onclick = toggleBag;

$('dashbox').onclick = () => {
  if (uiScreen === 'play' && state.mode === 'play') {
    const { mx, mz } = readMoveVector();
    triggerDash(state, mx, mz);
  }
};
$('ultbox').onclick = () => {
  if (uiScreen === 'play' && state.mode === 'play') triggerUlt(state);
};

$('codexbtn').onclick = () => { codexReturnScreen = 'title'; renderCodex('affixes'); $('scr-codex').classList.remove('hide'); };
$('codexfrompause').onclick = () => { codexReturnScreen = 'pause'; renderCodex('affixes'); $('scr-codex').classList.remove('hide'); };
$('codexclose').onclick = () => { $('scr-codex').classList.add('hide'); };
document.querySelectorAll('#scr-codex .tabs button').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('#scr-codex .tabs button').forEach((x) => x.classList.remove('on'));
    btn.classList.add('on');
    renderCodex(btn.dataset.tab);
  };
});

$('mutebtn').onclick = () => {
  const m = !sfx.isMuted();
  sfx.setMuted(m);
  $('mutebtn').classList.toggle('muted', m);
  $('mutebtn').textContent = m ? '🔇' : '🔊';
};
$('volbtn').onclick = () => $('volpanel').classList.toggle('hide');
$('bgmvol').oninput = (e) => sfx.setBgmVol(Number(e.target.value) / 100);
$('sfxvol').oninput = (e) => sfx.setSfxVol(Number(e.target.value) / 100);

window.addEventListener('resize', () => bridge.resize());

// ── 主循环 ──
let lastTs = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  let mouseAimPos = null;
  if (uiScreen === 'play' && state.mode === 'play' && !manualPaused) {
    const { mx, mz } = readMoveVector();
    if (mouseAimActive) mouseAimPos = bridge.screenToWorldGround(mouseClientX, mouseClientY);
    stepGame(state, {
      moveX: mx,
      moveZ: mz,
      aimActive: Boolean(mouseAimPos),
      aimX: mouseAimPos ? mouseAimPos.x : null,
      aimZ: mouseAimPos ? mouseAimPos.z : null
    }, dt);
    if (state.boss && !state.boss.dead) sfx.setMode('boss');
  }

  bridge.sync(state, dt, uiScreen !== 'play', mouseAimPos);
  syncHUD();
  syncChoiceModal();
  syncOverScreen();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
