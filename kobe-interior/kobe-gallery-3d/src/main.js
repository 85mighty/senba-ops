// UI 배선 — 모드/북마크/토글/편집/내보내기. 테스트 하네스를 위해 window.__viewer* 를 노출한다.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Viewer } from './viewer.js';
import { InteriorA, LAYERS } from './interior.js';
import { DesignStore, PROP_TYPES, SLOTS, REAL_COLORS } from './design.js';
import { Editor } from './editor.js';
import { REGISTER_FRONT_WP } from './props.js';
import { encodeDesign, decodeDesign, shareCodeFromHash } from './share.js';
import { Sync, DEFAULT_SYNC_URL } from './sync.js';
import { TOUR_E, tourAt, playTour, tourDuration } from './tour.js';
import { LANG, ONLY_SLOT, tr, installDomTranslator } from './i18n.js';
installDomTranslator();   // 일본어 화면(ja.html)에서만 동작
import presetCPhone from './presets/c_phone_20261027.json';
import { applyIkeaCorner, applyUpperMirrors, applyWindowCurtains, applyRealFloor, applyDullGreen, applyAirPanel, applyRegister, REGISTER_PLANS, applyPhotoEast, applyReception, applyCoupleLayout, applyRegisterGap, applyRegisterLeft, applyPhotoSpot2, applyWallPull, applyElegantChairs, applyLightsRug, applyWings, applyArchDemolish, applyHallArch, applyWashroomPhoto, applyBigRug, applyMeasured1110, applySpots, applyArchWiden, applySlatsH, applyHerringboneFloor, applySconces, applyDamaskWall, applyPlainCrimson, applyFPlan, applyFlatWainscot, applySpeakers, applyNoFrameWindow, applySconceCable, applySconcesMore, applySconceClean, applyCrown, applyHaloSign, HALO_SIGN, applyHaloSignSnap, applyHaloSignPanel, applyNoRecMirror, applyHaloSignBox, applyHaloSignPower, applyRegisterV2, applyPhotoBackWainscot, applyHaloSignRail, applyPhotoCageSconces, applyBrassConeSconces, applyQuoteOnly, restoreFurniture, applyHaloSignWireOff, applyWindowFrames, applyNoCarpet, applyRegisterLine, applyWashroomRoundMirror, applyConduitBox, applyN2SconceCenter, applyN2TeamLamp, applySpeakerEntrance, toggleRegisterRack, toggleRegisterFront, applyRegisterFront, applyRegisterSit, toggleRegisterSit, applyRegisterPerson, toggleRegisterPerson, removeRegisterPerson, removeRegisterFront, applyRealMaterials, toggleRealMaterials, applyWashroomFrames, applyCarpet, applyRegisterWoodTop, applyGreenDecided, applyTrimColor, applyRegisterFrontWp, applyDecided1220, MATERIAL_ROWS, getMaterial, setMaterial, toggleRegisterFlat, applyRegisterFlat } from './presets/ikea_corner.js';

// 저장소에 보관된 디자인 — 어느 기기에서든 불러올 수 있다. seedSlot: 그 안이 비어 있으면 처음 열 때 자동으로 채움
const PRESETS = [{ id: 'c_phone_20261027', name: 'C안 (폰에서 만든 것, 10/27)', seedSlot: 'C', design: presetCPhone },
  // D안: C안을 바탕으로 주방 입구를 막고 이케아 느낌 코너(사이드보드·거울·흉상, 서랍에 소데커버·베레모). 버튼은 '지금 안에 코너만 더하기'
  { id: 'd_ikea_20261028', name: '이케아 코너 (주방 입구 막기 + 사이드보드·거울·흉상)', seedSlot: 'D', afterSync: true, apply: applyIkeaCorner, base: () => store.getSlot('C') || presetCPhone },
  // E안: D안(없으면 C안+이케아 코너)을 바탕으로 레지 ② + 리셉션 알코브(ㄱ자 레드 벽·카펫·船場美術館 글씨)
  { id: 'e_reception_20261108', name: '리셉션 알코브 (레지 ② + ㄱ자 레드 벽 · 카펫 · 船場美術館)', seedSlot: 'E', afterSync: true, apply: applyReception, base: () => store.getSlot('D') || applyIkeaCorner(store.getSlot('C') || presetCPhone), armText: (sl) => `${sl}안에 리셉션 알코브를 넣습니다(레지는 ②로 옮김). 다시 누르세요` },
  // F안: E안을 바탕으로 경성미술관 사진처럼 쑥빛 윗벽 + 꿀색 원목 허리 판넬(검은 띠를 업체가 덮어 마감)
  { id: 'f_wainscot_20261126', name: 'F안: 쑥빛 벽 + 원목 허리 판넬 (검은 띠 덮기)', seedSlot: 'F', afterSync: true, apply: applyFPlan, base: () => store.getSlot('E'), armText: (sl) => `${sl}안을 F안 느낌(쑥빛 벽 + 원목 허리 판넬)으로 바꿉니다. 다시 누르세요` },
  { id: 'restore_furniture', name: '치운 가구·소품 다시 놓기 (이젤·의자·테이블 등)', apply: restoreFurniture, armText: (sl) => `${sl}안에 치워 둔 가구·소품을 다시 놓습니다. 다시 누르세요` },
  { id: 'register_flat', name: '레지 밑 그림 선반 10칸 넣기 / 빼기 (깊이 0.545 ↔ 0.445)', apply: toggleRegisterFlat, armText: (sl) => `${sl}안 레지 남쪽 끝 밑의 그림 선반 10칸을 넣거나 뺍니다. 다시 누르세요` },
  { id: 'register_sit', name: '레지 높이: 앉는 자리 680 (높이 1054) ↔ 예전 높이 1011', apply: toggleRegisterSit, armText: (sl) => `${sl}안 레지 왼쪽 칸 아래를 직원이 앉는 자리(680)로 비운 높이 1054 와 예전 높이 1011 을 바꿉니다. 다시 누르세요` },
  { id: 'real_materials', name: '실제 자재 색 (FE78306 · FE78746 · FE78759 · LV-2153 · 19-70L · 22-50D) ↔ 예전 색', apply: toggleRealMaterials, armText: (sl) => `${sl}안 벽지·허리 판넬을 고른 실제 자재 품번의 색으로 바꾸거나 되돌립니다. 다시 누르세요` },
  { id: 'register_person', name: '레지에 앉은 직원 (167 cm) 보이기 ↔ 숨기기', apply: toggleRegisterPerson, armText: (sl) => `${sl}안 레지 앉는 자리에 의자에 앉은 직원 모형을 보이거나 숨깁니다. 다시 누르세요` },
  { id: 'register_front', name: '레지 앞면: 허리 판넬 액자 몰딩 ↔ 세로 홈 (예전 모습)', apply: toggleRegisterFront, armText: (sl) => `${sl}안 레지 손님 쪽 앞면을 통로 벽 판넬과 이어지는 액자 몰딩으로 바꾸거나 되돌립니다. 다시 누르세요` },
  { id: 'register_rack', name: '레지 밑 그림 수납 왜건: 넣기 → 꺼낸 모습 → 빼기 (다른 안)', apply: toggleRegisterRack, armText: (sl) => `${sl}안 레지 남쪽 끝 밑의 그림 수납 왜건을 바꿉니다(넣기 → 꺼낸 모습 → 빼기). 다시 누르세요` },
  ...Object.entries(REGISTER_PLANS).map(([k, r]) => ({ id: 'register_' + k, name: r.name, apply: (d) => applyRegister(d, k), armText: (sl) => `${sl}안에 레지를 놓습니다(있던 레지는 옮김). 다시 누르세요` })),
  { id: 'couple3', name: '2인 세트 3팀 배치 (창 벽 2 + 동쪽 벽 1)', apply: applyCoupleLayout, armText: (sl) => `${sl}안의 2인 세트를 3팀 배치로 바꿉니다(있던 세트는 치움). 다시 누르세요` },
  { id: 'washroom_photo', name: '화장실 앞 포토 스폿 (거울 벽 리프 타일 + 크림 페인트 벽)', apply: applyWashroomPhoto, armText: (sl) => `${sl}안 세면실을 타일 포토 스폿으로 만듭니다. 다시 누르세요` },
  { id: 'hall_arch', name: '홀 입구 아치 (레지 뒤 벽 ~ 날개벽 ①)', apply: applyHallArch, armText: (sl) => `${sl}안 홀 입구를 아치로 만듭니다. 다시 누르세요` },
  { id: 'arch_demolish', name: '세면실 아치 출입구 + 기둥 1·3 철거 계획', apply: applyArchDemolish, armText: (sl) => `${sl}안에 아치와 기둥 철거를 적용합니다. 다시 누르세요` },
  { id: 'wings', name: '날개벽 ①② + 화장실 가림벽 ③', apply: applyWings, armText: (sl) => `${sl}안에 벽 3개를 세웁니다. 다시 누르세요` },
  { id: 'lights_rug', name: '조명 + 러그 (사진 코너 스포트 3 · 작은 러그)', apply: applyLightsRug, armText: (sl) => `${sl}안에 스포트라이트 3개와 러그를 더합니다. 다시 누르세요` },
  { id: 'measured_1110', name: '실측 위치 (11/10) — 뒤 벽 4.72 m · 레지 세로', apply: applyMeasured1110, armText: (sl) => `${sl}안 레지 뒤 벽·레지를 11/10 실측 위치로 옮깁니다. 다시 누르세요` },
  { id: 'spots', name: '체험 스폿 번호 ①~④ (2인 세트 4팀)', apply: applySpots, armText: (sl) => `${sl}안 2인 세트에 체험 스폿 번호를 붙입니다(4팀 미만이면 ② 추가). 다시 누르세요` },
  { id: 'damask_wall', name: '레지 뒤 벽 → 다마스크 무늬 벽지', apply: applyDamaskWall, armText: (sl) => `${sl}안 레지 뒤 벽을 다마스크 벽지로 바꿉니다. 다시 누르세요` },
  { id: 'plain_crimson', name: '레지 뒤 벽 → 무지 크림슨(원래대로)', apply: applyPlainCrimson, armText: (sl) => `${sl}안 레지 뒤 벽을 무지 크림슨으로 되돌립니다. 다시 누르세요` },
  { id: 'sconces_more', name: '벽 조명 확장 (창 벽 기둥 1 + 서·동쪽 벽 2개씩, 내장형)', apply: applySconcesMore, armText: (sl) => `${sl}안에 벽 조명 5개를 더합니다(내장형). 다시 누르세요` },
  { id: 'halo_sign', name: '간판: 船場美術館 + 神戸店 (입체 글씨 · 간접 조명)', apply: applyHaloSign, armText: (sl) => `${sl}안 레지 뒤 벽에 간접 조명 간판을 답니다(예전 금박 글씨는 뗌). 다시 누르세요` },
  { id: 'crown', name: '천장 흰색 + 천장 몰딩(廻り縁)', apply: applyCrown, armText: (sl) => `${sl}안 천장을 흰색으로, 천장 모서리에 흰 몰딩을 둘렀습니다. 다시 누르세요` },
  { id: 'speakers', name: '스피커 4대 (홀 네 구석 천장 쪽)', apply: applySpeakers, armText: (sl) => `${sl}안 네 구석에 스피커 4대를 답니다. 다시 누르세요` },
  { id: 'sconces', name: '벽 조명 2개 (사진 코너 거울 양옆)', apply: applySconces, armText: (sl) => `${sl}안 거울 양옆에 벽 조명 2개를 답니다. 다시 누르세요` },
  { id: 'floor_herringbone', name: '바닥 → 헤링본 LVT (フロアタイル 90×450)', apply: applyHerringboneFloor, armText: (sl) => `${sl}안 바닥을 헤링본 LVT 로 바꿉니다(비교용). 다시 누르세요` },
  { id: 'floor_real', name: '바닥 → 지금 마루 그대로(사진)', apply: applyRealFloor, armText: (sl) => `${sl}안 바닥을 지금 마루(사진)로 되돌립니다. 다시 누르세요` },
  { id: 'big_rug', name: '큰 러그 (사진 코너 1.8 × 1.2)', apply: applyBigRug, armText: (sl) => `${sl}안 사진 코너 러그를 큰 러그로 바꿉니다. 다시 누르세요` },
  { id: 'elegant_chairs', name: '엘레강트 의자 2개 → 사진 코너 앞', apply: applyElegantChairs, armText: (sl) => `${sl}안 사진 코너 앞에 의자 2개를 놓습니다. 다시 누르세요` },
  { id: 'photo2', name: '포토 스폿 2 → 알코브 뒤 벽 홀 쪽 (액자 + 흉상)', apply: applyPhotoSpot2, armText: (sl) => `${sl}안에 포토 스폿 2를 더합니다. 다시 누르세요` },
  { id: 'photo_east', name: '포토 스폿 → 동쪽 벽(벽 1)', apply: applyPhotoEast, armText: (sl) => `${sl}안의 사이드보드·거울·흉상을 동쪽 벽으로 옮깁니다. 다시 누르세요` },
  { id: 'air_panel', name: '아래 벽 → エアサーモパネル(방법 ③)', apply: applyAirPanel, armText: (sl) => `지금 ${sl}안의 아래 벽을 판으로 덮습니다(띠까지). 다시 누르세요` },
  { id: 'dull_green', name: '벽 초록 → ダルグリーン(STYLE)', apply: applyDullGreen, armText: (sl) => `지금 ${sl}안의 초록 벽·띠를 ダルグリーン으로 바꿉니다. 다시 누르세요` }];
import meta from './geometry_metadata.json';
const PATCHES = [{ id: 'd_upper_mirrors_20261028', slot: 'D', apply: applyUpperMirrors, msg: 'D안: 큰방 기둥 3개에 띠 위~천장 4면 거울을 붙였습니다' },
  { id: 'd_window_curtains_20261028', slot: 'D', apply: applyWindowCurtains, msg: 'D안: 창 두 곳에 커튼을 달았습니다 (누르면 걷힘/쳐짐)' },
  { id: 'd_real_floor_20261028', slot: 'D', apply: applyRealFloor, msg: 'D안: 바닥을 실제 원목 마루(사진) 느낌으로 바꿨습니다' },
  { id: 'd_dull_green_20261106', slot: 'D', apply: applyDullGreen, msg: 'D안: 벽 초록을 STYLE ダルグリーン 느낌으로 바꿨습니다' },
  { id: 'e_couple3_20261108', slot: 'E', apply: applyCoupleLayout, msg: 'E안: 2인 세트를 3팀(창 벽 2 + 동쪽 벽 1)으로 배치했습니다' },
  { id: 'e_reg_gap_20261108', slot: 'E', apply: applyRegisterGap, msg: 'E안: 레지와 뒤 벽 사이를 0.55 m 로 맞췄습니다' },
  { id: 'e_reg_left_20261108', slot: 'E', apply: applyRegisterLeft, msg: 'E안: 레지를 왼쪽 벽에 붙이고 오른쪽 벽을 초록으로, 카펫은 레지 앞까지만' },
  { id: 'e_photo2_20261108', slot: 'E', apply: applyPhotoSpot2, msg: 'E안: 알코브 뒤 벽 홀 쪽에 포토 스폿 2(큰 금테 액자 + 흉상)를 만들었습니다' },
  { id: 'e_wall_pull_20261109', slot: 'E', apply: applyWallPull, msg: 'E안: 레지 뒤 벽을 입구 쪽으로 0.26 m 당기고 오른쪽 벽을 없앴습니다' },
  { id: 'e_elegant_chairs_20261109', slot: 'E', apply: applyElegantChairs, msg: 'E안: 사진 코너 앞에 엘레강트 의자 2개를 놓았습니다' },
  { id: 'e_lights_rug_20261110', slot: 'E', apply: applyLightsRug, msg: 'E안: 사진 코너·포토 스폿 2에 스포트라이트 3개와 작은 러그를 넣었습니다' },
  { id: 'e_wings_20261111', slot: 'E', apply: applyWings, msg: 'E안: 사진 코너 날개벽 ①②(1.10 m)와 화장실 문 가림벽 ③(1.13 m)을 세웠습니다' },
  { id: 'e_arch_demolish_20261111', slot: 'E', apply: applyArchDemolish, msg: 'E안: 세면실 앞 아치 출입구를 만들고 기둥 1·3을 철거 계획으로 표시했습니다' },
  { id: 'e_hall_arch_20261111', slot: 'E', apply: applyHallArch, msg: 'E안: 리셉션에서 홀로 들어가는 입구도 아치로 만들었습니다' },
  { id: 'e_washroom_photo_20261111', slot: 'E', apply: applyWashroomPhoto, msg: 'E안: 화장실 앞 공간을 리프 모자이크 타일 + 금테 타원 거울 포토 스폿으로, 문은 안여닫이로 바꿨습니다' },
  { id: 'e_washroom_photo_fix_20261111', slot: 'E', apply: applyWashroomPhoto, msg: 'E안: 포토 스폿을 세면실 안이 아니라 화장실 문 앞 공간으로 옮겼습니다' },
  { id: 'e_washroom_finish_20261111', slot: 'E', apply: applyWashroomPhoto, msg: 'E안: 화장실 앞 포토 스폿 — 거울 벽만 리프 타일, 문 쪽·양옆 벽은 크림 페인트 + 다크 월넛 체어레일, 문은 다크 월넛 패널 문' },
  { id: 'e_washroom_plain_20261111', slot: 'E', apply: applyWashroomPhoto, msg: 'E안: 문 쪽 벽을 참고 사진처럼 무지 크림(체어레일도 같은 톤), 문은 적갈색 월넛 + 니켈 레버로' },
  { id: 'e_washroom_arch_tile_20261111', slot: 'E', apply: applyWashroomPhoto, msg: 'E안: 거울 벽 옆 아치 벽(포토 스폿 쪽 면)도 같은 리프 타일로' },
  { id: 'e_measured_1110_20261111', slot: 'E', apply: applyMeasured1110, msg: 'E안: 11/10 실측대로 — 레지 뒤 벽을 창 벽에서 4.72 m 로, 레지는 110×45.5 세로(벽 2 에서 1.05), 홀 입구 아치 0.74' },
  { id: 'e_spots_20261111', slot: 'E', apply: applySpots, msg: 'E안: 체험 스폿 번호 ①~④ 표시(벽 2 쪽 가운데에 세트 ② 추가)' },
  { id: 'e_arch_widen_20261117', slot: 'E', apply: applyArchWiden, msg: 'E안: 홀 입구 아치를 0.86 m 로(뒤 벽 북쪽 0.11 · 날개벽 ① 0.11 단축) — 세면실 아치와 같은 폭' },
  { id: 'e_sconce_cable_20261126', slot: 'E', apply: applySconceCable, msg: 'E안: 벽 조명에 벽 색 전선관(천장까지)을 달았습니다' },
  { id: 'f_sconces_more_20261126', slot: 'F', apply: applySconcesMore, msg: 'F안: 벽 조명을 늘렸습니다 — 창 벽 기둥 1개 + 서·동쪽 벽 3개씩(전선관 포함)' },
  { id: 'f_noframe_window_20261126', slot: 'F', apply: applyNoFrameWindow, msg: 'F안: 창 벽은 액자 프레임 없이, 다른 벽은 벽 폭에 맞춰 프레임을 다시 배치했습니다' },
  { id: 'e_speakers_20261126', slot: 'E', apply: applySpeakers, msg: 'E안: 홀 네 구석 천장 쪽에 코너 스피커 4대를 달았습니다' },
  { id: 'f_speakers_20261126', slot: 'F', apply: applySpeakers, msg: 'F안: 홀 네 구석 천장 쪽에 코너 스피커 4대를 달았습니다' },
  { id: 'f_flat_wainscot_20261126', slot: 'F', apply: applyFlatWainscot, msg: 'F안: 허리 판넬을 나무 결 없는 단색 + 액자형 몰딩으로 바꿨습니다' },
  { id: 'e_damask_wall_20261126', slot: 'E', apply: applyDamaskWall, msg: 'E안: 레지 뒤 벽(들어서자마자 보이는 면)을 다마스크 무늬 벽지로' },
  { id: 'e_sconces_20261126', slot: 'E', apply: applySconces, msg: 'E안: 사진 코너 거울 양옆에 벽 조명(황동 스콘스) 2개를 달았습니다' },
  { id: 'e_slats_h_20261118', slot: 'E', apply: applySlatsH, msg: 'E안: 신설 벽 위 격자를 가로 살로' },
  { id: 'e_big_rug_20261111', slot: 'E', apply: applyBigRug, msg: 'E안: 사진 코너 러그를 큰 러그(1.8 × 1.2)로 — 날개벽 사이를 채우고 홀 쪽으로 조금 나옴' },
  { id: 'd_air_panel_20261106', slot: 'D', apply: applyAirPanel, msg: 'D안: 아래 벽을 エアサーモパネル로 띠까지 덮었습니다(방법 ③)' },
  { id: 'e_sconce_clean_20261126', slot: 'E', apply: applySconceClean, msg: 'E안: 벽 조명을 내장형으로 — 노출 전선관을 없앴습니다' },
  { id: 'f_sconces_two_20261126', slot: 'F', apply: applySconcesMore, msg: 'F안: 서·동쪽 벽 조명을 2개씩으로, 내장형(전선관 없음)으로 바꿨습니다' },
  { id: 'e_speakers_fix_20261126', slot: 'E', apply: applySpeakers, msg: 'E안: 스피커 SP4 를 레지 뒤 안쪽 구석(W11)으로 옮겼습니다' },
  { id: 'f_speakers_fix_20261126', slot: 'F', apply: applySpeakers, msg: 'F안: 스피커 SP4 를 레지 뒤 안쪽 구석(W11)으로 옮겼습니다' } ,
  { id: 'f_crown_20261126', slot: 'F', apply: applyCrown, msg: 'F안: 천장을 흰색으로, 천장 모서리를 따라 흰 몰딩(廻り縁)을 둘렀습니다' },
  { id: 'f_halo_sign_20261202', slot: 'F', apply: applyHaloSign, msg: 'F안: 레지 뒤 벽에 船場美術館 + 神戸店 간접 조명 간판을 달았습니다' },
  { id: 'f_halo_sign_snap_20261202', slot: 'F', apply: applyHaloSignSnap, msg: 'F안: 벽에서 떨어진 간판을 벽에 다시 붙였습니다(이제 벽면 위에서만 움직입니다)' },
  { id: 'f_sign_panel_20261202', slot: 'F', apply: applyHaloSignPanel, msg: 'F안: 간판을 아크릴 판 방식으로 바꾸고 배선을 표시했습니다(간판을 누르면 아래 버튼으로 되돌릴 수 있습니다)' },
  { id: 'f_no_rec_mirror_20261202', slot: 'F', apply: applyNoRecMirror, msg: 'F안: 레지 위 둥근 거울을 뗐습니다' },
  { id: 'f_sign_box_20261202', slot: 'F', apply: applyHaloSignBox, msg: 'F안: 간판을 타공 박스 방식으로 바꿨습니다(간판을 누르면 아래 방식 버튼으로 바꿀 수 있습니다)' },
  { id: 'f_sign_power_20261212', slot: 'F', apply: applyHaloSignPower, msg: 'F안: 간판 전원을 조명 스위치와 같은 회로로 바꿨습니다(콘센트 없음)' },
  { id: 'f_register_v2_20261212', slot: 'F', apply: applyRegisterV2, msg: 'F안: 레지를 1.52 m(+ 보조 상판 0.45)로 바꾸고 밑에 물감 선반을 넣었습니다' },
  { id: 'f_photo_back_wainscot_20261212', slot: 'F', apply: applyPhotoBackWainscot, msg: 'F안: 사진 코너 뒤 벽에도 허리 판넬·액자 몰딩을 넣었습니다' },
  { id: 'f_sign_rail_20261212', slot: 'F', apply: applyHaloSignRail, msg: 'F안: 간판 전원 장치를 간판 뒤로 옮기고 레일 조명과 같은 회로로 바꿨습니다' },
  { id: 'f_photo_cage_sconce_20261212', slot: 'F', apply: applyPhotoCageSconces, msg: 'F안: 사진 코너 벽등 2개를 검은 철제 케이지 벽등으로 바꿨습니다' },
  { id: 'f_brass_cone_sconce_20261212', slot: 'F', apply: applyBrassConeSconces, msg: 'F안: 나머지 벽등 5개를 황동 삿갓 벽등으로 바꿨습니다' },
  { id: 'f_quote_only_20261212', slot: 'F', apply: applyQuoteOnly, msg: 'F안: 견적에 없는 가구·소품(이젤·의자·테이블 등)을 치웠습니다 — 보관된 디자인에서 다시 놓을 수 있습니다' },
  { id: 'f_sign_wire_off_20261212', slot: 'F', apply: applyHaloSignWireOff, msg: 'F안: 간판 옆 배선 설명을 껐습니다(간판을 누르면 다시 볼 수 있음)' },
  { id: 'f_window_frames_20261212', slot: 'F', apply: applyWindowFrames, msg: 'F안: 창 벽 허리 판넬에도 액자 프레임을 넣었습니다(창 아래는 낮은 프레임)' },
  { id: 'f_no_carpet_20261212', slot: 'F', apply: applyNoCarpet, msg: 'F안: 입구 레드 카펫을 걷었습니다(견적에 없는 항목)' },
  { id: 'f_register_line_20261212', slot: 'F', apply: applyRegisterLine, msg: 'F안: 레지 손님 쪽 면을 입구 통로 벽 선과 일직선으로 맞췄습니다' },
  { id: 'f_washroom_round_mirror_20261212', slot: 'F', apply: applyWashroomRoundMirror, msg: 'F안: 화장실 앞 거울을 골드 테 원형 거울(지름 50 cm)로 바꿨습니다' },
  { id: 'f_conduit_box_20261212', slot: 'F', apply: applyConduitBox, msg: 'F안: 레지 남쪽 벽에 기존 노출 전선관과 둥근 박스를 넣었습니다' },
  { id: 'f_n2_sconce_center_20261212', slot: 'F', apply: applyN2SconceCenter, msg: 'F안: 레지 뒤 벽(홀 쪽) 벽등을 기둥과 벽 2 사이 한가운데로 맞췄습니다' },
  { id: 'f_n2_team_lamp_20261212', slot: 'F', apply: applyN2TeamLamp, msg: 'F안: 벽등 1개를 레지 뒤 벽(홀 쪽) 가운데 — 스폿 ② 이젤 사이 — 로 정했습니다' },
  { id: 'f_sp4_entrance_20261212', slot: 'F', apply: applySpeakerEntrance, msg: 'F안: 스피커 SP4 위치를 입구 자동문 쪽으로 정했습니다' },
  { id: 'f_register_flat_20261213', slot: 'F', apply: applyRegisterFlat, msg: 'F안: 레지 밑에 그림 선반 10칸을 넣고 레지 깊이를 직원 쪽으로 10 cm 늘렸습니다' },
  { id: 'f_register_front_20261217', slot: 'F', apply: applyRegisterFront, msg: 'F안: 레지 앞면을 통로 벽 허리 판넬과 단차 없이 이어지는 액자 몰딩으로 바꿨습니다' },
  { id: 'f_register_sit_20261217', slot: 'F', apply: applyRegisterSit, msg: 'F안: 레지 왼쪽 칸 아래 650 을 직원이 앉는 자리로 비우고 레지 높이를 1054 로 올렸습니다' },
  { id: 'f_register_staff_20261217', slot: 'F', apply: applyRegisterPerson, msg: 'F안: 레지 위 칸에 2L 물감 10개를 넣고, 앉는 자리에 의자에 앉은 직원(167 cm)을 추가했습니다' },
  // 12/17 사용자: 3D 에서 사람 모형 제거 — '보관된 디자인' 단추로 다시 볼 수 있다
  { id: 'f_register_staff_off_20261217', slot: 'F', apply: removeRegisterPerson, msg: 'F안: 레지에 앉은 직원 모형을 뺐습니다' },
  // 12/17 저녁: 업자 의견 — 벽 판넬과 잇는 액자 몰딩 앞면은 상판 밑이 떠 보여 별로 → 예전 세로 홈 앞면으로(단추로 다시 볼 수 있다)
  { id: 'f_register_front_off_20261217', slot: 'F', apply: removeRegisterFront, msg: 'F안: 레지 앞면을 예전 모습(세로 홈)으로 되돌렸습니다' },
  // 12/19 사용자: 고른 자재 품번을 3D 에 — 초록 벽지 FE78306 · 간판 벽 FE78746 · 화장실 앞 거울 벽 FE78759 · 허리 판넬 19-70L · 화장실 앞 아래 22-50D / 위 LV-2153
  { id: 'f_real_materials_20261219', slot: 'F', apply: applyRealMaterials, msg: 'F안: 고른 실제 자재(벽지 FE78306 · FE78746 · FE78759 · LV-2153, 도장 19-70L · 22-50D)의 색으로 바꿨습니다' },
  // 12/19 사용자: 화장실 앞 아래쪽(22-50D)에도 홀처럼 액자 몰딩
  { id: 'f_washroom_frames_20261219', slot: 'F', apply: applyWashroomFrames, msg: 'F안: 화장실 앞 벽 아래쪽에도 홀과 같은 액자 몰딩을 넣었습니다' },
  // 12/20 사용자: 입구 ~ 레지 앞 ~ 간판 앞까지 붉은 카펫
  { id: 'f_carpet_20261220', slot: 'F', apply: applyCarpet, msg: 'F안: 입구에서 레지 앞을 지나 간판 앞까지 붉은 카펫을 깔았습니다' },
  // 12/20 사용자 확정: 레지 상판 = 바닥과 같은 나무
  { id: 'f_register_top_wood_20261220', slot: 'F', apply: applyRegisterWoodTop, msg: 'F안: 레지 상판을 바닥과 같은 나무 무늬로 바꿨습니다' },
  // 12/20 사용자 확정: 초록 벽지 = FE78236
  { id: 'f_green_fe78236_20261220', slot: 'F', apply: applyGreenDecided, msg: 'F안: 초록 벽지를 FE78236 으로 확정했습니다' },
  { id: 'f_trim_color_20261220', slot: 'F', apply: applyTrimColor, msg: 'F안: 커튼 박스 · 벽 위 격자 색을 17-30F 로 (자재 탭에서 15-30B · 15-30D 로 바꿀 수 있습니다)' },
  { id: 'f_register_front_lv2269_20261220', slot: 'F', apply: applyRegisterFrontWp, msg: 'F안: 레지 앞면에 벽지 LV-2269 (나무결) 를 넣었습니다' },
  { id: 'f_decided_20261220', slot: 'F', apply: applyDecided1220, msg: 'F안: 확정 색 반영 — 화장실 문 쪽 벽지 LV-2155, 격자 틀 · 커튼 박스 15-30B' } ];

const $ = (s) => document.querySelector(s);
const errors = []; window.__viewerErrors = errors; window.__viewerReady = false;
function showError(msg) { errors.push(msg); const d = document.createElement('div'); d.className = 'e'; d.innerHTML = `<b>로딩 오류</b>\n${escapeHtml(msg)}`; $('#errors').appendChild(d); console.error(msg); }
function escapeHtml(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function toast(msg) { const t = $('#toast'); t.textContent = tr(msg); t.classList.add('show'); clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.remove('show'), 1800); }
window.addEventListener('error', (e) => { if (window.__viewer?.contextLost || /getShaderInfoLog|getProgramInfoLog|WebGL/.test(e.message)) return; showError(`JS: ${e.message}`); });
window.addEventListener('unhandledrejection', (e) => showError(`Promise: ${e.reason?.message || e.reason}`));

if (!meta.elements) showError('geometry_metadata.json 에 elements 가 없습니다. scripts/inspect_scan.py → clean_scan.py → reconstruct_room.py 를 먼저 실행하세요.');

const viewer = new Viewer($('#c'), meta, { onError: showError, onProgress: (p) => { $('#loading .bar i').style.width = `${Math.round(p * 100)}%`; } });
window.__viewer = viewer; window.__THREE = THREE;   // 테스트·진단용
// 둘러보기 투어: 영상 캡처(scripts/make_walkthrough.mjs)와 화면의 '둘러보기' 버튼이 같은 경로를 쓴다
window.__tourAt = (t) => { const k = tourAt(t); viewer.camera.position.set(...k.pos); viewer.controls.target.set(...k.tgt); viewer.camera.lookAt(viewer.controls.target); return k.label; };
window.__tourDuration = tourDuration(TOUR_E); window.__tourKeys = TOUR_E;
let tourStop = null;
// 투어 중에는 위치 핀·세트 영역 점선·거리 표시를 숨긴다(영상용). 끝나면 되돌림
window.__tourPresentation = (on) => { if (viewer.highlight) viewer.highlight.visible = !on; if (!editor) return; editor.marks.visible = !on; if (editor.labels) editor.labels.visible = !on; editor.props.traverse((o) => { if (o.userData.zone) o.visible = !on; }); if (editor.closureDims) editor.closureDims.visible = !on && editor.enabled; };
window.__startTour = () => { if (tourStop) { tourStop(); return; } document.body.classList.add('touring'); window.__tourPresentation(true);
  tourStop = playTour(viewer, { onLabel: (l) => { if (l) toast(`둘러보기 — ${l} (화면을 누르면 중지)`); }, onEnd: () => { tourStop = null; document.body.classList.remove('touring'); window.__tourPresentation(false); if (editor?.autoHide) editor.runAutoHide(); } }); };
viewer.renderer.domElement.addEventListener('pointerdown', () => { if (tourStop) tourStop(); }, { capture: true });
const store = new DesignStore(meta); window.__store = store; window.__realColors = REAL_COLORS; window.__regFrontWp = REGISTER_FRONT_WP;   // 진단용: 실제 자재 색 보정값
const interior = new InteriorA(viewer, store); window.__interior = interior;
let editor = null; // 모델 로드 후 생성 (바닥 타일 판정에 복원 바닥 메쉬 필요)

// ---- 모드
const modeBtns = [...document.querySelectorAll('#modes button[data-mode]')];
function setMode(m) { try { localStorage.setItem('kobe3d.mode', m); } catch {} viewer.setMode(m); editor?.setModelVisible(m === 'reconstructed' || m === 'interior'); modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === m)); $('#interiorPanel').style.opacity = m === 'interior' ? 1 : 0.45; }
modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
window.__setMode = setMode;

// ---- 북마크
for (const b of viewer.bookmarks) { const btn = document.createElement('button'); btn.textContent = b.name; btn.addEventListener('click', () => viewer.goBookmark(b)); $('#bookmarks').appendChild(btn); }
$('#panelToggle').addEventListener('click', () => $('#panel').classList.toggle('hidden'));

// ---- 보기
const sectionY = $('#sectionY');
const applySection = () => { viewer.setCeilingHidden($('#hideCeiling').checked, +sectionY.value); $('#sectionYv').textContent = `${(+sectionY.value).toFixed(2)} m`; editor?.applyHidden(); };
$('#hideCeiling').addEventListener('change', applySection); sectionY.addEventListener('input', applySection);
sectionY.max = ((meta.ceiling_height_m || 3) + 0.3).toFixed(2); sectionY.value = ((meta.ceiling_height_m || 3) - 0.4).toFixed(2); $('#sectionYv').textContent = `${(+sectionY.value).toFixed(2)} m`;
$('#showDims').addEventListener('change', (e) => viewer.setDims(e.target.checked));
$('#ghostScan').addEventListener('change', (e) => viewer.setGhost(e.target.checked));
$('#highlightColumn').addEventListener('change', (e) => viewer.updateHighlight(e.target.checked));

// ---- 인테리어 레이어
for (const cb of document.querySelectorAll('[data-layer]')) cb.addEventListener('change', () => interior.setLayer(cb.dataset.layer, cb.checked));
const bind = (id, key, fmt, rebuild) => { const el = $(id); const out = $(id + 'v'); const f = () => { interior.opts[key] = +el.value; if (out) out.textContent = fmt(+el.value); rebuild(); }; el.addEventListener('input', f); };
bind('#mirrorH', 'mirrorH', (v) => `${v.toFixed(2)} m`, () => interior.rebuild('mirror_4_sides'));
bind('#mirrorInset', 'mirrorInset', (v) => `${v.toFixed(2)} m`, () => interior.rebuild('mirror_4_sides'));
bind('#lightI', 'lightI', (v) => v.toFixed(1), () => interior.applyLight());
bind('#lightK', 'lightK', (v) => `${v} K`, () => interior.applyLight());
$('#mirrorMode').addEventListener('change', (e) => { interior.opts.mirrorMode = e.target.value; interior.rebuild('mirror_4_sides'); toast(e.target.value === 'reflector' ? '실시간 반사: 면당 1회 추가 렌더 (4면=4회). 모바일에선 환경맵 권장' : '환경맵 반사: 가볍지만 주변이 정확히 비치진 않음'); });

// ---- 기둥 선택 → 거울 대상 변경
function setCentral(id, status) {
  interior.opts.central = id; meta.central_wide_column = id; viewer.updateHighlight(); interior.rebuild('mirror_4_sides'); interior.rebuild('molding');
}
// 12/12: 예전 버전이 이 브라우저에 저장해 둔 기둥 선택(kobe3d.central)은 쓰지 않는다 — 고르는 화면이 없어진 뒤에도 남아, 철거한 얇은 기둥 자리에 '거울 기둥' 표시가 서 있었다
try { localStorage.removeItem('kobe3d.central'); } catch {}
setCentral(meta.central_wide_column, `(${meta.central_wide_column_status || 'inferred'})`);
const canvas = $('#c'); let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
// 소품(편집 중에는 위치 핀도): 짧게 누르면 선택, 길게 누르면 손가락을 따라 이동 — 화면 회전보다 먼저 잡아야 해서 capture 단계
(canvas.parentElement || document).addEventListener('pointerdown', (e) => { if (e.target === canvas && editor && e.isPrimary && (viewer.mode === 'reconstructed' || viewer.mode === 'interior') && !editor.placing && !editor.measuring) { const g = editor.dragTargetAt(e); if (g && !editor.doorAt(e)) editor.beginDrag(g, e); /* 보기 모드에서 레지(보조판)를 누르면 끌기 대신 판 토글 */ } else if (!e.isPrimary && editor?.drag && !editor.drag.active) editor.cancelDrag(); }, { capture: true });   // 두 손가락(확대)이면 취소
window.addEventListener('pointermove', (e) => { if (editor?.drag && e.isPrimary) editor.dragMove(e); });
const finishDrag = (e) => { if (!editor?.drag) return false; editor.endDrag(e); viewer.controls.enabled = true; downAt = null; return true; };
window.addEventListener('pointerup', finishDrag); window.addEventListener('pointercancel', finishDrag);
canvas.addEventListener('pointerup', (e) => {
  if (finishDrag(e)) return;
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; downAt = null;
  if (editor && (viewer.mode === 'reconstructed' || viewer.mode === 'interior') && !editor.placing && !editor.measuring) {   // 문을 누르면 열고 닫기
    const door = editor.doorAt(e); if (door) { const open = editor.toggleDoor(door); const sw = door.userData.swing, curtain = sw.kind === 'scale'; toast(curtain ? `${sw.label || '커튼'} ${open ? '걷힘' : '쳐짐'}` : sw.prop ? `${sw.label} ${open ? `올림 — 상판 ${sw.ext || 0.8} m 연장` : '내림'}` : `${door.name === 'stall_door_leaf' ? '양변기 칸 문' : '화장실 문'} ${open ? '열림' : '닫힘'}`); return; }
  }
  if (editor && editor.enabled && (viewer.mode === 'reconstructed' || viewer.mode === 'interior')) { editor.onClick(e); return; }
});

// ---- 내보내기 (복원 모델 + 인테리어 A안 → interior_A.glb)
$('#exportGlb').addEventListener('click', () => {
  const g = new THREE.Group(); const recon = viewer.loaded.reconstructed; if (recon) g.add(recon.clone(true));
  const int = interior.root.clone(true); int.traverse((o) => { if (o.isSpotLight || o.name === 'mirror' && o.isReflector) o.removeFromParent?.(); }); g.add(int);
  new GLTFExporter().parse(g, (buf) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' })); a.download = 'interior_A.glb'; a.click(); toast('interior_A.glb 다운로드'); },
    (err) => showError('GLB 내보내기 실패: ' + err?.message), { binary: true, onlyVisible: true });
});

// ---- 치수 텍스트
(function dims() {
  const b = meta.bounds_world_m; if (!b) return; const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
  const els = meta.elements || [];
  $('#dimsText').innerHTML = `가로 ${w.toFixed(2)} m × 세로 ${d.toFixed(2)} m × 천장고 ${(meta.ceiling_height_m || 0).toFixed(2)} m <span class="hint">(${meta.ceiling_height_status || '?'})</span><br>` +
    `외벽 ${els.filter((e) => e.type === 'wall').length} · 넓은 기둥 ${els.filter((e) => e.type === 'wide_column').length} · 얇은 기둥 ${els.filter((e) => e.type === 'thin_column').length} · 창/문 후보 ${els.filter((e) => e.type === 'wall').reduce((n, e) => n + e.openings.length, 0)} · 설비 후보 ${els.filter((e) => e.type === 'fixture_candidate').length}<br>` +
    `체어레일 ${meta.chair_rail_height_m} m (${meta.chair_rail_status || '?'}) · 걸레받이 ${meta.baseboard_height_m} m (${meta.baseboard_status || '?'})<br>` +
    `원본: ${meta.source_file || '?'} · 단위 ${meta.unit_guess || '?'} · 정렬 회전 ${(meta.wall_yaw_deg ?? 0).toFixed(1)}°`;
})();

// ---- 시작
let startMode = 'interior'; try { startMode = localStorage.getItem('kobe3d.mode') || 'interior'; } catch {}
setMode(startMode);
// 시작 시점: 방 안 눈높이(메인 북마크) — 바깥에서 닫힌 상자만 보이는 것을 방지
{ const m = viewer.bookmarks[0]; viewer.camera.position.set(...m.pos); viewer.controls.target.set(...m.tgt); viewer.controls.update(); }
viewer.onLoading = (busy, name) => { const el = $('#loading'); if (!window.__viewerReady) return; el.classList.toggle('hidden', !busy); if (busy) el.querySelector('span').textContent = (name === 'original' ? '원본 스캔' : name === 'cleaned' ? '노이즈 정리 스캔' : '모델') + ' 불러오는 중…'; };
let lostTimer = null;
viewer.onContextLost = () => { const el = $('#loading'); el.classList.remove('hidden'); el.querySelector('span').textContent = '화면을 다시 불러오는 중… (기기 메모리 부족)'; clearTimeout(lostTimer); lostTimer = setTimeout(() => location.reload(), 2500); };
viewer.onContextRestored = () => { clearTimeout(lostTimer); location.reload(); };   // 복구 경로가 기기마다 불안정 — 새로고침이 가장 확실(디자인은 저장됨)
viewer.loadAll().then((loaded) => {
  $('#loading').classList.add('hidden');
  const ok = Object.keys(loaded); if (!ok.length) showError('불러온 모델이 없습니다. 위 오류를 확인하세요.');
  else if (!loaded.reconstructed) showError('reconstructed_room.glb 가 없어 ③④ 모드가 비어 있습니다.');
  editor = new Editor(viewer, interior, store, toast); window.__editor = editor; setupEditorUI();
  editor.setModelVisible(viewer.mode === 'reconstructed' || viewer.mode === 'interior');
  window.__viewerReady = true; window.__loadedModels = ok;
});

// ---- 편집기 UI
function refreshBookmarks() { viewer.bookmarks = viewer.computeBookmarks(); const box = $('#bookmarks'); box.innerHTML = ''; for (const b of viewer.bookmarks) { const btn = document.createElement('button'); btn.textContent = b.name; btn.addEventListener('click', () => viewer.goBookmark(b)); box.appendChild(btn); } }
function setupEditorUI() {
  editor.onLandmarks = refreshBookmarks; editor.renderChips(); editor.renderInspector();
  const curProp = () => { const sel = editor.selected; return sel?.kind === 'prop' ? store.design.props.find((x) => x.id === sel.id) : null; };
  $('#fabRotL').addEventListener('click', () => { const p = curProp(); if (p) editor.rotateProp(p, -15); });
  $('#fabRotR').addEventListener('click', () => { const p = curProp(); if (p) editor.rotateProp(p, 15); });
  $('#fabDup').addEventListener('click', () => { const p = curProp(); if (p) editor.duplicateProp(p); });
  $('#fabDel').addEventListener('click', () => { const sel = editor.selected; if (sel?.kind === 'prop') editor.deleteProp(sel.id); else if (sel?.kind === 'window') { store.removeWindow(sel.wall, sel.id); store.commit('window'); editor.renderChips(); editor.select(null); toast('창 삭제됨'); } });
  $('#fabClose').addEventListener('click', () => editor.select(null));
  // 벽 소품(간판·거울) 미세 조정: 벽면 따라 2 cm 씩, 크기 5 % 씩, 원위치, 간판 조명 색
  for (const [id, du, dv, ds] of [['fabL', -0.02, 0, 0], ['fabR', 0.02, 0, 0], ['fabU', 0, 0.02, 0], ['fabD', 0, -0.02, 0], ['fabSm', 0, 0, -0.05], ['fabLg', 0, 0, 0.05]]) $('#' + id).addEventListener('click', () => { const p = curProp(); if (p) editor.nudgeWallProp(p, du, dv, ds); });
  $('#fabHome').addEventListener('click', () => { const p = curProp(); if (p) editor.resetWallProp(p); });
  $('#fabLight').addEventListener('click', () => { const p = curProp(); if (!p) return; p.light = p.light === 'white' ? 'warm' : 'white'; store.commit('prop'); editor.updateFab(); toast(p.light === 'white' ? '간판 조명: 흰색(글씨 앞면이 빛남)' : '간판 조명: 전구색(글씨 뒤에서 빛남)'); });
  $('#fabPanel').addEventListener('click', () => { const p = curProp(); if (!p) return; p.mount = p.mount === 'panel' ? 'box' : p.mount === 'box' ? 'wood' : p.mount === 'wood' ? 'wall' : 'panel'; store.commit('prop'); editor.updateFab(); toast(p.mount === 'panel' ? '간판: 투명 아크릴 판에 붙여서 다는 방식' : p.mount === 'box' ? '간판: 타공 박스 방식(검은 박스에 글자를 뚫어 안에서 빛남)' : p.mount === 'wood' ? '간판: 원목 현판(나무에 글자를 새김, 조명 없음)' : '간판: 글자를 벽에 하나씩 다는 방식'); });
  $('#fabWire').addEventListener('click', () => { const p = curProp(); if (!p) return; p.wire = !p.wire; store.commit('prop'); editor.updateFab(); });
  editor.wallHome = (p) => (p.type === 'halo_sign' ? { x: HALO_SIGN.x, y: HALO_SIGN.y, z: HALO_SIGN.z, scale: 1 } : null);
  $('#editMode').addEventListener('change', (e) => { editor.setEnabled(e.target.checked); if (e.target.checked && viewer.mode !== 'interior' && viewer.mode !== 'reconstructed') setMode('interior'); });
  $('#showLabels').addEventListener('change', (e) => editor.setLabels(e.target.checked));
  $('#showTileLabels').addEventListener('change', (e) => editor.setTileLabels(e.target.checked));
  $('#tourBtn').addEventListener('click', () => { if (editor.enabled) toast('편집 모드에서는 둘러보기를 쓸 수 없습니다 — 편집을 끝내고 누르세요'); else window.__startTour(); });
  $('#autoHide').checked = editor.autoHide; if (editor.autoHide) editor.runAutoHide();   // 기본 켬 — 끄거나 켠 상태를 기억
  $('#autoHide').addEventListener('change', (e) => editor.setAutoHide(e.target.checked));
  $('#showAll').addEventListener('click', () => { editor.showAll(); toast('모든 면 보이기'); });
  editor.renderHiddenChips();
  const bar = $('#propBar'); for (const [name, type] of PROP_TYPES) { const b = document.createElement('button'); b.textContent = name; b.addEventListener('click', () => { if (!editor.enabled) { $('#editMode').checked = true; editor.setEnabled(true); } editor.startPlacing(type); }); bar.appendChild(b); }
  $('#measureBtn').addEventListener('click', () => { if (!editor.enabled) { $('#editMode').checked = true; editor.setEnabled(true); } editor.startMeasure(); });
  $('#measureClear').addEventListener('click', () => editor.clearMeasures());
  $('#shotBtn').addEventListener('click', () => editor.screenshot());
  const saveState = () => { $('#undoBtn').disabled = !store.canUndo(); $('#redoBtn').disabled = !store.canRedo(); $('#revertBtn').disabled = !store.hasExplicit(); $('#saveState').textContent = tr('바꾸는 즉시 자동 저장 · 동기화됩니다(저장 버튼 불필요).') + tr(store.hasExplicit() ? (store.dirty ? ' 📌 저장본 이후 바뀐 내용 있음.' : ' 📌 지금 상태가 저장본입니다.') : ' 📌 저장본은 \'되돌아올 지점\'이 필요할 때만 만드세요.'); };
  store.onChange(saveState); saveState();
  $('#saveNow').addEventListener('click', () => { store.saveExplicit(); saveState(); toast('저장본을 만들었습니다 (디자인은 원래 자동 저장됨)'); });
  $('#undoBtn').addEventListener('click', () => { if (store.undo()) { editor.renderChips(); refreshBookmarks(); toast('되돌림'); } });
  $('#redoBtn').addEventListener('click', () => { if (store.redo()) { editor.renderChips(); refreshBookmarks(); toast('다시 실행'); } });
  $('#revertBtn').addEventListener('click', () => { if (store.revertToSaved()) { editor.renderChips(); refreshBookmarks(); toast('저장본으로 복원'); } });
  $('#resetWindows').addEventListener('click', () => { store.resetWindows(); editor.renderChips(); toast('창을 스캔 기본값으로 재설정'); });
  window.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'z' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); editor.renderChips(); } if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); store.saveExplicit(); saveState(); toast('저장됨'); } });
  // 디자인 안 A/B/C — 위쪽 바에서 전환
  const renderSlotBar = () => { const bar = $('#slotBar'); bar.innerHTML = ''; for (const sl of SLOTS) { if (ONLY_SLOT && sl !== ONLY_SLOT) continue; const b = document.createElement('button'); const has = store.hasSlot(sl); b.textContent = has ? `${sl}안` : `${sl}안 +`; b.className = (sl === store.active ? 'on' : '') + (has ? '' : ' empty'); b.title = has ? `${sl}안 열기` : `${sl}안 새로 만들기(지금 디자인 복사)`; b.addEventListener('click', () => switchTo(sl)); bar.appendChild(b); } };
  const switchTo = (sl) => { if (viewer.mode !== 'interior' && viewer.mode !== 'reconstructed') setMode('interior'); const r = store.switchSlot(sl); if (r === 'same') return; if (r === 'new') window.__sync?.touched(sl); editor.renderChips(); refreshBookmarks(); renderSlotBar(); saveState(); toast(r === 'new' ? `${sl}안을 새로 만들었습니다 (지금 디자인 복사)` : `${sl}안 열림`); };
  window.__switchSlot = switchTo;
  for (const sl of SLOTS) { const btn = $(`#copy${sl}`); btn.addEventListener('click', () => { if (sl === store.active) { toast(`지금 ${sl}안입니다`); return; } if (store.hasSlot(sl) && !btn.dataset.arm) { btn.dataset.arm = '1'; btn.textContent = `${sl}안 덮어쓰기? (다시 누름)`; setTimeout(() => { delete btn.dataset.arm; btn.textContent = `→ ${sl}안`; }, 4000); return; } delete btn.dataset.arm; btn.textContent = `→ ${sl}안`; store.copyTo(sl); window.__sync?.touched(sl); renderSlotBar(); toast(`지금 디자인을 ${sl}안으로 복사`); }); }
  // 보관 디자인 자동 채우기 + 버튼
  for (const p of PRESETS) { const flag = 'kobe3d.seed.' + p.id; let seeded = false; try { seeded = !!localStorage.getItem(flag); } catch {}
    if (p.seedSlot && !p.afterSync && !seeded && !store.hasSlot(p.seedSlot)) { store.putSlot(p.seedSlot, p.design); try { localStorage.setItem(flag, '1'); } catch {} } }
  // 동기화로 최신 C안을 받은 뒤 채우는 안(D안) — 비어 있을 때 한 번만
  // 이미 있는 안에 한 번만 더하는 수정(디자인 안에 표시가 남아 다른 기기에서 다시 하지 않음)
  const runPatches = (slot) => { for (const pt of PATCHES) { if (slot && pt.slot !== slot) continue; const d = store.getSlot(pt.slot); if (!d || (d.patches || []).includes(pt.id)) continue; const nd = pt.apply(d, store); nd.patches = [...(d.patches || []), pt.id]; store.putSlot(pt.slot, nd); window.__sync?.touched(pt.slot); if (pt.slot === store.active) { editor.renderChips(); } toast(pt.msg); } };
  const seedAfterSync = () => { for (const p of PRESETS) { if (!p.afterSync) continue; const flag = 'kobe3d.seed.' + p.id; let seeded = false; try { seeded = !!localStorage.getItem(flag); } catch {}
    if (!seeded && !store.hasSlot(p.seedSlot)) { store.putSlot(p.seedSlot, p.apply(p.base())); try { localStorage.setItem(flag, '1'); } catch {} window.__sync?.touched(p.seedSlot); renderSlotBar(); toast(`${p.seedSlot}안(${p.name.split(' (')[0]})을 만들었습니다 — 위쪽 ${p.seedSlot}안을 누르세요`); }
    runPatches(p.seedSlot); }   // 이 안의 수정을 끝낸 뒤 다음 안(E안은 D안을 바탕으로)
    runPatches(); if (ONLY_SLOT && store.hasSlot(ONLY_SLOT) && store.active !== ONLY_SLOT) switchTo(ONLY_SLOT); };
  for (const p of PRESETS) { const b = document.createElement('button'); b.className = 'ghost'; const label = p.apply ? `${tr(p.name)} → ${tr('지금 안에 더하기')}` : `${tr(p.name)} → ${tr('지금 안에 불러오기')}`; b.textContent = label;
    b.addEventListener('click', () => { if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = p.armText ? p.armText(store.active) : p.apply ? `지금 ${store.active}안에 코너를 더합니다(그 자리 소품은 치움). 다시 누르세요` : `지금 ${store.active}안을 덮어씁니다. 다시 누르세요`; setTimeout(() => { delete b.dataset.arm; b.textContent = label; }, 4000); return; }
      delete b.dataset.arm; b.textContent = label; store.putSlot(store.active, p.apply ? p.apply(store.design) : p.design); editor.renderChips(); refreshBookmarks(); toast(`${p.name}을 ${store.active}안에 불러옴`); });
    $('#presetList').appendChild(b); }
  // 12/21 사용자: 업체에게 주는 화면(ja.html · ja-f.html)에는 선택지를 주지 않는다 — 자재 색 탭 · 보관된 디자인 단추를 숨긴다(확정된 마감만 보임)
  if (ONLY_SLOT) { document.body.classList.add('contractor'); const pl = $('#presetList'); if (pl) { pl.style.display = 'none'; if (pl.previousElementSibling?.tagName === 'H3') pl.previousElementSibling.style.display = 'none'; } }
  // 자재 색 탭(12/20 사용자): 이번에 고른 벽지 · 몰드 색만 모아 둔 작은 창 — 누르면 바로 3D 에 반영(지금 안)
  { const matPanel = $('#matPanel'), matRows = $('#matRows');
    const swatch = (v) => (!v ? 'repeating-linear-gradient(45deg, #666 0 4px, #333 4px 8px)' : v.startsWith('tex:') ? `url(../assets/textures/${v.slice(4)}.jpg) center/cover` : v);
    const renderMaterials = () => { if (!matRows) return; matRows.innerHTML = '';
      for (const row of MATERIAL_ROWS) { const cur = getMaterial(store.design, row.id); const h = document.createElement('div'); h.className = 'matlabel'; h.textContent = tr(row.label); matRows.appendChild(h);
        const box = document.createElement('div'); box.className = 'matopts';
        for (const o of row.opts) { const b = document.createElement('button'); b.className = 'matopt' + (cur === o.v ? ' on' : ''); b.dataset.mat = row.id;
          if (typeof o.v === 'string') { const sw = document.createElement('i'); sw.style.background = swatch(o.sw ?? o.v); b.appendChild(sw); } b.appendChild(document.createTextNode(tr(o.name)));
          b.addEventListener('click', () => { if (getMaterial(store.design, row.id) === o.v) return; store.putSlot(store.active, setMaterial(store.design, row.id, o.v)); editor.renderChips(); renderMaterials(); }); box.appendChild(b); }
        matRows.appendChild(box); } };
    if (matPanel) { $('#matToggle').addEventListener('click', () => { matPanel.classList.toggle('hidden'); if (!matPanel.classList.contains('hidden')) $('#panel').classList.add('hidden'); renderMaterials(); });
      $('#panelToggle').addEventListener('click', () => matPanel.classList.add('hidden')); store.onChange(() => renderMaterials()); renderMaterials();
      // 화면 밝기 보정(이 기기만 · 디자인에는 저장하지 않음): 손에 든 견본과 화면 색을 맞춰 볼 때
      { const KEY = 'kobe3d_bright'; const BASE = viewer.renderer.toneMappingExposure; let pct = 100; try { const v = +localStorage.getItem(KEY); if (v >= 60 && v <= 115) pct = v; } catch {}
        const wrap = document.createElement('div'); wrap.className = 'matbright'; wrap.innerHTML = `<div class="matlabel">${tr('화면 밝기 보정 (이 기기만)')} <b id="brightVal"></b></div><input id="brightRange" type="range" min="60" max="115" step="5"><div class="hint">${tr('실제 견본을 화면 옆에 대고 비슷해질 때까지 낮추세요. 다른 사람 화면에는 영향이 없습니다.')}</div>`; matPanel.appendChild(wrap);
        const rng = wrap.querySelector('#brightRange'), val = wrap.querySelector('#brightVal'); const apply = () => { viewer.renderer.toneMappingExposure = BASE * pct / 100; rng.value = pct; val.textContent = pct + '%'; }; apply();
        rng.addEventListener('input', () => { pct = +rng.value; apply(); try { localStorage.setItem(KEY, String(pct)); } catch {} }); } } }
  // 공유 링크
  $('#shareLink').addEventListener('click', async () => {
    try { const code = await encodeDesign(store.design); const url = `${location.origin}${location.pathname}#d=${code}`; $('#shareUrl').value = url;
      try { await navigator.clipboard.writeText(url); toast(`${store.active}안 공유 링크 복사됨`); } catch { $('#shareUrl').select(); toast('아래 칸의 링크를 복사하세요'); } }
    catch (e) { toast('링크 만들기 실패: ' + e.message); } });
  $('#shareUrl').addEventListener('focus', (e) => e.target.select());
  const incoming = shareCodeFromHash();
  if (incoming) {
    decodeDesign(incoming).then((d) => {
      const banner = $('#shareBanner'); banner.hidden = false;
      banner.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const to = b.dataset.to; banner.hidden = true; history.replaceState(null, '', location.pathname + location.search);
        if (!to) return; store.putSlot(to, d); window.__sync?.touched(to); switchTo(to); if (store.active === to) { editor.renderChips(); refreshBookmarks(); } renderSlotBar(); toast(`링크 디자인을 ${to}안에 넣었습니다`);
      }));
    }).catch((e) => toast('공유 링크를 읽지 못했습니다: ' + e.message));
  }
  window.__share = { encodeDesign, decodeDesign };
  renderSlotBar();
  // ---- 기기 간 자동 동기화
  const SYNC_TEXT = { off: '꺼짐', idle: '연결 중', ok: '동기화됨', pending: '저장 대기', pushing: '올리는 중…', offline: '오프라인', auth: '비밀번호 확인' };
  const sync = new Sync(store, {
    onApplied: (slot) => { renderSlotBar(); if (slot === store.active) { editor.renderChips(); refreshBookmarks(); saveState(); } },
    onStatus: (st, detail) => { const pill = $('#syncPill'); pill.hidden = st === 'off'; pill.className = 'syncpill ' + st; pill.textContent = '☁ ' + tr(SYNC_TEXT[st]);
      $('#syncState').textContent = tr(SYNC_TEXT[st]) + (detail ? ` — ${tr(detail)}` : '') + (st === 'ok' && sync.lastSync ? ` · ${sync.lastSync.toLocaleTimeString()}` : ''); },
  });
  window.__sync = sync;
  $('#syncUrl').value = sync.cfg.url || DEFAULT_SYNC_URL; if (sync.cfg.token) $('#syncToken').value = sync.cfg.token;
  $('#syncConnect').addEventListener('click', async () => { const tok = $('#syncToken').value; if (tok.trim().length < 8) { toast('비밀번호는 8자 이상'); return; } const ok = await sync.connect($('#syncUrl').value, tok); toast(ok ? '동기화 연결됨' : '연결 실패 — 주소·비밀번호를 확인하세요'); });
  $('#syncNow').addEventListener('click', async () => { const ok = await sync.pull(); toast(ok ? '최신으로 맞춤' : '연결 실패'); });
  $('#syncOff').addEventListener('click', () => { sync.disconnect(); $('#syncToken').value = ''; toast('동기화 끔 (이 기기에는 그대로 남아 있습니다)'); });
  if (sync.enabled) { sync.setStatus('idle'); Promise.resolve(sync.pull()).catch(() => {}).finally(seedAfterSync); } else { sync.setStatus('off'); seedAfterSync(); }
  // 주방 입구 막기
  const cbox = $('#closureBoxes'); const closeCbs = [];
  for (const c of meta.closures || []) { const l = document.createElement('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'close_' + c.id; l.append(cb, ' ' + (c.label || c.id)); cbox.appendChild(l); closeCbs.push([c, cb]);
    cb.addEventListener('change', () => { store.setClosure(c.id, cb.checked); store.commit('closure'); toast(cb.checked ? `${c.label || c.id} — 벽을 세웠습니다 (벽을 눌러 칠·띠 설정)` : `${c.label || c.id} — 벽을 없앴습니다`); }); }
  // 신설 벽 위 격자(欄間) 살 방향 — 세로(기본) / 가로
  { const l = document.createElement('label'); l.innerHTML = `${tr('신설 벽 위 격자 살')} <select id="slatStyle"><option value="v">${tr('세로 살 (기본)')}</option><option value="h">${tr('가로 살 2단')}</option></select>`; cbox.appendChild(l);
    const sel = l.querySelector('select'); sel.addEventListener('change', () => { store.design.slatStyle = sel.value; store.commit('closure'); toast(sel.value === 'h' ? '격자를 가로 살로 바꿨습니다' : '격자를 세로 살로 바꿨습니다'); }); store.onChange(() => { sel.value = store.design.slatStyle || 'v'; }); sel.value = store.design.slatStyle || 'v'; }
  const syncClose = () => { for (const [c, cb] of closeCbs) cb.checked = !!store.design.closures?.[c.id]; }; syncClose(); store.onChange(syncClose);
  $('#exportDesign').addEventListener('click', async () => { const j = store.exportJSON(); $('#designJson').value = j; try { await navigator.clipboard.writeText(j); toast('디자인 JSON 복사됨 (아래 칸에도 표시)'); } catch { toast('아래 칸의 JSON 을 복사하세요'); } });
  $('#importDesign').addEventListener('click', () => { try { store.importJSON($('#designJson').value); editor.renderChips(); refreshBookmarks(); toast('디자인 불러옴'); } catch (e) { toast('불러오기 실패: ' + e.message); } });
  $('#resetDesign').addEventListener('click', () => { if ($('#resetDesign').dataset.arm) { store.reset(); editor.renderChips(); refreshBookmarks(); toast('초기화됨'); delete $('#resetDesign').dataset.arm; $('#resetDesign').textContent = '디자인 초기화'; } else { $('#resetDesign').dataset.arm = '1'; $('#resetDesign').textContent = '정말 초기화? (다시 클릭)'; setTimeout(() => { delete $('#resetDesign').dataset.arm; $('#resetDesign').textContent = '디자인 초기화'; }, 4000); } });
  window.addEventListener('keydown', (e) => { if (!editor.enabled) return; if (e.key === 'Delete' || e.key === 'Backspace') { const s = editor.selected; if (s?.kind === 'prop' && document.activeElement.tagName !== 'INPUT') { store.removeProp(s.id); store.commit('prop'); editor.select(null); } } if (e.key === 'Escape') { editor.placing = null; $('#placingHint').textContent = ''; editor.select(null); } });
  // 레이어 토글에 창/소품 추가
  $('#toggleWindows').addEventListener('change', (e) => { editor.windows.visible = e.target.checked; });
  $('#toggleProps').addEventListener('change', (e) => { editor.props.visible = e.target.checked; });
}
