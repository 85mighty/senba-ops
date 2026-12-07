"""간판 업체 전달용 시안 — 타공 박스 간판 船場美術館 + 神戸店, 500 × 1200 mm (3D F안과 같은 배치).
글자 윤곽은 src/sign_glyphs.js (Yuji Syuku Regular, SIL OFL 1.1) — 글꼴이 없어도 열리도록 전부 윤곽선(패스)으로 낸다.
만드는 파일(../도면/간판/):
  · 타공간판_시안_500x1200.png          — 시안 한 장(완성 느낌 + 치수 + 사양), 메신저 전달용
  · 타공간판_재단용_500x1200_실물크기.pdf — 실물 크기(1:1) 벡터. 검정 = 판, 흰색 = 뚫는 글자
  · 타공간판_재단용_500x1200_실물크기.svg — 같은 내용 SVG(일러스트레이터·CAD 용)
사용: python3 scripts/make_sign_proof.py"""
import json, re
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.path import Path as MP
from matplotlib.patches import PathPatch, Rectangle
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT.parent / "도면" / "간판"
plt.rcParams["font.family"] = ["WenQuanYi Zen Hei", "sans-serif"]
src = (ROOT / "src" / "sign_glyphs.js").read_text(encoding="utf-8")
G = json.loads(src[src.index("SIGN_GLYPHS = ") + 14:].rstrip().rstrip(";"))

BW, BH = 500.0, 1200.0                       # 박스 외곽(mm)
F = 210 / 235; CH, SUB, GAP = 235 * F, 88 * F, 50 * F   # 큰 글자 한 칸 210, 작은 글자 한 칸 78.6, 둘 사이 44.7
BXC, BYC = -(GAP + SUB) / 2, 2.485 * CH      # 글자 묶음의 가운데 → 박스 중심
PX0, PY0 = BXC - BW / 2, BYC - BH / 2
CELLS = [(ch, CH / 1000, -CH / 2 - PX0, (4 - i) * CH - PY0) for i, ch in enumerate("船場美術館")] + \
        [(ch, SUB / 1000, -CH / 2 - GAP - SUB - PX0, 20 * F + (2 - i) * SUB - PY0) for i, ch in enumerate("神戸店")]


def glyph(ch, s, cx, cy):
    """글자 윤곽 → matplotlib Path (mm, 박스 왼쪽 아래가 원점, y 위쪽 +)와 글자 상자"""
    V, C = [], []; px = py = 0.0
    X = lambda v: cx + v * s; Y = lambda v: cy + (v + 120) * s
    for k, a in re.findall(r"([MLHVQCZ])([^MLHVQCZ]*)", G[ch]["d"]):
        n = [float(t) for t in re.findall(r"-?[\d.]+", a)]
        if k == "M": V.append((X(n[0]), Y(n[1]))); C.append(MP.MOVETO); px, py = n[0], n[1]
        elif k == "L":
            for i in range(0, len(n), 2): V.append((X(n[i]), Y(n[i + 1]))); C.append(MP.LINETO); px, py = n[i], n[i + 1]
        elif k == "H":
            for v in n: V.append((X(v), Y(py))); C.append(MP.LINETO); px = v
        elif k == "V":
            for v in n: V.append((X(px), Y(v))); C.append(MP.LINETO); py = v
        elif k == "Q":
            for i in range(0, len(n), 4): V += [(X(n[i]), Y(n[i + 1])), (X(n[i + 2]), Y(n[i + 3]))]; C += [MP.CURVE3, MP.CURVE3]; px, py = n[i + 2], n[i + 3]
        elif k == "C":
            for i in range(0, len(n), 6): V += [(X(n[i]), Y(n[i + 1])), (X(n[i + 2]), Y(n[i + 3])), (X(n[i + 4]), Y(n[i + 5]))]; C += [MP.CURVE4] * 3; px, py = n[i + 4], n[i + 5]
        elif k == "Z": V.append((0, 0)); C.append(MP.CLOSEPOLY)
    b = G[ch]["box"]; return MP(V, C), (X(b[0]), X(b[2]), Y(b[1]), Y(b[3]))


def islands(path):
    """글자 안쪽에 갇힌 조각(타공하면 떨어져 나가는 '섬') — 바깥 윤곽과 감긴 방향이 반대인 닫힌 윤곽"""
    polys = [p for p in path.to_polygons(closed_only=True) if len(p) > 3]
    area = lambda p: 0.5 * float(np.sum(p[:-1, 0] * p[1:, 1] - p[1:, 0] * p[:-1, 1]))
    if not polys: return []
    outer = np.sign(area(max(polys, key=lambda p: abs(area(p)))))
    return [p for p in polys if np.sign(area(p)) != outer and abs(area(p)) > 4]


GL = [(ch, *glyph(ch, s, cx, cy)) for ch, s, cx, cy in CELLS]
BIG, SM = GL[:5], GL[5:]
bx0, bx1 = min(b[0] for _, _, b in BIG), max(b[1] for _, _, b in BIG); by0, by1 = min(b[2] for _, _, b in BIG), max(b[3] for _, _, b in BIG)
sx0, sx1 = min(b[0] for _, _, b in SM), max(b[1] for _, _, b in SM); sy0, sy1 = min(b[2] for _, _, b in SM), max(b[3] for _, _, b in SM)
ISL = {ch: islands(p) for ch, p, _ in GL}; N_ISL = sum(len(v) for v in ISL.values())


def cut_pdf(path):
    fig = plt.figure(figsize=(BW / 25.4, BH / 25.4)); ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, BW); ax.set_ylim(0, BH); ax.axis("off")
    ax.add_patch(Rectangle((0, 0), BW, BH, fc="black", ec="none"))
    for _, p, _ in GL: ax.add_patch(PathPatch(p, fc="white", ec="none", lw=0))
    fig.savefig(path); plt.close(fig)


def cut_svg(path):
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{BW:g}mm" height="{BH:g}mm" viewBox="0 0 {BW:g} {BH:g}">',
           '<!-- 船場美術館 神戸店 타공 간판 500 x 1200 mm, 실물 크기. 검정 = 판, 흰색 = 뚫는 글자. 글꼴 Yuji Syuku Regular 를 윤곽선으로 변환 -->',
           f'<rect id="plate" x="0" y="0" width="{BW:g}" height="{BH:g}" fill="#000"/>', '<g id="letters" fill="#fff">']
    for ch, s, cx, cy in CELLS:
        out.append(f'<path id="{ch}" transform="translate({cx:.3f} {BH - (cy + 120 * s):.3f}) scale({s:.5f} {-s:.5f})" d="{G[ch]["d"]}"/>')
    out += ['</g>', '</svg>']; Path(path).write_text("\n".join(out), encoding="utf-8")


def proof_png(path):
    fig = plt.figure(figsize=(11, 15.4), dpi=140, facecolor="#17120f")
    fig.text(0.045, 0.973, "船場美術館 神戸店   타공 간판 시안", fontsize=25, color="white", weight="bold")
    fig.text(0.045, 0.954, "외곽 500 × 1200 mm · 검은 박스에 글자를 뚫어 안에서 빛나는 방식(타공) + 뒤 후광 · 실내 벽 부착", fontsize=12, color="#d8c8a8")
    # ── 왼쪽: 완성 느낌(붉은 다마스크 벽 위)
    ax = fig.add_axes([0.035, 0.335, 0.45, 0.583]); ax.set_xlim(-190, 690); ax.set_ylim(-140, 1340); ax.set_aspect("equal", anchor="N"); ax.axis("off")
    tex = np.asarray(Image.open(ROOT / "assets" / "textures" / "wall_damask_red.jpg").convert("RGB")); T = 640.0
    for ix in range(-1, 2):
        for iy in range(-1, 3): ax.imshow(tex, extent=(ix * T, (ix + 1) * T, iy * T, (iy + 1) * T), zorder=0)
    ax.set_xlim(-190, 690); ax.set_ylim(-140, 1340)
    for k in range(90, 0, -6): ax.add_patch(Rectangle((-k, -k), BW + 2 * k, BH + 2 * k, fc="#ffbe78", ec="none", alpha=0.035 + 0.05 * (1 - k / 90), zorder=1))
    ax.add_patch(Rectangle((0, 0), BW, BH, fc="#121212", ec="#000", lw=1.0, zorder=2))
    for _, p, _ in GL: ax.add_patch(PathPatch(p, fc="#ffe3ae", ec="none", lw=0, zorder=3))
    fig.text(0.035, 0.926, "① 완성 모습 (전구색 조명을 켠 상태)", fontsize=12.5, color="#ffd27a", weight="bold")
    # ── 오른쪽: 치수 도면
    ax2 = fig.add_axes([0.515, 0.335, 0.46, 0.583], facecolor="#f6f3ec"); ax2.set_xlim(-185, 720); ax2.set_ylim(-170, 1350); ax2.set_aspect("equal", anchor="N"); ax2.set_xticks([]); ax2.set_yticks([])
    for sp in ax2.spines.values(): sp.set_color("#8a7a5a")
    ax2.add_patch(Rectangle((0, 0), BW, BH, fc="#1b1b1b", ec="#000", lw=1.2))
    for ch, p, _ in GL:
        ax2.add_patch(PathPatch(p, fc="#ffffff", ec="none", lw=0))
        for poly in ISL[ch]: ax2.fill(poly[:, 0], poly[:, 1], fc="#e53935", ec="none", zorder=4)
    INK, RED = "#1a1a1a", "#b3261e"

    def dim(x0, y0, x1, y1, text, off=(0, 0), rot=0, fs=10.5, color=INK, bg="#f6f3ec"):
        ax2.annotate("", xy=(x0, y0), xytext=(x1, y1), arrowprops=dict(arrowstyle="<->", color=color, lw=1.1, shrinkA=0, shrinkB=0))
        ax2.text((x0 + x1) / 2 + off[0], (y0 + y1) / 2 + off[1], text, color=color, fontsize=fs, rotation=rot, ha="center", va="center", weight="bold", bbox=dict(fc=bg, ec="none", pad=1.2))
    def ext(x0, y0, x1, y1): ax2.plot([x0, x1], [y0, y1], color=INK, lw=0.5)
    ext(0, BH, 0, BH + 105); ext(BW, BH, BW, BH + 105); dim(0, BH + 85, BW, BH + 85, f"박스 폭 {BW:.0f}", off=(0, 34))
    ext(BW, BH, BW + 185, BH); ext(BW, 0, BW + 185, 0); dim(BW + 165, 0, BW + 165, BH, f"박스 높이 {BH:.0f}", rot=90, off=(26, 0))
    ext(bx1, by1, BW + 95, by1); ext(bx1, by0, BW + 95, by0); dim(BW + 75, by0, BW + 75, by1, f"큰 글자 전체 {by1 - by0:.0f}", rot=90, fs=9.5, off=(22, 0))
    W_, D_ = "#ffffff", "#1b1b1b"
    ax2.annotate("", xy=(BW / 2 + 60, by1), xytext=(BW / 2 + 60, BH), arrowprops=dict(arrowstyle="<->", color=W_, lw=1)); ax2.text(BW / 2 + 95, (by1 + BH) / 2, f"{BH - by1:.0f}", color=W_, fontsize=10, va="center", weight="bold")
    ax2.annotate("", xy=(BW / 2 + 60, 0), xytext=(BW / 2 + 60, by0), arrowprops=dict(arrowstyle="<->", color=W_, lw=1)); ax2.text(BW / 2 + 95, by0 / 2, f"{by0:.0f}", color=W_, fontsize=10, va="center", weight="bold")
    ax2.annotate("", xy=(0, 150), xytext=(sx0, 150), arrowprops=dict(arrowstyle="<->", color=W_, lw=1)); ax2.text(sx0 / 2, 118, f"{sx0:.0f}", color=W_, fontsize=10, ha="center", weight="bold")
    ax2.annotate("", xy=(bx1, 420), xytext=(BW, 420), arrowprops=dict(arrowstyle="<->", color=W_, lw=1)); ax2.text((bx1 + BW) / 2, 440, f"{BW - bx1:.0f}", color=W_, fontsize=10, ha="center", weight="bold")
    ext(sx0, 0, sx0, -70); ext(bx1, 0, bx1, -70); dim(sx0, -52, bx1, -52, f"글자 전체 폭 {bx1 - sx0:.0f}", off=(0, -34), fs=9.5)
    ext(sx0, sy1, -95, sy1); ext(sx0, sy0, -95, sy0); dim(-78, sy0, -78, sy1, f"작은 글자 {sy1 - sy0:.0f}", rot=90, fs=9.5, off=(-24, 0))
    ext(0, 4 * CH + CH / 2 - PY0 - 0, -95, 4 * CH + CH / 2 - PY0); ext(0, 3 * CH + CH / 2 - PY0, -95, 3 * CH + CH / 2 - PY0)
    dim(-78, 3 * CH + CH / 2 - PY0, -78, 4 * CH + CH / 2 - PY0, f"글자 간격 {CH:.0f}", rot=90, fs=9.5, off=(-24, 0))
    ax2.text(BW / 2 + 20, -138, f"빨간 부분 = 글자 안에 갇힌 조각 {N_ISL}곳\n(뚫으면 떨어지는 자리 — 뒤 아크릴에 부착 또는 브릿지 필요)", fontsize=8.8, color=RED, ha="center", va="center", weight="bold", linespacing=1.5)
    fig.text(0.515, 0.926, "② 치수 (단위 mm · 흰색 = 뚫는 글자)", fontsize=12.5, color="#ffd27a", weight="bold")
    # ── 아래: 사양 표
    def col(x0, x1, y, title, rows):
        fig.text(x0, y, title, fontsize=13, color="#ffd27a", weight="bold"); y -= 0.007; fig.add_artist(plt.Line2D([x0, x1], [y, y], color="#7a6a4a", lw=0.8)); y -= 0.02
        for a, b in rows: fig.text(x0, y, a, fontsize=11, color="#e9dcc0"); fig.text(x1, y, b, fontsize=11, color="white", ha="right", weight="bold"); y -= 0.0195
        return y
    sz = lambda ch: next(f"{b[1] - b[0]:.0f} × {b[3] - b[2]:.0f}" for c, _, b in GL if c == ch)
    col(0.045, 0.335, 0.312, "박스", [("외곽 (가로 × 세로)", f"{BW:.0f} × {BH:.0f}"), ("두께(깊이)", "약 50 (업체 기준 가능)"), ("색", "검정 무광"), ("벽에서 띄움", "약 20 (뒤 후광)"), ("여백 위 / 아래", f"{BH - by1:.0f} / {by0:.0f}"), ("여백 왼쪽 / 오른쪽", f"{sx0:.0f} / {BW - bx1:.0f}")])
    col(0.365, 0.655, 0.312, "글자 (가로 × 세로)", [("서체", "Yuji Syuku Regular"), ("큰 글자 船場美術館", f"세로 5자 · 간격 {CH:.0f}")] + [(f"   {c}", sz(c)) for c in "船場美術館"] + [("작은 글자 神戸店", f"세로 3자 · 간격 {SUB:.1f}")] + [(f"   {c}", sz(c)) for c in "神戸店"])
    y = col(0.685, 0.955, 0.312, "조명 · 전기 · 설치", [("글자 빛", "전구색 LED 약 3000K"), ("뒤 후광", "전구색 LED"), ("획 굵기", "큰 약 13 · 작은 5~6"), ("전원", "일본 AC 100V"), ("", "SMPS 는 일본에서 별도 구매"), ("LED 전압·전력", "회신 요청 (12/24V, W)"), ("배선", "박스 뒤 위쪽에서 1가닥"), ("설치", "일본 · 실내 벽 · 직접 시공")])
    fig.text(0.045, 0.05, "※ 첨부: 실물 크기(1:1) 재단용 PDF · SVG — 글자는 모두 윤곽선(아웃라인)이라 글꼴 없이 열립니다. 글꼴 파일(Yuji Syuku, 무료·상업 이용 가능 SIL OFL)도 함께 보냅니다.\n"
                          "※ 박스 두께·벽 고정 방법(브래킷)·무게, 글자 안 조각 처리 방법, 작은 글자(획 5~6 mm) 타공 가능 여부를 알려 주세요. 필요하면 글자 굵기·크기는 조정 가능합니다.",
             fontsize=10, color="#cdbf9f", va="top", linespacing=1.7)
    fig.savefig(path, facecolor=fig.get_facecolor()); plt.close(fig)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    cut_pdf(OUT / "타공간판_재단용_500x1200_실물크기.pdf"); cut_svg(OUT / "타공간판_재단용_500x1200_실물크기.svg"); proof_png(OUT / "타공간판_시안_500x1200.png")
    print(OUT, {ch: len(v) for ch, v in ISL.items()}, "margins", round(BH - by1), round(by0), round(sx0), round(BW - bx1))


if __name__ == "__main__":
    main()
