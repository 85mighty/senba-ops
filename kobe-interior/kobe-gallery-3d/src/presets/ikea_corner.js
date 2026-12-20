// D안 '이케아 코너' — 주방 입구를 막고(벽 18) 벽 15와 이어지는 약 2 m 짙은 초록 벽 앞에
// 사이드보드(유리문·라탄 바구니, 위 서랍: 소데커버·베레모) + 검은 틀 가로 거울 + 상판 위 흉상·조명·꽃병.
// 바탕 디자인(보통 C안)을 복사해 이 코너만 바꾼다. 좌표는 geometry_metadata.json(closures·벽 15 앞면 z=1.761) 기준.
const GREEN = '#3f5a52';
const WALL_FACE_Z = 1.761, CX = -0.745;   // 벽 15(-1.75…-0.86) + 막은 입구(-0.86…0.26) 가운데
const ZONE = { x: [-1.9, 0.4], z: [0.9, 1.76] };   // 이 안에 있던 소품은 치운다

export function applyIkeaCorner(base) {
  const d = JSON.parse(JSON.stringify(base || {}));
  d.surfaces = d.surfaces || {}; d.props = (d.props || []).filter((p) => !(p.x > ZONE.x[0] && p.x < ZONE.x[1] && p.z > ZONE.z[0] && p.z < ZONE.z[1]));
  d.closures = { ...(d.closures || {}), kitchen: true };
  // 두 벽을 한 면처럼: 초록 칠, 띠도 같은 초록(보이지 않게), 걸레받이만 짙게, 몰딩·액자 없음
  const trim = { rail: { color: GREEN, style: 'flat' }, base: { color: '#2a2a2a', style: 'flat' }, moldingColor: GREEN, lower: { paint: GREEN, style: 'flat' } };
  for (const id of ['wall_z_14', 'wall_kitchen_close']) {
    const prev = d.surfaces[id] || {}; d.surfaces[id] = { ...prev, paint: GREEN, zone: 'all', texture: false, molding: false, art: false, artCount: null, frame: prev.frame || 'gold', splits: 1, trim };
  }
  const z = WALL_FACE_Z, rot = Math.PI;   // 소품 정면(+Z)이 큰방 쪽(−Z)을 보게
  d.props.push(
    { id: 'ik_sideboard', type: 'sideboard', x: CX, z: +(z - 0.235).toFixed(3), rot, scale: 1, color: null },
    { id: 'ik_mirror', type: 'wall_mirror', x: CX, z: +(z - 0.005).toFixed(3), rot, scale: 1, color: null },
    { id: 'ik_sculpture', type: 'sculpture', x: +(CX - 0.42).toFixed(3), y: 0.86, z: +(z - 0.24).toFixed(3), rot, scale: 1.25, color: null },
    { id: 'ik_deco', type: 'deco_set', x: +(CX + 0.45).toFixed(3), y: 0.86, z: +(z - 0.22).toFixed(3), rot, scale: 1, color: null },
  );
  d.editedAt = Date.now();
  return d;
}

// 기둥 거울(10/28 요청): 큰방 기둥 3개(4·11·18)에 띠(몰드) 위부터 천장까지 사방 꽉 차게
export const UPPER_MIRROR_COLUMNS = ['thin_column_4', 'wide_column_11', 'thin_column_18'];
export function applyUpperMirrors(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.columns = d.columns || {};
  for (const id of UPPER_MIRROR_COLUMNS) d.columns[id] = { w: null, d: null, dx: 0, dz: 0, ...(d.columns[id] || {}), mirror: true, mirrorFit: 'upper', mirrorFaces: ['xn', 'xp', 'zn', 'zp'] };
  d.editedAt = Date.now(); return d;
}

// 창 커튼(10/28 요청): 큰 미닫이창 두 세트에 각각 통로 커튼과 같은 짙은 회색 암막 — 양쪽으로 걷힌 상태로 시작
export const CURTAIN_GRAY = '#5c5955';
export function applyWindowCurtains(base, store) {
  const d = JSON.parse(JSON.stringify(base || {})); if (!d.windows && store) d.windows = store.defaultWindows();
  for (const list of Object.values(d.windows || {})) for (const w of list) if (w.style === 'jp_sliding') w.curtain = { ...(w.curtain || {}), on: true, color: CURTAIN_GRAY, style: 'open' };   // 사진의 큰 미닫이창(북쪽 2세트)만
  d.windowsEdited = true; d.editedAt = Date.now(); return d;   // 창 버전은 건드리지 않음 — 실측으로 창이 바뀌면 refreshWindowsVersion 이 커튼을 이어받아 새 창으로 바꾼다
}

// 바닥(10/28 요청): 실제 바닥 사진으로 만든 원목 마루 텍스처 — 칸별 칠은 지우고 전체에
export function applyRealFloor(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {};
  for (const k of Object.keys(d.surfaces)) if (k.startsWith('floor_t')) d.surfaces[k].paint = null;
  d.surfaces.floor = { ...(d.surfaces.floor || {}), paint: 'tex:wood_real', texture: true }; d.editedAt = Date.now(); return d;
}

// 벽 초록 → STYLE ダルグリーン(11/06 요청). 색값은 판매 페이지 색 견본 사진에서 뽑은 근사값 — 실물 견본을 칠해 보고 맞출 것
export const DULL_GREEN = '#39433a';
const OLD_GREENS = /#(2f4a3f|3f5a52)/gi;   // 포레스트 그린 · 딥 그린
export function applyDullGreen(base) {
  const d = JSON.parse(JSON.stringify(base || {}).replace(OLD_GREENS, DULL_GREEN)); d.editedAt = Date.now(); return d;
}

// 아래 벽 방법 ③(11/06): エアサーモパネルlite(월넛 계열)를 바닥~검은 띠 위끝까지, 위끝은 전용 見切り材. 액자 몰딩 없음
export const AIR_PANEL_COLOR = '#8b5e3c';
export function applyAirPanel(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.global = { ...(d.global || {}), lower: { paint: AIR_PANEL_COLOR, style: 'air_panel' } };
  d.editedAt = Date.now(); return d;
}

// 1인용 레지 배치안(11/07 제안) — 소품 'register' 한 개를 놓는다(이미 있던 레지는 치움). 정면(+Z)이 손님 쪽
export const REGISTER_PLANS = {
  r1: { name: '레지 ① 입구 왼쪽 구석 (추천)', x: -3.1, z: 1.25, rot: Math.PI / 2, why: '통로를 나오자마자 왼쪽, 정면이 통로 출구를 봄 — 인사·접수·결제, 동선 밖, 직원(벽 2 등짐)이 입구·홀 전체를 봄' },
  r2: { name: '레지 ② 왼쪽(벽 2 쪽) 세로 — 11/11 실측 위치', x: -3.132, z: 1.45, rot: Math.PI / 2, why: '벽 2 와 평행하게 세로로(1.10 × 0.455). 손님 쪽(동쪽) 면이 벽 2 에서 1.05, 벽 2 와의 사이 0.6 m 가 직원 자리. 남쪽 끝을 남쪽 벽에 붙이고 뒤 벽과의 사이 0.88 m 로 직원이 드나듦' },
  r3: { name: '레지 ③ 사이드보드 옆 · 직원 통로 앞', x: 0.62, z: 1.38, rot: Math.PI, why: '뒤 커튼 통로로 주방 재고·세면대 바로 — 직원이 편함. 입구에서 약 3 m, 포토 스폿과 붙어 줄이 사진에 걸릴 수 있음' },
};
export function applyRegister(base, key) {
  const r = REGISTER_PLANS[key]; const d = JSON.parse(JSON.stringify(base || {}));
  d.props = (d.props || []).filter((p) => p.type !== 'register'); d.props.push({ id: 'reg_' + key, type: 'register', x: r.x, z: r.z, rot: r.rot, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 포토 스폿 → 동쪽 벽(벽 1) 남쪽 절반(11/07 제안). 사이드보드·거울·흉상·장식을 벽 1 앞으로 옮김(정면 = 서쪽, 홀 쪽).
// 벽 1 앞면 x≈2.354 + 판·見切り材 여유 3 cm. 앞 3 m 가 비어 있고 입구에서 대각선으로 바로 보임
const EAST_FACE = 2.354 - 0.03, PZ = -0.15, WEST = -Math.PI / 2;   // 화장실 문이 사진에 안 들어오게 북쪽으로
export function applyPhotoEast(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = d.props || [];
  const put = (type, x, z, y) => { let p = d.props.find((q) => q.type === type && String(q.id).startsWith('ik_')) || d.props.find((q) => q.type === type);
    if (!p) { p = { id: 'ik_' + type, type, scale: type === 'sculpture' ? 1.25 : 1, color: null }; d.props.push(p); } Object.assign(p, { x: +x.toFixed(3), z: +z.toFixed(3), rot: WEST }); if (y != null) p.y = y; };
  put('sideboard', EAST_FACE - 0.235, PZ); put('wall_mirror', EAST_FACE - 0.005, PZ);
  put('sculpture', EAST_FACE - 0.24, PZ - 0.42, 0.86); put('deco_set', EAST_FACE - 0.22, PZ + 0.45, 0.86);
  d.editedAt = Date.now(); return d;
}

// E안 '리셉션 알코브'(11/08): 레지 ② + 뒤·오른쪽 ㄱ자 벽(안쪽 크림슨, 홀 쪽은 홀과 같은 ダルグリーン·판) + 자동문 안쪽부터 레지까지 레드 카펫
// + 뒤 벽에 船場美術館 세로 금박 글씨와 금테 원형 거울. 경성미술관(서울) 레드 월 분위기
export const CRIMSON = '#8a1f2b';
export function applyReception(base) {
  let d = applyRegister(base, 'r2'); d.surfaces = d.surfaces || {}; d.closures = { ...(d.closures || {}), reception: true };
  const red = { paint: CRIMSON, zone: 'all', texture: false, molding: false, art: false, artCount: null, frame: 'gold', splits: 1,
    trim: { rail: { color: CRIMSON, style: 'none' }, base: { color: CRIMSON, style: 'none' }, moldingColor: CRIMSON, lower: { paint: null, style: 'flat' } } };
  d.surfaces.wall_rec_back_in = { ...(d.surfaces.wall_rec_back_in || {}), ...JSON.parse(JSON.stringify(red)) };   // 뒤 벽만 크림슨
  const hallGreen = d.surfaces.wall_x_1?.paint || d.surfaces.wall_z_14?.paint || DULL_GREEN;   // 홀 쪽 면은 홀 벽과 같은 색(띠·판은 전체 설정 따름)
  for (const id of ['wall_rec_back_out', 'wall_rec_east_out', 'wall_rec_east_in']) { const { trim, ...rest } = d.surfaces[id] || {}; d.surfaces[id] = { ...rest, paint: hallGreen, zone: 'all', texture: false, molding: false, art: id === 'wall_rec_east_out' ? null : false, splits: 1 }; }   // 오른쪽 벽 양면·뒤 벽 홀 쪽 = 홀과 같은 초록(띠·판은 전체 설정)
  d.props = d.props.filter((p) => !['brand_sign', 'round_mirror'].includes(p.type));
  d.props.push({ id: 'rec_sign', type: 'brand_sign', x: -2.3, y: 1.12, z: -0.234, rot: 0, scale: 1, color: null },     // 입구 통로 정중앙(영상 구도) — 벽 안쪽 면 z −0.24
               { id: 'rec_mirror', type: 'round_mirror', x: -3.55, y: 1.42, z: -0.234, rot: 0, scale: 1, color: null }); // 레지 위
  d.editedAt = Date.now(); return d;
}

// 2인 세트(보드 2·의자 2·카트, 공간 2.657 × 1.935 m) 최대 배치(11/08): 창 벽에 2팀 + 동쪽 벽(벽 1)에 1팀 = 3팀 6명.
// 기준: 세트 뒤는 벽에서 3 cm, 기둥은 사람 뒤 통로 쪽에만 걸림, 가운데 2.4 × 2 m 와 화장실 길(벽 1 남쪽) 비움
export const COUPLE_LAYOUT_3 = [
  { id: 'cs_n1', x: -2.60, z: -4.72, rot: 0, note: '창 벽 서쪽' },
  { id: 'cs_n2', x: 0.087, z: -4.72, rot: 0, note: '창 벽 동쪽' },
  { id: 'cs_e1', x: 2.237, z: -1.50, rot: -Math.PI / 2, note: '동쪽 벽(벽 1) — 보드가 벽, 사람은 서쪽을 등짐' },
];
// 11/11: 체험 스폿 번호 ①~④ — 서쪽 열(x < −1.3) 북→남, 동쪽 열 북→남. 4번째 세트(②)는 벽 2 쪽 가운데(보드가 벽 2)
export const COUPLE_SET_W2 = { id: 'cs_w2', x: -2.95, z: -1.62, rot: Math.PI / 2, note: '벽 2 쪽 가운데 — 보드가 벽 2, 리셉션 뒤 벽 북쪽' };
export function assignSpots(props) {
  const sets = (props || []).filter((p) => p.type === 'couple_set'); const west = sets.filter((p) => p.x < -1.3).sort((a, b) => a.z - b.z), east = sets.filter((p) => p.x >= -1.3).sort((a, b) => a.z - b.z);
  [...west, ...east].forEach((p, i) => { p.spot = i + 1; }); return props;
}
export function applySpots(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = d.props || [];
  if (d.props.filter((p) => p.type === 'couple_set').length < 4) d.props.push({ id: COUPLE_SET_W2.id, type: 'couple_set', x: COUPLE_SET_W2.x, z: COUPLE_SET_W2.z, rot: COUPLE_SET_W2.rot, scale: 1, color: null });
  assignSpots(d.props); d.editedAt = Date.now(); return d;
}
export function applyCoupleLayout(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => p.type !== 'couple_set');
  for (const c of COUPLE_LAYOUT_3) d.props.push({ id: c.id, type: 'couple_set', x: c.x, z: c.z, rot: c.rot, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/08: 레지 ②와 뒤 벽 사이 직원 공간 0.55 m (레지 뒷면 z 0.05, 벽 면 z −0.5)
export function applyRegisterGap(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.id === 'reg_r2');
  if (r) { r.z = REGISTER_PLANS.r2.z; r.x = REGISTER_PLANS.r2.x; } d.editedAt = Date.now(); return d;
}

// 11/08: 레지를 왼쪽 벽(벽 2)에 붙이고 오른쪽 벽은 초록, 글씨는 통로 정중앙·거울은 레지 위 — 이미 있는 E안에 적용
export function applyRegisterLeft(base) { return applyReception(base); }

// 포토 스폿 2(11/08): 알코브 뒤 벽의 홀 쪽 면(벽 2 ~ 기둥 1 사이 1.5 m) — 큰 금테 액자 + 좌대 위 흉상. 앞 2.4 × 2 m 가운데 공간에서 찍는다
export function applyPhotoSpot2(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !['ph2_frame', 'ph2_pedestal', 'ph2_bust'].includes(p.id));
  d.props.push({ id: 'ph2_frame', type: 'big_frame', x: -3.1, y: 1.05, z: -0.346, rot: Math.PI, scale: 1, color: null },   // 벽 홀 쪽 면 z −0.34
               { id: 'ph2_pedestal', type: 'pedestal', x: -3.72, z: -0.64, rot: 0, scale: 1, color: null },
               { id: 'ph2_bust', type: 'sculpture', x: -3.72, y: 1.02, z: -0.64, rot: Math.PI, scale: 1.1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/09: 뒤 벽을 입구 쪽으로 0.26 m 당김(홀 쪽 통로 0.6 m) + 오른쪽 벽 삭제 — 벽에 붙은 것들(레지·글씨·거울·액자·좌대)도 같이 이동
export function applyWallPull(base) {
  const d = JSON.parse(JSON.stringify(base || {}));
  const Z = { reg_r2: 0.535, rec_sign: -0.234, rec_mirror: -0.234, ph2_frame: -0.346, ph2_pedestal: -0.64, ph2_bust: -0.64 };   // 절대값으로(새 기기에서 두 번 밀리지 않게)
  for (const p of d.props || []) if (p.id in Z) p.z = Z[p.id];
  for (const id of ['wall_rec_east_in', 'wall_rec_east_out']) delete (d.surfaces || {})[id];
  d.editedAt = Date.now(); return d;
}

// 11/09: 사진 코너(사이드보드) 앞에 엘레강트 의자 2개 — 홀 쪽을 보고 살짝 마주 보게. 서랍은 그대로 열 수 있는 거리(0.35 m)
export function applyElegantChairs(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !['ik_chair_l', 'ik_chair_r'].includes(p.id));
  d.props.push({ id: 'ik_chair_l', type: 'elegant_chair', x: -1.33, z: 0.95, rot: Math.PI - 0.35, scale: 1, color: null },
               { id: 'ik_chair_r', type: 'elegant_chair', x: -0.15, z: 0.95, rot: Math.PI + 0.35, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/10: 가운데 빈 공간은 비워 두고, 조명 + 러그로 채운다 — 사진 코너(사이드보드) 위 스포트 2 + 포토 스폿 2(액자) 위 스포트 1, 의자 아래 작은 러그
export function applyLightsRug(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !String(p.id).startsWith('lr_'));
  d.props.push(
    { id: 'lr_spot_a', type: 'spot_light', x: -1.2, z: 0.2, rot: 0, aim: 1.5, scale: 1, color: null },          // 사이드보드 왼쪽(흉상) 쪽
    { id: 'lr_spot_b', type: 'spot_light', x: -0.3, z: 0.2, rot: 0, aim: 1.5, scale: 1, color: null },          // 사이드보드 오른쪽(거울·장식) 쪽
    { id: 'lr_spot_c', type: 'spot_light', x: -3.1, z: -1.7, rot: Math.PI, aim: 1.3, scale: 1, color: null },   // 포토 스폿 2 액자 (−Z 방향으로 비춤)
    { id: 'lr_rug', type: 'rug_small', x: -0.745, z: 0.95, rot: 0, scale: 1, color: null },                      // 의자 2개 아래
  );
  d.editedAt = Date.now(); return d;
}

// 11/11: 실측(11/10 캡처) 반영 — 뒤 벽 N2 를 창 벽에서 4.72 m(홀 면 z −0.08)로, 레지는 1.10 × 0.455 세로(동쪽 면 x −2.90, 남쪽 벽에 붙임), 뒤 벽에 붙은 것들 같이 이동, 끌어서 옮긴 벽 위치는 실측 기본값으로
export function applyMeasured1110(base) {
  let d = applyRegister(base, 'r2');
  const Z = { rec_sign: 0.026, rec_mirror: 0.026, ph2_frame: -0.086, ph2_pedestal: -0.38, ph2_bust: -0.38 };
  for (const p of d.props || []) if (p.id in Z) p.z = Z[p.id];
  d.closureXform = {}; d.closureShift = {};
  d.editedAt = Date.now(); return d;
}

// 11/17: 홀 입구 아치 0.86 — 뒤 벽이 북쪽으로 0.11 가면서 벽에 붙은 글씨·거울·액자·좌대도 같이
export function applyArchWiden(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const Z = { rec_sign: -0.084, rec_mirror: -0.084, ph2_frame: -0.196, ph2_pedestal: -0.49, ph2_bust: -0.49 };
  for (const p of d.props || []) if (p.id in Z) p.z = Z[p.id];
  d.closureXform = {}; d.closureShift = {}; d.editedAt = Date.now(); return d;
}

// 11/26: 사진 코너 거울 양옆에 벽 조명(황동 스콘스) 2개 — 거울 중심에서 좌 0.775 / 우 0.82 (날개벽과 거울 사이 한가운데), 높이 1.5 m, 거울과 같은 벽·방향
export function applySconces(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !String(p.id).startsWith('sc_'));
  const m = d.props.find((p) => p.type === 'wall_mirror' && p.id === 'ik_mirror') || { x: CX, z: WALL_FACE_Z - 0.005, rot: Math.PI };
  d.props.push({ id: 'sc_l', type: 'wall_sconce', x: +(m.x - 0.775).toFixed(3), y: 1.5, z: m.z, rot: m.rot ?? Math.PI, scale: 1, color: null }, { id: 'sc_r', type: 'wall_sconce', x: +(m.x + 0.82).toFixed(3), y: 1.5, z: m.z, rot: m.rot ?? Math.PI, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/26: 벽 조명 확장(F안 시안) + 전선관 — 사진처럼 벽 색 전선관이 천장까지 올라가는 스콘스. 창 벽 기둥(창 사이 벽, x −0.82) 1개 + 서쪽 벽(W2)·동쪽 벽(W1) 홀 면에 3개씩, 갓 중심 H 1.70.
//  서·동쪽 벽은 코너·N2·N5 에서 0.6 띄운 구간을 3등분해 가운데에. 거울 옆 2개(sc_l·sc_r)에도 전선관을 단다.
export function wallColorOf(d) { const c = d?.surfaces?.wall_x_1?.paint || d?.surfaces?.wall_z_14?.paint; return typeof c === 'string' && c.startsWith('#') ? c : DULL_GREEN; }
export function applySconceCable(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const col = wallColorOf(d);
  for (const p of d.props || []) if (p.type === 'wall_sconce') p.cable = col;
  d.editedAt = Date.now(); return d;
}
export function applySconceClean(base) {   // 11/26: 벽 조명 전선을 벽 속에 매입 — 노출 전선관 제거
  const d = JSON.parse(JSON.stringify(base || {}));
  for (const p of d.props || []) if (p.type === 'wall_sconce') delete p.cable;
  d.editedAt = Date.now(); return d;
}
export function applySconcesMore(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !String(p.id).startsWith('sx_'));
  const halves = (a, b) => [0, 1].map((i) => +(a + ((b - a) * (i + 0.5)) / 2).toFixed(2));
  const list = [{ id: 'sx_win', x: -0.82, z: -4.804 + 0.004, rot: 0 }];
  halves(-4.804 + 0.6, -0.19 - 0.6).forEach((z, i) => list.push({ id: 'sx_w2_' + (i + 1), x: -3.954 + 0.004, z, rot: Math.PI / 2 }));    // 서쪽 벽 W2(홀 면) — 창 벽 코너와 N2 북면 사이
  halves(-4.804 + 0.6, 1.463 - 0.6).forEach((z, i) => list.push({ id: 'sx_e_' + (i + 1), x: 2.3536 - 0.004, z, rot: -Math.PI / 2 }));      // 동쪽 벽 W1(홀 면) — 창 벽 코너와 N5 북면 사이
  for (const s of list) d.props.push({ id: s.id, type: 'wall_sconce', x: s.x, y: 1.7, z: s.z, rot: s.rot, scale: 1, color: null });
  for (const p of d.props) if (p.type === 'wall_sconce') delete p.cable;   // 11/26: 내장형 — 전선은 벽 속으로(노출 전선관 없음)
  d.editedAt = Date.now(); return d;
}

// 11/26: 스피커 4대 — 홀 네 구석 천장 쪽(스피커 중심 H 2.12, 구석에서 0.17 안쪽)에 코너 벽걸이로. SP1 서북(W2 벽, 구석 스캔 물체를 피해 창 벽에서 0.5 옆) · SP2 동북(W1·창 벽) · SP3 동남(W1·N5 가림벽 북면) · SP4 서남(W2·N2 뒤 벽 북면). 정면은 구석에서 방 안쪽 대각선
export const SPEAKER_SPOTS = [
  { id: 'sp_1', x: -3.954 + 0.12, z: -4.804 + 0.50, rot: 1.35, note: 'SP1 서북 — 구석 천장에 스캔 물체(덕트/배관 박스 추정, 아래 0.37 돌출)가 있어 W2 벽면에서 창 벽 쪽 0.50 옆으로 비켜 달고 방 안쪽(동)을 향함' },
  { id: 'sp_2', x: 2.354 - 0.17, z: -4.804 + 0.17, rot: -Math.PI / 4, note: 'SP2 동북 — 창 벽(W9) × W1' },
  { id: 'sp_3', x: 2.354 - 0.17, z: 1.463 - 0.17, rot: -Math.PI * 3 / 4, note: 'SP3 동남 — W1 × 화장실 가림벽 N5 북면' },
  { id: 'sp_4', x: -2.86 - 0.19, z: 2.006 - 0.17, rot: Math.PI, note: 'SP4 레지 구석 — 레지 뒤 벽 W11 북면, 동쪽 끝(화장실 벽 x -2.86)에서 0.19 안쪽, 천장 쪽 (11/26 위치 변경: 전엔 W2 × N2 북면)' },
];
export function applySpeakers(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !String(p.id).startsWith('sp_'));
  for (const s of SPEAKER_SPOTS) d.props.push({ id: s.id, type: 'wall_speaker', x: +s.x.toFixed(3), y: 2.12, z: +s.z.toFixed(3), rot: s.rot, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/26: F안 — E안을 바탕으로 경성미술관 사진처럼: 쑥빛 회녹색 윗벽 + 꿀색 원목 허리 판넬(검은 띠·걸레받이를 업체가 덮어 마감). 레지 뒤 다마스크 벽·아치·바닥 등 나머지는 E안 그대로
export const SAGE = '#6b8272', HONEY = '#a8672f';   // HONEY: 허리 판넬 단색 도장(11/26 — 나무 결 없이, 이전 꿀색 톤 그대로)
export function applyFPlan(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {}; d.columns = d.columns || {};
  const green = new Set([DULL_GREEN, '#2c3529', '#3f5a52', '#2f4a3f']);
  for (const k of Object.keys(d.surfaces)) { const s = d.surfaces[k]; if (s && green.has(s.paint)) s.paint = SAGE; }
  for (const k of Object.keys(d.columns)) { const s = d.columns[k]; if (s && green.has(s.paint)) s.paint = SAGE; }
  const sageAll = ['wall_x_1', 'wall_x_0', 'wall_z_8', 'wall_z_9', 'wall_z_14', 'wall_x_4', 'wall_x_3', 'wall_kitchen_close', 'wall_wing_w_in', 'wall_wing_w_out', 'wall_wing_e_in', 'wall_wing_e_out', 'wall_tscreen_s', 'wall_tscreen_n', 'wall_rec_back_out', 'wall_tarch_s', 'wall_tarch_n', 'wall_harch_w', 'wall_harch_e'];
  for (const id of sageAll) { const s = d.surfaces[id]; if (s && s.paint !== 'tex:wall_damask_red' && s.paint !== SAGE && s.paint) s.paint = SAGE; }
  d.global = { ...(d.global || {}), lower: { paint: HONEY, style: 'wainscot', noFrame: ['wall_z_8'] } };   // 창 벽은 액자 프레임 없이 판넬만(11/26)
  // 화장실 앞 포토 스폿의 문 쪽 벽(W10)은 무지 크림(+ 자체 체어레일) 그대로 — 허리 판넬을 얹지 않는다
  { const s = d.surfaces.wall_z_9 || (d.surfaces.wall_z_9 = {}); s.trim = { rail: { color: '#ece2d0', style: 'none' }, base: { color: '#ece2d0', style: 'none' }, moldingColor: '#ece2d0', lower: { paint: null, style: 'flat' } }; }
  d.editedAt = Date.now(); return d;
}

// 11/26: F안 허리 판넬을 나무 결 없는 단색 + 액자형 몰딩으로(이미 만든 F안의 색 값 갱신)
// 12/19: 실제 자재 품번의 색·무늬 — 초록 벽지 Sangetsu FE78306, 간판 벽 FE78746, 화장실 앞 거울 벽 FE78759, 허리 판넬 도장 日塗工 19-70L,
// 화장실 앞 나머지 벽: 위 Lilycolor LV-2153 · 아래(체어레일·걸레받이 포함) 22-50D. 색 값은 design.js REAL_COLORS / editor.js WALLPAPER
export const REAL = { green: '#939f8d', green2: '#64715c' /* FE78236 — 조금 더 진한 초록(선택지) */, sign: 'tex:wall_fe78746', sign2: 'tex:wall_fe78750' /* 간판 벽 선택지 — 와인색 다마스크 */, mirror: 'tex:wall_fe78759', mold: '#d1a768', wUpper: '#f7f6ef', wLower: '#857862' };
function setRealMaterials(d, on) {
  const from = on ? SAGE : REAL.green, to = on ? REAL.green : SAGE;
  for (const k of Object.keys(d.surfaces || {})) { const s = d.surfaces[k]; if (s && (s.paint === from || (!on && s.paint === REAL.green2))) s.paint = to; }
  const sg = d.surfaces?.wall_rec_back_in; if (sg && (sg.paint === (on ? 'tex:wall_damask_red' : REAL.sign) || (!on && sg.paint === REAL.sign2))) sg.paint = on ? REAL.sign : 'tex:wall_damask_red';
  const lo = d.global?.lower; if (lo && lo.style === 'wainscot' && lo.paint === (on ? HONEY : REAL.mold)) lo.paint = on ? REAL.mold : HONEY;
  const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2); if (r && r.frontColor === (on ? HONEY : REAL.mold)) r.frontColor = on ? REAL.mold : HONEY;
  if (on) d.washroom = { wall: REAL.mirror, upper: REAL.wUpper, lower: REAL.wLower, frames: true }; else delete d.washroom;   // frames(12/19): 화장실 앞 아래쪽도 홀처럼 액자 몰딩
}
// 12/19 사용자: 화장실 앞 아래쪽(22-50D)에도 홀처럼 액자 몰딩 — 실제 자재 마감이 켜져 있을 때만
export function applyWashroomFrames(base) { const d = JSON.parse(JSON.stringify(base || {})); if (d.washroom) d.washroom.frames = true; d.editedAt = Date.now(); return d; }
export function toggleWashroomFrames(base) { const d = JSON.parse(JSON.stringify(base || {})); if (d.washroom) { if (d.washroom.frames) delete d.washroom.frames; else d.washroom.frames = true; } d.editedAt = Date.now(); return d; }
// 12/19 사용자: 초록 벽지를 조금 더 진한 FE78236 으로 바꿔 보는 선택지 — 초록 벽지 면 전부(아치 위 벽은 wall_x_1 을 따른다)
export function toggleGreenWallpaper(base) { const d = JSON.parse(JSON.stringify(base || {})); const all = Object.values(d.surfaces || {}); const dark = all.some((s) => s?.paint === REAL.green2), from = dark ? REAL.green2 : REAL.green, to = dark ? REAL.green : REAL.green2;
  for (const s of all) if (s && s.paint === from) s.paint = to; d.editedAt = Date.now(); return d; }
// 12/20 사용자: 간판 뒤 벽지를 FE78750(와인색 다마스크)으로 바꿔 비교해 보는 선택지
export function toggleSignWallpaper(base) { const d = JSON.parse(JSON.stringify(base || {})); const sg = d.surfaces?.wall_rec_back_in; if (sg) { if (sg.paint === REAL.sign) sg.paint = REAL.sign2; else if (sg.paint === REAL.sign2) sg.paint = REAL.sign; } d.editedAt = Date.now(); return d; }
// 12/20 사용자: 이번에 고른 자재(벽지 · 몰드 색)만 모은 '자재 색' 탭 — 고르면 바로 3D 에 반영. 줄마다 선택지(v = 디자인에 들어가는 값)
export const MATERIAL_ROWS = [
  { id: 'green', label: '초록 벽지 (홀 전체 · 아치 위)', opts: [{ v: REAL.green2, name: 'FE78236 (확정)' }, { v: REAL.green, name: 'FE78306 (더 밝음)' }, { v: '#aec2b6', name: 'FE78302 (가장 밝음)' }, { v: SAGE, name: '예전 색' }] },
  { id: 'sign', label: '간판 뒤 벽지', opts: [{ v: REAL.sign, name: 'FE78746 (빨강 + 금)' }, { v: REAL.sign2, name: 'FE78750 (와인 다마스크)' }, { v: 'tex:wall_damask_red', name: '예전 다마스크' }] },
  { id: 'mold', label: '하단 몰드 (허리 판넬) 색', opts: [{ v: REAL.mold, name: '19-70L' }, { v: HONEY, name: '예전 꿀색' }] },
  { id: 'trim', label: '커튼 박스 · 벽 위 격자 색', opts: [{ v: '#5c422f', name: '17-30F' }, { v: '#584338', name: '15-30D' }, { v: '#514540', name: '15-30B' }, { v: '', name: '예전 색 (회색 · 짙은 밤색)', sw: '#aeb0b2' }] },
  { id: 'carpet', label: '카펫 (입구 ~ 레지 앞 ~ 간판 앞)', opts: [{ v: '#6e1620', name: '와인 레드' }, { v: '#9a2030', name: '밝은 레드' }, { v: '', name: '없음 (마루)' }] },
  { id: 'regTop', label: '레지 상판', opts: [{ v: 'floor', name: '바닥과 같은 나무', sw: 'tex:floor_wood_real' }, { v: '', name: '밝은 나무', sw: '#b08d68' }] },
  { id: 'regFront', label: '레지 앞면', opts: [{ v: 'lv2269', name: 'LV-2269 (나무결 벽지)', sw: 'tex:reg_lv2269' }, { v: '', name: '예전 (짙은 초록 · 세로 홈)', sw: '#39433a' }] },
  { id: 'wWall', label: '화장실 앞: 거울 벽 벽지', opts: [{ v: REAL.mirror, name: 'FE78759' }, { v: '', name: '예전 리프 타일' }] },
  { id: 'wUpper', label: '화장실 앞: 벽 위쪽 벽지', opts: [{ v: REAL.wUpper, name: 'LV-2153' }, { v: '#eae8d2', name: 'LV-2155' }, { v: '#c9b597', name: 'LV-2156' }, { v: '', name: '예전 크림' }] },
  { id: 'wLower', label: '화장실 앞: 하단 몰드 색', opts: [{ v: REAL.wLower, name: '22-50D' }, { v: REAL.mold, name: '19-70L (홀과 같은 색)' }, { v: '', name: '없음 (예전)' }] },
  { id: 'wFrames', label: '화장실 앞: 하단 모양', opts: [{ v: true, name: '액자 몰딩' }, { v: false, name: '무지 면' }] },
];
const WKEY = { wWall: 'wall', wUpper: 'upper', wLower: 'lower' };
export function getMaterial(d, id) { const w = d?.washroom || {};
  if (id === 'green') return d?.surfaces?.wall_x_1?.paint || ''; if (id === 'sign') return d?.surfaces?.wall_rec_back_in?.paint || ''; if (id === 'mold') return d?.global?.lower?.paint || '';
  if (id === 'trim') return d?.trim || ''; if (id === 'carpet') return d?.carpet?.color || ''; if (id === 'regTop') return (d?.props || []).find((p) => p.type === 'register' && p.v === 2)?.top || '';
  if (id === 'regFront') return (d?.props || []).find((p) => p.type === 'register' && p.v === 2)?.frontWp || '';
  if (WKEY[id]) return w[WKEY[id]] || ''; if (id === 'wFrames') return !!(w.lower && w.frames); return ''; }
export function setMaterial(base, id, v) { const d = JSON.parse(JSON.stringify(base || {})); const vals = (rid) => new Set(MATERIAL_ROWS.find((r) => r.id === rid).opts.map((o) => o.v));
  if (id === 'green') { const g = vals('green'); for (const s of Object.values(d.surfaces || {})) if (s && g.has(s.paint)) s.paint = v; }   // 초록 벽지 면 전부(아치 위 벽은 wall_x_1 을 따른다)
  else if (id === 'sign') { const sg = d.surfaces?.wall_rec_back_in; if (sg) sg.paint = v; }
  else if (id === 'mold') { const m = vals('mold'), lo = d.global?.lower; if (lo) lo.paint = v; const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2); if (r && m.has(r.frontColor)) r.frontColor = v; }
  else if (id === 'trim') { if (v) d.trim = v; else delete d.trim; }
  else if (id === 'carpet') { if (v) d.carpet = { color: v }; else { delete d.carpet; d.floorOff = { ...(d.floorOff || {}), reception: true }; } }   // 없음 = 마루 그대로(예전 카펫도 걷은 상태)
  else if (id === 'regTop') { const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2); if (r) { if (v) r.top = v; else delete r.top; } }
  else if (id === 'regFront') { const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2); if (r) { if (v) r.frontWp = v; else delete r.frontWp; } }
  else if (WKEY[id]) { const w = { ...(d.washroom || {}) }; if (v) { if (id === 'wLower' && !w.lower) w.frames = true; w[WKEY[id]] = v; } else delete w[WKEY[id]]; if (!w.lower) delete w.frames; if (w.wall || w.upper || w.lower) d.washroom = w; else delete d.washroom; }
  else if (id === 'wFrames') { if (d.washroom?.lower) { if (v) d.washroom.frames = true; else delete d.washroom.frames; } }
  d.editedAt = Date.now(); return d; }
// 12/20 사용자: 입구에서 레지 앞을 지나 간판 앞까지 붉은 계열 카펫
export function applyCarpet(base) { const d = JSON.parse(JSON.stringify(base || {})); d.carpet = { color: '#6e1620' }; d.editedAt = Date.now(); return d; }
// 12/20 사용자 확정: 레지 상판을 바닥과 같은 나무 무늬로(업자: 가능)
export function applyRegisterWoodTop(base) { const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2); if (r) r.top = 'floor'; d.editedAt = Date.now(); return d; }
// 12/20 사용자 확정: 초록 벽지 = Sangetsu FE78236(#64715c) — 초록 벽지 면 전부
export function applyGreenDecided(base) { return setMaterial(base, 'green', REAL.green2); }
// 12/20 사용자: 커튼 레일 커버(커튼박스) · 벽 위 격자를 日塗工 15-30B / 15-30D / 17-30F 중 하나로 — 기본 17-30F
export function applyTrimColor(base) { return setMaterial(base, 'trim', '#5c422f'); }
// 12/20 사용자: 레지 앞면에 벽지 Lilycolor LV-2269(월넛 나무결)를 넣어 본다
export function applyRegisterFrontWp(base) { return setMaterial(base, 'regFront', 'lv2269'); }
// 12/20 사용자 확정 목록: 화장실 문 쪽(포토 스페이스 위쪽) 벽지 = LV-2155, 벽 위 격자 틀 · 커튼박스 = 日塗工 P15-30B
export function applyDecided1220(base) { return setMaterial(setMaterial(base, 'trim', '#514540'), 'wUpper', '#eae8d2'); }
export function applyRealMaterials(base) { const d = JSON.parse(JSON.stringify(base || {})); setRealMaterials(d, true); d.editedAt = Date.now(); return d; }
export function toggleRealMaterials(base) { const d = JSON.parse(JSON.stringify(base || {})); setRealMaterials(d, !d.washroom); d.editedAt = Date.now(); return d; }
export function applyFlatWainscot(base) { const d = JSON.parse(JSON.stringify(base || {})); d.global = { ...(d.global || {}), lower: { paint: HONEY, style: 'wainscot', noFrame: (d.global?.lower?.noFrame) || [] } }; d.editedAt = Date.now(); return d; }

// 11/26: 창 벽(W9)은 액자 프레임 없이 판넬만 — 이미 만든 F안에도 반영
export function applyNoFrameWindow(base) { const d = JSON.parse(JSON.stringify(base || {})); const lo = (d.global || {}).lower || { paint: HONEY, style: 'wainscot' }; d.global = { ...(d.global || {}), lower: { ...lo, noFrame: Array.from(new Set([...(lo.noFrame || []), 'wall_z_8'])) } }; d.editedAt = Date.now(); return d; }

// 11/26: 들어서자마자 보이는 레지 뒤 벽(안쪽 면)을 무지 크림슨 → 다마스크 무늬 벽지(경성미술관 사진 느낌)로
export function applyDamaskWall(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {}; const prev = d.surfaces.wall_rec_back_in || {};
  d.surfaces.wall_rec_back_in = { ...prev, paint: 'tex:wall_damask_red', zone: 'all', texture: false, molding: false, art: false, artCount: null, splits: 1 };
  d.editedAt = Date.now(); return d;
}
export function applyPlainCrimson(base) { const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {}; if (d.surfaces.wall_rec_back_in) d.surfaces.wall_rec_back_in.paint = CRIMSON; d.editedAt = Date.now(); return d; }

// 11/21: 바닥 → 헤링본 LVT(フロアタイル, 판 90×450 45°) — 업체 견적의 바닥 교체를 헤링본으로 할 때 비교용
export function applyHerringboneFloor(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {};
  for (const k of Object.keys(d.surfaces)) if (k.startsWith('floor_t')) d.surfaces[k].paint = null;
  d.surfaces.floor = { ...(d.surfaces.floor || {}), paint: 'tex:herringbone', texture: true }; d.editedAt = Date.now(); return d;
}

// 11/18: 신설 벽 위 격자를 가로 살로(E안 결정) — 12/20: 가로 살 3단 → 2단
export function applySlatsH(base) { const d = JSON.parse(JSON.stringify(base || {})); d.slatStyle = 'h'; d.editedAt = Date.now(); return d; }

// 11/11: 작은 러그 → 큰 러그(1.8 × 1.2). 날개벽 사이(x −1.66~0.264)를 채우고, 사이드보드 앞(z 1.50)에서 홀 쪽 z 0.30 까지
export function applyBigRug(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => p.id !== 'lr_rug');
  d.props.push({ id: 'lr_rug', type: 'rug_large', x: -0.698, z: 0.9, rot: 0, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/11: 사진 코너 양쪽 날개벽 ①② (각 1.10 m) + 화장실 문 가림벽 ③ (1.13 m, 문에서 0.80). 모든 면 홀과 같은 초록(띠·판은 전체 설정)
export function applyWings(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {}; d.closures = { ...(d.closures || {}), photo_wing_w: true, photo_wing_e: true, toilet_screen: true };
  const hallGreen = d.surfaces.wall_x_1?.paint || DULL_GREEN;
  for (const id of ['wall_wing_w_in', 'wall_wing_w_out', 'wall_wing_e_in', 'wall_wing_e_out', 'wall_tscreen_s', 'wall_tscreen_n']) { const { trim, ...rest } = d.surfaces[id] || {}; d.surfaces[id] = { ...rest, paint: hallGreen, zone: 'all', texture: false, art: false, splits: 1 }; }
  d.editedAt = Date.now(); return d;
}

// 11/11: 가림벽 ③ 을 벽 1 에 붙이고 날개벽 ②와의 사이에 아치 출입구, 기둥 1·3 철거 계획
export function applyArchDemolish(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.closures = { ...(d.closures || {}), toilet_arch: true };
  d.demolished = { ...(d.demolished || {}), thin_column_4: true, thin_column_18: true };
  if (d.closureXform) delete d.closureXform.toilet_screen;   // 가림벽 새 위치(벽 1 에 붙임)는 메타에서
  d.editedAt = Date.now(); return d;
}

// 11/11: 리셉션 → 홀 입구(레지 뒤 벽 ~ 날개벽 ① 사이 0.90 m)도 아치로
export function applyHallArch(base) { const d = JSON.parse(JSON.stringify(base || {})); d.closures = { ...(d.closures || {}), hall_arch: true }; d.editedAt = Date.now(); return d; }

// 11/11: 화장실 앞 포토 스폿 — 문 앞 0.8 m 공간. 거울이 걸리는 가림벽 ③ 안쪽 면만 리프 모자이크 타일, 문 쪽·양옆 벽은 무지 크림 페인트 + 같은 톤 체어레일(메타 region.finish). 금테 타원 거울(문을 마주 봄) + 스포트. 문은 다크 월넛 패널·경첩 반대·안여닫이(메타)
export function applyWashroomPhoto(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.closures = { ...(d.closures || {}), washroom_tile: true };
  d.props = (d.props || []).filter((p) => !['wr_mirror', 'wr_spot'].includes(p.id));
  d.props.push({ id: 'wr_mirror', type: 'oval_mirror', x: 1.79, y: 0.95, z: 1.598, rot: 0, scale: 1, color: null },      // 가림벽 안쪽 면 가운데, 문 쪽(+z)을 봄
               { id: 'wr_spot', type: 'spot_light', x: 1.79, z: 2.25, rot: Math.PI, aim: 0.6, scale: 1, color: null });
  d.editedAt = Date.now(); return d;
}

// 11/26: 천장은 흰색 + 천장 모서리를 따라 흰 계단식 몰딩(廻り縁) — 경성미술관 사진처럼
export function applyCrown(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {}; d.surfaces.ceiling = { ...(d.surfaces.ceiling || {}), paint: '#ffffff' };
  d.global = { ...(d.global || {}), crown: true }; d.editedAt = Date.now(); return d;
}

// 12/2: 들어서자마자 보이는 레지 뒤 벽(N2 남면)에 붓글씨 입체 간판 — 船場美術館(세로 1.175 m) + 작은 神戸店, 뒤쪽 전구색 간접 조명. 예전 금박 글씨(rec_sign)는 뗀다
export const HALO_SIGN = { id: 'rec_sign', type: 'halo_sign', x: -2.22, y: 0.85, z: -0.09 + 0.002, rot: 0, scale: 1, color: null };
export function applyHaloSign(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => !['brand_sign', 'halo_sign'].includes(p.type)); d.props.push({ ...HALO_SIGN });
  d.editedAt = Date.now(); return d;
}
// 12/2: 끌다가 벽에서 떨어진 간판(바닥을 따라 움직이던 때)을 벽면으로 되돌린다 — 벽면에 붙어 있으면 그대로 둔다(높이·좌우·크기·조명은 유지)
export function applyHaloSignSnap(base) {
  const d = JSON.parse(JSON.stringify(base || {}));
  for (const p of d.props || []) if (p.type === 'halo_sign' && (Math.abs(p.z - HALO_SIGN.z) > 0.005 || Math.abs(p.rot || 0) > 0.01)) { p.x = HALO_SIGN.x; p.z = HALO_SIGN.z; p.rot = 0; if (p.y == null) p.y = HALO_SIGN.y; }
  d.editedAt = Date.now(); return d;
}
// 12/2: 간판을 투명 아크릴 판에 붙여 다는 방식으로 + 배선(판 뒤 구멍 → 벽 속 → 벽 위 전원 장치) 표시
export function applyHaloSignPanel(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'halo_sign') { p.mount = 'panel'; p.wire = true; }
  d.editedAt = Date.now(); return d;
}
// 12/2: F안 — 레지 위 금테 둥근 거울(rec_mirror)을 뗀다(간판만 남김). E안에는 그대로
export function applyNoRecMirror(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => p.id !== 'rec_mirror'); d.editedAt = Date.now(); return d;
}
// 12/2: 간판 업체(한국)가 이 크기의 한자는 채널 글자로 못 만든다고 해서 — 타공 박스 방식(검은 박스에 글자를 뚫어 안에서 비춤)으로
export function applyHaloSignBox(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'halo_sign') p.mount = 'box';
  d.editedAt = Date.now(); return d;
}
// 12/12: 고베 레지를 신사이바시와 같은 높이·깊이로 — 고정 1.52 × 0.445 × H 1.011 + 북쪽 보조 상판 0.45, 밑은 물감 선반(330/230/230/119, 바닥 받침 없음), 맨 위 칸에 포장 상자를 눕혀 44장.
// 남쪽 끝은 그대로 남쪽 벽(z 2.0), 손님 쪽 면도 그대로 벽 2 에서 1.05(x −2.9045)
export const REGISTER_V2 = { x: -2.9045 - 0.2225, z: 2.0 - 0.76, rot: Math.PI / 2 };
export function applyRegisterV2(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register');
  if (r) { r.v = 2; r.x = REGISTER_V2.x; r.z = REGISTER_V2.z; r.rot = REGISTER_V2.rot; r.scale = 1; } d.editedAt = Date.now(); return d;
}
// 12/12: 간판 전원 — 매장 조명 스위치와 같은 회로에서 100V 배선을 벽 속으로 받아 전원 장치(SMPS)에 직결(콘센트 없음). 조명을 켜면 간판도 켜진다
export function applyHaloSignPower(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'halo_sign') p.power = 'switch';
  d.editedAt = Date.now(); return d;
}

// 12/12: 사진 코너 뒤 벽(벽 15 + 막은 주방 입구)도 다른 벽처럼 허리 판넬 + 액자 몰딩 — 이 두 벽에만 남아 있던 "초록 한 색" 전용 띠 설정을 지운다.
//  · 두 벽은 한 평면이라 한 줄로 이어 그린다(join) → 프레임이 전체 폭(날개벽 사이 1.92 m) 기준으로 똑같이 나뉜다
//  · 벽 15 는 양면 벽이라 주방 쪽 면에는 판넬을 대지 않는다(oneSide)
//  · 판넬 걸레받이(5 cm)·캡(6 cm)이 나오는 만큼 사이드보드와 그 위 소품을 6 cm 앞으로
export const PHOTO_BACK_WALLS = ['wall_z_14', 'wall_kitchen_close'];
export function applyPhotoBackWainscot(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.surfaces = d.surfaces || {};
  for (const id of PHOTO_BACK_WALLS) { const s = d.surfaces[id]; if (s) delete s.trim; }
  const lo = (d.global || {}).lower || { paint: HONEY, style: 'wainscot' };
  d.global = { ...(d.global || {}), lower: { ...lo, join: [...(lo.join || []).filter((r) => !r.some((id) => PHOTO_BACK_WALLS.includes(id))), PHOTO_BACK_WALLS], oneSide: { ...(lo.oneSide || {}), wall_z_14: -1 } } };
  for (const p of d.props || []) if (['ik_sideboard', 'ik_sculpture', 'ik_deco'].includes(p.id) && p.z > 1.5) p.z = +(p.z - 0.06).toFixed(3);
  d.editedAt = Date.now(); return d;
}

// 12/12: 간판 전원 확정 — 전원 장치(SMPS)는 간판 뒤(박스 안)에 숨기고, 레일 조명과 같은 회로에서 100V 를 벽 속으로 받는다 → 레일 조명을 켜고 끄면 간판도 같이, 벽 밖으로 나오는 선 없음
export function applyHaloSignRail(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'halo_sign') p.power = 'rail';
  d.editedAt = Date.now(); return d;
}

// 12/12: 사진 코너 거울 양옆 벽등 2개를 검은 철제 케이지 벽등(에디슨 전구)으로 — 나머지 벽등 5개는 황동 + 천 갓 그대로
export function applyPhotoCageSconces(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'wall_sconce' && (p.id === 'sc_l' || p.id === 'sc_r')) { p.style = 'cage'; p.y = 1.6; p.color = null; }
  d.editedAt = Date.now(); return d;
}

// 12/12: 사진 코너 2개를 뺀 나머지 벽등(W2 2개 · 동쪽 벽 2개 · 창 벽 1개)은 황동 삿갓 벽등(구즈넥 팔)으로
export function applyBrassConeSconces(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'wall_sconce' && p.id !== 'sc_l' && p.id !== 'sc_r' && p.style !== 'cage') { p.style = 'brass'; p.color = null; }
  d.editedAt = Date.now(); return d;
}

// 12/12: 견적(中尾工務店 12/1)에 없는 가구·소품을 치운다 — 이젤·의자·테이블(체험 세트), 사이드보드와 그 위 소품, 큰 액자·좌대·흉상, 러그 등.
//  남기는 것 = 공사·배선 견적에 있거나 벽·천장에 고정하는 것: 레지, 간판, 거울(벽·타원), 벽등, 스피커, 스포트라이트(레일 조명)
//  치운 소품은 design.stash.furniture 에 보관 → '치운 가구·소품 다시 놓기' 로 되돌릴 수 있다
export const QUOTE_KEEP_TYPES = ['register', 'halo_sign', 'brand_sign', 'round_mirror', 'oval_mirror', 'wall_mirror', 'wall_sconce', 'wall_speaker', 'spot_light', 'pendant', 'conduit_box'];
export function applyQuoteOnly(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const out = (d.props || []).filter((p) => !QUOTE_KEEP_TYPES.includes(p.type));
  if (out.length) { d.props = (d.props || []).filter((p) => QUOTE_KEEP_TYPES.includes(p.type)); d.stash = { ...(d.stash || {}), furniture: [...((d.stash || {}).furniture || []), ...out] }; }
  d.editedAt = Date.now(); return d;
}
export function restoreFurniture(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const back = (d.stash || {}).furniture || []; const ids = new Set((d.props || []).map((p) => p.id));
  d.props = [...(d.props || []), ...back.filter((p) => !ids.has(p.id))]; if (d.stash) { delete d.stash.furniture; if (!Object.keys(d.stash).length) delete d.stash; }
  delete d.floorOff;                                                                                   // 입구 레드 카펫도 같이 돌아온다
  d.editedAt = Date.now(); return d;
}

// 12/12: 간판 옆 배선 설명(라벨 4장·주황 점선)을 끈다 — 간판을 누르면 '배선 보기' 버튼으로 다시 볼 수 있다
export function applyHaloSignWireOff(base) {
  const d = JSON.parse(JSON.stringify(base || {})); for (const p of d.props || []) if (p.type === 'halo_sign') p.wire = false;
  d.editedAt = Date.now(); return d;
}

// 12/12: 창 벽(W9) 허리 판넬에도 액자 프레임 — 창 아래는 낮은 판넬 높이에 맞춘 낮은 프레임(11/26 의 '창 벽은 프레임 없이' 를 되돌림)
export function applyWindowFrames(base) { const d = JSON.parse(JSON.stringify(base || {})); const lo = (d.global || {}).lower; if (!lo) return d;
  d.global = { ...d.global, lower: { ...lo, noFrame: (lo.noFrame || []).filter((id) => id !== 'wall_z_8') } }; d.editedAt = Date.now(); return d; }

// 12/12: 입구·레지 앞 레드 카펫(리셉션 막기의 floor)을 걷는다 — 견적에 없는 항목. 바닥은 원래 마루 그대로
export function applyNoCarpet(base) { const d = JSON.parse(JSON.stringify(base || {})); d.floorOff = { ...(d.floorOff || {}), reception: true }; d.editedAt = Date.now(); return d; }

// 12/12: 레지 손님 쪽 면을 입구 통로 서쪽 벽(wall_x_2, x −2.850)의 허리 판넬 맨 바깥 선(캡 몰딩, 벽 면 + 6.2 cm = x −2.788)과 한 줄로 — 통로 벽을 타고 일직선으로 이어진다.
// 이전(x −2.9045 = 벽 2 에서 1.05)은 스캔의 통로 벽(벽 2 에서 1.10)보다 5.4 cm, 판넬 선보다 11.6 cm 안쪽으로 들어가 있었다. 남쪽 끝(z 2.0)은 그대로
export const REGISTER_LINE_X = -2.788;
export function applyRegisterLine(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { r.x = REGISTER_LINE_X - 0.2225; r.z = REGISTER_V2.z; r.rot = REGISTER_V2.rot; } d.editedAt = Date.now(); return d;
}

// 12/12: 화장실 앞 포토 스폿 거울 — 공사 사양서(フォトスポットの鏡)대로 골드 테 원형 거울 지름 500 mm(테 폭 8 · 깊이 28 mm). 이전 금테 타원 거울(64×92) 자리, 거울 중심 높이 1.43 그대로
export function applyWashroomRoundMirror(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const m = (d.props || []).find((p) => p.id === 'wr_mirror');
  if (m) { m.type = 'round_mirror'; m.slim = true; m.dia = 0.5; m.y = 1.43 - 0.27; m.scale = 1; m.color = null; } d.editedAt = Date.now(); return d;
}

// 12/12: 기존 설비 — 레지 남쪽 벽(wall_z_10, 홀 쪽 면 z 2.006)의 통로 쪽 모서리 가까이에 천장에서 내려오는 검은 노출 전선관 + 둥근 박스(현장 사진).
// 위치는 사진에서 읽은 값(실측 전): 통로 쪽 바깥 모서리(x −2.85)에서 약 0.25, 박스 중심 높이 약 1.37, 관 지름 약 30 mm, 박스 지름 약 10 cm.
// 스피커 SP4 가 바로 그 자리(x −3.05, 관 앞)에 걸려 있어 같은 벽에서 서쪽으로 0.30 옮긴다(x −3.35 — 관에서 약 0.13 떨어짐)
export function applyConduitBox(base) {
  const d = JSON.parse(JSON.stringify(base || {})); d.props = (d.props || []).filter((p) => p.id !== 'cb_reg');
  d.props.push({ id: 'cb_reg', type: 'conduit_box', x: -3.10, y: 1.37, z: 2.004, rot: Math.PI, top: 2.38, scale: 1, color: null });
  const sp = d.props.find((p) => p.id === 'sp_4'); if (sp && Math.abs(sp.x + 3.05) < 0.02 && Math.abs(sp.z - 1.836) < 0.02) sp.x = -3.35;
  d.editedAt = Date.now(); return d;
}

// 12/12: 레지 뒤 벽(N2) 홀 쪽 면에 단 벽등을 '큰 기둥 서쪽 면(x −0.899) ↔ 벽 2(x −3.954)' 사이 한가운데(x −2.426, 양쪽 1.53 씩)로 맞춘다.
// 이 면(z −0.19)에 붙어 있는 벽등만 옮긴다 — 없으면(기본 배치: 벽 2 에 2개) 아무것도 바꾸지 않는다
export const N2_HALL_Z = -0.19, COLUMN_WALL2_MID_X = +((-0.8987 + -3.9536) / 2).toFixed(3);
export function applyN2SconceCenter(base) {
  const d = JSON.parse(JSON.stringify(base || {})); let n = 0;
  for (const p of d.props || []) if (p.type === 'wall_sconce' && Math.abs(p.z - N2_HALL_Z) < 0.1 && p.x > -3.9 && p.x < -1.7) { p.x = COLUMN_WALL2_MID_X; p.z = N2_HALL_Z - 0.004; p.rot = Math.PI; n++; }
  if (n) d.editedAt = Date.now(); return d;
}

// 12/12 확정: 체험 스폿 ② 팀은 레지 뒤 벽(N2) 홀 쪽 면 앞에서 그리고, 벽등은 그 팀의 이젤과 이젤 사이 = 큰 기둥 ↔ 벽 2 한가운데(x −2.426)에 단다.
//  · 이 면에 벽등이 아직 없으면(기본 배치) 벽 2 의 남쪽 벽등(sx_w2_2)을 이 자리로 옮긴다 — 이미 있으면 그대로
//  · 스폿 ② 2인 세트(cs_w2)가 예전 기본 자리(벽 2 쪽)에 그대로면 N2 앞 가운데로 옮긴다(치워 둔 보관함 안에 있어도) — 세트 폭 1.71 이라 기둥·벽 2 와 양쪽 약 0.67 씩 남는다
export function applyN2TeamLamp(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const onN2 = (p) => p.type === 'wall_sconce' && Math.abs(p.z - N2_HALL_Z) < 0.1 && p.x > -3.9 && p.x < -1.7;
  if (!(d.props || []).some(onN2)) { const sc = (d.props || []).find((p) => p.id === 'sx_w2_2' && p.type === 'wall_sconce' && p.x < -3.9); if (sc) { sc.x = COLUMN_WALL2_MID_X; sc.z = N2_HALL_Z - 0.004; sc.rot = Math.PI; } }
  for (const list of [d.props || [], d.stash?.furniture || []]) for (const p of list) if (p.id === 'cs_w2' && Math.abs(p.x - COUPLE_SET_W2.x) < 0.02 && Math.abs(p.z - COUPLE_SET_W2.z) < 0.02) { p.x = COLUMN_WALL2_MID_X; p.z = N2_HALL_Z - 0.15; p.rot = Math.PI; }
  d.editedAt = Date.now(); return d;
}

// 12/12 확정: 스피커 SP4 는 레지 구석이 아니라 입구 자동문 쪽 — 입구 통로 동쪽 벽(wall_x_4, x −1.761) × 자동문(안쪽 면 z 2.94) 구석 천장 쪽, 통로·레지 쪽(북서)을 향한다.
// 레지 남쪽 벽의 기본 자리(x −3.05 또는 전선관을 피해 옮긴 −3.35, z 1.836)에 그대로 있을 때만 옮긴다 — 편집으로 이미 옮긴 스피커는 그대로
export const SP4_ENTRANCE = { x: +(-1.7606 - 0.17).toFixed(3), z: +(2.9377 - 0.17).toFixed(3), rot: -Math.PI * 3 / 4 };
export function applySpeakerEntrance(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const sp = (d.props || []).find((p) => p.id === 'sp_4' && p.type === 'wall_speaker');
  if (sp && Math.abs(sp.z - 1.836) < 0.02 && (Math.abs(sp.x + 3.05) < 0.02 || Math.abs(sp.x + 3.35) < 0.02)) { sp.x = SP4_ENTRANCE.x; sp.z = SP4_ENTRANCE.z; sp.rot = SP4_ENTRANCE.rot; }
  d.editedAt = Date.now(); return d;
}

// 12/12 다른 안: 새 레지(v2) 남쪽 끝 밑에 그림 종이(750 × 520) 경사 수납 칸을 넣거나 뺀다(누를 때마다 바뀜)
export const RACK_OUT = 0.4;   // 왜건을 직원 통로 쪽으로 당겨 꺼낸 거리
// 레지 깊이를 바꾸되 손님 쪽 면(통로 선)은 그대로 — 직원 쪽으로만 늘리거나 줄인다
export const REGISTER_D = 0.445, REGISTER_FLAT_D = 0.545;
function setRegisterDepth(r, D) { const d0 = +r.D || REGISTER_D, sh = (D - d0) / 2, rot = r.rot || 0; if (Math.abs(sh) > 1e-9) { r.x -= Math.sin(rot) * sh; r.z -= Math.cos(rot) * sh; } if (D === REGISTER_D) delete r.D; else r.D = D; }
// 12/17 다른 안: 레지 손님 쪽 앞면을 통로 벽 허리 판넬과 이어지는 액자 몰딩으로 / 지금(세로 홈)으로 — 색은 그때의 허리 판넬 색
// 벽 판넬과 한 면으로: 레지 몸통을 직원 쪽으로 FRONT_INSET(벽 판넬 면 ~ 캡 바깥 선 34 mm)만큼 들여 앞판 면 = 벽 판넬 면. 상판만 통로 선까지 내민다(props.js)
export const FRONT_INSET = 0.034;
function setRegisterFront(d, r, on) {
  const rot = r.rot || 0, sh = (on ? FRONT_INSET : 0) - (+r.frontInset || 0);
  if (Math.abs(sh) > 1e-9) { r.x = +(r.x - Math.sin(rot) * sh).toFixed(4); r.z = +(r.z - Math.cos(rot) * sh).toFixed(4); }
  if (on) { r.front = 'wainscot'; r.frontInset = FRONT_INSET; if (!r.frontColor) r.frontColor = d.global?.lower?.paint || '#a8672f'; } else { delete r.front; delete r.frontColor; delete r.frontInset; }
}
export function toggleRegisterFront(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) setRegisterFront(d, r, !r.front); d.editedAt = Date.now(); return d;
}
// 12/17 확정: F안 레지 북쪽 구간 아래 650 = 직원이 의자에 앉는 자리, 그 위 350 칸 — 전체 높이 1.011 → 1.054. 남쪽 구간은 맨 밑 칸만 늘어난다(그림 선반 안에서만)
export function applyRegisterSit(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r && r.flat) r.sit = true; d.editedAt = Date.now(); return d;
}
// 12/17: 앉는 자리에 의자에 앉은 직원(키 1.67 m) 모형을 보이기 / 숨기기
export function applyRegisterPerson(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r && r.sit) r.person = true; d.editedAt = Date.now(); return d;
}
// 12/17 사용자: "3D 에 사람 제거" — 모형을 뺀다(단추로 다시 볼 수 있다)
export function removeRegisterPerson(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) delete r.person; d.editedAt = Date.now(); return d;
}
export function toggleRegisterPerson(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { if (r.person) delete r.person; else if (r.sit) r.person = true; } d.editedAt = Date.now(); return d;
}
export function toggleRegisterSit(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { if (r.sit) { delete r.sit; delete r.person; } else if (r.flat) r.sit = true; } d.editedAt = Date.now(); return d;
}
// 12/17 확정: F안 레지 앞면을 통로 벽 허리 판넬과 단차 없이 이어지는 액자 몰딩으로(이미 단추로 켜 둔 경우에도 들임만 맞춘다)
// 12/17 저녁: 업자 의견(벽 판넬과 이으면 상판 밑이 떠 보여 별로) — 예전 세로 홈 앞면으로 되돌린다(단추로 다시 볼 수 있다)
export function removeRegisterFront(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) setRegisterFront(d, r, false); d.editedAt = Date.now(); return d;
}
export function applyRegisterFront(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) setRegisterFront(d, r, true); d.editedAt = Date.now(); return d;
}
export function toggleRegisterRack(base) {   // 없음 → 넣어 둔 모습 → 당겨 꺼낸 모습 → 없음
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { delete r.flat; setRegisterDepth(r, REGISTER_D); if (!r.rack) r.rack = true; else if (!r.rackOut) r.rackOut = RACK_OUT; else { delete r.rack; delete r.rackOut; } } d.editedAt = Date.now(); return d;
}
export function toggleRegisterFlat(base) {   // 12/13: 레지 밑 그림 선반 10칸(눕혀 넣기) 넣기 / 빼기 — 넣으면 레지 깊이 0.545
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { if (r.flat) { delete r.flat; setRegisterDepth(r, REGISTER_D); } else { r.flat = true; delete r.rack; delete r.rackOut; setRegisterDepth(r, REGISTER_FLAT_D); } } d.editedAt = Date.now(); return d;
}
// 12/13 확정: F안 레지에 그림 선반 10칸을 넣고 깊이를 0.545 로(손님 쪽 통로 선은 그대로, 직원 쪽으로 0.1)
export function applyRegisterFlat(base) {
  const d = JSON.parse(JSON.stringify(base || {})); const r = (d.props || []).find((p) => p.type === 'register' && p.v === 2);
  if (r) { r.flat = true; delete r.rack; delete r.rackOut; setRegisterDepth(r, REGISTER_FLAT_D); } d.editedAt = Date.now(); return d;
}
