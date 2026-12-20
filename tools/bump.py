# 배포 전에 실행: 모든 파일의 버전 번호(?v=…, APP_VERSION)를 새로 올려서
# 휴대폰 브라우저가 예전 파일을 캐시에서 꺼내 쓰지 않게 해요.
#   python3 tools/bump.py
import re, time, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
ver = time.strftime("%y%m%d%H%M")
for f in ["index.html", "host.html", "common.js", "host.js", "player.js"]:
    p = root / f
    s = p.read_text(encoding="utf-8")
    s = re.sub(r'((?:\./)?(?:common|firebase-config|sound|player|host)\.js|style\.css)(\?v=\d+)?(?=["\'])', rf"\1?v={ver}", s)
    s = re.sub(r"export const APP_VERSION = \d+;", f"export const APP_VERSION = {ver};", s)
    p.write_text(s, encoding="utf-8")
print("version", ver)

import runpy; runpy.run_path(str(root / "tools" / "pages.py"))
