import os
import threading
import socketserver
import http.server
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "tests" / "artifacts"
SCRATCH = Path(r"C:\Users\karry\.gemini\antigravity\brain\85261207-ee0f-4e8b-bb37-a6865611549a\scratch")
ART_DIR.mkdir(parents=True, exist_ok=True)
SCRATCH.mkdir(parents=True, exist_ok=True)

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def log_message(self, format, *args):
        pass

srv = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
base_url = f"http://127.0.0.1:{port}/index.html"

def run_e2e():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="msedge",
            headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader"]
        )

        # 1. 桌面 1280x800 完整链路验证（含真实 AudioContext 输出波形探针）
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.add_init_script("""
          const OrigAC = window.AudioContext || window.webkitAudioContext;
          if (OrigAC) {
            window.__AUDIO_PROBE = { oscCount: 0 };
            window.AudioContext = class extends OrigAC {
              constructor(...a) {
                super(...a);
                const an = this.createAnalyser();
                an.fftSize = 2048;
                an.connect(super.destination);
                this.__tap = an;
                window.__AC = this;
                const origOsc = this.createOscillator.bind(this);
                this.createOscillator = () => { window.__AUDIO_PROBE.oscCount++; return origOsc(); };
              }
              get destination() { return this.__tap || super.destination; }
            };
            window.webkitAudioContext = window.AudioContext;
          }
        """)
        page_errs = []
        console_errs = []
        page.on("pageerror", lambda err: page_errs.append(str(err)))
        page.on("console", lambda msg: console_errs.append(msg.text) if msg.type == "error" else None)

        page.goto(base_url, wait_until="networkidle")
        page.wait_for_timeout(800)
        page.locator("#bootbtn").click()
        page.wait_for_timeout(600)

        # 检查无冗余版本说明与 BGM 状态
        title_txt = page.locator("#scr-title").inner_text()
        assert "v2" not in title_txt.lower() and "路线" not in title_txt, f"标题页仍包含版本/开发文案: {title_txt}"
        bgm_title = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_title["playing"] and not bgm_title["paused"] and bgm_title["mode"] == "menu", f"菜单 BGM 状态异常: {bgm_title}"

        # 切换职业预览
        page.locator(".pick[data-hero='laser']").click()
        page.wait_for_timeout(400)
        page.locator(".pick[data-hero='bow']").click()
        page.wait_for_timeout(500)
        page.screenshot(path=str(ART_DIR / "reborn_title.png"))
        page.screenshot(path=str(SCRATCH / "reborn_title.png"))

        # 开始对战
        page.locator("#playbtn").click()
        page.wait_for_timeout(1400)
        bgm_play = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_play["playing"] and not bgm_play["paused"] and bgm_play["mode"] == "battle", f"战斗 BGM 状态异常: {bgm_play}"

        # ESC 暂停时 BGM 必须彻底静音暂停，恢复后继续播放
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        bgm_paused = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_paused["paused"] is True, f"暂停时 BGM 未静音停止: {bgm_paused}"
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        bgm_resumed = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_resumed["paused"] is False, f"恢复战斗后 BGM 未恢复: {bgm_resumed}"
        page.wait_for_timeout(1200)

        # 移动 + Shift 冲刺验证
        x_before = page.evaluate("window.__GAME_DEBUG.getState().hero.x")
        page.keyboard.down("KeyD")
        page.wait_for_timeout(200)
        page.keyboard.press("ShiftLeft")
        page.wait_for_timeout(450)
        page.keyboard.up("KeyD")
        x_after = page.evaluate("window.__GAME_DEBUG.getState().hero.x")
        assert x_after - x_before > 2.5, f"Dash 位移不足: {x_before} -> {x_after}"

        page.wait_for_timeout(1200)
        page.screenshot(path=str(ART_DIR / "reborn_combat.png"))
        page.screenshot(path=str(SCRATCH / "reborn_combat.png"))

        # 触发升级并验证三选一卡片（0 废牌、0 重复，弹窗期间 BGM 静音且升级音效仅触发 1 次、真音频波形保持静音）
        lvl_sfx_before = page.evaluate("window.__GAME_DEBUG.getSfxCounts().level || 0")
        page.evaluate("window.__GAME_DEBUG.forceGainXP(30)")
        page.wait_for_timeout(420)
        pending_events = page.evaluate("window.__GAME_DEBUG.getState().events.length")
        lvl_sfx_after = page.evaluate("window.__GAME_DEBUG.getSfxCounts().level || 0")
        assert pending_events == 0, f"暂停/升级弹窗期间未清空 events 队列: {pending_events}"
        assert lvl_sfx_after - lvl_sfx_before == 1, f"升级音效触发次数异常（禁止 60fps 炸响）: {lvl_sfx_before} -> {lvl_sfx_after}"
        bgm_modal = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_modal["paused"] is True, f"升级弹窗期间 BGM 应暂停静音: {bgm_modal}"
        audio_hold = page.evaluate("""async () => {
            const ac = window.__AC;
            if (!ac || !ac.__tap) return { peak: 0, oscDelta: 0 };
            const buf = new Float32Array(ac.__tap.fftSize);
            const osc0 = window.__AUDIO_PROBE ? window.__AUDIO_PROBE.oscCount : 0;
            let maxPeak = 0;
            const t0 = performance.now();
            while (performance.now() - t0 < 400) {
                ac.__tap.getFloatTimeDomainData(buf);
                for (let i = 0; i < buf.length; i++) {
                    const v = Math.abs(buf[i]);
                    if (v > maxPeak) maxPeak = v;
                }
                await new Promise((r) => setTimeout(r, 20));
            }
            const oscDelta = (window.__AUDIO_PROBE ? window.__AUDIO_PROBE.oscCount : 0) - osc0;
            return { peak: maxPeak, oscDelta };
        }""")
        assert audio_hold["oscDelta"] == 0, f"升级暂停期间仍在创建振荡器: {audio_hold}"
        assert audio_hold["peak"] < 0.05, f"升级暂停期间存在残留音频炸响/噪音: {audio_hold}"
        card_count = page.locator("#cards .card").count()
        assert card_count == 3, f"升级卡数量错误: {card_count}"
        page.screenshot(path=str(ART_DIR / "reborn_levelup.png"))
        page.screenshot(path=str(SCRATCH / "reborn_levelup.png"))

        # 点击第一张升级卡确认闭环回到战斗
        page.locator("#cards .card").first.click()
        page.wait_for_timeout(400)
        mode_after = page.evaluate("window.__GAME_DEBUG.getState().mode")
        affix_cnt = page.evaluate("window.__GAME_DEBUG.getState().hero.affixCount")
        assert mode_after == "play" and affix_cnt == 1, f"选卡后状态异常: mode={mode_after}, affixes={affix_cnt}"
        bgm_after = page.evaluate("window.__GAME_DEBUG.getBgmState()")
        assert bgm_after["paused"] is False, f"选卡回战斗后 BGM 未恢复: {bgm_after}"

        # 检查 HUD KILLS 与音量按钮边界不重叠
        overlap = page.evaluate("""() => {
            const k = document.getElementById('killstxt').getBoundingClientRect();
            const v = document.getElementById('audiobox').getBoundingClientRect();
            return !(k.top >= v.bottom || k.bottom <= v.top || k.left >= v.right || k.right <= v.left);
        }""")
        assert not overlap, "HUD KILLS 与右上角音频控件发生重叠"
        assert not page_errs, f"Page errors: {page_errs}"
        assert not console_errs, f"Console errors: {console_errs}"
        print(f"PASS Desktop E2E: dash dx={x_after - x_before:.2f}, card_count={card_count}, affixes={affix_cnt}, overlap={overlap}")
        page.close()

        # 2. 手机横屏 844x390 适配验收
        mob = browser.new_page(viewport={"width": 844, "height": 390})
        mob_errs = []
        mob.on("pageerror", lambda err: mob_errs.append(str(err)))
        mob.goto(base_url, wait_until="networkidle")
        mob.wait_for_timeout(700)
        mob.locator("#bootbtn").click()
        mob.wait_for_timeout(400)
        mob.locator("#playbtn").click()
        mob.wait_for_timeout(2000)
        mob_overlap = mob.evaluate("""() => {
            const k = document.getElementById('killstxt').getBoundingClientRect();
            const v = document.getElementById('audiobox').getBoundingClientRect();
            return !(k.top >= v.bottom || k.bottom <= v.top || k.left >= v.right || k.right <= v.left);
        }""")
        assert not mob_overlap and not mob_errs
        mob.screenshot(path=str(ART_DIR / "reborn_mobile.png"))
        mob.screenshot(path=str(SCRATCH / "reborn_mobile.png"))
        print(f"PASS Mobile E2E (844x390): overlap={mob_overlap}, errs={mob_errs}")
        mob.close()
        browser.close()

try:
    run_e2e()
finally:
    srv.shutdown()
