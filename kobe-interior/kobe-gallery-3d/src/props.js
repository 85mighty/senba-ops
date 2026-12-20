// 소품·창·커튼 절차 생성. 모든 소품은 원점이 바닥 중심, +Z 가 정면.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tr } from './i18n.js';
import { REAL_COLORS } from './design.js';
// 레지 앞면 벽지(12/20): size = 견본 그림 한 장의 실제 크기 추정(m), tint = 화면에서 견본 색으로 보이게 하는 보정
export const REGISTER_FRONT_WP = { lv2269: { code: 'Lilycolor LV-2269', file: 'reg_lv2269.jpg', size: [0.3, 0.3], tint: [1.694, 2.026, 2.4] } };
import { SIGN_UPM, SIGN_GLYPHS } from './sign_glyphs.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const cyl = (r0, r1, h, mat, x = 0, y = 0, z = 0, seg = 14) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(x, y, z); return m; };
const WOOD = 0xb08a5a, DARK = 0x2a2a2a, CANVAS = 0xf4f1ea;
// 작은 글씨 판(캔버스 텍스처) — 서랍 안내 문구 등
function labelPlate(text, w, h, bg = '#2b2118', fg = '#e9d9b6') {
  text = tr(text);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(8, 8, cv.width - 16, cv.height - 16);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; const lines = text.split('\n'); const fs = Math.min(cv.height / (lines.length + 0.8), 64);
  c.font = `600 ${fs}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`; lines.forEach((t, i) => c.fillText(t, cv.width / 2, cv.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
}
// 라탄(등나무) 바구니 — 앞면 손잡이 구멍
function basket(w, h, d, x, y, z) {
  const g = new THREE.Group(); const rat = std(0xc9a46c, { roughness: 0.95 }); g.add(box(w, h, d, rat));
  for (let i = 1; i < 6; i++) g.add(box(w + 0.002, 0.004, d + 0.002, std(0xa8854f), 0, -h / 2 + (h * i) / 6, 0));
  g.add(box(w * 0.32, h * 0.18, 0.004, std(0x4a3a26), 0, h * 0.25, d / 2 + 0.002)); g.position.set(x, y, z); return g;
}

// 2인 세트가 실제로 차지하는 공간(사용자 지정 11/08): 보드 뒤 ~ 사람 뒤까지 세로 1.935 m, 가로 2.657 m. 보드 뒤(벽 쪽) = 로컬 z −0.05
export const COUPLE_ZONE = { w: 2.657, d: 1.935, back: -0.05 };
export const REGISTER_LEAF = { open: false };   // 레지 보조 상판 상태(화면 안에서 유지, 디자인에는 저장 안 함)
function zoneOutline(w, d, z0, text) {
  const g = new THREE.Group(); g.name = 'zone';
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  fill.rotation.x = -Math.PI / 2; fill.position.set(0, 0.021, z0 + d / 2); g.add(fill);
  const pts = [[-w / 2, z0], [w / 2, z0], [w / 2, z0 + d], [-w / 2, z0 + d], [-w / 2, z0]].map(([x, z]) => new THREE.Vector3(x, 0.024, z));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0x4fd8ff, dashSize: 0.08, gapSize: 0.05 })); line.computeLineDistances(); g.add(line);
  const lp = labelPlate(text, 0.9, 0.11, '#0f2a33', '#9fe9ff'); lp.rotation.x = -Math.PI / 2; lp.position.set(0, 0.026, z0 + d - 0.12); g.add(lp);
  g.traverse((o) => { o.userData.zone = true; }); return g;
}

// 의자에 앉은 사람(키 1.67 m · 68 kg 남자 기준 앉은 치수): 원점 = 바닥·몸통 중심, +Z 가 정면. S = 의자 좌면 높이
// 앉은키 0.89(머리 끝 S + 0.89) · 어깨 S + 0.57 · 허벅지 윗면 S + 0.145 · 엉덩이 뒤 ~ 무릎 앞 0.57 · 어깨 폭 0.44 · 몸통 두께 0.22
function seatedPerson(S = 0.44) {
  const g = new THREE.Group(); g.name = 'register_staff';
  const skin = std(0xd9a57e, { roughness: 0.8 }), shirt = std(0x3d5a80, { roughness: 0.85 }), pants = std(0x23262b, { roughness: 0.85 }), shoe = std(0x111111, { roughness: 0.6 }), hair = std(0x1b1b1b, { roughness: 0.9 });
  const limb = (a, b, r, mat, name) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); if (name) m.name = name; g.add(m); return m; };
  const ball = (r, mat, x, y, z, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.position.set(x, y, z); m.scale.set(1, sy, sz); g.add(m); return m; };
  g.add(box(0.34, 0.15, 0.24, pants, 0, S + 0.075, 0));                                               // 골반(엉덩이 폭 0.34)
  { const t = cyl(0.17, 0.165, 0.42, shirt, 0, S + 0.36, 0, 18); t.scale.set(1.1, 1, 0.65); g.add(t); }   // 몸통(폭 0.37 · 두께 0.22)
  g.add(cyl(0.048, 0.05, 0.07, skin, 0, S + 0.605, 0.005));                                           // 목
  ball(0.095, skin, 0, S + 0.775, 0.02, 1.2, 1.05).name = 'register_staff_head';                      // 머리(끝 S + 0.889)
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.099, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hair); h.position.set(0, S + 0.79, 0.012); h.scale.set(1.03, 1.2, 1.08); h.rotation.x = -0.5; g.add(h); }   // 머리카락(뒤로 기울여 이마가 보이게)
  for (const sx of [-1, 1]) {
    ball(0.055, shirt, sx * 0.165, S + 0.54, 0);                                                      // 어깨(폭 0.44)
    const K = [sx * 0.1, S + 0.07, 0.39];
    limb([sx * 0.09, S + 0.07, 0], K, 0.075, pants, 'register_staff_thigh'); ball(0.068, pants, ...K);   // 허벅지(윗면 S + 0.145) · 무릎
    limb(K, [sx * 0.1, 0.08, 0.41], 0.05, pants); g.add(box(0.095, 0.07, 0.26, shoe, sx * 0.1, 0.035, 0.47));   // 종아리 · 신발
    const E = [sx * 0.24, S + 0.25, -0.06], Wr = [sx * 0.12, S + 0.175, 0.15];
    limb([sx * 0.2, S + 0.53, 0], E, 0.042, shirt); limb(E, Wr, 0.036, skin); ball(0.04, skin, Wr[0], Wr[1], Wr[2] + 0.03, 0.6);   // 팔(손은 허벅지 위)
  }
  return g;
}

// 벽에 붙는 소품(간판·거울): 끌면 벽면 위에서만 움직이고(좌우·위아래), 크기 배율이 적용된다
export const WALL_MOUNT = new Set(['halo_sign', 'brand_sign', 'round_mirror', 'oval_mirror']);
export function buildProp(p) {
  const g = new THREE.Group(); g.name = 'prop'; g.userData.prop = p;
  const c = p.color ? new THREE.Color(p.color) : null; const wood = std(c || WOOD); const dark = std(c || DARK);
  switch (p.type) {
    case 'easel': case 'easel_canvas': {
      // 삼각 이젤: 다리는 위(꼭지점)에서 모이고 아래에서 벌어진다. 앞다리 2 + 뒷다리 1, 캔버스는 앞다리에 기대 살짝 뒤로 눕는다.
      const legMat = std(c || WOOD); const h = 1.75; const spread = 0.26;
      for (const [x, z, rz, rx] of [[-spread / 2, 0.06, -0.15, -0.06], [spread / 2, 0.06, 0.15, -0.06], [0, -0.3, 0, 0.36]]) {
        const l = cyl(0.014, 0.018, h, legMat, 0, h / 2, 0); l.rotation.set(rx, 0, rz); l.position.set(x, h / 2, z); g.add(l);
      }
      g.add(box(0.5, 0.03, 0.06, legMat, 0, 0.72, 0.1)); g.add(box(0.44, 0.025, 0.05, legMat, 0, 1.3, 0.03));
      if (p.type === 'easel_canvas') { const cv = box(0.5, 0.65, 0.03, std(CANVAS), 0, 1.07, 0.13); cv.rotation.x = -0.1; g.add(cv); const fr = box(0.54, 0.69, 0.02, std(0xd9c7a3), 0, 1.07, 0.12); fr.rotation.x = -0.1; g.add(fr); }
      break;
    }
    case 'chair': {   // 검은 철제 의자 (센바 세팅)
      const m = std(c || 0x1e1e1e, { metalness: 0.3, roughness: 0.6 });
      g.add(box(0.42, 0.02, 0.42, m, 0, 0.45, 0)); g.add(box(0.42, 0.4, 0.02, m, 0, 0.75, -0.2));
      for (const [dx, dz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) g.add(cyl(0.012, 0.012, 0.45, m, dx, 0.225, dz, 8));
      break;
    }
    case 'cart': {    // 3단 물감 카트
      const m = std(c || 0x1e1e1e, { metalness: 0.3, roughness: 0.6 });
      for (const y of [0.12, 0.42, 0.72]) g.add(box(0.45, 0.08, 0.35, m, 0, y, 0));
      for (const [dx, dz] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) g.add(cyl(0.008, 0.008, 0.8, m, dx, 0.4, dz, 8));
      for (let i = 0; i < 5; i++) g.add(cyl(0.025, 0.025, 0.12, std([0xffffff, 0xd94040, 0x3a6fd9, 0xf2c330, 0x3fa34d][i]), -0.15 + i * 0.075, 0.82, 0, 8));
      break;
    }
    case 'board': case 'couple_set': {
      // 센바 작업 보드(이젤): 실물 가로 60 cm(11/30 실측) × 높이 약 130 cm 합판 보드(크라프트색)에 물감 묻은 짙은 틀, 낮은 받침에 기대어 벽에 비스듬히 세움
      const BW = 0.6, SETW = 1.71, bx = SETW / 2 - BW / 2;   // 2인 세트: 이젤 한 쌍 + 가운데 테이블(카트)의 바깥~바깥 가로 1.71 m(11/30 실측) → 이젤 중심 ±0.555, 사이 0.51 에 카트(폭 0.45)
      const mkBoard = (x) => { const b = new THREE.Group(); const fr = box(BW, 1.3, 0.035, std(0x3a4654, { roughness: 0.9 })); const face = box(BW - 0.12, 1.14, 0.01, std(0xc9a06a, { roughness: 0.95 }), 0, 0, 0.02);
        b.add(fr, face); b.add(box(BW - 0.12, 0.02, 0.012, std(0x5a6a7a), 0, 0.2, 0.025)); b.add(box(BW - 0.12, 0.02, 0.012, std(0x5a6a7a), 0, -0.25, 0.025));
        b.position.set(x, 0.72, 0); b.rotation.x = -0.14;                                    // 뒤로 8° 기댐
        const stand = box(BW - 0.1, 0.05, 0.5, std(c || 0x5a3e28), x, 0.025, 0.2); g.add(stand); g.add(box(0.06, 0.5, 0.05, std(c || 0x5a3e28), x - (BW / 2 - 0.1), 0.25, 0.15)); g.add(box(0.06, 0.5, 0.05, std(c || 0x5a3e28), x + (BW / 2 - 0.1), 0.25, 0.15));
        return b; };
      if (p.type === 'board') g.add(mkBoard(0));
      else {
        g.add(mkBoard(-bx)); g.add(mkBoard(bx));
        for (const [x, z, r] of [[-bx, 0.8, 0.1], [bx, 0.8, -0.1]]) { const ch = buildProp({ id: p.id, type: 'chair', x, z, rot: Math.PI + r, scale: 1, color: null }); ch.name = 'sub'; g.add(ch); }
        const cart = buildProp({ id: p.id, type: 'cart', x: 0, z: 0.22, rot: 0, scale: 1, color: null }); cart.name = 'sub'; g.add(cart);   // 테이블(카트)은 두 이젤 사이
        g.add(zoneOutline(COUPLE_ZONE.w, COUPLE_ZONE.d, COUPLE_ZONE.back, '2인 세트 공간 2.657 × 1.935 m'));
        if (p.spot) {   // 체험 스폿 번호(11/11): 바닥 표지판 + 앞 오른쪽 모서리에 작은 번호 스탠드
          const num = '①②③④⑤⑥⑦⑧⑨'[p.spot - 1] || String(p.spot); const zf = COUPLE_ZONE.back + COUPLE_ZONE.d;
          const fl = labelPlate(`체험 스폿 ${num}`, 0.9, 0.26, '#1f1a14', '#ffd27a'); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.028, zf - 0.45); g.add(fl);
          const post = cyl(0.012, 0.012, 0.95, std(0x2a2a2a), COUPLE_ZONE.w / 2 - 0.15, 0.475, zf - 0.15); g.add(post); g.add(cyl(0.09, 0.09, 0.012, std(0x2a2a2a), COUPLE_ZONE.w / 2 - 0.15, 0.006, zf - 0.15));
          const sp = labelPlate(num, 0.22, 0.22, '#1f1a14', '#ffd27a'); sp.position.set(COUPLE_ZONE.w / 2 - 0.15, 1.05, zf - 0.15); sp.rotation.y = Math.PI; g.add(sp);
        }
      }
      break;
    }
    case 'table': { g.add(box(1.2, 0.04, 0.75, std(c || 0xdccbb0), 0, 0.72, 0)); for (const [dx, dz] of [[-0.55, -0.32], [0.55, -0.32], [-0.55, 0.32], [0.55, 0.32]]) g.add(cyl(0.02, 0.02, 0.7, dark, dx, 0.35, dz)); break; }
    case 'stool': { g.add(cyl(0.17, 0.17, 0.06, std(c || 0x3a3a3a), 0, 0.43, 0)); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; g.add(cyl(0.012, 0.012, 0.42, dark, Math.cos(a) * 0.12, 0.21, Math.sin(a) * 0.12)); } break; }
    case 'bench': { g.add(box(1.4, 0.06, 0.4, std(c || 0x8b6b48), 0, 0.42, 0)); g.add(box(0.06, 0.4, 0.36, dark, -0.6, 0.2, 0)); g.add(box(0.06, 0.4, 0.36, dark, 0.6, 0.2, 0)); break; }
    case 'pedestal': { g.add(box(0.4, 1.0, 0.4, std(c || 0xf1efe9), 0, 0.5, 0)); g.add(box(0.42, 0.02, 0.42, std(0x2a2a2a), 0, 1.01, 0)); break; }
    case 'plant': { g.add(cyl(0.16, 0.13, 0.3, std(c || 0x6b5a4a), 0, 0.15, 0)); for (let i = 0; i < 7; i++) { const a = i * 0.9; const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7, 6), std(0x4f7a46)); leaf.position.set(Math.cos(a) * 0.1, 0.6, Math.sin(a) * 0.1); leaf.rotation.z = Math.cos(a) * 0.5; leaf.rotation.x = Math.sin(a) * 0.5; g.add(leaf); } break; }
    case 'partition': { g.add(box(1.2, 1.8, 0.04, std(c || 0xe9e4da), 0, 0.9, 0)); g.add(box(1.24, 0.04, 0.3, dark, 0, 0.02, 0)); break; }
    case 'rug': { const r = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.4), std(c || 0x8a5a4a, { side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = 0.006; g.add(r); break; }
    case 'counter': { g.add(box(1.6, 1.0, 0.6, std(c || 0x3b3b3b), 0, 0.5, 0)); g.add(box(1.7, 0.04, 0.7, std(0xd9c7a3), 0, 1.02, 0)); break; }
    case 'sign': { g.add(cyl(0.18, 0.18, 0.02, dark, 0, 0.01, 0)); g.add(cyl(0.012, 0.012, 1.3, dark, 0, 0.65, 0)); g.add(box(0.5, 0.35, 0.02, std(c || 0xf3f1ec), 0, 1.35, 0)); break; }
    case 'pendant': { g.add(cyl(0.004, 0.004, 1.0, dark, 0, 1.9, 0)); const sh = cyl(0.12, 0.2, 0.22, std(c || 0x1c1c1c, { side: THREE.DoubleSide }), 0, 1.35, 0); g.add(sh); const l = new THREE.PointLight(0xffd9b0, 2.5, 4, 1.5); l.position.set(0, 1.3, 0); g.add(l); break; }
    case 'sideboard': {
      // 이케아 느낌 사이드보드(약 160×45×85 cm): 오크 상판·몰딩, 검은 철제 틀 유리문 4짝 + 라탄 바구니, 위쪽 서랍 2개는 살짝 열어
      // 왼쪽 = 소데커버(팔토시), 오른쪽 = 베레모 — 손님이 꺼내 쓰는 서랍. 앞에 안내 문구 판
      const oak = std(c || 0x9b7650, { roughness: 0.6 }), oakD = std(0x7a5a3a, { roughness: 0.65 }), iron = std(0x1d1d1d, { metalness: 0.5, roughness: 0.45 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x9fb0a8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false });
      const W = 1.6, D = 0.45, H = 0.86;
      g.add(box(W, 0.08, D - 0.04, oakD, 0, 0.04, -0.01));                                             // 받침
      g.add(box(0.03, H - 0.12, D, oak, -W / 2 + 0.015, 0.08 + (H - 0.12) / 2, 0)); g.add(box(0.03, H - 0.12, D, oak, W / 2 - 0.015, 0.08 + (H - 0.12) / 2, 0));
      g.add(box(W, H - 0.12, 0.02, oakD, 0, 0.08 + (H - 0.12) / 2, -D / 2 + 0.01)); g.add(box(0.025, H - 0.12, D - 0.03, oak, 0, 0.08 + (H - 0.12) / 2, 0));
      g.add(box(W - 0.06, 0.02, D - 0.04, oak, 0, 0.09, 0)); g.add(box(W - 0.06, 0.02, D - 0.04, oak, 0, 0.36, 0)); g.add(box(W - 0.06, 0.02, D - 0.04, oak, 0, 0.62, 0));
      g.add(box(W + 0.06, 0.035, D + 0.04, oak, 0, H - 0.02, 0.005)); g.add(box(W + 0.03, 0.02, D + 0.02, oakD, 0, H - 0.045, 0.005));   // 상판 + 몰딩
      // 유리문 4짝 (검은 틀) — 아래 두 칸에 라탄 바구니
      const dw = (W - 0.06) / 4, y0 = 0.1, y1 = 0.63, fz = D / 2 + 0.005;
      for (let i = 0; i < 4; i++) { const cx = -W / 2 + 0.03 + dw * (i + 0.5); const dg = new THREE.Group(); dg.position.set(cx, (y0 + y1) / 2, fz);
        dg.add(box(dw - 0.01, y1 - y0, 0.004, glass)); for (const sx of [-1, 1]) dg.add(box(0.018, y1 - y0, 0.02, iron, sx * (dw / 2 - 0.014), 0, 0)); for (const sy of [-1, 1]) dg.add(box(dw - 0.01, 0.018, 0.02, iron, 0, sy * ((y1 - y0) / 2 - 0.009), 0));
        dg.add(box(0.012, 0.12, 0.02, iron, (i % 2 === 0 ? 1 : -1) * (dw / 2 - 0.05), 0.02, 0.02)); g.add(dg);
        g.add(basket(dw - 0.08, 0.22, D - 0.12, cx, 0.21, -0.02)); if (i !== 2) g.add(basket(dw - 0.08, 0.2, D - 0.12, cx, 0.47, -0.02)); else { const vs = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), std(0xf3f1ec, { roughness: 0.3 })); vs.scale.y = 1.2; vs.position.set(cx, 0.48, -0.02); g.add(vs); } }
      // 위 서랍 2개(유리문 위) — 살짝 열려 안이 보인다
      const dh = 0.15, dy = 0.71, open = 0.16, half = (W - 0.06) / 2;
      for (const side of [-1, 1]) {
        const cx = side * half / 2; const dr = new THREE.Group(); dr.position.set(cx, dy, open);
        dr.add(box(half - 0.02, dh, 0.025, oak, 0, 0, D / 2)); dr.add(box(0.16, 0.014, 0.02, iron, 0, 0.02, D / 2 + 0.02));       // 앞판 + 손잡이
        dr.add(box(half - 0.06, 0.012, D - 0.06, oakD, 0, -dh / 2 + 0.01, 0)); for (const sx of [-1, 1]) dr.add(box(0.012, dh - 0.03, D - 0.06, oakD, sx * (half / 2 - 0.03), -0.01, 0));
        if (side < 0) {   // 소데커버(팔토시): 말아 둔 천 원통
          const cols = [0x1f2a3a, 0x2d2d2d, 0x6b4a33, 0x1f2a3a, 0x3d4b3a, 0x2d2d2d];
          cols.forEach((col, k) => { const t = cyl(0.035, 0.035, 0.26, std(col, { roughness: 0.95 }), -half / 2 + 0.1 + (k % 3) * 0.2, -dh / 2 + 0.05 + Math.floor(k / 3) * 0.06, 0); t.rotation.x = Math.PI / 2; dr.add(t); });
        } else {          // 베레모: 납작한 원형 모자 겹쳐 쌓기
          const cols = [0x8f1d22, 0x1c1c1c, 0xcdb79a, 0x2f4a3f, 0x8f1d22, 0x1c1c1c];
          cols.forEach((col, k) => { const b = cyl(0.11, 0.1, 0.035, std(col, { roughness: 0.95 }), -half / 2 + 0.15 + (k % 3) * 0.2, -dh / 2 + 0.035 + Math.floor(k / 3) * 0.035, 0.01 * (k % 2), 18); b.scale.z = 0.9; dr.add(b); dr.add(cyl(0.008, 0.008, 0.015, std(col), b.position.x, b.position.y + 0.025, b.position.z, 6)); });
        }
        const lp = labelPlate(side < 0 ? '소데커버 · 자유롭게 쓰세요' : '베레모 · 자유롭게 쓰세요', 0.4, 0.05); lp.position.set(0, -0.035, D / 2 + 0.0135); dr.add(lp);   // 서랍 앞판 안내
        g.add(dr);
      }
      break;
    }
    case 'register': {      // 1인용 레지 카운터(110×45.5×100 cm, 11/11 실측 치수): 손님 쪽 = +Z(정면 안내판), 직원 쪽 = −Z(태블릿 POS·카드 단말·선반·스툴)
      if (p.v === 2) {      // 12/12 고베 레지(신사이바시와 같은 높이·깊이): 고정 1.52 × 0.445 × H 1.011 + 북쪽(+X) 보조 상판 0.45. 밑은 세로 기둥 없는 물감 선반(안 높이 0.33 / 0.23 / 0.23 / 0.119). 바닥 받침·바닥판 없음 — 병은 바닥(매트 위)에 바로
        const body = std(c || 0x39433a, { roughness: 0.8 }), oak = std(0x9b7650, { roughness: 0.55 }), ply = std(0xcdb48a, { roughness: 0.7 }), blk = std(0x1a1a1a, { roughness: 0.5 });
        const sit = !!p.sit && !!p.flat && !p.rack;   // 12/17(p.sit): 북쪽 구간 아래 680 을 직원이 의자에 앉는 자리(무릎 공간)로 비우고 그 위 선반 1단(칸 320) — 전체 높이 1.054(= 680 + 24 + 320 + 상판 30. 처음에는 650 / 350). 남쪽 구간은 위에서부터 그대로, 맨 밑 칸만 142 → 185
        const W = 1.52, D = +p.D || 0.445, H = sit ? 1.054 : 1.011, T = 0.03, SP = 0.018, ST = 0.024, zi = -SP / 2, di = D - SP;   // zi·di = 선반 중심 z·깊이(손님 쪽 앞판 안쪽까지)
        g.add(box(W - 2 * SP - 0.02, 0.004, di - 0.02, std(0x3a3a3a, { roughness: 0.9 }), 0, 0.002, zi));   // 12/12: 받침·바닥판을 빼고 바닥에 얇은 매트만(나무 바닥에 물감이 묻지 않게)
        // 12/17 다른 안(p.front === 'wainscot'): 손님 쪽 앞면을 통로 벽 허리 판넬과 같은 액자 몰딩으로 — 걸레받이(0.11)·액자 프레임(0.19 ~ 0.795)·캡(0.875 ~ 0.95) 높이를 벽과 똑같이 맞춰 선이 한 줄로 이어진다
        const wsFront = p.front === 'wainscot'; let ws = body, wsHi = body;
        if (wsFront) { const M = buildProp._wsM || (buildProp._wsM = {}), key = p.frontColor || '#a8672f';   // 벽 판넬과 같은 색 보정(editor.js WAINSCOT_GAIN)
          if (!M[key]) { const rc = REAL_COLORS[String(key).toLowerCase()]; const lit = rc?.ws ? new THREE.Color().setRGB(...rc.ws) : new THREE.Color(key).multiply(new THREE.Color(2.4, 2.6, 3.3)); M[key] = [new THREE.MeshStandardMaterial({ color: lit, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: lit.clone().multiplyScalar(1.22), roughness: 0.7 })]; }
          [ws, wsHi] = M[key]; }
        // 12/20(p.frontWp): 손님 쪽 앞판 · 양 끝 판에 벽지를 바른다(12/21: 세로 홈은 그대로 살림). REGISTER_FRONT_WP: 벽지 견본 그림 · 한 장 크기 · 화면 색 보정
        const wpDef = !wsFront && p.frontWp ? REGISTER_FRONT_WP[p.frontWp] : null; let frontM = ws, sideM = ws;
        if (wpDef) { const C = buildProp._regWp || (buildProp._regWp = {}), key = `${p.frontWp}|${D}|${H}`;
          if (!C[key]) { const mk = (w, h) => { const t = new THREE.TextureLoader().load('../assets/textures/' + wpDef.file); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(w / wpDef.size[0], h / wpDef.size[1]);
              return new THREE.MeshStandardMaterial({ map: t, color: new THREE.Color().setRGB(...wpDef.tint), roughness: 0.75 }); }; C[key] = [mk(W, H - T), mk(D, H - T)]; }
          [frontM, sideM] = C[key]; }
        const SX = wsFront ? 0.002 : 0;   // 액자 몰딩 안: 앞판·걸레받이·캡을 남쪽으로 2 mm 더 — 통로 벽 판넬 끝(벽 끝에서 2 mm 뒤)과 틈 없이 맞닿게
        { const fp = box(W + SX, H - T, SP, frontM, -SX / 2, (H - T) / 2, D / 2 - SP / 2); fp.name = 'register_front'; g.add(fp); }                // 손님 쪽 앞판
        for (const sx of [-1, 1]) g.add(box(SP, H - T, D, sideM, sx * (W / 2 - SP / 2), (H - T) / 2, 0));
        if (!wsFront) { const gm = std(wpDef ? 0x24170f : 0x2c3329); for (let k = -5; k <= 5; k++) g.add(box(0.006, H - 0.2, 0.004, gm, k * 0.135, 0.52, D / 2 + 0.001)); }   // 세로 홈 — 12/21: 벽지(LV-2269)를 발라도 홈은 그대로 살린다(사용자)
        else { const fg = new THREE.Group(); fg.name = 'register_front_wainscot'; g.add(fg); const zf = D / 2;
          const fb = (w, y0, y1, d, x, mat, z0 = zf, name) => { const m = box(w, y1 - y0, d, mat, x, (y0 + y1) / 2, z0 + d / 2); if (name) m.name = name; fg.add(m); return m; };
          // 12/17: 벽 판넬과 한 면 — 앞판 면이 벽 판넬 면과 같은 선(레지 몸통을 직원 쪽으로 FRONT_INSET 만큼 들임)이라 걸레받이·캡이 벽과 똑같은 두께로 끊김 없이 이어진다
          fb(W + SX, 0, 0.085, 0.014, -SX / 2, ws); fb(W + SX, 0.085, 0.11, 0.024, -SX / 2, ws);                        // 걸레받이(두 단, 벽과 같은 돌출 14 / 24)
          fb(W + SX, 0.875, 0.90, 0.010, -SX / 2, wsHi); fb(W + SX, 0.90, 0.925, 0.022, -SX / 2, ws); fb(W + SX, 0.925, 0.95, 0.034, -SX / 2, wsHi);   // 캡 3단(벽 판넬 캡과 같은 높이·돌출 10 / 22 / 34)
          const mS = 0.02, mN = 0.14, gap = 0.16, L = W - mS - mN, n = Math.max(1, Math.round((L + gap) / (0.72 + gap))), fw0 = (L - (n - 1) * gap) / n, yb = 0.19, yt = 0.795, fw = 0.035, fi = 0.015, mm = (fw - fi) / 2;   // 남쪽 여백 0.02 = 벽 마지막 액자와의 사이가 다른 액자 사이(0.16)와 같아지게
          fg.userData.frames = { n, w: fw0, c0: -W / 2 + mS + fw0 / 2 };
          for (let k = 0; k < n; k++) { const l = -W / 2 + mS + k * (fw0 + gap), r = l + fw0, cx = (l + r) / 2;
            fb(fw0, yb, yb + fw, 0.008, cx, ws, zf, 'register_front_frame'); fb(fw0, yt - fw, yt, 0.008, cx, ws); fb(fw, yb, yt, 0.008, l + fw / 2, ws); fb(fw, yb, yt, 0.008, r - fw / 2, ws);
            fb(fw0 - 2 * mm, yb + mm, yb + mm + fi, 0.007, cx, wsHi, zf + 0.008); fb(fw0 - 2 * mm, yt - mm - fi, yt - mm, 0.007, cx, wsHi, zf + 0.008);
            fb(fi, yb + mm, yt - mm, 0.007, l + mm + fi / 2, wsHi, zf + 0.008); fb(fi, yb + mm, yt - mm, 0.007, r - mm - fi / 2, wsHi, zf + 0.008); } }
        const TI = wsFront ? 0.034 : 0;   // 액자 몰딩 안: 상판만 손님 쪽으로 34 내밀어 벽 판넬 캡 바깥 선(통로 선)과 한 줄
        let topM = oak; if (p.top === 'floor') {   // 12/20(p.top === 'floor'): 상판을 바닥과 같은 나무 무늬로(업자: 바닥 같은 나무 색 가능)
          if (!buildProp._floorTop) { const t = new THREE.TextureLoader().load('../assets/textures/floor_wood_real.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(0.9, 0.3); buildProp._floorTop = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); }
          topM = buildProp._floorTop; }
        { const top = box(W, T, D + TI, topM, 0, H - T / 2, TI / 2); top.name = 'register_top'; g.add(top); }                // 상판(앞면이 통로 벽 면과 한 줄)
        const tops = sit ? [0.704] : p.flat && !p.rack ? [0.354, 0.728] : [0.354, 0.608, 0.862];                 // 선반 윗면 높이 — 칸 안 높이 330 / 230 / 230 / 119. 12/16 그림 칸 안(p.flat)은 선반 2단: 330 / 350 / 253
        // 12/12 다른 안(p.rack): 남쪽(−X) 끝 안쪽 폭 0.57 을 그림 종이(750 × 520) 경사 수납 왜건 자리로 — 선반·물감은 칸막이(18 t) 북쪽 0.896 구간만
        // 12/16(p.flat): 남쪽 끝 안쪽 폭 0.77(북쪽 선반 구간 0.696), 판은 모두 12 t — 아래부터 옷·신발 칸 142 → 상자 선반 → 상자 칸 115 → 그림 종이(750 × 520)를 눕혀 넣는 칸 10개(칸 높이 50, 깊이 525) → 앰프 자리 80(상판 바로 밑). 레지 깊이를 0.545(p.D)로 늘려 몸통 안에 다 들어간다
        const rack = !!p.rack, flat = !!p.flat && !rack, RW = flat ? 0.77 : 0.57, sec = rack || flat, xS = -W / 2 + SP, xN = sec ? xS + RW + SP : xS, LN = W / 2 - SP - xN, cN = xN + LN / 2;
        const FT = 0.012, SLOT = 0.05, NSLOT = 10, AMP_H = 0.08, yLow = H - T - AMP_H - FT - NSLOT * (SLOT + FT), BOX_H = 0.115, yBox = yLow - BOX_H;   // yLow = 맨 아래 그림 판 밑면(0.269), yBox = 상자 칸 바닥(0.154), 그 밑 상자 선반 0.142 ~ 0.154, 옷·신발 칸 0 ~ 0.142
        if (flat) {
          g.add(box(SP, H - T, di, body, xS + RW + SP / 2, (H - T) / 2, zi));                    // 그림 칸 구간과 북쪽 선반 사이 칸막이(바닥 ~ 상판)
          // 그림 칸: 레지 옆판과 칸막이 사이(안 폭 770)에 12 t 판 11장을 끼움 — 칸 바닥 0.281 부터 62 간격, 맨 위 판(0.889 ~ 0.901)은 앰프 자리 바닥. 깊이 525
          const FD = 0.525, zB = D / 2 - SP, zc = zB - FD / 2, xu = xS + RW / 2;
          const fs = new THREE.Group(); fs.name = 'register_sheet_shelves'; g.add(fs); const paper = std(0xf7f4ec, { roughness: 0.9 });
          const kinds = [0xe9b7a0, 0xa9c8e4, 0xf1d98a, 0xb9dcc0, 0xd8b9e2, 0xf2c1cf, 0xc9d7a6, 0xa8d8d8, 0xe8c89a, 0xbcc3ea];
          for (let i = 0; i <= NSLOT; i++) { const yt = yLow + FT + i * (SLOT + FT); const bd = box(RW, FT, FD, ply, xu, yt - FT / 2, zc); bd.name = i < NSLOT ? 'register_sheet_board' : 'register_amp_shelf'; fs.add(bd);   // yt = 칸 바닥(판 윗면)
            if (i < NSLOT) { const km = std(kinds[i], { roughness: 0.85 }), st = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.01, 0.52), [paper, paper, km, paper, paper, km]);   // 한 칸에 1종류 10장(두께 10) — 10종류
              st.position.set(xu, yt + 0.005, zB - 0.26); st.name = 'register_sheets_flat'; fs.add(st); } }
          const bs = box(RW, FT, FD, ply, xu, yBox - FT / 2, zc); bs.name = 'register_box_shelf'; fs.add(bs);   // 상자 선반 — 그 밑(0 ~ 0.142)은 옷·신발 칸
        }
        for (const ty of tops) { const sh = box(LN, ST, di, ply, cN, ty - ST / 2, zi); sh.name = 'register_north_shelf'; g.add(sh); g.add(box(LN, 0.04, 0.03, ply, cN, ty - ST - 0.02, D / 2 - SP - 0.015)); }   // 선반(통판, 세로 기둥 없음) + 뒤 받침 각재
        if (rack) {
          g.add(box(SP, H - T, di, body, xS + RW + SP / 2, (H - T) / 2, zi));                    // 왜건 자리와 선반 사이 칸막이(바닥 ~ 상판)
          // 경사 수납 왜건(바퀴): 종이의 520 변이 가로, 750 변이 75° 로 손님 쪽을 향해 기댐. 5칸을 직원 쪽 → 안쪽으로 나란히, 안쪽 칸일수록 30 씩 높게. 한 칸에 2종류 × 10장
          // 상판 밑(981)에 넣어 두면 안쪽 칸은 위로 뺄 높이가 없으므로, 직원 통로 쪽으로 당겨 꺼내(p.rackOut) 위에서 뽑는다
          const TH = Math.PI * 75 / 180, SL = 0.75, sn = Math.sin(TH), cs = Math.cos(TH), DV = 0.009, GAP = 0.03, pitch = (GAP + DV) / sn, lip = 0.009, xr = xS + RW / 2;
          const IW = 0.53, SD = 0.012, CH = 0.04, BT = 0.012, RD = 0.41, zf = -D / 2 + 0.005, STEP = 0.03, sideTop = 0.89;
          const rk = new THREE.Group(); rk.name = 'register_sheet_rack'; rk.position.z = -(+p.rackOut || 0); g.add(rk); const dvm = std(0xd8c39a, { roughness: 0.7 }), paper = std(0xf7f4ec, { roughness: 0.9 });
          const kinds = [0xe9b7a0, 0xa9c8e4, 0xf1d98a, 0xb9dcc0, 0xd8b9e2, 0xf2c1cf, 0xc9d7a6, 0xa8d8d8, 0xe8c89a, 0xbcc3ea];
          rk.add(box(IW + 2 * SD, BT, RD, dvm, xr, CH + BT / 2, zf + RD / 2));                   // 바닥판
          for (const sx of [-1, 1]) { rk.add(box(SD, sideTop - CH - BT, RD, dvm, xr + sx * (IW / 2 + SD / 2), (sideTop + CH + BT) / 2, zf + RD / 2));   // 옆판
            for (const sz of [0.05, RD - 0.05]) rk.add(box(0.028, CH, 0.045, blk, xr + sx * (IW / 2 - 0.03), CH / 2, zf + sz)); }   // 바퀴 4개
          rk.add(box(IW, 0.16, lip, dvm, xr, CH + BT + 0.08, zf + lip / 2));                     // 직원 쪽 낮은 앞 턱
          { const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, IW, 12), blk); hb.rotation.z = Math.PI / 2; hb.position.set(xr, sideTop - 0.03, zf + 0.02); hb.name = 'register_rack_handle'; rk.add(hb); }   // 당기는 손잡이 봉(옆판 사이)
          for (let i = 0; i < 5; i++) { const yb = CH + BT, y0 = yb + 0.01 + i * STEP, zb = zf + lip + (GAP + DV / 2) / sn + i * pitch;   // zb = 칸막이 아래 끝 중심
            rk.add(box(IW, y0 - yb, pitch, dvm, xr, (y0 + yb) / 2, zb - pitch / 2));             // 단 받침(안쪽일수록 높게)
            const dv = box(IW, SL, DV, dvm, xr, y0 + SL / 2 * sn, zb + SL / 2 * cs); dv.rotation.x = Math.PI / 2 - TH; rk.add(dv);   // 기울인 칸막이(종이와 같은 길이 750)
            for (let k = 0; k < 2; k++) { const off = DV / 2 + 0.0055 + k * 0.011; const st = new THREE.Mesh(new THREE.BoxGeometry(0.52, SL - 0.004, 0.0098), [paper, paper, paper, paper, paper, std(kinds[i * 2 + (1 - k)], { roughness: 0.85 })]);   // 종이 묶음 10장 × 2종류(직원 쪽 면에 종류 색)
              st.position.set(xr, y0 + SL / 2 * sn + off * cs, zb + SL / 2 * cs - off * sn); st.rotation.x = Math.PI / 2 - TH; st.name = 'register_sheets'; rk.add(st); } }
        }
        // ① 맨 아래 칸: 리필 물감 2L(높이 285 · 지름 120) 12개 × 3줄
        { const cols = [0xe4572e, 0xf2c14e, 0x4d9de0, 0x7b5ea7, 0x3a9d6e, 0xf08fb0, 0xf5f5f0, 0x8c5a3c, 0xd9a036, 0x2f6fb0, 0xc0392b, 0x6fbf73];   // 앉는 자리 안(p.sit): 맨 아래가 무릎 공간이라 위 칸(320) 직원 쪽 2줄에 5개 × 2 = 10개(통 높이 285 — 위로 35 여유)
          const per = rack ? 7 : flat ? 5 : 12, rows = sit ? 2 : D > 0.53 ? 4 : 3, n = per * rows, y0 = sit ? tops[0] : 0.004, bg = new THREE.CylinderGeometry(0.058, 0.06, 0.22, 14), cg = new THREE.CylinderGeometry(0.024, 0.024, 0.065, 10);
          const bm = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), n), cm = new THREE.InstancedMesh(cg, blk, n); const m4 = new THREE.Matrix4(), col = new THREE.Color();
          for (let i = 0; i < n; i++) { const bk = i % per, bx = xN + 0.066 + bk * 0.1225, bz = -D / 2 + 0.07 + Math.floor(i / per) * 0.13;
            bm.setMatrixAt(i, m4.makeTranslation(bx, y0 + 0.11, bz)); bm.setColorAt(i, col.setHex(cols[(i + Math.floor(i / per) * 5) % 12])); cm.setMatrixAt(i, m4.makeTranslation(bx, y0 + 0.2525, bz)); }
          bm.instanceMatrix.needsUpdate = cm.instanceMatrix.needsUpdate = true; if (bm.instanceColor) bm.instanceColor.needsUpdate = true; bm.name = 'register_paint_2l'; g.add(bm, cm); }
        // ② 둘째 칸: 통 물감(뚜껑 흰색) · 분무기
        [0xc0392b, 0x8c5a3c, 0xf2c14e, 0x2f6fb0, 0x3a9d6e, 0xf5f5f0, 0x7b5ea7].slice(0, flat ? 3 : rack ? 4 : 7).forEach((col, k) => { const jx = sec ? xN + 0.085 + k * 0.115 : -W / 2 + 0.12 + k * 0.125; const jz = sit ? 0.13 : -0.1; g.add(cyl(0.05, 0.05, 0.11, std(col, { roughness: 0.6 }), jx, tops[0] + 0.055, jz, 16)); g.add(cyl(0.052, 0.052, 0.025, std(0xf3f1ec), jx, tops[0] + 0.1225, jz, 16)); });   // 앉는 자리 안: 2L 물감 뒤(손님 쪽)
        if (!sit) [0xdfeaf2, 0xf08fb0, 0xdfeaf2].forEach((col, k) => { const sx = (flat ? 0.47 : rack ? 0.4 : 0.3) + k * (flat ? 0.1 : 0.11); g.add(cyl(0.035, 0.04, 0.16, std(col, { roughness: 0.4 }), sx, tops[0] + 0.08, -0.09, 12)); g.add(box(0.03, 0.04, 0.07, std(0xf3f1ec), sx, tops[0] + 0.18, -0.105)); });
        // ③ 셋째 칸: 소품 서랍 · 붓통
        const t3 = sit ? tops[0] : tops[1], z3 = sit ? 0.23 : 0;   // 앉는 자리 안: 선반이 1단 — 2L 물감 뒤에 통 물감·붓통만(서랍 자리는 없다)
        if (!sit) { g.add(box(0.3, 0.17, 0.26, std(0xe9edf1, { roughness: 0.4 }), 0.5, t3 + 0.085, -0.06)); for (let k = 0; k < 3; k++) g.add(box(0.26, 0.004, 0.004, std(0x8a949e), 0.5, t3 + 0.03 + k * 0.056, -0.192)); }
        (sit ? [xN + 0.46, xN + 0.58] : flat ? [xN + 0.1, xN + 0.22] : rack ? [xN + 0.1, xN + 0.25] : [-0.45, -0.3]).forEach((bx, k) => { g.add(cyl(0.045, 0.04, 0.11, std(k ? 0x8c5a3c : 0x2a2a2a), bx, t3 + 0.055, -0.1 + z3, 14)); for (let j = 0; j < 5; j++) g.add(cyl(0.004, 0.004, 0.2, std([0xd9a036, 0xc0392b, 0x2f6fb0, 0x3a9d6e, 0xf5f5f0][j]), bx - 0.02 + j * 0.01, t3 + 0.12, -0.1 + z3 + (j % 2) * 0.012, 6)); });
        // ④ 맨 위 칸(안 높이 119): 접지 않은 포장 상자(길이 754 · 폭 약 200)를 눕혀서 22장 × 앞뒤 2줄 = 44장 — 남쪽(−X) 절반. 북쪽 절반은 종이·봉투
        { if (!buildProp._boxEdge) { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 110; const cx = cv.getContext('2d'); cx.fillStyle = '#f6f4ee'; cx.fillRect(0, 0, 8, 110); cx.fillStyle = '#a9b0b8'; for (let i = 1; i < 22; i++) cx.fillRect(0, i * 5, 8, 1); buildProp._boxEdge = new THREE.CanvasTexture(cv); buildProp._boxEdge.colorSpace = THREE.SRGBColorSpace; }
          const edge = new THREE.MeshStandardMaterial({ map: buildProp._boxEdge, roughness: 0.8 }), face = std(0xf6f4ee, { roughness: 0.8 });
          if (flat) for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.102, 0.165), [edge, edge, face, face, edge, edge]); st.position.set(xS + RW / 2, yBox + 0.051, D / 2 - SP - 0.0825 - k * 0.17); st.name = 'register_flat_boxes'; g.add(st); }   // 상자 750 × 165 × 3 t — 34장(102) × 3줄 = 102장, 그림 칸 밑 상자 칸(115)에
          else for (const bz of [-0.1175, 0.0875].map((v) => v + (D - 0.445) / 2)) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.116, 0.2), [edge, edge, face, face, edge, edge]); st.position.set(xN + 0.02 + 0.375, tops[2] + 0.058, bz); st.name = 'register_flat_boxes'; g.add(st); }
          if (!sec) { g.add(box(0.42, 0.014, 0.3, std(0xffffff, { roughness: 0.9 }), 0.3, tops[2] + 0.007, -0.05)); g.add(box(0.24, 0.03, 0.33, std(0xdfe9f5, { roughness: 0.9 }), 0.6, tops[2] + 0.015, -0.03)); } }   // 수납 칸 안(p.rack)에서는 상자가 북쪽 구간으로 와서 종이·봉투 자리가 없다
        // 상판 위(남쪽 −X 부터): 레지 0.45 → 그림 고르는 자리 0.32 → 그림 말리는 자리 0.75
        const sign = labelPlate('RECEPTION\n受付 · 접수', 0.36, 0.14, '#2b2118', '#e9d9b6'); sign.position.set(wsFront ? -0.44 : -0.535, wsFront ? 0.6 : 0.82, D / 2 + 0.002); g.add(sign);   // 액자 몰딩 안에서는 남쪽 프레임 한가운데로
        const px = -0.56; g.add(box(0.03, 0.12, 0.03, blk, px, H + 0.06, -0.08));
        const tab = box(0.25, 0.18, 0.012, std(0x111111, { roughness: 0.3 }), px, H + 0.14, -0.07); tab.rotation.x = -0.35; g.add(tab);
        const scr = box(0.22, 0.15, 0.002, std(0x3a6f8a, { emissive: 0x23455a, emissiveIntensity: 0.6 }), px, H + 0.14, -0.062); scr.rotation.x = -0.35; g.add(scr);
        g.add(box(0.08, 0.03, 0.15, std(0x2a2a2a), -0.39, H + 0.015, 0.03)); g.add(cyl(0.04, 0.05, 0.03, std(0xc9a24a, { metalness: 0.7, roughness: 0.3 }), -0.68, H + 0.015, 0.14, 16));   // 카드 단말 · 호출 벨
        const menu = labelPlate('MENU', 0.27, 0.19, '#f3ead7', '#2b2118'); menu.rotation.x = -Math.PI / 2; menu.position.set(-0.15, H + 0.004, 0.0); g.add(menu);                          // 그림 고르는 자리(견본 메뉴판)
        g.add(box(0.75, 0.004, 0.52, std(0xf4f1ea, { roughness: 0.9 }), 0.385, H + 0.002, D / 2 - 0.26)); g.add(box(0.6, 0.002, 0.38, std(0xd9a036, { roughness: 0.9 }), 0.385, H + 0.005, D / 2 - 0.26));   // 말리는 그림(750 × 520, 손님 쪽 끝에 맞춤 — 깊이 0.445 면 직원 쪽으로 7.5 cm 나옴)
        const st = buildProp({ id: p.id, type: 'stool', x: sit ? cN : flat ? 0.4 : rack ? 0.1 : -0.535, z: sit ? -D / 2 - 0.13 : -D / 2 - 0.2775, rot: 0, scale: 1.4, color: '#2a2a2a' }); st.name = 'sub'; if (sit) st.scale.setScalar(0.95); g.add(st);   // 앉는 자리 안: 낮은 의자(좌면 0.437)를 무릎 공간 앞에
        if (sit && p.person) { const man = seatedPerson(0.437); man.position.set(cN, 0, -D / 2 - 0.16); g.add(man); }   // 12/17: 의자에 앉은 직원(1.67 m · 68 kg) — 몸통은 레지 밖(배 ~ 선반 끝 5 cm), 허벅지·무릎은 선반 밑으로
        // 보조 상판 0.45(북쪽 +X 끝, 경첩 + 접이식 받침): 평소 내려 두고 누르면 올라옴 — 올리면 뒤 벽까지 거의 닿아 직원은 못 지나감
        { const LW = 0.45; const pivot = new THREE.Group(); pivot.name = 'register_leaf'; pivot.position.set(W / 2 + 0.004, H, 0); g.add(pivot);
          const leaf = box(LW, T, D + TI, oak, LW / 2 + 0.004, -T / 2, TI / 2); leaf.name = 'register_leaf_board'; pivot.add(leaf);
          for (const sz of [-1, 1]) pivot.add(box(LW * 0.7, 0.02, 0.02, blk, LW * 0.4, -T - 0.012, sz * (D / 2 - 0.03)));
          pivot.add(box(0.016, 0.016, D, std(0xb08d57, { metalness: 0.6, roughness: 0.4 }), 0, -0.008, 0));
          pivot.rotation.z = REGISTER_LEAF.open ? 0 : -Math.PI / 2;
          pivot.userData.swing = { kind: 'rotation', axis: 'z', closed: -Math.PI / 2, open: 0, isOpen: REGISTER_LEAF.open, label: '레지 보조판', ext: 0.45, prop: true, onToggle: (o) => { REGISTER_LEAF.open = o; } };
          g.traverse((o) => { if (o.isMesh) o.userData.doorPivot = pivot; }); }
        break;
      }
      const body = std(c || 0x39433a, { roughness: 0.8 }), oak = std(0x9b7650, { roughness: 0.55 }), blk = std(0x1a1a1a, { roughness: 0.5 });
      const W = 1.1, D = 0.455, H = 1.0;
      g.add(box(W, 0.06, D - 0.04, blk, 0, 0.03, -0.01));                                   // 걸레받이
      g.add(box(W, H - 0.09, 0.03, body, 0, 0.06 + (H - 0.09) / 2, D / 2 - 0.015));         // 손님 쪽 앞판
      for (const sx of [-1, 1]) g.add(box(0.03, H - 0.09, D, body, sx * (W / 2 - 0.015), 0.06 + (H - 0.09) / 2, 0));
      for (let k = -3; k <= 3; k++) g.add(box(0.006, H - 0.2, 0.004, std(0x2c3329), k * 0.14, 0.52, D / 2 + 0.001));   // 세로 홈(판 느낌)
      g.add(box(W + 0.06, 0.035, D + 0.06, oak, 0, H, 0.01));                               // 오크 상판
      g.add(box(W - 0.06, 0.02, D - 0.1, oak, 0, 0.72, -0.04)); g.add(box(W - 0.06, 0.02, D - 0.1, oak, 0, 0.35, -0.04));   // 직원 쪽 선반(가방·봉투)
      const sign = labelPlate('RECEPTION\n受付 · 접수', 0.36, 0.14, '#2b2118', '#e9d9b6'); sign.position.set(0, 0.82, D / 2 + 0.002); g.add(sign);
      const stand = box(0.03, 0.12, 0.03, blk, 0.12, H + 0.07, -0.08); g.add(stand);       // 태블릿 POS (손님 쪽으로 돌릴 수 있는 받침)
      const tab = box(0.25, 0.18, 0.012, std(0x111111, { roughness: 0.3 }), 0.12, H + 0.15, -0.07); tab.rotation.x = -0.35; g.add(tab);
      const scr = box(0.22, 0.15, 0.002, std(0x3a6f8a, { emissive: 0x23455a, emissiveIntensity: 0.6 }), 0.12, H + 0.15, -0.062); scr.rotation.x = -0.35; g.add(scr);
      g.add(box(0.08, 0.03, 0.15, std(0x2a2a2a), -0.18, H + 0.03, 0.02));                   // 카드 단말
      g.add(cyl(0.04, 0.05, 0.03, std(0xc9a24a, { metalness: 0.7, roughness: 0.3 }), -0.32, H + 0.033, 0.1, 16));   // 호출 벨
      g.add(box(0.12, 0.09, 0.06, std(0xf3f1ec), 0.32, H + 0.06, 0.12));                    // 명함·쿠폰 꽂이
      const st = buildProp({ id: p.id, type: 'stool', x: 0, z: -0.48, rot: 0, scale: 1.4, color: '#2a2a2a' }); st.name = 'sub'; g.add(st);   // 직원 스툴(높이 약 60 cm)
      // 11/18: 접이식 보조 상판(드롭 리프) — 레지 +X 끝(세로 배치에서 북쪽, 뒤 벽 쪽)에 경첩. 평소엔 끝면에 접어 내려 두고, 레지를 누르면 올라와 상판이 0.8 길어진다 (11/26: 0.45 → 0.8)
      { const LW = 0.8, LT = 0.03; const pivot = new THREE.Group(); pivot.name = 'register_leaf'; pivot.position.set(W / 2 + 0.03, H + 0.0175, 0.01); g.add(pivot);
        const leaf = box(LW, LT, D + 0.06, oak, LW / 2 + 0.004, -LT / 2, 0); leaf.name = 'register_leaf_board'; pivot.add(leaf);
        for (const sz of [-1, 1]) { const brk = box(LW * 0.7, 0.02, 0.02, blk, LW * 0.4, -LT - 0.012, sz * (D / 2 - 0.02)); pivot.add(brk); }   // 받침 브래킷(상판 밑에 붙어 같이 접힘)
        const hingeBar = box(0.016, 0.016, D + 0.06, std(0xb08d57, { metalness: 0.6, roughness: 0.4 }), 0, -0.008, 0); pivot.add(hingeBar);
        pivot.rotation.z = REGISTER_LEAF.open ? 0 : -Math.PI / 2;
        pivot.userData.swing = { kind: 'rotation', axis: 'z', closed: -Math.PI / 2, open: 0, isOpen: REGISTER_LEAF.open, label: '레지 보조판', prop: true, onToggle: (o) => { REGISTER_LEAF.open = o; } };
        g.traverse((o) => { if (o.isMesh) o.userData.doorPivot = pivot; }); }
      break;
    }
    case 'brand_sign': {    // 船場美術館 세로 금박 글씨(약 28×112 cm) — 벽에 붙임(+Z 가 앞). 높이는 '높이(y)'로
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 2048; const c2 = cv.getContext('2d'); const chars = '船場美術館';
      c2.font = '600 300px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif KR", serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
      chars.split('').forEach((ch, i) => { const y = 220 + i * 400; c2.fillStyle = 'rgba(40,10,10,0.9)'; c2.fillText(ch, 256 + 10, y + 12);   // 그림자(양각 느낌)
        const gr = c2.createLinearGradient(100, y - 150, 420, y + 150); gr.addColorStop(0, '#fff2b0'); gr.addColorStop(0.45, '#d4af37'); gr.addColorStop(1, '#8c6a14'); c2.fillStyle = gr; c2.fillText(ch, 256, y);
        c2.lineWidth = 4; c2.strokeStyle = '#5a4210'; c2.strokeText(ch, 256, y); });
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.08, metalness: 0.55, roughness: 0.35, emissive: 0x3a2a08, emissiveIntensity: 0.35, side: THREE.DoubleSide });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.12), mat); plane.position.set(0, 0.56, 0.004); g.add(plane);
      break;
    }
    case 'halo_sign': {     // 12/2: 船場美術館(세로, 붓글씨 해서) + 작은 神戸店 — 벽에서 2 cm 띄운 입체 금색 글씨 + 뒤쪽 전구색 간접 조명(백라이트 채널 사인). '높이(y)' = 館 아래 끝
      const boxed = p.mount === 'box', wood = p.mount === 'wood', slab = boxed || wood; const F = slab ? 210 / 235 : 1;   // 타공 박스는 업체 규격 500 × 1200 에 여백(위아래 약 9 cm, 좌우 약 8.4 cm)이 남게 글자를 89 % 로 줄인다(큰 글자 한 칸 21 cm)
      const CH = 0.235 * F, SUB = 0.088 * F, GAP = 0.05 * F, DEPTH = 0.025, OFF = 0.02;   // 큰 글자 한 칸 23.5 cm(5자 = 1.175 m), 작은 글자 8.8 cm(3자 = 0.264 m), 글씨 두께 2.5 cm, 벽에서 2 cm 띄움
      const cells = [...'船場美術館'].map((ch, i) => ({ ch, s: CH / SIGN_UPM, x: -CH / 2, y: (4 - i) * CH })).concat([...'神戸店'].map((ch, i) => ({ ch, s: SUB / SIGN_UPM, x: -CH / 2 - GAP - SUB, y: 0.02 * F + (2 - i) * SUB })));
      const parse = (d) => [...d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)].map((m) => [m[1], (m[2].match(/-?[\d.]+/g) || []).map(Number)]);
      // 조명 방식(p.light): 'warm' = 금색 글씨 + 뒤쪽 전구색 간접 조명(背面発光) / 'white' = 글씨 앞면이 흰색으로 빛남(正面発光, 옆면은 금속) + 벽에 흰 빛 번짐
      const white = p.light === 'white'; const M = buildProp._signM || (buildProp._signM = {});
      const gold = white ? (M.wf || (M.wf = new THREE.MeshBasicMaterial({ color: 0xf6fbff, toneMapped: false }))) : (M.gf || (M.gf = new THREE.MeshStandardMaterial({ color: 0xf2d68c, metalness: 0.6, roughness: 0.32, emissive: 0xa67a22, emissiveIntensity: 0.9 })));
      const side = white ? (M.ws || (M.ws = new THREE.MeshStandardMaterial({ color: 0xb9a57a, metalness: 0.75, roughness: 0.4 }))) : (M.gs || (M.gs = new THREE.MeshStandardMaterial({ color: 0x8a6a1e, metalness: 0.7, roughness: 0.45 })));
      const glowRGB = white ? '205,232,255' : '255,196,110';
      // 다는 방식(p.mount): 'wall' = 글자를 벽에 하나씩 / 'panel' = 투명 아크릴 판(8 mm)에 글자를 붙여 판째로 다보 볼트 6개로 고정(전선 한 가닥)
      //   'box' = 타공 박스(12/2, 간판 업체 제안 — 이 크기의 한자는 채널 글자로 못 만든다): 검은 금속 박스(두께 5 cm)에 글자를 뚫고 안에서 비춤 + 박스 뒤로 빛이 번짐
      const panel = p.mount === 'panel'; const LZ = panel ? 0.04 : OFF, LD = panel ? 0.02 : DEPTH;
      const BXC = -(GAP + SUB) / 2, BYC = 2.485 * CH;   // 글자 묶음(큰 글자 + 작은 글자)의 가운데 — 박스는 이 점을 중심으로 500 × 1200
      const PX0 = slab ? BXC - 0.25 : -CH / 2 - GAP - SUB - 0.045, PX1 = slab ? BXC + 0.25 : CH / 2 + 0.075, PY0 = slab ? BYC - 0.6 : -0.07, PY1 = slab ? BYC + 0.6 : 5 * CH + 0.07, TRX = CH / 2 + 0.02;   // 아크릴 판 약 49 × 131.5 cm / 타공 박스 50 × 120 cm, TRX = 전선 줄기 자리(글자 오른쪽)
      const WOODZ = 0.045; const ink = wood ? (M.ink || (M.ink = new THREE.MeshStandardMaterial({ color: 0x0d0906, roughness: 0.95 }))) : null;   // 원목 현판: 앞면 z 4.5 cm, 새긴 글자는 먹색
      const BOXD = 0.05, BOXZ = 0.02 + BOXD;   // 박스 앞면 z(벽에서 2 cm 띄움 + 두께 5 cm)
      const lit = boxed ? (white ? (M.lw || (M.lw = new THREE.MeshBasicMaterial({ color: 0xf4faff, toneMapped: false }))) : (M.lg || (M.lg = new THREE.MeshBasicMaterial({ color: 0xffdf9e, toneMapped: false })))) : null;
      for (const c of cells) { const sp = new THREE.ShapePath(); let cx = 0, cy = 0; const X = (v) => c.x + v * c.s, Y = (v) => c.y + (v + 120) * c.s;   // 글꼴 기준선 아래 0.12 em 을 칸 바닥으로
        for (const [k, n] of parse(SIGN_GLYPHS[c.ch].d)) {
          if (k === 'M') { sp.moveTo(X(n[0]), Y(n[1])); cx = n[0]; cy = n[1]; }
          else if (k === 'L') for (let i = 0; i < n.length; i += 2) { sp.lineTo(X(n[i]), Y(n[i + 1])); cx = n[i]; cy = n[i + 1]; }
          else if (k === 'H') for (const v of n) { sp.lineTo(X(v), Y(cy)); cx = v; }
          else if (k === 'V') for (const v of n) { sp.lineTo(X(cx), Y(v)); cy = v; }
          else if (k === 'Q') for (let i = 0; i < n.length; i += 4) { sp.quadraticCurveTo(X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3])); cx = n[i + 2]; cy = n[i + 3]; }
          else if (k === 'C') for (let i = 0; i < n.length; i += 6) { sp.bezierCurveTo(X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3]), X(n[i + 4]), Y(n[i + 5])); cx = n[i + 4]; cy = n[i + 5]; }
        }
        if (slab) { const m = new THREE.Mesh(new THREE.ShapeGeometry(sp.toShapes(false), 3), wood ? ink : lit); m.position.z = (wood ? WOODZ : BOXZ) + 0.0008; m.userData.signLetter = true; g.add(m); continue; }   // 타공: 뚫린 글자 모양이 그대로 빛남(평면)
        const geo = new THREE.ExtrudeGeometry(sp.toShapes(false), { depth: LD, bevelEnabled: false, curveSegments: 2 }); const m = new THREE.Mesh(geo, [gold, side]); m.position.z = LZ; m.userData.signLetter = true; g.add(m); }
      // 뒤쪽 간접 조명: 같은 윤곽을 흐리게(그림자 번짐) 그린 판을 벽에 붙여 더하기 혼합 — Safari 에 canvas filter 가 없어 shadowBlur 로 번지게 한다
      if (!slab) { const W = 0.80, H = 1.48, x0 = -CH / 2 - 0.05 - SUB - 0.13, y0 = -0.15, PX = 640; const cv = document.createElement('canvas'); cv.width = Math.round(PX * W / H); cv.height = PX; const k = PX / H; const c2 = cv.getContext('2d');
        for (const [blur, alpha] of [[k * 0.09, 0.8], [k * 0.045, 0.9], [k * 0.02, 0.9], [k * 0.008, 0.7]]) { c2.shadowColor = `rgba(${glowRGB},${alpha})`; c2.shadowBlur = blur; c2.shadowOffsetX = cv.width * 2; c2.fillStyle = '#000';
          for (const c of cells) { c2.save(); c2.translate((c.x - x0) * k - cv.width * 2, (H - (c.y - y0)) * k - 120 * c.s * k); c2.scale(c.s * k, -c.s * k); c2.fill(new Path2D(SIGN_GLYPHS[c.ch].d)); c2.restore(); } }
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.set(x0 + W / 2, y0 + H / 2, 0.003); glow.userData.signGlow = true; g.add(glow); }
      if (wood) {   // 원목 현판(12/2): 가장자리가 자연스럽게 굽은 통원목 판(약 50 × 120 × 3.5 cm)에 글자를 새기고 먹을 채움 — 조명·배선 없음(위 스포트라이트로 비춤)
        if (!M.wd) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 640; const c2 = cv.getContext('2d'); const gr = c2.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, '#8a5a30'); gr.addColorStop(0.3, '#b07c46'); gr.addColorStop(0.62, '#a06c3a'); gr.addColorStop(1, '#7a4c28'); c2.fillStyle = gr; c2.fillRect(0, 0, 256, 640);
          let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
          for (let i = 0; i < 70; i++) { const x0 = rnd() * 256, amp = 3 + rnd() * 9, ph = rnd() * 6, fq = 0.004 + rnd() * 0.01; c2.strokeStyle = rnd() < 0.7 ? `rgba(60,34,14,${0.10 + rnd() * 0.22})` : `rgba(230,180,120,${0.08 + rnd() * 0.12})`; c2.lineWidth = 0.6 + rnd() * 1.8; c2.beginPath(); for (let y = 0; y <= 640; y += 8) { const x = x0 + amp * Math.sin(y * fq + ph) + 3 * Math.sin(y * 0.05 + ph * 2); if (y) c2.lineTo(x, y); else c2.moveTo(x, y); } c2.stroke(); }
          for (const [kx, ky, kr] of [[70, 80, 9], [190, 520, 7]]) { const g2 = c2.createRadialGradient(kx, ky, 1, kx, ky, kr * 2.2); g2.addColorStop(0, 'rgba(40,22,10,0.85)'); g2.addColorStop(1, 'rgba(40,22,10,0)'); c2.fillStyle = g2; c2.beginPath(); c2.ellipse(kx, ky, kr * 1.4, kr * 2.4, 0, 0, Math.PI * 2); c2.fill(); }
          M.wd = new THREE.CanvasTexture(cv); M.wd.colorSpace = THREE.SRGBColorSpace; M.wd.wrapS = M.wd.wrapT = THREE.RepeatWrapping; }
        const pw = PX1 - PX0, ph = PY1 - PY0; const tex = M.wd.clone(); tex.needsUpdate = true; tex.repeat.set(1 / pw, 1 / ph); tex.offset.set(-PX0 / pw, -PY0 / ph);
        const wob = (t, k) => 0.013 * Math.sin(t * 9.2 + k) + 0.008 * Math.sin(t * 23.7 + k * 2.1) + 0.005 * Math.sin(t * 51 + k); const N = 28; const sh = new THREE.Shape();
        for (let i = 0; i <= N; i++) { const x = PX1 + wob(i / N, 1), y = PY0 + ph * i / N; if (i) sh.lineTo(x, y); else sh.moveTo(x, y); }
        for (let i = 0; i <= N; i++) sh.lineTo(PX0 + wob(i / N, 4), PY1 - ph * i / N); sh.closePath();
        const face = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(1.45, 1.4, 1.4), roughness: 0.8 }), bark = M.bk || (M.bk = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x4a3018).multiplyScalar(1.5), roughness: 0.95 }));
        const sm = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 2 }), [face, bark]); sm.position.z = 0.006; sm.userData.signWood = true; g.add(sm);
      }
      if (boxed) {   // 박스 본체 + 박스 뒤에서 벽으로 번지는 빛(사각 테두리 후광)
        const pw = PX1 - PX0, ph = PY1 - PY0, pcx = (PX0 + PX1) / 2, pcy = (PY0 + PY1) / 2; const bm = M.bx || (M.bx = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.55, metalness: 0.35 }));
        const bxm = box(pw, ph, BOXD, bm, pcx, pcy, 0.02 + BOXD / 2); bxm.userData.signBox = true; g.add(bxm);
        const mg = 0.26, W = pw + 2 * mg, H = ph + 2 * mg, PX = 512; const cv = document.createElement('canvas'); cv.width = Math.round(PX * W / H); cv.height = PX; const k = PX / H; const c2 = cv.getContext('2d');
        for (const [blur, alpha] of [[k * 0.16, 0.75], [k * 0.08, 0.85], [k * 0.035, 0.9]]) { c2.shadowColor = `rgba(${glowRGB},${alpha})`; c2.shadowBlur = blur; c2.shadowOffsetX = cv.width * 2; c2.fillStyle = '#000'; c2.fillRect(mg * k - cv.width * 2, mg * k, pw * k, ph * k); }
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.set(pcx, pcy, 0.003); glow.userData.signGlow = true; g.add(glow);
      }
      if (panel) {
        const ac = M.ac || (M.ac = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.17, roughness: 0.05, metalness: 0.1, depthWrite: false }));
        const edge = M.ae || (M.ae = new THREE.MeshBasicMaterial({ color: 0xd6efff, transparent: true, opacity: 0.6 })); const bolt = M.ab || (M.ab = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.8, roughness: 0.3 }));
        const pw = PX1 - PX0, ph = PY1 - PY0, pcx = (PX0 + PX1) / 2, pcy = (PY0 + PY1) / 2; const pl = box(pw, ph, 0.008, ac, pcx, pcy, 0.024); pl.userData.signPanel = true; g.add(pl);
        for (const [w, h, x, y] of [[pw, 0.004, pcx, PY0 + 0.002], [pw, 0.004, pcx, PY1 - 0.002], [0.004, ph, PX0 + 0.002, pcy], [0.004, ph, PX1 - 0.002, pcy]]) g.add(box(w, h, 0.0085, edge, x, y, 0.024));   // 판 테두리(빛을 받아 밝게 보임)
        for (const x of [PX0 + 0.025, PX1 - 0.025]) for (const y of [PY0 + 0.03, pcy, PY1 - 0.03]) { const b = cyl(0.011, 0.011, 0.038, bolt, x, y, 0.019, 14); b.rotation.x = Math.PI / 2; b.userData.signBolt = true; g.add(b); }   // 다보 볼트 6개(벽에서 2 cm 띄움)
      }
      if (p.wire && !wood) {   // 배선 보기(설명용): 주황 실선 = 보이는 쪽(판 뒤) 전선, 주황 점선 = 벽 속 전선. 실제로는 글자·판 뒤에 숨긴다
        const kS = p.scale || 1, yTop = (2.15 - (p.y || 0)) / kS; const wm = M.wr || (M.wr = new THREE.MeshBasicMaterial({ color: 0xff8a1e, toneMapped: false })); const T = 0.009;
        const seg = (x0, y0, x1, y1, z, dashed) => { const L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.002) return; const hz = Math.abs(x1 - x0) > Math.abs(y1 - y0); const n = dashed ? Math.max(1, Math.round(L / 0.05)) : 1;
          for (let i = 0; i < n; i++) { const a = i / n, b = dashed ? (i + 0.6) / n : 1; const mx = x0 + (x1 - x0) * (a + b) / 2, my = y0 + (y1 - y0) * (a + b) / 2, l = L * (b - a); const m = box(hz ? l : T, hz ? T : l, 0.004, wm, mx, my, z); m.userData.signWire = true; g.add(m); } };
        const zv = panel ? 0.017 : 0.0045, yHole = (panel || boxed) ? PY1 - 0.035 : yTop;
        if (!boxed) for (let i = 0; i < 5; i++) seg(CH / 2 - 0.035, i * CH + CH / 2, TRX, i * CH + CH / 2, zv, !panel);   // 글자마다 한 가닥 → 줄기
        if (!boxed) seg(TRX, CH / 2, TRX, yHole, zv, !panel);   // 타공 박스는 전선이 박스 안에 있어 보이지 않는다
        // 전원 방식(12/12): 'rail' = 전원 장치(SMPS)를 간판 뒤(박스 안)에 숨기고 레일 조명과 같은 회로의 100V 를 벽 속으로 받는다 — 벽 밖으로 나오는 선이 없다(간판 업체 사장님 확인)
        //                   'switch' = 매장 조명 스위치와 같은 회로에서 100V 배선을 벽 속으로 받아 벽 위 전원 장치에 직결 / 그 밖 = 벽 위 전원 장치를 콘센트에 꽂기
        const rail = p.power === 'rail', sw = p.power === 'switch', yIn = yTop - 0.045;
        if (panel || boxed) { const gr = cyl(0.012, 0.012, 0.006, std(0x1c1c1c), TRX, yHole, 0.004, 14); gr.rotation.x = Math.PI / 2; g.add(gr); seg(TRX, yHole, TRX, rail ? yIn : yTop, 0.0045, true); }   // 판 뒤 구멍 1개 → 벽 속
        if (rail) seg(TRX, yIn, TRX - 0.42, yIn, 0.0045, true);   // 벽 속에서 레일 조명 회로로 가는 100V 배선(점선) — 벽 위로 넘어가는 선·벽 위 전원 장치 없음
        else { const m = box(T, 0.045, 0.004, wm, TRX, yTop + 0.0225, 0.0045); m.userData.signWire = true; g.add(m); const m2 = box(T, T, 0.03, wm, TRX, yTop + 0.045, -0.009); g.add(m2);   // 벽 위끝을 넘어 전원 장치로
          g.add(box(0.16, 0.04, 0.028, std(0x2b2b2b, { roughness: 0.5 }), TRX - 0.02, yTop + 0.02, -0.018)); }   // 전원 장치(SMPS, 슬림형) — 벽 위끝 앞쪽 턱에 올림
        if (rail) {} else if (sw) { seg(TRX - 0.1, yTop + 0.02, TRX - 0.38, yTop + 0.02, -0.018, true); const pl = box(0.045, 0.07, 0.012, std(0xf1eee6, { roughness: 0.6 }), TRX - 0.405, yTop + 0.02, -0.018); pl.userData.signWire = true; g.add(pl); g.add(box(0.012, 0.03, 0.006, std(0x9a9a92), TRX - 0.405, yTop + 0.02, -0.0105)); }   // 점선 = 조명 스위치 회로로 가는 100V 배선(벽 속), 흰 판 = 스위치를 뜻하는 표시
        else { g.add(box(0.07, 0.04, 0.028, std(0xf1eee6, { roughness: 0.6 }), TRX - 0.17, yTop + 0.02, -0.018)); g.add(box(0.05, T, T, wm, TRX - 0.12, yTop + 0.02, -0.018)); }   // 콘센트 + 플러그 코드
        const lab = (t, y) => { const m = labelPlate(t, 0.38, 0.108, '#2b2118', '#ffd9a8'); m.position.set(PX0 - 0.24, y, 0.006); m.userData.signLabel = true; g.add(m); };
        if (rail) { lab('전원 장치(SMPS)\n간판 뒤에 숨김', yTop - 0.065); lab('레일 조명과 한 회로\n같이 켜지고 꺼짐', yTop - 0.2); }
        else { lab(sw ? '전원 장치(SMPS)\n(벽 위)' : '전원 장치 + 콘센트\n(벽 위)', yTop - 0.065); if (sw) lab('조명 스위치와\n같은 회로', yTop - 0.2); } lab(boxed ? '박스 뒤 구멍 1개\n→ 벽 속 배선' : panel ? '판 뒤 구멍 1개\n→ 벽 속 배선' : '글자마다 구멍\n→ 벽 속 배선', 0.89); lab(rail && boxed ? '점선 = 벽 속 전선\n밖으로 안 나옴' : '주황 = 전선\n점선 = 벽 속', 0.76);
      }
      g.userData.signLight = wood ? 'none' : white ? 'white' : 'warm';
      break;
    }
    case 'oval_mirror': {   // 금테 타원 거울(바로크 장식, 약 64×92 cm) — 벽에 붙임(+Z 앞), '높이(y)' = 거울 아래 끝
      const gold = std(c || 0xc9a24a, { metalness: 0.85, roughness: 0.28 }), gold2 = std(0xe0bd5c, { metalness: 0.8, roughness: 0.25 }); const RX = 0.30, RY = 0.44, cy = RY + 0.04;
      const frame = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 14, 72), gold); frame.scale.set(RX + 0.02, RY + 0.02, 1); frame.position.set(0, cy, 0.03); g.add(frame);
      const bead = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 96), gold2); bead.scale.set(RX - 0.01, RY - 0.01, 1); bead.position.set(0, cy, 0.055); g.add(bead);
      for (const [ang, sc] of [[Math.PI / 2, 1.3], [-Math.PI / 2, 1.1], [Math.PI / 2 + 0.9, 0.7], [Math.PI / 2 - 0.9, 0.7], [-Math.PI / 2 + 0.9, 0.6], [-Math.PI / 2 - 0.9, 0.6]]) {   // 장식(카르투슈 흉내)
        const o = new THREE.Mesh(new THREE.SphereGeometry(0.045 * sc, 12, 10), gold2); o.scale.set(1.6, 1, 0.6); o.position.set(Math.cos(ang) * (RX + 0.03), cy + Math.sin(ang) * (RY + 0.03), 0.045); o.rotation.z = ang; g.add(o); }
      const mir = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 1.3 })); mir.scale.set(RX, RY, 1); mir.position.set(0, cy, 0.02); g.add(mir);
      break;
    }
    case 'round_mirror': {  // 금테 원형 거울(지름 약 55 cm) — 중심 높이는 '높이(y)' + 0.27
      if (p.slim) {         // 12/12 공사 사양서의 '골드 테 원형 거울': 지름 p.dia(기본 0.5), 테 폭 8 mm · 깊이 28 mm 의 가는 금색 테. 중심 높이는 같은 규칙('높이(y)' + 0.27)
        const R = (p.dia || 0.5) / 2, gold = std(c || 0xd8b24a, { metalness: 0.9, roughness: 0.26 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.004, 0.004, 12, 96), gold); ring.scale.set(1, 1, 3.5); ring.position.set(0, 0.27, 0.014); g.add(ring);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(R - 0.007, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 1.3 })); disc.position.set(0, 0.27, 0.02); g.add(disc);
        const back = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.006, R - 0.006, 0.018, 64), std(0x2a2a2a, { roughness: 0.8 })); back.rotation.x = Math.PI / 2; back.position.set(0, 0.27, 0.01); g.add(back);
        break;
      }
      const gold = std(c || 0xc9a24a, { metalness: 0.8, roughness: 0.3 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.022, 12, 48), gold); ring.position.set(0, 0.27, 0.02); g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.255, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 1.3 })); disc.position.set(0, 0.27, 0.012); g.add(disc);
      break;
    }
    case 'conduit_box': {   // 12/12 기존 설비: 천장에서 벽을 타고 내려오는 검은 노출 전선관(지름 약 30 mm) + 끝의 둥근 검은 박스(지름 약 10 cm). '높이(y)' = 박스 중심 높이, p.top = 관이 올라가는 천장 높이. 벽에 붙임(+Z 앞)
      const blk = std(c || 0x141414, { roughness: 0.32, metalness: 0.35 }); const Hp = Math.max(0.1, (p.top ?? 2.38) - (p.y || 0)), RB = 0.05, RP = 0.015, zc = 0.024;
      const bx = new THREE.Mesh(new THREE.CylinderGeometry(RB, RB, 0.044, 32), blk); bx.rotation.x = Math.PI / 2; bx.position.set(0, 0, 0.022); g.add(bx);                      // 둥근 박스(벽에서 4.4 cm 나옴)
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(RB - 0.004, RB - 0.004, 0.004, 32), std(0x1d1d1d, { roughness: 0.25, metalness: 0.4 })); lid.rotation.x = Math.PI / 2; lid.position.set(0, 0, 0.046); g.add(lid);
      g.add(cyl(0.02, 0.02, 0.05, blk, 0, RB + 0.02, zc, 16));                                                                                                           // 박스 위 커넥터
      g.add(cyl(RP, RP, Hp - RB, blk, 0, RB + (Hp - RB) / 2, zc, 14));                                                                                                     // 전선관
      for (let y = RB + 0.5; y < Hp - 0.1; y += 0.5) g.add(cyl(0.019, 0.019, 0.04, blk, 0, y, zc, 14));                                                                    // 이음(커플링) 약 50 cm 마다
      for (let y = RB + 0.25; y < Hp - 0.1; y += 0.5) g.add(box(0.06, 0.016, 0.006, blk, 0, y, 0.003));                                                                    // 새들(고정 쇠)
      break;
    }
    case 'elegant_chair': {  // 엘레강트 의자 — 루이 16세풍: 둥근 등받이·금색 틀·벨벳(기본 딥 그린) 좌판, 가늘어지는 금색 다리. 정면 +Z
      const velvet = std(c || 0x2f4a3f, { roughness: 0.85 }), gold = std(0xc9a24a, { metalness: 0.75, roughness: 0.3 });
      for (const [dx, dz] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.022, 0.44, 10), gold); leg.position.set(dx, 0.22, dz); g.add(leg); }
      g.add(box(0.5, 0.035, 0.5, gold, 0, 0.455, 0));                                                                   // 좌판 틀
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.07, 0.47), velvet); seat.position.set(0, 0.505, 0); g.add(seat);
      const backFrame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.016, 10, 40), gold); backFrame.scale.set(1.1, 1.35, 1); backFrame.position.set(0, 0.82, -0.235); backFrame.rotation.x = 0.1; g.add(backFrame);
      const backPad = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 40), velvet); backPad.scale.set(1.1, 1, 1.35); backPad.rotation.x = Math.PI / 2 + 0.1; backPad.position.set(0, 0.82, -0.235); g.add(backPad);
      for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 8), gold); post.position.set(sx * 0.2, 0.62, -0.235); post.rotation.x = 0.1; g.add(post); }
      g.add(box(0.14, 0.02, 0.08, gold, 0, 1.085, -0.26));                                                               // 등받이 꼭대기 장식
      break;
    }
    case 'spot_light': {   // 천장 스포트라이트 — 바닥 자리(x,z)에 놓으면 천장(2.38 m)에 달리고 정면(+Z) 쪽 벽을 비춘다. 'aim' = 비추는 거리(m), 'warm' 색
      const ceilH = 2.38, aim = p.aim ?? 1.6; const black = std(0x1c1c1c, { roughness: 0.5 }), warm = std(0x222222, { emissive: 0xffc98a, emissiveIntensity: 1.2 });
      g.add(box(0.06, 0.03, 0.12, black, 0, ceilH - 0.015, 0));                                                                        // 트랙 어댑터
      const arm = cyl(0.012, 0.012, 0.1, black, 0, ceilH - 0.08, 0); g.add(arm);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.16, 14), black); head.position.set(0, ceilH - 0.17, 0.05); head.rotation.x = Math.PI / 2 - Math.atan2(ceilH - 1.3, aim); g.add(head);   // 벽 쪽으로 기울임
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 14), warm); lens.position.set(0, ceilH - 0.17 - Math.sin(head.rotation.x) * 0.085, 0.05 + Math.cos(head.rotation.x) * 0.085); lens.rotation.x = head.rotation.x - Math.PI / 2; g.add(lens);
      const light = new THREE.SpotLight(0xffd9a8, 7, 5.5, Math.PI / 7, 0.55, 1.3); light.position.set(0, ceilH - 0.2, 0.05); light.target.position.set(0, 1.25, aim); g.add(light, light.target);
      break;
    }
    case 'rug_small': {    // 작은 러그(1.5 × 1.0 m) — 짙은 와인에 베이지 테두리, 가운데 다이아 무늬. 사진 코너 앞 '앉는 자리' 표시
      const W = 1.5, D = 1.0; const base = std(c || 0x5a1f28, { roughness: 1, side: THREE.DoubleSide }); const trim = std(0xcdb28a, { roughness: 1, side: THREE.DoubleSide });
      const r = new THREE.Mesh(new THREE.PlaneGeometry(W, D), trim); r.rotation.x = -Math.PI / 2; r.position.y = 0.018; g.add(r);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.14, D - 0.14), base); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.0195; g.add(inner);
      const dia = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), trim); dia.rotation.x = -Math.PI / 2; dia.rotation.z = Math.PI / 4; dia.position.y = 0.021; g.add(dia);
      const core = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), base); core.rotation.x = -Math.PI / 2; core.rotation.z = Math.PI / 4; core.position.y = 0.0225; g.add(core);
      break;
    }
    case 'rug_large': {    // 큰 러그(1.8 × 1.2 m) — 작은 러그와 같은 무늬(와인 + 베이지 테두리 + 다이아 메달리온). 사진 코너 날개벽 사이를 꽉 채우고 홀 쪽으로 조금 나옴 (11/11)
      const W = 1.8, D = 1.2; const base = std(c || 0x5a1f28, { roughness: 1, side: THREE.DoubleSide }); const trim = std(0xcdb28a, { roughness: 1, side: THREE.DoubleSide });
      const r = new THREE.Mesh(new THREE.PlaneGeometry(W, D), trim); r.rotation.x = -Math.PI / 2; r.position.y = 0.018; g.add(r);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.16, D - 0.16), base); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.0195; g.add(inner);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.30, D - 0.30), trim); line.rotation.x = -Math.PI / 2; line.position.y = 0.0205; g.add(line);   // 안쪽 가는 선
      const field = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.34, D - 0.34), base); field.rotation.x = -Math.PI / 2; field.position.y = 0.021; g.add(field);
      const dia = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), trim); dia.rotation.x = -Math.PI / 2; dia.rotation.z = Math.PI / 4; dia.position.y = 0.0215; g.add(dia);
      const core = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), base); core.rotation.x = -Math.PI / 2; core.rotation.z = Math.PI / 4; core.position.y = 0.022; g.add(core);
      break;
    }
    case 'big_frame': {     // 큰 금테 액자(약 110×85 cm, 안쪽 그림은 자리표시) — 벽에 붙임(+Z 가 앞), 높이는 '높이(y)' = 액자 아래 끝
      const gold = std(c || 0xc9a24a, { metalness: 0.75, roughness: 0.32 }); const W = 1.1, H = 0.85, B = 0.07;
      g.add(box(W, B, 0.05, gold, 0, H - B / 2, 0.025)); g.add(box(W, B, 0.05, gold, 0, B / 2, 0.025)); g.add(box(B, H, 0.05, gold, -W / 2 + B / 2, H / 2, 0.025)); g.add(box(B, H, 0.05, gold, W / 2 - B / 2, H / 2, 0.025));
      g.add(box(W - 0.1, H - 0.1, 0.02, std(0xe9e2d2), 0, H / 2, 0.012));                       // 매트
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 400; const c2 = cv.getContext('2d');
      const gr = c2.createLinearGradient(0, 0, 512, 400); gr.addColorStop(0, '#6c7f70'); gr.addColorStop(0.5, '#c9b58a'); gr.addColorStop(1, '#3f4a3f'); c2.fillStyle = gr; c2.fillRect(0, 0, 512, 400);
      c2.fillStyle = 'rgba(255,240,200,0.45)'; c2.beginPath(); c2.ellipse(300, 150, 120, 80, 0.4, 0, Math.PI * 2); c2.fill(); c2.fillStyle = 'rgba(60,40,30,0.5)'; c2.fillRect(0, 300, 512, 100);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.24, H - 0.24), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); pic.position.set(0, H / 2, 0.023); g.add(pic);
      break;
    }
    case 'wall_speaker': {   // 코너 벽걸이 스피커(약 20×30×17 cm, 2웨이 매장용) — 구석 천장 쪽에 대각선으로 달고 아래로 12° 기울여 매장을 향한다. 정면(+Z) = 구석에서 방 안쪽, '높이(y)' = 스피커 중심 높이(이 안에서는 0 기준)
      const blk = std(c || 0x17171a, { roughness: 0.55 }), grille = std(0x26262b, { roughness: 0.92 }), ring = std(0x55555c, { metalness: 0.6, roughness: 0.4 }), metal = std(0x2d2d31, { metalness: 0.7, roughness: 0.4 });
      const W = 0.20, H = 0.30, D = 0.17; const sp = new THREE.Group(); sp.rotation.x = 0.21;   // 앞이 아래로
      const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 3, 0.014), blk); sp.add(body);
      const baffle = new THREE.Mesh(new THREE.BoxGeometry(W - 0.025, H - 0.025, 0.006), grille); baffle.position.z = D / 2 + 0.002; sp.add(baffle);
      const woof = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.006, 8, 32), ring); woof.position.set(0, -0.045, D / 2 + 0.006); sp.add(woof);
      const cone = new THREE.Mesh(new THREE.CircleGeometry(0.06, 28), std(0x101012, { roughness: 0.6 })); cone.position.set(0, -0.045, D / 2 + 0.0055); sp.add(cone);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), ring); cap.rotation.x = Math.PI / 2; cap.position.set(0, -0.045, D / 2 + 0.006); sp.add(cap);
      const tw = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 8, 20), ring); tw.position.set(0, 0.09, D / 2 + 0.006); sp.add(tw);
      const twd = new THREE.Mesh(new THREE.CircleGeometry(0.017, 18), std(0x0b0b0d)); twd.position.set(0, 0.09, D / 2 + 0.0055); sp.add(twd);
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.004, 10), new THREE.MeshBasicMaterial({ color: 0x3df08a })); led.position.set(0.075, -0.135, D / 2 + 0.0065); sp.add(led);   // 전원 LED
      g.add(sp);
      // 벽걸이 브래킷: 뒤판에 붙는 판 + 구석 쪽으로 뻗는 암(받침 판은 구석을 향함)
      g.add(box(0.12, 0.10, 0.012, metal, 0, 0.02, -D / 2 - 0.004)); g.add(box(0.05, 0.05, 0.04, metal, 0, 0.02, -D / 2 - 0.022));
      break;
    }
    case 'wall_sconce': {   // 벽 조명(스콘스) — 참고 사진(경성미술관): 황동 직사각 받침 + 아이보리 박스 + 앞으로 뻗은 팔 + 유리 구슬 + 황동 소켓 + 흰 천 갓, 아래로 늘어진 황동 막대, 벽 색 전선관이 천장까지. 벽에 붙임(+Z 앞), 갓 중심이 로컬 y 0 → '높이(y)' = 갓 중심 높이. p.cable = 전선관 색(벽 색, 없으면 전선관 없음)
      if (!buildProp._glow) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(128, 128, 4, 128, 128, 124); gr.addColorStop(0, 'rgba(255,214,150,0.85)'); gr.addColorStop(0.45, 'rgba(255,200,130,0.32)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 256, 256); buildProp._glow = new THREE.CanvasTexture(cv); }
      if (p.style === 'cage') {   // 12/12: 검은 철제 케이지 벽등(참고 사진 — 둥근 벽 받침 + 두 줄 팔 + 납작한 삿갓 갓 + 유리 통을 감싼 철망 + 에디슨 전구). 갓 지름 약 26 cm · 높이 약 28 cm · 벽에서 약 33 cm. 갓 중심이 로컬 y 0
        const blk = std(c || 0x161616, { metalness: 0.55, roughness: 0.45 }), HZ = 0.2;   // HZ = 등 중심이 벽에서 떨어진 거리
        const disc = (r, d, y, z) => { const m = cyl(r, r, d, blk, 0, y, z, 28); m.rotation.x = Math.PI / 2; return m; };
        g.add(disc(0.062, 0.012, 0.052, 0.006), disc(0.05, 0.012, 0.052, 0.018));                                    // 둥근 벽 받침(두 단)
        for (const dx of [-0.032, 0.032]) g.add(disc(0.0045, 0.004, 0.052, 0.026).translateX(dx));                    // 나사 2개
        for (const dy of [0.062, 0.042]) { const arm = cyl(0.0048, 0.0048, HZ - 0.02, blk, 0, dy, (HZ + 0.02) / 2, 8); arm.rotation.x = Math.PI / 2; g.add(arm); }   // 두 줄 팔
        g.add(cyl(0.027, 0.03, 0.05, blk, 0, 0.052, HZ, 18), cyl(0.016, 0.02, 0.02, blk, 0, 0.087, HZ, 14));          // 소켓 통 + 윗 꼭지
        { const arc = new THREE.Mesh(new THREE.TorusGeometry((HZ - 0.02) / 2, 0.003, 6, 18, Math.PI), blk); arc.rotation.y = Math.PI / 2; arc.scale.y = 0.42; arc.position.set(0, 0.095, (HZ + 0.02) / 2); g.add(arc); }   // 꼭지에서 받침으로 넘어가는 전선
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.13, 0.055, 36, 1, true), new THREE.MeshStandardMaterial({ color: c || 0x161616, metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide })); shade.position.set(0, 0, HZ); g.add(shade);   // 납작한 삿갓 갓
        { const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.004, 6, 36), blk); rim.rotation.x = Math.PI / 2; rim.position.set(0, -0.0275, HZ); g.add(rim); }
        const gl = new THREE.MeshStandardMaterial({ color: 0xf2f8f8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false });
        g.add(cyl(0.044, 0.044, 0.115, gl, 0, -0.0825, HZ, 20)); { const dome = new THREE.Mesh(new THREE.SphereGeometry(0.044, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), gl); dome.position.set(0, -0.14, HZ); g.add(dome); }   // 유리 통
        for (const yy of [-0.035, -0.09, -0.14]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.003, 6, 24), blk); ring.rotation.x = Math.PI / 2; ring.position.set(0, yy, HZ); g.add(ring); }   // 철망 가로 테 3개
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.add(cyl(0.0026, 0.0026, 0.115, blk, Math.cos(a) * 0.054, -0.0825, HZ + Math.sin(a) * 0.054, 6)); }   // 세로 살 6개
        for (let k = 0; k < 3; k++) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0026, 6, 16, Math.PI), blk); hoop.rotation.set(Math.PI, k * Math.PI / 3, 0, 'YXZ'); hoop.scale.y = 0.85; hoop.position.set(0, -0.14, HZ); g.add(hoop); }   // 아래로 모이는 살
        { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), std(0xfff0c8, { emissive: 0xffc878, emissiveIntensity: 2.0 })); bulb.scale.y = 1.45; bulb.position.set(0, -0.085, HZ); g.add(bulb); g.add(cyl(0.013, 0.013, 0.03, blk, 0, -0.035, HZ, 10)); }   // 에디슨 전구
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), new THREE.MeshBasicMaterial({ map: buildProp._glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 })); glow.position.set(0, -0.2, 0.006); g.add(glow);   // 갓 아래로 벽에 번지는 빛
        break;
      }
      if (p.style === 'brass') {   // 12/12: 황동 삿갓 벽등(참고 사진 — 둥근 두 단 받침 + 위로 솟았다 내려오는 구즈넥 팔 + 소켓 컵 + 납작한 삿갓 갓, 갓 아래 알전구). 갓 지름 약 23 cm · 높이 약 24 cm · 벽에서 약 29 cm. 갓 중심이 로컬 y 0
        const col = c || 0xc9a24e, br = std(col, { metalness: 0.85, roughness: 0.3 }), HZ = 0.17, PY = 0.07;
        const disc = (r0, r1, d, z) => { const m = cyl(r0, r1, d, br, 0, PY, z, 28); m.rotation.x = Math.PI / 2; return m; };
        g.add(disc(0.056, 0.056, 0.01, 0.005), disc(0.03, 0.047, 0.016, 0.018), disc(0.012, 0.012, 0.012, 0.03));   // 둥근 벽 받침(가장자리 단 + 볼록한 가운데 + 팔 뿌리)
        for (const dx of [-0.036, 0.036]) g.add(disc(0.004, 0.004, 0.004, 0.012).translateX(dx));                   // 나사 2개
        { const P = [[PY, 0.03], [PY + 0.004, 0.058], [PY + 0.04, 0.078], [PY + 0.1, 0.088], [PY + 0.135, 0.112], [PY + 0.138, 0.142], [PY + 0.105, 0.166], [0.098, HZ]].map(([y, z]) => new THREE.Vector3(0, y, z));
          g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 28, 0.0062, 8), br)); }       // 구즈넥 팔
        g.add(cyl(0.021, 0.028, 0.072, br, 0, 0.064, HZ, 20), cyl(0.034, 0.034, 0.012, br, 0, 0.026, HZ, 24));      // 소켓 컵 + 갓 위 칼라
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.115, 0.045, 40, 1, true), new THREE.MeshStandardMaterial({ color: col, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide })); shade.position.set(0, 0, HZ); g.add(shade);   // 납작한 삿갓 갓
        { const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.003, 6, 40), br); rim.rotation.x = Math.PI / 2; rim.position.set(0, -0.0225, HZ); g.add(rim); }
        { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), std(0xfff0c8, { emissive: 0xffc878, emissiveIntensity: 2.0 })); bulb.position.set(0, -0.03, HZ); g.add(bulb); }   // 갓 아래로 살짝 나온 알전구
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), new THREE.MeshBasicMaterial({ map: buildProp._glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 })); glow.position.set(0, -0.22, 0.006); g.add(glow);   // 갓 아래로 벽에 번지는 빛
        break;
      }
      const brass = std(c || 0xb08d4a, { metalness: 0.8, roughness: 0.32 }), cream = std(0xf1ead9, { roughness: 0.6 }), ivory = std(0xe2dfd6, { roughness: 0.7 });
      const glass = new THREE.MeshStandardMaterial({ color: 0xf4fafa, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.1 });
      g.add(box(0.06, 0.075, 0.04, ivory, -0.004, -0.245, 0.02));                                              // 아이보리 박스(전선 접속함)
      g.add(box(0.05, 0.14, 0.012, brass, 0, -0.19, 0.047));                                                    // 황동 직사각 받침
      for (const dy of [-0.145, -0.235]) { const sc = cyl(0.0045, 0.0045, 0.004, brass, 0, dy, 0.055, 10); sc.rotation.x = Math.PI / 2; g.add(sc); }   // 나사
      const arm = cyl(0.009, 0.009, 0.105, brass, 0, -0.18, 0.103, 12); arm.rotation.x = Math.PI / 2; g.add(arm);   // 앞으로 뻗은 팔
      g.add(cyl(0.006, 0.006, 0.16, brass, 0, -0.195, 0.155, 10));                                                  // 세로 막대(아래로 늘어짐)
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), brass)); g.children[g.children.length - 1].position.set(0, -0.278, 0.155);
      g.add(cyl(0.015, 0.015, 0.022, brass, 0, -0.118, 0.155, 14));                                                 // 칼라
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.033, 18, 14), glass); ball.position.set(0, -0.075, 0.155); g.add(ball);    // 유리 구슬
      g.add(cyl(0.018, 0.018, 0.05, brass, 0, -0.012, 0.155, 14));                                                  // 소켓 슬리브
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), std(0xfff2cf, { emissive: 0xffd9a0, emissiveIntensity: 1.7 })); bulb.position.set(0, 0.035, 0.155); g.add(bulb);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.16, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xfbf5ea, emissive: 0xffe0b0, emissiveIntensity: 0.7, roughness: 0.9, side: THREE.DoubleSide })); shade.position.set(0, 0.068, 0.155); g.add(shade);
      for (const [yy, rr] of [[0.148, 0.06], [-0.012, 0.09]]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0035, 6, 28), cream); rim.rotation.x = Math.PI / 2; rim.position.set(0, yy, 0.155); g.add(rim); }   // 갓 테두리
      if (p.cable) { const top = 2.38 - (p.y || 0), y0 = -0.155; const cab = cyl(0.0085, 0.0085, top - y0, std(p.cable, { roughness: 0.75 }), -0.03, (top + y0) / 2, 0.0095, 10); g.add(cab);   // 벽 색 전선관: 받침 위에서 천장까지
        const feed = cyl(0.0085, 0.0085, 0.05, std(p.cable, { roughness: 0.75 }), -0.03 / 2, -0.155, 0.0095, 10); feed.rotation.z = Math.PI / 2; g.add(feed); }   // 전선관 → 접속함으로 꺾이는 짧은 가로 구간
      // 벽에 번지는 따뜻한 빛 — 위·아래로 퍼짐
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95), new THREE.MeshBasicMaterial({ map: buildProp._glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); glow.position.set(0, 0.04, 0.006); g.add(glow);
      break;
    }
    case 'wall_mirror': {   // 검은 틀 가로 거울(약 120×60 cm) — 중심 높이 1.55 m, 벽에 붙임
      const fr = std(c || 0x1a1a1a, { roughness: 0.5 }); const W = 1.2, H = 0.6, y = 1.55;
      g.add(box(W + 0.06, H + 0.06, 0.03, fr, 0, y, 0.015)); const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 1.3 }));
      m.position.set(0, y, 0.032); g.add(m); break;
    }
    case 'sculpture': {     // 흰 대리석 흉상 + 사각 받침 (높이 약 62 cm) — '높이' 값으로 선반 위에 올린다
      const mar = std(c || 0xebe8e1, { roughness: 0.35 });
      g.add(box(0.24, 0.1, 0.22, std(0x2a2a2a, { roughness: 0.4 }), 0, 0.05, 0)); g.add(box(0.2, 0.04, 0.18, mar, 0, 0.12, 0));
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), mar); chest.scale.set(1.25, 0.75, 0.62); chest.position.set(0, 0.25, 0); g.add(chest);
      g.add(box(0.36, 0.04, 0.16, mar, 0, 0.165, 0)); g.add(cyl(0.05, 0.058, 0.12, mar, 0, 0.38, 0.005, 16));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 18), mar); head.scale.set(0.92, 1.2, 1.02); head.position.set(0, 0.52, 0.012); g.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), std(c || 0xe2dfd7, { roughness: 0.6 })); hair.scale.set(0.95, 1.05, 1.05); hair.position.set(0, 0.55, 0.0); g.add(hair);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 8), mar); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.51, 0.115); g.add(nose);
      break;
    }
    case 'deco_set': {      // 상판 장식: 라탄 테이블 조명 + 유리 화병과 붉은 꽃 + 라탄 받침 (사진의 이케아 진열)
      const rat = std(0xc98b4a, { roughness: 0.9, emissive: 0xffa040, emissiveIntensity: 0.35 });
      g.add(cyl(0.12, 0.12, 0.01, std(0xb59466, { roughness: 1 }), -0.16, 0.005, 0, 24));
      const vase = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshStandardMaterial({ color: 0x55605c, transparent: true, opacity: 0.7, roughness: 0.1, metalness: 0.2 })); vase.scale.set(1, 1.15, 1); vase.position.set(-0.16, 0.12, 0); g.add(vase);
      for (let k = 0; k < 5; k++) { const a = k * 1.3; const st = cyl(0.004, 0.004, 0.32, std(0x3f5a32), -0.16 + Math.cos(a) * 0.03, 0.34, Math.sin(a) * 0.03, 5); st.rotation.z = Math.cos(a) * 0.25; g.add(st);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), std(0x8f1022, { roughness: 0.8 })); fl.scale.y = 0.6; fl.position.set(-0.16 + Math.cos(a) * 0.09, 0.48 + (k % 2) * 0.05, Math.sin(a) * 0.08); g.add(fl); }
      g.add(cyl(0.012, 0.012, 0.24, std(0xd9c39a, { metalness: 0.4 }), 0.18, 0.12, 0)); g.add(cyl(0.06, 0.07, 0.02, std(0xd9c39a, { metalness: 0.4 }), 0.18, 0.01, 0));
      const shade = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), rat); shade.position.set(0.18, 0.2, 0); shade.material.side = THREE.DoubleSide; g.add(shade);
      break;
    }
    default: g.add(box(0.3, 0.3, 0.3, std(0xff00ff)));
  }
  g.position.set(p.x, p.y || 0, p.z); g.rotation.y = p.rot || 0;   /* y: 선반 위에 올릴 때(바닥에서 높이) */
  if (WALL_MOUNT.has(p.type)) { const k = p.scale || 1; g.scale.set(k, k, 1); }   // 벽 소품만 배율 적용(가로·세로만 — 벽에서 나온 깊이는 그대로). 다른 소품의 '크기'는 예전부터 적용되지 않았고, 이미 맞춰 둔 배치가 달라지지 않게 그대로 둔다
  g.traverse((o) => { if (o.isMesh) o.userData.propId = p.id; });
  return g;
}

/** 창: 프레임 + 유리 + 중간 멀리언. placeFn(obj, t, y, off) 으로 벽 좌표계에 놓는다. */
// 간유리(망입 유리) 무늬 — 작은 캔버스 격자를 반복
let _frosted = null;
function frostedTexture() {
  if (_frosted) return _frosted;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#eef2f4'; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(150,160,168,0.55)'; g.lineWidth = 1;
  for (let i = 0; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
  _frosted = new THREE.CanvasTexture(c); _frosted.wrapS = _frosted.wrapT = THREE.RepeatWrapping; _frosted.colorSpace = THREE.SRGBColorSpace; return _frosted;
}
// 일본식 알루미늄 미닫이창: 바깥 틀 + N짝(앞뒤 레일 번갈아) + 가로살 + 간유리 + 크레센트 잠금 + 커튼박스
function buildJpSliding(win, placeOnWall, opts = {}) {
  const g = new THREE.Group(); g.name = 'window'; g.userData.windowId = win.id;
  const W = win.to - win.from, H = win.y1 - win.y0; const n = Math.max(2, win.panes || 4); const fr = std(win.frame || '#9a9da0', { metalness: 0.55, roughness: 0.45 });
  const tex = frostedTexture().clone(); tex.needsUpdate = true; tex.repeat.set(W / 0.12, H / 0.12);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, emissive: 0xdde5ea, emissiveIntensity: 0.55, roughness: 0.9, transparent: true, opacity: 0.94, side: THREE.DoubleSide });
  const t = 0.045;                                                                                     // 바깥 틀
  g.add(box(W + t, t, 0.07, fr, 0, H / 2, 0)); g.add(box(W + t, t * 1.3, 0.09, fr, 0, -H / 2, 0.01)); g.add(box(t, H, 0.07, fr, -W / 2, 0, 0)); g.add(box(t, H, 0.07, fr, W / 2, 0, 0));
  const pw = (W - t) / n; const tr = win.transom ? (win.transom - win.y0) - H / 2 : null;           // 가로살 높이(창 중심 기준)
  for (let i = 0; i < n; i++) {
    const cx = -W / 2 + t / 2 + pw * (i + 0.5); const z = (i % 2 === 0 ? 0.0 : 0.028) + 0.005;        // 앞뒤 레일 번갈아
    const sash = new THREE.Group(); sash.position.set(cx, 0, z);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.04, H - t * 1.6), glassMat); sash.add(glass);
    sash.add(box(0.03, H - t, 0.03, fr, -pw / 2 + 0.015, 0, 0)); sash.add(box(0.03, H - t, 0.03, fr, pw / 2 - 0.015, 0, 0));   // 세로 틀
    sash.add(box(pw, 0.03, 0.03, fr, 0, H / 2 - t / 2 - 0.015, 0)); sash.add(box(pw, 0.03, 0.03, fr, 0, -H / 2 + t / 2 + 0.015, 0));
    if (tr !== null) sash.add(box(pw - 0.03, 0.028, 0.026, fr, 0, tr, 0));                              // 가로살
    g.add(sash);
  }
  for (let k = 1; k < n; k += 2) { const lx = -W / 2 + t / 2 + pw * (k + 0.5) - pw / 2; g.add(box(0.025, 0.06, 0.03, std(0x8d9195, { metalness: 0.6 }), lx, -0.05, 0.05)); }   // 크레센트
  if (win.valance) { const vb = std('#aeb0b2', { roughness: 0.7 }); if (opts.trim) vb.color.copy(opts.trim); const vm = box(W + 0.18, 0.16, 0.14, vb, 0, H / 2 + 0.1, 0.06); vm.name = 'valance'; g.add(vm); }   // 커튼박스
  g.add(box(W + 0.06, 0.025, 0.07, std('#b7b8b9'), 0, -H / 2 - 0.02, 0.03));                          // 창턱
  placeOnWall(g, (win.from + win.to) / 2, (win.y0 + win.y1) / 2, 0.012);
  return g;
}

export function buildWindow(win, placeOnWall, opts = {}) {
  if (win.style === 'jp_sliding') return buildJpSliding(win, placeOnWall, opts);
  const g = new THREE.Group(); g.name = 'window'; g.userData.windowId = win.id;
  const W = win.to - win.from, H = win.y1 - win.y0; const frame = std(win.frame || '#8a8f94', { metalness: 0.4, roughness: 0.5 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshPhysicalMaterial({ color: 0xdfe9f2, transparent: true, opacity: 0.55, roughness: 0.35, transmission: 0, side: THREE.DoubleSide }));
  g.add(glass);
  const t = 0.04;
  g.add(box(W + t, t, 0.05, frame, 0, H / 2, 0)); g.add(box(W + t, t, 0.05, frame, 0, -H / 2, 0)); g.add(box(t, H, 0.05, frame, -W / 2, 0, 0)); g.add(box(t, H, 0.05, frame, W / 2, 0, 0));
  const n = Math.max(1, Math.round(W / 0.9)); for (let i = 1; i < n; i++) g.add(box(0.025, H, 0.04, frame, -W / 2 + (W / n) * i, 0, 0));
  g.add(box(W, 0.025, 0.04, frame, 0, -H * 0.1, 0));
  placeOnWall(g, (win.from + win.to) / 2, (win.y0 + win.y1) / 2, 0.02);
  return g;
}

/** 커튼: 봉 + 주름 패널(사인파 변위). style open = 양쪽으로 걷음, closed = 전체 */
// 커튼: 창 위 검은 봉(창보다 ext 만큼 넓게, 커튼박스 앞) + 짙은 암막 두 장. 각 장은 바깥 끝을 축으로 가로 비율(scale.x)을 줄여 걷는다.
// 두 장이 같은 swing 을 나눠 써서 한 번 누르면 함께 움직인다 — Editor.toggleDoor. opts: { ext, isOpen, onToggle }
export function buildCurtain(win, ceilH, placeOnWall, opts = {}) {
  if (win.valance && (win.curtain?.mount ?? 'valance') === 'valance') return buildValanceCurtain(win, placeOnWall, opts);
  const g = new THREE.Group(); g.name = 'curtain'; g.userData.windowId = win.id;
  const W = win.to - win.from, ext = opts.ext ?? 0.15, half = W / 2 + ext; const top = Math.min(ceilH - 0.06, win.y1 + 0.3), bottom = 0.03, H = top - 0.03 - bottom;
  const iron = std(0x161616, { metalness: 0.5, roughness: 0.4 }); const zr = 0.2;
  const rod = cyl(0.012, 0.012, 2 * half + 0.04, iron); rod.rotation.z = Math.PI / 2; rod.position.set(0, top, zr); g.add(rod);
  for (const sx of [-1, 1]) { g.add(box(0.025, 0.04, zr, iron, sx * (half - 0.02), top, zr / 2)); const fin = cyl(0.024, 0.024, 0.045, iron, sx * (half + 0.035), top, zr); fin.rotation.z = Math.PI / 2; g.add(fin); }
  const mat = new THREE.MeshStandardMaterial({ color: win.curtain?.color || '#5c5955', roughness: 0.95, side: THREE.DoubleSide });
  const pw = half - 0.01, seg = Math.max(16, Math.round(pw / 0.03));
  const mkPanel = () => { const geo = new THREE.PlaneGeometry(pw, H, seg, 1); const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) + pw / 2; pos.setX(i, u); pos.setZ(i, Math.sin((u / pw) * Math.PI * 2 * Math.max(3, pw / 0.16)) * 0.03); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.position.y = bottom + H / 2; return m; };
  const OPEN = Math.min(0.9, 0.16 / pw * 1.6 + 0.08), isOpen = opts.isOpen ?? (win.curtain?.style !== 'closed');
  const pivots = [-1, 1].map((sx) => { const p = new THREE.Group(); p.position.set(sx * half, 0, zr - 0.03); p.rotation.y = sx < 0 ? 0 : Math.PI; p.add(mkPanel()); p.scale.x = isOpen ? OPEN : 1; g.add(p); return p; });
  const sw = { kind: 'scale', closed: 1, open: OPEN, isOpen, onToggle: opts.onToggle, pivots, label: '창 커튼' };
  for (const p of pivots) { p.userData.swing = sw; p.traverse((o) => { o.userData.doorPivot = pivots[0]; }); }
  placeOnWall(g, (win.from + win.to) / 2, 0, 0);
  return g;
}

// 커튼박스(창 위 회색 상자) 안 레일에 거는 커튼 — 봉 없이 창 길이만큼(박스 안 ~ 창턱 아래), 창 하나에 한 장.
// 한쪽 끝(gather: 'from' | 'to')으로 접어 걷는다. 박스·창틀과 겹치지 않게 벽에서 약 10 cm 앞
function buildValanceCurtain(win, placeOnWall, opts) {
  const g = new THREE.Group(); g.name = 'curtain'; g.userData.windowId = win.id;
  const W = win.to - win.from + 0.08, top = win.y1 + 0.12, bottom = win.y0 - 0.08, H = top - bottom, zc = 0.105;
  const mat = new THREE.MeshStandardMaterial({ color: win.curtain?.color || '#5c5955', roughness: 0.95, side: THREE.DoubleSide });
  const seg = Math.max(24, Math.round(W / 0.03)), geo = new THREE.PlaneGeometry(W, H, seg, 1), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) + W / 2; pos.setX(i, u); pos.setZ(i, Math.sin((u / W) * Math.PI * 2 * Math.max(4, W / 0.15)) * 0.022); }
  geo.computeVertexNormals(); const panel = new THREE.Mesh(geo, mat); panel.position.y = bottom + H / 2;
  const toEnd = (opts.gather || win.curtain?.gather || 'from') === 'to';
  const pivot = new THREE.Group(); pivot.add(panel); pivot.position.set(toEnd ? W / 2 : -W / 2, 0, zc); pivot.rotation.y = toEnd ? Math.PI : 0; g.add(pivot);
  const OPEN = Math.min(0.6, 0.3 / W), isOpen = opts.isOpen ?? (win.curtain?.style !== 'closed'); pivot.scale.x = isOpen ? OPEN : 1;
  pivot.userData.swing = { kind: 'scale', closed: 1, open: OPEN, isOpen, onToggle: opts.onToggle, pivots: [pivot], label: '창 커튼' }; pivot.traverse((o) => { o.userData.doorPivot = pivot; });
  placeOnWall(g, (win.from + win.to) / 2, 0, 0.012);
  return g;
}

/** 거리 재기 선 + 라벨 */
export function measureLine(a, b, textSprite) {
  const g = new THREE.Group(); g.name = 'measure';
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffd27a, depthTest: false })));
  for (const p of [a, b]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.02), std(0xffd27a)); s.position.copy(p); g.add(s); }
  const lbl = textSprite(`${a.distanceTo(b).toFixed(2)} m`); lbl.position.copy(a).lerp(b, 0.5).add(new THREE.Vector3(0, 0.12, 0)); g.add(lbl);
  return g;
}
