# 카카오톡·문자 링크 미리보기용 버전별 주소 만들기
#   python3 tools/pages.py   (bump.py가 자동으로 같이 실행해요)
# 카톡 미리보기 봇은 자바스크립트를 실행하지 않고 HTML에 적힌 제목만 읽어요.
# 그래서 ?v=songmu 같은 주소는 기본 제목(성실납세지원국 모바일 체육대회)으로 보여요.
# 버전마다 제목이 박힌 작은 페이지(songmu.html, songmu-tv.html …)를 만들고,
# 사람이 열면 바로 진짜 화면(index.html?v=… / host.html?v=…)으로 넘겨 줘요.
import pathlib, html
root = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://mu0139-operator.github.io/qr-game/"
V = {
    #  주소 이름 : (버전, 제목, 설명, 미리보기 그림)
    "party":  ("party",  "성실납세지원국 송년회 이벤트 게임", "QR로 접속하는 송년회 모바일 게임", "assets/bg-party.jpg"),
    "songmu": ("songmu", "모바일 이벤트 게임",                "QR로 접속하는 모바일 이벤트 게임", "assets/bg-party.jpg"),
    "boa":    ("boa",    "BOA 연말모임 게임",                 "QR로 접속하는 BOA 연말모임 모바일 게임", "assets/bg-boa.jpg"),
    "workshop": ("workshop", "성실납세지원국 워크샵 게임", "QR로 접속하는 워크샵 모바일 게임", "assets/bg-sports.png"),
    "beopin": ("beopin", "법인세과 모바일 체육대회",           "QR로 접속하는 모바일 체육대회", "assets/bg-sports.png"),
}
TPL = """<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{img}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace("{target}" + (location.search ? "&" + location.search.slice(1) : "") + location.hash);</script>
</head><body style="font-family:sans-serif;text-align:center;padding:40px">
<p>{title}</p><p><a href="{target}">화면이 안 넘어가면 여기를 눌러 주세요</a></p>
</body></html>
"""
for name, (v, title, desc, img) in V.items():
    for suffix, page, label, d in [("", "index.html", "", desc), ("-tv", "host.html", " · 진행 화면", "큰 화면(TV) 진행용 페이지")]:
        fn = f"{name}{suffix}.html"
        t = title + label
        (root / fn).write_text(TPL.format(title=html.escape(t), desc=html.escape(d), img=BASE + img,
                                           url=BASE + fn, target=f"{page}?v={v}"), encoding="utf-8")
print("pages:", ", ".join(f"{n}.html {n}-tv.html" for n in V))
