"""레지 카운터 도면 (F안, 고정식) — A3 가로 1장, 단위 mm. 직원 쪽 정면 / 남쪽 구간 단면 / 평면.
A = 받침대 없음(희망): 3D(src/props.js 의 register v2 + flat + sit + D 0.545)와 같은 치수(옆판이 바닥까지, 바닥판 없음). 높이 1054, 북쪽 아래 680(앉는 자리) · 위 320.
B = 받침대(台輪) 있음(받침대가 필요할 때): 안 높이는 A 와 같고 받침대 60 + 바닥판 18 만큼 전체 높이만 올라간다(높이 0 = 바닥판 윗면). 받침대 · 바닥판은 레지 아래 전체(앉는 자리 밑에도).
손님 쪽 앞면(12/17 저녁, 업자 의견으로 되돌림): 예전 모습 — 세로 홈 앞판, 손님 쪽 면 = 통로 벽 허리 판넬 캡 바깥 선, 상판 내밈 없음(깊이 545).
액자 몰딩 안(앞판 면 = 벽 판넬 면, 상판 34 내밈)은 FRONT_WS = True 로 그림만 다시 그릴 수 있다(주석 글은 예전 모습 기준).
사용법: python3 scripts/make_register_drawing.py  →  ../도면/레지_도면_F안_(A_받침없음|B_받침있음).(png|pdf), ../도면/レジ図面_F案_(A_台輪なし|B_台輪あり).(png|pdf),
        A4 가로 4쪽 한 파일 ../도면/(레지_도면_F안|レジ図面_F案)_A4.pdf, A3 2쪽 한 파일 ../도면/(레지_도면_F안|レジ図面_F案)_A3.pdf"""
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

ROOT = Path(__file__).resolve().parent.parent
DATE = "2026-12-20"
INK, MUTE, RED, BLUE = "#1c1c1c", "#6c6c6c", "#c0392b", "#1f5fa8"
BODY, PLY, OAK, WS = "#cfd6cd", "#ead9b5", "#c9a77c", "#e6b98a"
KINDS = ["#e9b7a0", "#a9c8e4", "#f1d98a", "#b9dcc0", "#d8b9e2", "#f2c1cf", "#c9d7a6", "#a8d8d8", "#e8c89a", "#bcc3ea"]

# ── 치수 (3D 와 같은 값) ─────────────────────────────────────────────
W, D, H, T, SP, ST = 1520, 545, 1054, 30, 18, 24          # 길이 · 깊이 · 높이(12/17: 680 + 24 + 320 + 상판 30) · 상판 · 옆판/앞판/칸막이 · 북쪽 선반
RW, FT, SLOT, NSLOT, FD = 770, 12, 50, 10, 525            # 그림 구간 안 폭 · 그림 칸 판 · 칸 높이 · 칸 수 · 판 깊이
SEAT, UPPER = 680, 320                                    # 북쪽 구간: 아래 = 직원이 의자에 앉는 자리(비움) · 위 칸
TOPS = [SEAT + ST]                                        # 북쪽 선반 윗면 704 (1단)
UNDER = H - T                                             # 상판 밑면 1024
assert UNDER == SEAT + ST + UPPER
LN = W - 2 * SP - RW - SP                                 # 북쪽 구간 안 폭 696
LEAF = 450
AMP = 80                                                  # 앰프 자리(상판 바로 밑)
YAMP = UNDER - AMP                                        # 앰프 자리 바닥(맨 위 판 윗면) 901
LOW = YAMP - FT - NSLOT * (SLOT + FT)                     # 맨 아래 그림 판 밑면 269
FLOORS = [LOW + FT + i * (SLOT + FT) for i in range(NSLOT)]       # 칸 바닥(판 윗면) 281 … 839, 아래 칸부터
SHEETS_H = YAMP - LOW                                     # 632 = 칸 50 × 10 + 판 12 × 11
BOX_H = 115                                               # 상자 칸
YBOX = LOW - BOX_H                                        # 상자 칸 바닥(상자 선반 윗면) 154
SHOE = YBOX - FT                                          # 옷·신발 칸 142
PL, BT = 0, 0                                             # 받침대(台輪) 높이 · 바닥판(地板) 두께 — build() 가 안마다 넣는다
VARS = {"A": (0, 0), "B": (60, 18)}                       # A = 받침대 없음(희망) · B = 받침대 60 + 바닥판 18(받침대가 필요할 때 — 치수는 가, 업자 표준으로)
BOT_H, BOT_D, BOT_N = 285, 120, 5                         # 2L 리필 물감: 높이 · 지름 · 한 줄 개수(위 칸에 5 × 2줄 = 10개)
FRONT_WS = False                                          # 손님 쪽 앞면을 벽 허리 판넬과 잇는 액자 몰딩으로 그릴지 — 12/17 저녁: 잇지 않는 예전 모습으로 되돌림
OV = 34 if FRONT_WS else 0                                # 상판이 손님 쪽으로 내미는 길이(액자 몰딩 안에서만) = 벽 판넬 면 ~ 캡 바깥 선
TD = D + OV                                               # 상판 깊이
# 손님 쪽 앞면 몰딩(바닥 기준 높이 y0, y1, 돌출) — 통로 벽 허리 판넬과 같은 값
BASE = [(0, 85, 14), (85, 110, 24)]
CAP = [(875, 900, 10), (900, 925, 22), (925, 950, 34)]
FRAME = (190, 795, 15, 35)                                # 액자 아래 · 위 · 돌출(8 + 7) · 띠 폭

TXT = {
    "ko": dict(
        font=["WenQuanYi Zen Hei", "sans-serif"], out="레지_도면_F안",
        title="레지 카운터 도면 — F안 (고정식)", sub=f"船場美術館 神戸店(산노미야)   {DATE}   단위 mm",
        v1="① 직원 쪽에서 본 정면", v2="② 남쪽 구간 단면 (그림 칸)", v3="③ 평면 (위에서 본 모습)",
        north="북쪽", south="남쪽 (벽 W11)", cust="손님 쪽", staff="직원 쪽", leaf="보조 상판 450\n(접이식, 올린 모습)",
        box="앰프 자리 80", slot="그림 칸", empty=f"옷 · 신발 칸 {SHOE} (여유 공간)", boxc="상자 칸 115", top="상판 30 t", shelf="선반 24 t",
        c1="직원이 앉는 자리\n(의자 · 무릎 공간 — 비워 둠)", c2=f"2L 물감 10개 (5 × 2줄 · 높이 {BOT_H}) + 수납", seatb="발밑은 바닥판 위 (바닥에서 +78)",
        chain="632\n= 칸 50 × 10\n+ 판 12 × 11\n(판 12 t 일 때)", floor="바닥", sheet="그림 750 × 520", boxes="상자 750 × 165 × 3 t",
        board="판 12 t · 깊이 525", front="앞판 18 t", inner="안 깊이 527", part="칸막이 18 t", side="옆판 18 t",
        custline="손님 쪽 면(상판 · 앞판) = 통로 벽 허리 판넬 캡 바깥 선과 한 줄", staffline="직원 쪽 — 벽 2 판넬 면까지 약 500 (실측 기준)", wall="남쪽 벽 W11",
        fbase="걸레받이 110", fframe="액자 몰딩 605", fcap="캡 75", ov="상판 내밈 34", corr="통로 벽 + 허리 판넬", face="앞판 면 = 벽 판넬 면",
        sec_s="그림 구간 안 폭 770", sec_n="선반 구간 안 폭 696", open="직원 쪽은 열림 (문·뒤판 없음)", nofloor="바닥판 없음",
        notes=[f"【 치수 】 길이 1520 × 깊이 545 × 높이 {H}  +  북쪽 끝 접이식 보조 상판 450",
               "【 판 두께 】 상판 30 · 옆판/앞판/칸막이 18 · 북쪽 선반 24 · 남쪽 구간 판 12장은 두께 맡김(그림은 12 t 기준)",
               "【 그림 칸 】 안 폭 770 × 깊이 525 × 높이 50, 10칸 — 그림 종이 750 × 520 을 눕혀서, 한 칸에 1종류",
               "!            종이를 올리는 판의 두께는 적당한 두께로 맡깁니다(그림은 12 t 일 때) — 칸마다 안 높이 50 만 같으면 됩니다",
               "!            판 두께로 달라지는 만큼은 맨 아래 칸(옷 · 신발 칸)에서 맞춰 주세요 — 맨 아래 칸은 여유 공간입니다",
               "!            판은 홈에 끼우거나 옆에서 피스로 고정 — 칸 안에 L 브라켓 등 돌출물은 안 됨(종이가 걸림). 합판 사용",
               f"【 앰프 자리 】 맨 위 {YAMP} ~ {UNDER} (높이 80) — 작은 앰프용, 배선 구멍 위치는 미정",
               f"【 상자 칸 】 {YBOX} ~ {LOW} (높이 115) — 포장 상자 750 × 165 × 3 t, 34장 × 3줄 = 102개",
               f"【 옷 · 신발 칸 】 바닥 ~ 약 {SHOE} — 여유 공간(높이는 판 두께에 따라 달라져도 됨), 그 위 상자 선반",
               f"【 북쪽 구간 】 아래 {SEAT} = 직원이 의자에 앉는 자리(비워 둠) · 선반 1단 24 t (윗면 {TOPS[0]}) · 고정 방법 자유(L 브라켓 · 홈 · 피스)",
               f"            위 칸 {UPPER} = 2L 물감 10개 (높이 {BOT_H} · 약 30 kg) + 수납 — 선반은 무게를 견디게 단단히 고정",
               "【 맨 아래 】 A안(희망): 받침대 없음 — 옆판 · 앞판 · 칸막이가 바닥까지, 바닥판 없음",
               "~【 손님 쪽 앞면 】 세로 홈이 있는 앞판 · 짙은 초록 (3D 이미지 참고) — 벽 허리 판넬 몰딩과는 잇지 않는다. 상판은 앞판과 한 면(내밈 없음)",
               "~【 상판 】 바닥과 같은 나무 무늬 · 색 (3D 이미지 참고)",
               "!【 고정식 】 남쪽 벽 W11 에 바로 붙임 — 레지가 닿는 부분은 허리 판넬 몰딩 틀 없음"],
        var=dict(
            A=dict(tag="A안 · 받침대 없음 (희망)", out="_A_받침없음", sub2="※ 3D 와 같은 치수"),
            B=dict(tag="B안 · 받침대 있음 (받침대가 필요할 때)", out="_B_받침있음", sub2="※ 안 높이는 A안과 같음 — 전체 높이만 +78", pl="받침대 60 (가)", bt="바닥판 18 t",
                   nofloor="높이 숫자는 모두 바닥판 윗면 기준",
                   n0=f"【 치수 】 길이 1520 × 깊이 545 × 높이 {H + 78} (받침대 60 + 바닥판 18 + 안~상판 윗면 {H})  +  보조 상판 450",
                   n8=f"【 옷 · 신발 칸 】 바닥판 ~ 약 {SHOE} — 여유 공간(높이는 판 두께에 따라 달라져도 됨), 그 위 상자 선반",
                   n9=f"【 북쪽 구간 】 아래 {SEAT} (바닥판에서) = 직원이 의자에 앉는 자리(비워 둠) · 선반 1단 24 t (윗면 {TOPS[0]}) · 고정 방법 자유",
                   n11="【 맨 아래 】 B안: 받침대 60 + 바닥판 18 (가, 업자 표준 치수로 가능) — 레지 아래 전체. 안 높이는 A안과 같고 전체 높이만 +78"))),
    "ja": dict(
        font=["IPAPGothic", "WenQuanYi Zen Hei", "DejaVu Sans"], out="レジ図面_F案",
        title="レジカウンター図面 — F案（固定式）", sub=f"船場美術館 神戸店（三宮）   {DATE}   単位 mm",
        v1="① スタッフ側から見た正面", v2="② 南側区画の断面（絵用紙の棚）", v3="③ 平面（上から見た図）",
        north="北側", south="南側（壁 W11）", cust="お客様側", staff="スタッフ側", leaf="補助天板 450\n（折りたたみ・上げた状態）",
        box="アンプ置き場 80", slot="絵用紙の段", empty=f"服・靴の段 {SHOE}（余裕スペース）", boxc="箱の段 115", top="天板 30 t", shelf="棚板 24 t",
        c1="スタッフが座るスペース\n（椅子・足元 — 空けておく）", c2=f"2L 絵具 10 本（5 × 2 列・高さ {BOT_H}）＋ 収納", seatb="足元は地板の上（床から +78）",
        chain="632\n= 段 50 × 10\n+ 板 12 × 11\n（板 12 t の場合）", floor="床", sheet="絵用紙 750 × 520", boxes="箱 750 × 165 × 3 t",
        board="板 12 t・奥行 525", front="前板 18 t", inner="内寸奥行 527", part="仕切り 18 t", side="側板 18 t",
        custline="お客様側の面（天板・前板）= 通路壁の腰壁 笠木の外面に揃える", staffline="スタッフ側 — 壁 W2 のパネル面まで約 500（実測ベース）", wall="南の壁 W11",
        fbase="巾木 110", fframe="額縁 605", fcap="笠木 75", ov="天板の出 34", corr="通路の壁 + 腰壁パネル", face="前板の面 = 腰壁パネルの面",
        sec_s="絵用紙区画 内寸幅 770", sec_n="棚区画 内寸幅 696", open="スタッフ側は開放（扉・背板なし）", nofloor="底板なし",
        notes=[f"【 寸法 】 長さ 1520 × 奥行 545× 高さ {H}  ＋  北端に折りたたみ補助天板 450",
               "【 板厚 】 天板 30・側板／前板／仕切り 18・北側の棚板 24・南側区画の板 12 枚は厚みお任せ（図は 12 t の場合）",
               "【 絵用紙の段 】 内寸 幅 770 × 奥行 525 × 高さ 50、10 段 — 絵用紙 750 × 520 を平置き、1 段に 1 種類",
               "!            紙を載せる棚板の厚みは、適切な厚みでお任せします（図は 12 t の場合）— 各段の内寸高さ 50 が揃っていれば OK です",
               "!            板厚で変わる分は一番下の段（服・靴の段）で調整してください — 一番下の段は余裕スペースです",
               "!            棚板は溝差し込み、または横からビス留め — 段の内側に L 金具などの出っ張りは不可（紙が引っ掛かる）。合板使用",
               f"【 アンプ置き場 】 最上段 {YAMP} 〜 {UNDER}（高さ 80）— 小型アンプ用、配線穴の位置は未定",
               f"【 箱の段 】 {YBOX} 〜 {LOW}（高さ 115）— 梱包箱 750 × 165 × 3 t、34 枚 × 3 列 = 102 個",
               f"【 服・靴の段 】 床 〜 約 {SHOE} — 余裕スペース（板厚により高さは前後して可）、その上に箱の棚板",
               f"【 北側区画 】 下 {SEAT} = スタッフが椅子に座るスペース（空けておく）・棚 1 段 24 t（上面 {TOPS[0]}）・固定方法は自由（L 金具・溝・ビス）",
               f"            上の段 {UPPER} = 2L 絵具 10 本（高さ {BOT_H}・約 30 kg）＋ 収納 — 棚板は重さに耐えるようしっかり固定",
               "【 足元 】 A案（第一希望）: 台輪なし — 側板・前板・仕切りが床まで、底板なし",
               "~【 正面（お客様側）】 縦目地入りの前板・濃い緑（3D イメージ参照）— 壁の腰壁モールディングとはつなげない。天板は前板と面一（出なし）",
               "~【 天板 】 床と同じ木目調・色（3D イメージ参照）",
               "!【 固定式 】 南の壁 W11 に直付け — レジが当たる部分は腰壁のモールディング枠なし"],
        var=dict(
            A=dict(tag="A案・台輪なし（第一希望）", out="_A_台輪なし", sub2="※ 3D と同じ寸法"),
            B=dict(tag="B案・台輪あり（台輪が必要な場合）", out="_B_台輪あり", sub2="※ 内部の高さは A案と同じ — 全高のみ +78", pl="台輪 60（仮）", bt="地板 18 t",
                   nofloor="高さの数値はすべて地板の上面から",
                   n0=f"【 寸法 】 長さ 1520 × 奥行 545× 高さ {H + 78}（台輪 60 + 地板 18 + 内部〜天板上面 {H}）  ＋  補助天板 450",
                   n8=f"【 服・靴の段 】 地板 〜 約 {SHOE} — 余裕スペース（板厚により高さは前後して可）、その上に箱の棚板",
                   n9=f"【 北側区画 】 下 {SEAT}（地板から）= スタッフが椅子に座るスペース（空けておく）・棚 1 段 24 t（上面 {TOPS[0]}）・固定方法は自由",
                   n11="【 足元 】 B案: 台輪 60 + 地板 18（仮・業者標準の寸法で可）— レジの下全体。内部の高さは A案と同じ、全高のみ +78"))),
}


def rect(ax, x, y, w, h, fc, ec=INK, lw=0.7, **kw):
    ax.add_patch(Rectangle((x, y), w, h, fc=fc, ec=ec, lw=lw, **kw))


def hdim(ax, x0, x1, y, text, fs=7.5, color=INK, dy=14):
    ax.annotate("", xy=(x0, y), xytext=(x1, y), arrowprops=dict(arrowstyle="<|-|>", color=color, lw=0.6, shrinkA=0, shrinkB=0, mutation_scale=6))
    for x in (x0, x1): ax.plot([x, x], [y - 18, y + 18], color=color, lw=0.5)
    ax.text((x0 + x1) / 2, y + dy, text, ha="center", va="bottom", fontsize=fs, color=color)


def vdim(ax, x, y0, y1, text, fs=7.5, color=INK, side=1, rot=0):
    ax.annotate("", xy=(x, y0), xytext=(x, y1), arrowprops=dict(arrowstyle="<|-|>", color=color, lw=0.6, shrinkA=0, shrinkB=0, mutation_scale=6))
    for y in (y0, y1): ax.plot([x - 18, x + 18], [y, y], color=color, lw=0.5)
    ax.text(x + side * 16, (y0 + y1) / 2, text, ha="left" if side > 0 else "right", va="center", fontsize=fs, color=color, rotation=rot)


def setup(ax, xl, yl):
    ax.set_xlim(*xl); ax.set_ylim(*yl); ax.set_aspect("equal"); ax.axis("off")


def elevation(ax, t):
    """직원 쪽 정면: 왼쪽 = 북, 오른쪽 = 남(벽 W11). x = 북쪽 끝에서의 거리."""
    xn0, xn1 = SP, SP + LN                      # 북쪽 구간 안 18 ~ 724
    xp = xn1                                    # 칸막이 724 ~ 742
    xs0, xs1 = xp + SP, xp + SP + RW            # 남쪽 구간 안 742 ~ 1502
    B = PL + BT
    ax.plot([-560, W + 330], [-B, -B], color=INK, lw=1.2)                                 # 바닥
    if B:
        rect(ax, 0, -B, W, PL, BODY); rect(ax, 0, -BT, W, BT, PLY, lw=0.6)                # 받침대 · 바닥판 — 레지 아래 전체(앉는 자리 밑에도 있음, 12/17 사용자 확인)
        ax.text(W / 2, -BT - PL / 2, t["pl"], ha="center", va="center", fontsize=6.5, color=INK)
    rect(ax, 0, 0, W, UNDER, "#f3f5f2", ec="none")                                        # 안쪽(손님 쪽 앞판이 보임)
    for x in (0, xp, W - SP): rect(ax, x, 0, SP, UNDER, BODY)                             # 옆판 · 칸막이
    rect(ax, 0, UNDER, W, T, OAK, lw=0.9)                                                 # 상판
    rect(ax, -LEAF, UNDER, LEAF, T, "none", ec=MUTE, lw=0.7, ls="--"); ax.text(-LEAF / 2, UNDER - 28, t["leaf"], ha="center", va="top", fontsize=6.5, color=MUTE)
    # 북쪽: 아래 = 직원이 앉는 자리(바닥까지 열림) → 선반 1단 → 위 칸
    for ty in TOPS: rect(ax, xn0, ty - ST, LN, ST, PLY)
    vdim(ax, xn0 + 70, 0, SEAT, str(SEAT), fs=10, color=RED); ax.text((xn0 + xn1) / 2 + 60, SEAT / 2, t["c1"] + (f"\n{t['seatb']}" if B else ""), ha="center", va="center", fontsize=8.5, color=RED, linespacing=1.5)
    for k in range(BOT_N):                                                                # 2L 물감(앞줄 5개) — 몸통 + 뚜껑
        bx = xn0 + 150 + k * 108; rect(ax, bx, TOPS[0], 100, 220, "#e9edf2", ec=MUTE, lw=0.4); rect(ax, bx + 28, TOPS[0] + 220, 44, BOT_H - 220, "#3a3a3a", ec="none")
    vdim(ax, xn0 + 70, TOPS[0], UNDER, str(UPPER), fs=9, color=BLUE); ax.text((xn0 + xn1) / 2 + 70, TOPS[0] + 110, t["c2"], ha="center", va="center", fontsize=7, color=INK, bbox=dict(fc="white", ec="none", pad=1.2, alpha=0.92))
    ax.text(xn0 + 150, TOPS[0] - ST / 2, t["shelf"], va="center", fontsize=5.5, color=INK)
    # 남쪽: 옷·신발 칸 → 상자 선반 → 상자 칸 → 그림 칸 10 → 앰프 자리
    for i, yt in enumerate(FLOORS):
        rect(ax, xs0, yt - FT, RW, FT, PLY, lw=0.5); rect(ax, xs0 + (RW - 750) / 2, yt, 750, 10, KINDS[i], ec="none")
        ax.text(xs0 + 30, yt + 10 + (SLOT - 10) / 2, f"{t['slot']} {'①②③④⑤⑥⑦⑧⑨⑩'[i]}   50", va="center", fontsize=6.3, color=INK)
        ax.text(xs1 - 20, yt + 10 + (SLOT - 10) / 2, f"{t['floor']} {yt}", va="center", ha="right", fontsize=5.8, color=MUTE)
    rect(ax, xs0, YAMP - FT, RW, FT, PLY, lw=0.5); rect(ax, xs0, YBOX - FT, RW, FT, PLY, lw=0.5)
    ax.text((xs0 + xs1) / 2, YAMP + AMP / 2, t["box"], ha="center", va="center", fontsize=8.5, color=RED)
    rect(ax, xs0 + (RW - 750) / 2, YBOX, 750, 102, "#ecebe6", ec=MUTE, lw=0.4, hatch="-----")
    ax.text((xs0 + xs1) / 2, YBOX + 51, f"{t['boxc']}  —  {t['boxes']}", ha="center", va="center", fontsize=7, color=INK, bbox=dict(fc="white", ec="none", pad=1.0, alpha=0.9))
    ax.text((xs0 + xs1) / 2 + 40, SHOE / 2, t["empty"], ha="center", va="center", fontsize=8.5, color=RED)
    vdim(ax, xs0 + 70, 0, SHOE, str(SHOE), fs=8.5, color=RED)
    # 남쪽 세로 치수(바깥)
    xr = W + 70
    vdim(ax, xr, 0, SHOE, str(SHOE), color=RED); vdim(ax, xr, SHOE, YBOX, "12", fs=6); vdim(ax, xr, YBOX, LOW, str(BOX_H), color=BLUE); vdim(ax, xr, LOW, YAMP, t["chain"], color=BLUE); vdim(ax, xr, YAMP, UNDER, str(AMP), color=RED); vdim(ax, xr, UNDER, H, "30", fs=6.5)
    vdim(ax, -LEAF - 70, -B, H, str(H + B), fs=9, side=-1)
    if B:
        vdim(ax, xr, -BT, 0, str(BT), fs=6); vdim(ax, xr, -B, -BT, str(PL), color=RED); vdim(ax, -LEAF + 60, 0, H, str(H), fs=8, color=MUTE)
    # 가로 치수
    y1, y2 = H + 55, H + 150
    for a, b, s in [(0, SP, "18"), (xn0, xn1, str(LN)), (xp, xs0, "18"), (xs0, xs1, str(RW)), (xs1, W, "18")]:
        hdim(ax, a, b, y1, s, fs=8 if b - a > 100 else 6)
    hdim(ax, 0, W, y2, str(W), fs=9.5); hdim(ax, -LEAF, 0, y1, str(LEAF), color=MUTE)
    ax.text((xn0 + xn1) / 2, -45 - B, t["sec_n"], ha="center", va="top", fontsize=7, color=MUTE); ax.text((xs0 + xs1) / 2, -45 - B, t["sec_s"], ha="center", va="top", fontsize=7, color=MUTE)
    ax.text(0, -110 - B, "◀ " + t["north"], ha="left", va="top", fontsize=8); ax.text(W, -110 - B, t["south"] + " ▶", ha="right", va="top", fontsize=8)
    ax.text(W / 2, -110 - B, t["open"] + " · " + t["nofloor"], ha="center", va="top", fontsize=7, color=MUTE)
    ax.plot([W + 4, W + 4], [-B, H + 200], color=INK, lw=2.2)                             # 남쪽 벽(고정식 — 벽에 붙임)
    setup(ax, (-720, W + 400), (-190 - B, H + 260))


def section(ax, t):
    """남쪽 구간 단면: 왼쪽 = 손님 쪽, 오른쪽 = 직원 쪽."""
    B = PL + BT
    ax.plot([-150, D + 330], [-B, -B], color=INK, lw=1.2)
    if B:
        rect(ax, 0, -B, D, PL, BODY); rect(ax, 0, -BT, D, BT, PLY, lw=0.6)
        ax.text(D / 2, -BT - PL / 2, t["pl"], ha="center", va="center", fontsize=6, color=INK)
        vdim(ax, D + 70, -BT, 0, str(BT), fs=6); vdim(ax, D + 70, -B, -BT, str(PL), color=RED)
    rect(ax, 0, 0, SP, UNDER, BODY); rect(ax, -OV, UNDER, TD, T, OAK, lw=0.9)             # 앞판 · 상판(손님 쪽으로 34 내밈)
    # 손님 쪽 앞면 몰딩 — 높이는 바닥 기준(벽 허리 판넬과 같은 높이·돌출)
    if OV:
        for y0, y1, d in BASE + CAP: rect(ax, -d, y0 - B, d, y1 - y0, WS, lw=0.5)
        fy0, fy1, fd, fw = FRAME
        for y0 in (fy0, fy1 - fw): rect(ax, -fd, y0 - B, fd, fw, WS, lw=0.5)
        ax.plot([-8, -8], [fy0 + fw - B, fy1 - fw - B], color=MUTE, lw=0.4)
        xl = -120
        for (a, b, lab, col) in [(0, 110, t["fbase"], BLUE), (110, fy0, "80", MUTE), (fy0, fy1, t["fframe"], BLUE), (fy1, 875, "80", MUTE), (875, 950, t["fcap"], BLUE), (950, UNDER + B, str(UNDER + B - 950), RED)]:
            vdim(ax, xl, a - B, b - B, lab, fs=6.5 if b - a > 100 or col == BLUE else 5.8, color=col, side=-1)
        hdim(ax, -OV, 0, H + 55, str(OV), fs=6.5, color=RED); hdim(ax, -OV, D, H + 135, str(TD), fs=9.5)
    for i, yt in enumerate(FLOORS): rect(ax, SP, yt - FT, FD, FT, PLY, lw=0.5); rect(ax, SP, yt, 520, 10, KINDS[i], ec="none")
    rect(ax, SP, YAMP - FT, FD, FT, PLY, lw=0.5); rect(ax, SP, YBOX - FT, FD, FT, PLY, lw=0.5)
    for k in range(3): rect(ax, SP + 2 + k * 170, YBOX, 165, 102, "#ecebe6", ec=MUTE, lw=0.4, hatch="-----")
    ax.plot([D, D], [0, UNDER], color=MUTE, lw=0.6, ls=":")
    hdim(ax, 0, D, H + 55, str(D), fs=8.5 if OV else 9.5); hdim(ax, 0, SP, -70 - B, "18", fs=6, dy=-58); hdim(ax, SP, D, -70 - B, "527", dy=-62)
    ax.text(D / 2, -150 - B, t["inner"] + "  /  " + t["board"], ha="center", va="top", fontsize=6.8, color=MUTE)
    vdim(ax, D + 70, 0, SHOE, str(SHOE), color=RED); vdim(ax, D + 70, SHOE, YBOX, "12", fs=6); vdim(ax, D + 70, YBOX, LOW, str(BOX_H), color=BLUE); vdim(ax, D + 70, LOW, YAMP, str(SHEETS_H), color=BLUE); vdim(ax, D + 70, YAMP, UNDER, str(AMP), color=RED); vdim(ax, D + 70, UNDER, H, "30", fs=6.5)
    vdim(ax, D + 230, -B, H, str(H + B), fs=9)
    ax.text(SP + 262, FLOORS[4] + 30, t["sheet"], ha="center", va="center", fontsize=6.5, bbox=dict(fc="white", ec="none", pad=0.8, alpha=0.9))
    ax.text(D / 2, SHOE / 2, t["empty"], ha="center", va="center", fontsize=6.5, color=RED); ax.text(D / 2, YAMP + AMP / 2, t["box"], ha="center", va="center", fontsize=6.5, color=RED)
    ax.text(-42, 490 - B, t["front"], ha="right", va="center", fontsize=6.5, rotation=90, color=MUTE)
    ax.text(-OV, H + 215, "◀ " + t["cust"], ha="left", fontsize=8); ax.text(D, H + 215, t["staff"] + " ▶", ha="right", fontsize=8)
    setup(ax, (-310, D + 330), (-190 - B, H + 275))


def plan(ax, t):
    """평면: 왼쪽 = 북, 오른쪽 = 남(벽 W11), 위 = 손님 쪽, 아래 = 직원 쪽."""
    rect(ax, 0, 0, W, TD, "#f1e6d3", lw=1.0)                                             # 상판(손님 쪽으로 34 내밈)
    rect(ax, 0, D - SP, W, SP, BODY, lw=0.5)
    for x in (0, SP + LN, W - SP): rect(ax, x, 0, SP, D - SP, BODY, lw=0.5)
    rect(ax, -LEAF, 0, LEAF, TD, "none", ec=MUTE, lw=0.7, ls="--"); ax.text(-LEAF / 2 - 40, D * 0.22, t["leaf"], ha="center", va="center", fontsize=6.5, color=MUTE)
    xs0 = SP + LN + SP
    rect(ax, xs0 + (RW - 750) / 2, D - SP - 520, 750, 520, "#fbf8f0", ec=BLUE, lw=0.7, ls="--"); ax.text(xs0 + RW / 2, (D - SP) / 2, t["sheet"], ha="center", va="center", fontsize=8, color=BLUE)
    ax.text(SP + LN / 2, (D - SP) / 2, t["sec_n"], ha="center", va="center", fontsize=7.5, color=MUTE)
    off = 34 - OV                                                                        # 예전 모습: 벽 판넬 면이 레지 앞면보다 34 안쪽(캡 바깥 선 = 레지 앞면)
    ax.plot([W + 4, W + 4], [-330, D - 28 - off], color=INK, lw=2.2); ax.text(W + 50, D / 2 - 60, t["wall"], rotation=90, va="center", fontsize=7.5)
    # 통로 벽(남쪽으로 이어짐): 벽 몸통 · 허리 판넬(면 = 앞판 면) · 캡 바깥 선(= 상판 앞선)
    rect(ax, W + 4, D - 128 - off, 330, 100, "#dcdcdc", lw=0.6, hatch="////"); rect(ax, W + 4, D - 28 - off, 330, 28, WS, lw=0.6); rect(ax, W + 4, D - off, 330, 34, "#f3d9b8", lw=0.5, ls="--")
    ax.text(W + 22, D - 145 - off, t["corr"], ha="left", va="top", fontsize=6.3, color=MUTE)
    if OV: ax.plot([0, W + 334], [D, D], color=BLUE, lw=0.7, ls=":"); ax.text(SP + LN / 2, D - SP - 14, t["face"], ha="center", va="top", fontsize=6.5, color=BLUE)
    ax.plot([-LEAF - 100, W + 334], [TD, TD], color=RED, lw=0.6, ls="-."); ax.text(W / 2, TD + 40, t["custline"], ha="center", va="bottom", fontsize=7.5, color=RED)
    hdim(ax, 0, W, -90, str(W), fs=9.5, dy=-70); hdim(ax, -LEAF, 0, -90, str(LEAF), color=MUTE, dy=-70)
    hdim(ax, SP, SP + LN, -200, str(LN), dy=-62); hdim(ax, xs0, xs0 + RW, -200, str(RW), dy=-62)
    vdim(ax, -LEAF - 70, 0, TD, str(TD), fs=9.5, side=-1)
    if OV: vdim(ax, -60, 0, D, str(D), fs=8, side=-1); vdim(ax, -60, D, TD, str(OV), fs=6.5, color=RED, side=-1)
    ax.text(W / 2, -290, t["staffline"], ha="center", va="top", fontsize=7.5, color=MUTE)
    ax.text(-LEAF - 100, TD + 150, "▲ " + t["cust"], fontsize=8); ax.text(-LEAF - 100, -330, "▼ " + t["staff"], fontsize=8)
    setup(ax, (-720, W + 400), (-380, TD + 250))


def texts(lang, var):
    """안(A/B)에 맞는 문구를 고르고 받침대 치수(PL, BT)를 넣는다."""
    global PL, BT
    PL, BT = VARS[var]
    base = TXT[lang]; v = base["var"][var]; t = {**base, **{k: x for k, x in v.items() if k in base}, "pl": v.get("pl", ""), "bt": v.get("bt", "")}
    t["title"] = f"{base['title']}  {v['tag']}"; t["sub"] = f"{base['sub']}   {v['sub2']}"; t["out"] = base["out"] + v["out"]
    t["notes"] = [(RED if x[:1] == "!" else BLUE if x[:1] == "~" else INK, x.lstrip("!~")) for x in (v.get(f"n{i}", line) for i, line in enumerate(base["notes"]))]   # 줄 머리 ! = 빨강 · ~ = 파랑
    plt.rcParams["font.family"] = t["font"]
    return t


def build_a4(lang):
    """A4 가로로 뽑아 보여 줄 용도: 안마다 2쪽(정면 / 단면 + 평면 + 메모) = 4쪽을 한 파일로. 그림 크기는 A3 판과 거의 같다."""
    from matplotlib.backends.backend_pdf import PdfPages
    out = ROOT.parent / "도면" / (TXT[lang]["out"] + "_A4.pdf"); n = 2 * len(VARS)
    with PdfPages(out) as pdf:
        for k, var in enumerate(VARS):
            t = texts(lang, var)
            for half in (0, 1):
                fig = plt.figure(figsize=(11.69, 8.27))
                fig.text(0.03, 0.945, t["title"], fontsize=15, weight="bold"); fig.text(0.03, 0.915, t["sub"], fontsize=8.5, color=MUTE)
                fig.text(0.97, 0.945, f"{2 * k + half + 1} / {n}", fontsize=9, color=MUTE, ha="right")
                if half == 0:
                    fig.text(0.03, 0.875, t["v1"], fontsize=10.5, weight="bold"); elevation(fig.add_axes([0.02, 0.02, 0.96, 0.85]), t)
                else:
                    fig.text(0.03, 0.875, t["v2"], fontsize=10.5, weight="bold"); section(fig.add_axes([0.01, 0.03, 0.38, 0.83]), t)
                    fig.text(0.41, 0.875, t["v3"], fontsize=10.5, weight="bold"); plan(fig.add_axes([0.40, 0.47, 0.585, 0.39]), t)
                    for i, (col, line) in enumerate(t["notes"]): fig.text(0.41, 0.425 - i * 0.027, line, fontsize=8.2, color=col)
                pdf.savefig(fig); plt.close(fig)
    print("saved", out)


def build(lang, var):
    t = texts(lang, var)
    fig = plt.figure(figsize=(16.54, 11.69)); s = 16.0 / (2640 + 780)                      # in / mm
    fig.text(0.03, 0.958, t["title"], fontsize=18, weight="bold"); fig.text(0.03, 0.932, t["sub"], fontsize=9, color=MUTE)
    w1, w2, h1, h2 = 2640 * s / 16.54, 780 * s / 16.54, 1450 * s / 11.69, 640 * s / 11.69
    top = 0.905
    a1 = fig.add_axes([0.02, top - h1, w1, h1]); elevation(a1, t); fig.text(0.03, top - 0.002, t["v1"], fontsize=11, weight="bold")
    a2 = fig.add_axes([0.02 + w1, top - h1, w2, h1]); section(a2, t); fig.text(0.02 + w1 + 0.01, top - 0.002, t["v2"], fontsize=11, weight="bold")
    y3 = top - h1 - 0.045
    a3 = fig.add_axes([0.02, y3 - h2, w1 * 0.62, h2]); plan(a3, t); fig.text(0.03, y3 - 0.002, t["v3"], fontsize=11, weight="bold")
    for i, (col, line) in enumerate(t["notes"]): fig.text(0.02 + w1 * 0.62 + 0.012, y3 + 0.02 - i * 0.0195, line, fontsize=8.0, color=col)
    out = ROOT.parent / "도면" / t["out"]
    fig.savefig(out.with_suffix(".png"), dpi=170); fig.savefig(out.with_suffix(".pdf")); plt.close(fig)
    print("saved", out.with_suffix(".png"), out.with_suffix(".pdf"))


if __name__ == "__main__":
    for lang in ("ko", "ja"):
        for var in VARS: build(lang, var)
        from pypdf import PdfWriter                                                        # A3 두 안을 한 파일로(업자에게 보내는 원본)
        w = PdfWriter(); d = ROOT.parent / "도면"
        for var in VARS: w.append(str(d / (TXT[lang]["out"] + TXT[lang]["var"][var]["out"] + ".pdf")))
        w.write(str(d / (TXT[lang]["out"] + "_A3.pdf"))); print("saved", d / (TXT[lang]["out"] + "_A3.pdf"))
        build_a4(lang)
