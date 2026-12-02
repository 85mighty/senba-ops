"""간판 글씨(船場美術館 神戸店) 윤곽선 → src/sign_glyphs.js
붓글씨 해서체 'Yuji Syuku'(Google Fonts, SIL Open Font License 1.1)에서 쓰는 8글자의 윤곽만 뽑아 SVG 경로 문자열로 저장한다.
3D 에서는 이 윤곽을 밀어내 입체 채널 글씨로 만들고(웹 폰트 로딩 불필요), 같은 경로를 캔버스에 그려 뒤쪽 간접 조명(할로)도 만든다.
사용: python3 scripts/make_sign_glyphs.py /path/to/YujiSyuku-Regular.ttf   (pip install fonttools)"""
import json, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

CHARS = "船場美術館神戸店"
font = TTFont(sys.argv[1]); gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font["head"].unitsPerEm
out = {}
for ch in CHARS:
    name = cmap[ord(ch)]; pen = SVGPathPen(gs, ntos=lambda v: str(int(round(v)))); gs[name].draw(pen); bp = BoundsPen(gs); gs[name].draw(bp)
    out[ch] = {"d": pen.getCommands(), "adv": gs[name].width, "box": [int(round(v)) for v in bp.bounds]}
dst = Path(__file__).resolve().parents[1] / "src" / "sign_glyphs.js"
dst.write_text("// 간판 글씨 윤곽 — scripts/make_sign_glyphs.py 가 만든 파일(직접 고치지 말 것). 글꼴: Yuji Syuku (SIL OFL 1.1), 좌표는 글꼴 단위(y 위쪽 +)\n"
               f"export const SIGN_UPM = {upm};\nexport const SIGN_GLYPHS = {json.dumps(out, ensure_ascii=False)};\n", encoding="utf-8")
print(dst, dst.stat().st_size, {k: (len(v['d']), v['box']) for k, v in out.items()})
