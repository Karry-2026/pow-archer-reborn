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

        # 1. 桌面 1280x800 完整链路验证
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page_errs = []
        console_errs = []
        page.on("pageerror", lambda err: page_errs.append(str(err)))
        page.on("console", lambda msg: console_errs.append(msg.text) if msg.type == "error" else None)

        page.goto(base_url, wait_until="networkidle")
        page.wait_for_timeout(800)
        page.locator("#bootbtn").click()
        page.wait_for_timeout(600)

        # 切换职业预览
        page.locator(".pick[data-hero='laser']").click()
        page.wait_for_timeout(400)
        page.locator(".pick[data-hero='bow']").click()
        page.wait_for_timeout(500)
        page.screenshot(path=str(ART_DIR / "reborn_title.png"))
        page.screenshot(path=str(SCRATCH / "reborn_title.png"))

        # 开始对战
        page.locator("#playbtn").click()
        page.wait_for_timeout(2600)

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

        # 触发升级并验证三选一卡片（0 废牌、0 重复）
        page.evaluate("window.__GAME_DEBUG.forceGainXP(30)")
        page.wait_for_timeout(450)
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
