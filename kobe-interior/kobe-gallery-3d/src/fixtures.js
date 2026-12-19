// 주방·화장실 설비 — 복원 때 상자/벽으로 뭉개진 부분을 사진(07·08·10·11)과 원본 스캔 위치대로 다시 만든다.
// 위치·치수는 geometry_metadata.json 의 kitchen / door_openings (observed: 사진 확인, 치수는 스캔 추정).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { subtractRects } from './scope.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
// 월드 범위로 상자 만들기
function boxAt(g, x, y, z, mat, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]), mat);
  m.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2); if (name) m.name = name; g.add(m); return m;
}
// 흰 타일(10 cm, 회색 줄눈) — UV 를 m 단위로 늘려 반복
let tileTex = null;
function tileMaterial() {
  if (!tileTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
    c.fillStyle = '#c9cdcf'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#f1f3f2'; c.fillRect(2, 2, 61, 61);
    const gr = c.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(200,210,214,0.25)'); c.fillStyle = gr; c.fillRect(2, 2, 61, 61);
    tileTex = new THREE.CanvasTexture(cv); tileTex.colorSpace = THREE.SRGBColorSpace; tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  }
  return new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
}
function tilePlane(g, w, h, pos, rotY, mat) {
  const geo = new THREE.PlaneGeometry(w, h); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.1, uv.getY(i) * h / 0.1);
  const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.rotation.y = rotY; g.add(m); return m;
}

// 경첩(pivot)에 열림·닫힘 각도를 달아 둔다 — 화면에서 문을 누르면 Editor.toggleDoor 가 돌린다
function hinge(pivot, closed, open, isOpen, name) {
  pivot.name = name; pivot.userData.swing = { closed, open, isOpen }; pivot.rotation.y = isOpen ? open : closed;
  pivot.traverse((o) => { o.userData.doorPivot = pivot; });
}

export function buildFixtures(meta) {
  const root = new THREE.Group(); root.name = 'fixtures'; const ceil = meta.ceiling_height_m || 2.38;
  const k = meta.kitchen;
  if (k) {
    const g = new THREE.Group(); g.name = 'kitchen'; root.add(g); g.userData.surface = 'kitchen';
    const gray = std(0xa9a59f, { roughness: 0.9 }), black = std(0x1c1c1c), cream = std(0xece5d3, { roughness: 0.5 }), gold = std(0xc9a24a, { metalness: 0.7, roughness: 0.35 });
    const steel = std(0xc3c6c8, { metalness: 0.65, roughness: 0.3 }), dark = std(0x55595c, { metalness: 0.5, roughness: 0.35 }), seam = std(0x6d6a63);
    // 주방 입구 위 하부 벽(소핏) + 커튼 레일
    const o = k.opening; boxAt(g, o.x, [o.soffit_y, ceil], [o.z - 0.07, o.z + 0.07], gray, 'kitchen_soffit'); boxAt(g, o.x, [o.soffit_y - 0.02, o.soffit_y], [o.z, o.z + 0.05], steel);
    // 수납 코너 안쪽 벽(회색 벽지 + 걸레받이)
    const nx = k.nook_x, nz = k.nook_back_z; boxAt(g, [nx[0], nx[1] - 0.05], [0, ceil], [nz, nz + 0.1], gray, 'kitchen_nook_wall'); boxAt(g, [nx[0], nx[1] - 0.05], [0, 0.08], [nz - 0.012, nz], black);
    // 싱크대 하부장: 몸통·걸레받이·문 2짝(+X 쪽)·서랍 3단(−X 쪽)·금색 손잡이
    const s = k.sink, top = s.h, fz = s.z[0];
    boxAt(g, s.x, [0.08, top - 0.02], [fz + 0.02, s.z[1]], cream, 'kitchen_sink_cabinet'); boxAt(g, s.x, [0, 0.08], [fz + 0.07, s.z[1]], black);
    const split = s.x[1] - (s.x[1] - s.x[0]) * 0.49, mid = (split + s.x[1]) / 2;
    for (const x of [split, mid]) boxAt(g, [x - 0.003, x + 0.003], [0.08, top - 0.02], [fz + 0.012, fz + 0.022], seam);
    for (const y of [0.34, 0.58]) boxAt(g, [s.x[0], split], [y - 0.003, y + 0.003], [fz + 0.012, fz + 0.022], seam);
    for (const y of [0.31, 0.55, 0.78]) boxAt(g, [s.x[0] + 0.03, split - 0.03], [y - 0.008, y + 0.008], [fz + 0.002, fz + 0.022], gold);   // 서랍 금색 띠 손잡이
    for (const x of [mid - 0.05, mid + 0.05]) boxAt(g, [x - 0.035, x + 0.035], [0.72, 0.74], [fz, fz + 0.022], gold);
    // 스테인리스 상판 + 개수대 + 뒤턱 + 수전
    boxAt(g, [s.x[0] - 0.02, s.x[1] + 0.02], [top - 0.02, top + 0.01], [fz - 0.02, s.z[1]], steel, 'kitchen_counter');
    boxAt(g, [s.x[0] - 0.02, s.x[1] + 0.02], [top + 0.01, top + 0.06], [s.z[1] - 0.03, s.z[1]], steel);
    boxAt(g, s.bowl_x, [top + 0.011, top + 0.013], [fz + 0.08, s.z[1] - 0.09], dark, 'kitchen_bowl');
    for (const x of [(s.bowl_x[0] + s.bowl_x[1]) / 2, s.bowl_x[0] - 0.3]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10), steel); p.rotation.x = Math.PI / 2; p.position.set(x, top + 0.2, s.z[1] - 0.08); g.add(p);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), steel); h.position.set(x, top + 0.24, s.z[1] - 0.03); g.add(h);
    }
    // 타일: 싱크대 뒤 벽(상판 위) + 오른쪽 타일 기둥 면(바닥부터)
    const tm = tileMaterial(); const tt = k.tile_top;
    tilePlane(g, s.x[1] - s.x[0] + 0.04, tt - top, new THREE.Vector3((s.x[0] + s.x[1]) / 2, (top + tt) / 2, s.z[1] - 0.004), Math.PI, tm);
    const wx = s.x[0] - 0.018, zlen = s.z[1] - nz; tilePlane(g, zlen, tt, new THREE.Vector3(wx, tt / 2, nz + zlen / 2), Math.PI / 2, tm);
    // 수납 코너: 올리브색 카운터(받침 없이 벽에 고정) · 박스 · 회색 장 · 나무 선반
    const c = k.counter; boxAt(g, c.x, [c.h - 0.03, c.h], c.z, std(0x7b8064, { roughness: 0.5 }), 'kitchen_side_counter');
    boxAt(g, [c.x[0] + 0.06, c.x[1] - 0.06], [0, 0.3], [c.z[0] + 0.08, c.z[1] - 0.03], std(0xa67c4e, { roughness: 0.95 }), 'kitchen_box');
    const cb = k.cabinet; boxAt(g, cb.x, [0, cb.h], cb.z, std(0x8e9194, { roughness: 0.7 }), 'kitchen_gray_cabinet');
    boxAt(g, [nx[0] + 0.05, nx[0] + 0.55], [1.93, 1.96], [nz - 0.2, nz], std(0xcfae7a, { roughness: 0.8 }), 'kitchen_shelf');
  }
  for (const d of meta.door_openings || []) {
    const wall = (meta.elements || []).find((e) => e.id === d.wall); if (!wall || wall.axis !== 'z') continue;   // 현재는 X 방향 벽(z=상수)만
    const g = new THREE.Group(); g.name = 'toilet_door'; root.add(g); g.userData.surface = 'toilet';
    // 교체 문(디자인): 다크 월넛 패널 문 — 참고 사진의 거울에 비친 문. finish 'steel' 이면 기존 회색 철문
    const wood = d.finish !== 'steel';
    const frameM = wood ? std(0x4a2418, { roughness: 0.5, metalness: 0.05 }) : std(0x8b8e90, { metalness: 0.3, roughness: 0.45 }), leafM = wood ? std(0x5a2d1f, { roughness: 0.45, metalness: 0.05 }) : std(0x63666a, { metalness: 0.45, roughness: 0.38 }), steel = wood ? std(0xb8bbbd, { metalness: 0.85, roughness: 0.28 }) : std(0xc3c6c8, { metalness: 0.7, roughness: 0.3 });   // 월넛(적갈색) + 새틴 니켈 레버 — 참고 사진
    const z0 = wall.offset - 0.07, z1 = wall.offset + 0.07, jt = 0.035;
    boxAt(g, [d.from, d.from + jt], [0, d.y1], [z0, z1], frameM); boxAt(g, [d.to - jt, d.to], [0, d.y1], [z0, z1], frameM); boxAt(g, [d.from, d.to], [d.y1 - jt, d.y1], [z0, z1], frameM);
    // 문짝: 경첩 쪽(from)에서 방 쪽으로 열림(기본 열린 상태). 닫으면 문틀 안에 들어간다
    const lw = d.to - d.from - 2 * jt - 0.006, lh = d.y1 - jt - 0.015, t = 0.04, side = d.room_side || -1;
    // 경첩: hinge 'from'(서쪽) 또는 'to'(동쪽). room_side +1 = 세면실 쪽(+z)으로 열림(안여닫이), −1 = 홀 쪽
    const hs = d.hinge === 'to' ? -1 : 1; const pivot = new THREE.Group(); pivot.position.set(hs > 0 ? d.from + jt : d.to - jt, 0, side < 0 ? z0 : z1); g.add(pivot); const lz = -side * t / 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw, lh, t), leafM); leaf.position.set(hs * lw / 2, 0.01 + lh / 2, lz); pivot.add(leaf);
    if (wood) {   // 양면 2단 패널(위 길게·아래 짧게): 몰딩 테두리 + 안쪽 오목 판
      const panM = std(0x3a1a11, { roughness: 0.55 }), inM = std(0x663626, { roughness: 0.5 }); const pw = lw - 0.2;
      for (const [y0, y1] of [[0.18, 0.78], [0.95, lh - 0.1]]) for (const sz of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(pw, y1 - y0, 0.012), panM); rim.position.set(hs * lw / 2, (y0 + y1) / 2, lz + sz * (t / 2 + 0.006)); pivot.add(rim);
        const inn = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.07, y1 - y0 - 0.07, 0.014), inM); inn.position.set(hs * lw / 2, (y0 + y1) / 2, lz + sz * (t / 2 + 0.007)); pivot.add(inn);
      }
    }
    for (const sz of [-1, 1]) { const lev = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.018), steel); lev.position.set(hs * (lw - 0.1), 0.98, lz + sz * (t / 2 + 0.03)); pivot.add(lev); const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 14), steel); rose.rotation.x = Math.PI / 2; rose.position.set(hs * (lw - 0.06), 0.98, lz + sz * (t / 2 + 0.008)); pivot.add(rose); }
    const closer = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.06), std(0x2b2b2b)); closer.position.set(hs * 0.2, lh - 0.04, lz + side * (t / 2 + 0.03)); pivot.add(closer);
    hinge(pivot, 0, -side * hs * (d.swing_deg ?? 70) * Math.PI / 180, true, 'toilet_door_leaf');
    // 안쪽: 벽걸이 세면대(왼쪽 벽) + 안쪽 칸막이 문(오른쪽 벽) — 사진 11
    const inner = (meta.elements || []).filter((e) => e.type === 'wall' && e.axis === 'x' && e.from <= wall.offset + 0.1 && e.to > wall.offset + 1.0 && e.offset > d.from - 0.3 && e.offset < d.to + 0.6);
    const right = inner.reduce((a, e) => (!a || e.offset < a.offset ? e : a), null), left = inner.reduce((a, e) => (!a || e.offset > a.offset ? e : a), null);
    const st = meta.toilet_stall;
    if (left && left !== right) { const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std(0xb8bbbd, { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide })); bowl.scale.y = 0.55; bowl.position.set(left.offset - 0.05 - 0.17, 0.82, st?.basin_z ?? wall.offset + 0.62); g.add(bowl); }
    if (right) {
      const dz = st?.door_z || [wall.offset + 0.64, wall.offset + 1.29], wf = right.offset, ft = 0.03, brown = std(0x5a3d28, { roughness: 0.6 });
      boxAt(g, [wf - 0.1, wf + 0.02], [0, 1.88], [dz[0], dz[0] + ft], brown); boxAt(g, [wf - 0.1, wf + 0.02], [0, 1.88], [dz[1] - ft, dz[1]], brown); boxAt(g, [wf - 0.1, wf + 0.02], [1.85, 1.88], dz, brown);
      const sw = dz[1] - dz[0] - 2 * ft - 0.006, sh = 1.82, stt = 0.035;
      const sp = new THREE.Group(); sp.position.set(wf, 0, dz[1] - ft); g.add(sp);   // 경첩: 안쪽 끝, 세면실 쪽 면
      const sl = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, stt), std(0x9b968d, { roughness: 0.5 })); sl.position.set(sw / 2, 0.02 + sh / 2, -stt / 2); sp.add(sl);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), steel); kn.position.set(sw - 0.07, 0.95, 0.02); sp.add(kn);
      hinge(sp, Math.PI / 2, Math.PI / 2 - 1.25, false, 'stall_door_leaf');
    }
    // 양변기 칸(Polycam 스캔 확인 — Scaniverse 에는 비어 있던 곳): 베이지 벽·바닥 + 양변기(물탱크는 큰방 쪽 벽)
    if (st) {
      const beige = std(0xe4d6bb, { roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }), white = std(0xf3f1ec, { roughness: 0.25 });
      boxAt(g, st.x, [0, 0.004], st.z, std(0xd8c6a2, { roughness: 0.9 }), 'toilet_stall_floor');
      boxAt(g, st.x, [0, ceil], [st.z[1], st.z[1] + 0.1], beige, 'toilet_stall_back');
      boxAt(g, [st.x[0], st.x[0] + 0.004], [0, ceil], st.z, beige); const dz = st.door_z; if (dz) { boxAt(g, [st.x[1] - 0.004, st.x[1]], [0, ceil], [st.z[0], dz[0]], beige); boxAt(g, [st.x[1] - 0.004, st.x[1]], [0, ceil], [dz[1], st.z[1]], beige); boxAt(g, [st.x[1] - 0.004, st.x[1]], [1.88, ceil], dz, beige); } else boxAt(g, [st.x[1] - 0.004, st.x[1]], [0, ceil], st.z, beige); boxAt(g, st.x, [0, ceil], [st.z[0], st.z[0] + 0.004], beige);
      const cx = (st.x[0] + st.x[1]) / 2, z0 = st.z[0] + 0.005;
      boxAt(g, [cx - 0.19, cx + 0.19], [0.42, 0.82], [z0, z0 + 0.19], white, 'toilet_wc_tank');
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 18), white); base.scale.z = 1.35; base.position.set(cx, 0.18, z0 + 0.42); g.add(base);
      const seat = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 20), white); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.35; seat.position.set(cx, 0.4, z0 + 0.45); g.add(seat);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 20), std(0xeceae4, { roughness: 0.3 })); lid.scale.z = 1.3; lid.position.set(cx, 0.43, z0 + 0.45); g.add(lid);
      boxAt(g, [st.x[0] + 0.004, st.x[0] + 0.03], [0.68, 0.74], [z0 + 0.5, z0 + 0.64], steel);   // 휴지걸이
    }
  }
  root.traverse((m) => { if (m.isMesh) m.userData.surface = m.parent?.userData.surface || 'fixture'; });
  return root;
}

// 스캔 복원 벽(상자·텍스처 면·띠)에 문 구멍을 낸다. 축정렬 상자/사각면만 대상 — 조각(왼·오·위·아래)으로 나눠 다시 붙인다.
// axis: 벽 축('z' = 벽이 X 방향으로 뻗음 → 길이방향 t = x). 텍스처 UV 는 (t, y) 의 1차식으로 다시 계산.
export function cutWallOpening(mesh, axis, t0, t1, y0, y1) {
  mesh.updateWorldMatrix(true, false); const mw = mesh.matrixWorld, inv = mw.clone().invert();
  const src = mesh.geometry; const pos = src.attributes.position; const n = pos.count; const ti = axis === 'z' ? 0 : 2;
  const P = []; const v = new THREE.Vector3(); let tmin = Infinity, tmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mw); P.push(v.clone()); const t = v.getComponent(ti); tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y); }
  if (t1 <= tmin || t0 >= tmax || y1 <= ymin || y0 >= ymax) return false;
  const a = Math.max(t0, tmin), b = Math.min(t1, tmax), c = Math.max(y0, ymin), d = Math.min(y1, ymax);
  const pieces = [];
  if (a > tmin + 1e-3) pieces.push([tmin, a, ymin, ymax]); if (b < tmax - 1e-3) pieces.push([b, tmax, ymin, ymax]);
  if (d < ymax - 1e-3) pieces.push([a, b, d, ymax]); if (c > ymin + 1e-3) pieces.push([a, b, ymin, c]);
  // UV = 1차식(t, y) 맞춤 (텍스처가 있을 때만)
  const uvA = src.attributes.uv; const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material; let fit = null;
  if (uvA && mat?.map) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bu = [0, 0, 0], bv = [0, 0, 0];
    for (let i = 0; i < n; i++) { const r = [1, P[i].getComponent(ti), P[i].y]; for (let p = 0; p < 3; p++) { for (let q = 0; q < 3; q++) A[p][q] += r[p] * r[q]; bu[p] += r[p] * uvA.getX(i); bv[p] += r[p] * uvA.getY(i); } }
    const solve = (M, y) => { const m = M.map((row, i) => [...row, y[i]]); for (let i = 0; i < 3; i++) { let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r; [m[i], m[p]] = [m[p], m[i]]; if (Math.abs(m[i][i]) < 1e-12) return null; for (let r = 0; r < 3; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let q = i; q < 4; q++) m[r][q] -= f * m[i][q]; } } return m.map((row, i) => row[3] / row[i]); };
    const cu = solve(A, bu), cv = solve(A, bv); if (cu && cv) fit = (t, y) => [cu[0] + cu[1] * t + cu[2] * y, cv[0] + cv[1] * t + cv[2] * y];
  }
  const geos = pieces.map(([p0, p1, q0, q1]) => {
    const g = src.clone(); const gp = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const w = P[i].clone(); const t = w.getComponent(ti);
      const nt = p0 + (tmax > tmin ? (t - tmin) / (tmax - tmin) : 0) * (p1 - p0), ny = q0 + (ymax > ymin ? (w.y - ymin) / (ymax - ymin) : 0) * (q1 - q0);
      w.setComponent(ti, nt); w.y = ny; if (fit) g.attributes.uv.setXY(i, ...fit(nt, ny)); w.applyMatrix4(inv); gp.setXYZ(i, w.x, w.y, w.z);
    }
    return g;
  });
  const old = mesh.geometry;
  if (!geos.length) { mesh.visible = false; mesh.userData.keepVisible = false; return true; }
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos); if (!merged) return false;
  merged.computeBoundingBox(); merged.computeBoundingSphere(); mesh.geometry = merged; old.dispose(); if (geos.length > 1) geos.forEach((g) => g.dispose());
  return true;
}

// 통로 커튼(이케아 사진처럼 검은 봉 + 짙은 회색 암막 커튼): 벽 면(face_x) 바깥에 봉, 주름 진 한 장을 한쪽으로 걷는다.
// 경첩 대신 '접는 축'(gather 쪽 끝)을 기준으로 가로 비율(scale.x)을 줄였다 늘렸다 — Editor.toggleDoor 가 같은 방식으로 움직인다
export function buildPassCurtain(d, isOpen, onToggle) {
  const g = new THREE.Group(); g.name = 'pass_curtain'; const dir = d.face_dir || 1, x0 = d.face_x, top = d.y1 + 0.07;
  const z0 = d.from - 0.02, z1 = d.to + 0.02, W = z1 - z0, H = top - 0.03;
  const iron = std(0x161616, { metalness: 0.5, roughness: 0.4 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, W + 0.06, 12), iron); rod.rotation.x = Math.PI / 2; rod.position.set(x0 + dir * 0.075, top, (z0 + z1) / 2); g.add(rod);
  for (const z of [z0 - 0.01, z1 + 0.01]) { const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.02), iron); br.position.set(x0 + dir * 0.04, top, z); g.add(br); const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 14), iron); fin.rotation.x = Math.PI / 2; fin.position.set(x0 + dir * 0.075, top, z + (z < (z0 + z1) / 2 ? -0.03 : 0.03)); g.add(fin); }
  // 주름 판: 로컬 x 0…W, 로컬 z 로 주름 깊이. 접는 축은 gather 쪽 끝
  const seg = 48, geo = new THREE.PlaneGeometry(W, H, seg, 1); const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) + W / 2; pos.setX(i, u); pos.setZ(i, Math.sin((u / W) * Math.PI * 14) * 0.025); }
  geo.computeVertexNormals();
  const panel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: d.curtain?.color || '#5c5955', roughness: 0.95, side: THREE.DoubleSide })); panel.position.y = 0.03 + H / 2;
  const toEnd = (d.curtain?.gather || 'to') === 'to'; const pivot = new THREE.Group(); pivot.name = 'pass_curtain_panel'; pivot.add(panel);
  // 로컬 +x 가 접는 축에서 반대쪽 끝으로 향하게: to 끝에서 −Z 로 = 회전 +90°, from 끝에서 +Z 로 = −90°
  pivot.position.set(x0 + dir * 0.06, 0, toEnd ? z1 : z0); pivot.rotation.y = toEnd ? Math.PI / 2 : -Math.PI / 2; g.add(pivot);
  pivot.userData.swing = { kind: 'scale', closed: 1, open: 0.18, isOpen, onToggle, label: '주방 통로 커튼' }; pivot.scale.x = isOpen ? 0.18 : 1;
  pivot.traverse((o) => { o.userData.doorPivot = pivot; }); g.traverse((o) => { if (o.isMesh) o.userData.surface = 'curtain'; });
  return g;
}

// 바닥·천장 메쉬에서 영역 안(삼각형 중심 기준)을 잘라 낸다 — 매장 밖 스캔 잡음 제거. UV 등 속성은 그대로 유지
export function cutRegion(mesh, inside) {
  mesh.updateWorldMatrix(true, false); const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry; const pos = src.attributes.position; const n = pos.count;
  const v = new THREE.Vector3(); const keep = [];
  for (let i = 0; i < n; i += 3) { let cx = 0, cz = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld); cx += v.x / 3; cz += v.z / 3; } if (!inside(cx, cz)) keep.push(i); }
  if (keep.length * 3 === n) { if (src !== mesh.geometry) src.dispose(); return false; }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(src.attributes)) { const a = src.attributes[name]; const arr = new a.array.constructor(keep.length * 3 * a.itemSize); keep.forEach((i, t) => { for (let k = 0; k < 3; k++) for (let c = 0; c < a.itemSize; c++) arr[(t * 3 + k) * a.itemSize + c] = a.array[(i + k) * a.itemSize + c]; }); out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize)); }
  out.computeBoundingBox(); out.computeBoundingSphere(); const old = mesh.geometry; mesh.geometry = out; old.dispose(); if (src !== old) src.dispose(); return true;
}

// 리프(나뭇잎) 모자이크 타일 — 베이지 톤 뾰족 타원이 엇갈려 늘어선 무늬, 크림 줄눈. 한 장 = 0.2 m (타원 4개 폭)
let leafTex = null;
export function leafMosaicMaterial() {
  if (!leafTex) {
    const N = 512, cols = 4, cw = N / cols, lh = cw * 1.6; const cv = document.createElement('canvas'); cv.width = N; cv.height = N; const c = cv.getContext('2d');
    c.fillStyle = '#ece3d3'; c.fillRect(0, 0, N, N);
    const tones = ['#d8c3a5', '#c7a98a', '#e3d2ba', '#b99778', '#d2bb9c', '#e8dcc8'];
    const leaf = (x, y, w, h, col) => { c.beginPath(); c.moveTo(x, y - h / 2); c.quadraticCurveTo(x + w * 0.62, y, x, y + h / 2); c.quadraticCurveTo(x - w * 0.62, y, x, y - h / 2); c.closePath(); c.fillStyle = col; c.fill();
      const g = c.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(90,60,30,0.18)'); c.fillStyle = g; c.fill(); };
    let k = 0; const rows = Math.ceil(N / (lh * 0.5)) + 2;
    for (let r = -1; r < rows; r++) { const y = r * lh * 0.5; const off = (r % 2) ? cw / 2 : 0; for (let i = -1; i <= cols; i++) leaf(i * cw + cw / 2 + off, y, cw * 0.94, lh * 0.94, tones[(k++) % tones.length]); }
    leafTex = new THREE.CanvasTexture(cv); leafTex.colorSpace = THREE.SRGBColorSpace; leafTex.wrapS = leafTex.wrapT = THREE.RepeatWrapping; leafTex.anisotropy = 4;
  }
  const mt = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.3, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 }); mt.userData.shared = true; mt.userData.tileM = 0.2; return mt;
}
// 상자 영역의 네 안쪽 면을 타일로 덮는다(문 자리는 비움). region: {x, z, holes:[{face, from, to, y1}], span:{face:[a,b]}}. face: w=x0면 e=x1면 s=z0면 n=z1면
// region.finish: {face: 'tile' | 'paint'} — 기본 tile. 'paint' = 무지 크림색 페인트 벽 + 같은 크림 톤 체어레일(H 0.92)·걸레받이(참고 사진의 거울에 비친 문 쪽 벽)
export const WASHROOM_PAINT = { wall: '#e4d8c3', rail: '#ece2d0', railY: 0.92, railH: 0.045, railD: 0.018, baseH: 0.10, baseD: 0.012 };   // 11/11: 참고 사진처럼 무지 크림 벽, 체어레일·걸레받이도 같은 크림 톤(조금 밝게)
// fin(12/19, 실제 자재): { tileMat, upperMat, lowerMat, frames } — 거울 벽 벽지 / 나머지 벽 위쪽 / 아래쪽(체어레일 윗선까지, 체어레일·걸레받이도 같은 색). 없으면 예전 리프 타일 + 크림 페인트
// frames = true: 아래쪽을 홀 허리 판넬과 같은 모양으로(높이 0.95 — 걸레받이 2단 0.11 · 액자 프레임 0.19 ~ 0.795 · 위끝 캡 3단 0.075), 색만 아래쪽 색
export function buildWashroomTile(meta, region, ceilH = 2.38, fin = null) {
  const g = new THREE.Group(); g.name = 'washroom_tile'; const mat = fin?.tileMat || leafMosaicMaterial(); const T = mat.userData.tileM || 0.2;
  const sizeOf = (m) => { const s = m?.userData?.wallpaperSize; return s ? (Array.isArray(s) ? s : [s, s]) : [T, T]; };   // 벽지면 한 장 크기 [가로, 세로], 타일이면 타일 크기
  const off = 0.03;   // 홀 마감(판 0.017 + 見切り 0.025)보다 앞에 붙여 그 위를 덮는다
  const paintM = fin?.upperMat || std(new THREE.Color(WASHROOM_PAINT.wall).getHex(), { roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }), lowerM = fin?.lowerMat || null;
  const railM = lowerM ? (() => { const m = lowerM.clone(); m.polygonOffset = false; m.side = THREE.FrontSide; return m; })() : std(new THREE.Color(WASHROOM_PAINT.rail).getHex(), { roughness: 0.7, metalness: 0 });
  const WS = !!(fin?.frames && lowerM), WSH = 0.95;   // 액자 몰딩(허리 판넬 모양)으로 그릴지 · 그 높이(홀 허리 판넬과 같다)
  const ySplit = WS ? WSH : WASHROOM_PAINT.railY + WASHROOM_PAINT.railH;   // 아래쪽 색의 윗선 = 체어레일(캡) 윗선
  const hiM = WS ? (() => { const m = railM.clone(); m.color.multiplyScalar(1.22); return m; })() : null;   // 몰딩 단은 살짝 밝게(홀 허리 판넬과 같은 규칙)
  // 면(key) 위 길이 a ~ b, 높이 y0 ~ y1 에 면에서 o0 만큼 띄운 두께 dep 상자
  const boxOn = (key, f, a, b, y0, y1, dep, o0, m, tag) => { const nrm = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), f.rot); const mid = (a + b) / 2, y = (y0 + y1) / 2;
    const bx = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1 - y0, dep), m); bx.position.copy((key === 'w' || key === 'e') ? new THREE.Vector3(f.at, y, mid) : new THREE.Vector3(mid, y, f.at)).addScaledVector(nrm, o0 + dep / 2); bx.rotation.y = f.rot; bx.userData.surface = tag; g.add(bx); };
  // 홀 허리 판넬(editor.wainscot)과 같은 치수: 걸레받이 2단 · 캡 3단 · 액자 프레임(양 끝 여백 0.14 · 사이 0.16 · 목표 폭 0.72, 띠 폭 35 + 안쪽 단 15)
  const wains = (key, f, a, b) => { const H = WSH, R = 'washroom_rail', F = 'washroom_frame';
    boxOn(key, f, a, b, 0, 0.085, 0.014, 0, railM, R); boxOn(key, f, a, b, 0.085, 0.11, 0.024, 0, railM, R);
    boxOn(key, f, a, b, H - 0.075, H - 0.05, 0.010, 0, hiM, R); boxOn(key, f, a, b, H - 0.05, H - 0.025, 0.022, 0, railM, R); boxOn(key, f, a, b, H - 0.025, H, 0.034, 0, hiM, R);
    const margin = 0.14, gap = 0.16, target = 0.72, fw = 0.035, fi = 0.015, yb = 0.19, yt = H - 0.075 - 0.08, L = b - a - 2 * margin; if (L < 0.30) return;
    const n = Math.max(1, Math.round((L + gap) / (target + gap))), w = (L - (n - 1) * gap) / n; if (w < 0.28) return;
    for (let i = 0; i < n; i++) { const l = a + margin + i * (w + gap), r = l + w, m = (fw - fi) / 2;
      boxOn(key, f, l, r, yb, yb + fw, 0.008, 0, railM, F); boxOn(key, f, l, r, yt - fw, yt, 0.008, 0, railM, F); boxOn(key, f, l, l + fw, yb, yt, 0.008, 0, railM, F); boxOn(key, f, r - fw, r, yb, yt, 0.008, 0, railM, F);
      boxOn(key, f, l + m, r - m, yb + m, yb + m + fi, 0.007, 0.008, hiM, F); boxOn(key, f, l + m, r - m, yt - m - fi, yt - m, 0.007, 0.008, hiM, F); boxOn(key, f, l + m, l + m + fi, yb + m, yt - m, 0.007, 0.008, hiM, F); boxOn(key, f, r - m - fi, r - m, yb + m, yt - m, 0.007, 0.008, hiM, F); } };
  const quad = (w, h, pos, rotY, kind = 'tile', u0 = 0, pm = null) => {   // u0: 조각의 길이방향 시작(월드) — 조각끼리 무늬가 이어지도록 UV 를 월드 기준으로
    const useM = kind === 'tile' ? mat : (pm || paintM); const S = sizeOf(useM);
    const geo = new THREE.PlaneGeometry(w, h); const uv = geo.attributes.uv; const y0 = pos.y - h / 2; for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * w) / S[0], (y0 + uv.getY(i) * h) / S[1]);
    const mm = new THREE.Mesh(geo, useM); mm.position.copy(pos); mm.rotation.y = rotY; mm.userData.surface = kind === 'tile' ? 'washroom_tile' : 'washroom_paint'; g.add(mm);
    if (kind !== 'tile' && !WS) {   // 체어레일·걸레받이: 면 법선 쪽으로 튀어나온 상자(구멍 구간은 사각형 분할에서 이미 빠짐)
      const P = WASHROOM_PAINT; const nrm = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY); const y0 = pos.y - h / 2, y1 = pos.y + h / 2;
      for (const [cy, ch, cd] of [[P.railY + P.railH / 2, P.railH, P.railD], [P.baseH / 2, P.baseH, P.baseD]]) {
        if (cy - ch / 2 < y0 - 1e-3 || cy + ch / 2 > y1 + 1e-3) continue;
        const bx = new THREE.Mesh(new THREE.BoxGeometry(w, ch, cd), railM); bx.position.copy(pos).setY(cy).addScaledVector(nrm, cd / 2); bx.rotation.y = rotY; bx.userData.surface = 'washroom_rail'; g.add(bx);
      }
    }
  };
  const faces = { w: { len: [region.z[0], region.z[1]], at: region.x[0] + off, rot: Math.PI / 2 }, e: { len: [region.z[0], region.z[1]], at: region.x[1] - off, rot: -Math.PI / 2 }, s: { len: [region.x[0], region.x[1]], at: region.z[0] + off, rot: 0 }, n: { len: [region.x[0], region.x[1]], at: region.z[1] - off, rot: Math.PI } };
  // 아치 출입구가 있는 구간: 아치 모양으로 도려낸 한 장(ShapeGeometry). hole {face, shape:'arch', from, to, spring}
  const archPiece = (key, f, h, kind) => {
    const sgn = (key === 's' || key === 'e') ? 1 : -1;   // 회전 뒤 로컬 +x 가 월드 길이방향과 같은지
    const W = h.to - h.from, r = W / 2, sp = h.spring || 1.62; const sh = new THREE.Shape();
    const P = (u, y) => sh.lineTo(sgn * u, y); sh.moveTo(sgn * h.from, 0); P(h.from, sp);
    for (let i = 0; i <= 24; i++) { const a = Math.PI - (i / 24) * Math.PI; P(h.from + r + Math.cos(a) * r, sp + Math.sin(a) * r); }   // 반원(왼쪽→오른쪽)
    const top = (region.heights || {})[key] || ceilH; P(h.to, 0); P(h.to, top); P(h.from, top); sh.closePath();
    const m = kind === 'tile' ? mat : paintM; const S = sizeOf(m);
    const geo = new THREE.ShapeGeometry(sh, 4); const uv = geo.attributes.uv, ps = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, sgn * ps.getX(i) / S[0], ps.getY(i) / S[1]);
    const mm = new THREE.Mesh(geo, kind === 'tile' ? (m.side === THREE.DoubleSide ? m : (() => { const c = m.clone(); c.side = THREE.DoubleSide; c.userData.shared = true; return c; })()) : paintM);
    mm.rotation.y = f.rot; if (key === 'w' || key === 'e') mm.position.set(f.at, 0, 0); else mm.position.set(0, 0, f.at); mm.userData.surface = kind === 'tile' ? 'washroom_tile' : 'washroom_paint'; g.add(mm);
  };
  for (const [key, f] of Object.entries(faces)) {
    const kind = (region.finish || {})[key] || 'tile'; const all = (region.holes || []).filter((h) => h.face === key);
    const arches = all.filter((h) => h.shape === 'arch'); for (const h of arches) archPiece(key, f, h, kind);
    const holes = all.filter((h) => h.shape !== 'arch').map((h) => [h.from - 0.02, h.to + 0.02, -1, h.y1 + 0.02]).concat(arches.map((h) => [h.from, h.to, -1, ceilH + 1]));
    const len = (region.span || {})[key] || f.len;   // span: 그 면 중 일부만
    const top = (region.heights || {})[key] || ceilH;   // heights: 천장에서 띄운 신설 벽의 면은 그 높이까지만
    for (const [a, b, c0, c1] of subtractRects([len[0], len[1], 0, top], holes)) {
      const put = (d0, d1, pm) => { if (d1 - d0 < 1e-4) return; const mid = (a + b) / 2, y = (d0 + d1) / 2; const pos = (key === 'w' || key === 'e') ? new THREE.Vector3(f.at, y, mid) : new THREE.Vector3(mid, y, f.at); quad(b - a, d1 - d0, pos, f.rot, kind, a, pm); };
      if (kind !== 'tile' && lowerM) { put(c0, Math.min(c1, ySplit), lowerM); put(Math.max(c0, ySplit), c1, null); if (WS && c0 < 0.01 && c1 >= ySplit - 1e-3) wains(key, f, a, b); } else put(c0, c1, null);   // 아래쪽 색이 있으면 체어레일 윗선에서 위·아래로 나눠 칠한다
    }
  }
  return g;
}
