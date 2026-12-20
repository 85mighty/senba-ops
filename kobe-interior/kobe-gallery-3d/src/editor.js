// 편집기 — 번호 매긴 면(벽 세그먼트·기둥·천장·바닥 타일) 선택, 마감/몰딩/액자/거울/실측, 창·커튼, 소품, 랜드마크, 측정, 저장.
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { REAL_COLORS, PALETTE_WALL, PALETTE_FLOOR, PALETTE_CEIL, PALETTE_CURTAIN, PALETTE_TRIM, PALETTE_LOWER, FRAME_STYLES, PROP_TYPES } from './design.js';
import { buildProp, buildWindow, buildCurtain, measureLine, WALL_MOUNT } from './props.js';
import { disposeTree } from './viewer.js';
import { isFixtureWall, isExteriorWall, exteriorSpans, doorOpenings, openingOn, serviceOf, subtractRects, floorKept, inExterior, closureWallsAll, closureOn, closureWalls, closureOf, closureShift, closureXform, inOutside, isDemolished } from './scope.js';
import { buildFixtures, cutWallOpening, buildPassCurtain, cutRegion, buildWashroomTile } from './fixtures.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TILE = 1.5;

export class Editor {
  // エアサーモパネルlite D(판매 표기): 두께 7 mm, 앞면 313 mm·유효 폭 304 mm(겹쳐 끼움), 홈은 이음과 판 가운데. 見切り材 25×12 mm.
  // bandProj = 검은 띠가 벽에서 튀어나온 두께(실측 1 cm). 사양·실측표: kobe-interior/03-자재-실측.md
  static AIR_PANEL = { t: 0.007, w: 0.304, grooves: 2, bandProj: 0.010, capD: 0.025, capH: 0.012 };   // bandProj 실측 1 cm(11/07)
  static WAINSCOT_GAIN = [2.4, 2.6, 3.3];   // 허리 판넬 색 보정(위 설명)
  static WAINSCOT_H = 0.95;   // 원목 허리 판넬 위끝 높이(m) — 검은 띠 위끝 0.89 를 덮는다
  static FLOOR_TEX_M = 2.16;   // scripts/make_floor_texture.py SIZE_M 과 같게
  static FLOOR_TEX_SIZE = { herringbone: 1.2728 };   // 텍스처별 한 장 크기(m) — scripts/make_herringbone_texture.py SIZE_M. 없으면 FLOOR_TEX_M
  static LONG_PRESS = 450;   // 소품을 옮기려면 이만큼(ms) 누르고 있어야 한다
  constructor(viewer, interior, store, toast) {
    this.v = viewer; this.i = interior; this.s = store; viewer.footprintOf = (el) => store.footprint(el); this.meta = viewer.meta; this.toast = toast;
    this.enabled = false; this.selected = null; this.placing = null; this.measuring = null;
    this.root = new THREE.Group(); this.root.name = 'editor'; viewer.scene.add(this.root);
    this.overlays = new THREE.Group(); this.picks = new THREE.Group(); this.labels = new THREE.Group(); this.hl = new THREE.Group();
    this.windows = new THREE.Group(); this.windows.name = 'windows'; this.props = new THREE.Group(); this.props.name = 'props'; this.marks = new THREE.Group(); this.measures = new THREE.Group();
    for (const g of [this.overlays, this.picks, this.labels, this.hl, this.windows, this.props, this.marks, this.measures]) this.root.add(g);
    this.labels.visible = false; this.picks.visible = false;
    this.intCeil = null;   // 내부 천장(단일). 위에서 볼 때는 뷰어 자동 클리핑으로 사라진다
    this.bands = new THREE.Group(); this.bands.name = 'bands'; this.root.add(this.bands);
    this.hidden = new Set(); try { const h = JSON.parse(localStorage.getItem('kobe3d.hidden') || '[]'); for (const x of h) if (!String(x).startsWith('ceiling_t')) this.hidden.add(x); } catch {}
    this.autoHide = true; try { this.autoHide = localStorage.getItem('kobe3d.autoHide') !== '0'; } catch {}   // 기본 켬, 끄면 기억
    this._autoHidden = new Set();
    viewer.controls.addEventListener('change', () => { if (this.autoHide) this.scheduleAutoHide(); });
    this.tc = new TransformControls(viewer.camera, viewer.renderer.domElement); this.tc.setSize(0.7); this.tc.showY = false; this.tc.enabled = false;   // 화살표 기즈모는 쓰지 않음(길게 눌러 끌기) — 포인터를 붙잡지 않게 끔
    viewer.scene.add(this.tc.getHelper ? this.tc.getHelper() : this.tc);
    this.tc.addEventListener('dragging-changed', (e) => { viewer.controls.enabled = !e.value; if (!e.value) this.onDragEnd(); });
    this.tc.addEventListener('objectChange', () => { const o = this.tc.object; if (o) o.position.y = 0; });
    this.buildItems(); this.buildPicks(); this.buildLabels();
    this.rebuildAll();
    store.onChange(() => { this.rebuildAll(); this.renderInspector(); });
  }
  get ceil() { return this.meta.ceiling_height_m || 2.4; }
  get chair() { return this.meta.chair_rail_height_m || 0.9; }
  get base() { return this.meta.baseboard_height_m || 0.1; }
  allWalls() { return (this.meta.elements || []).filter((e) => e.type === 'wall').concat(closureWallsAll(this.meta, this.s.design)); }
  // 꾸밀 수 있는 벽 — 싱크대 앞면처럼 벽이 아닌 면, 입구 밖 벽은 뺀다(번호는 그대로 유지)
  walls() { const gone = new Set(this.meta.removed_elements || []); return this.allWalls().filter((e) => !gone.has(e.id) && !isFixtureWall(this.meta, e.id) && !isExteriorWall(this.meta, e) && (!e.virtual || closureOn(this.meta, this.s.design, e.id))); }
  allColumns() { const gone = new Set(this.meta.removed_elements || []); return (this.meta.elements || []).filter((e) => ['wide_column', 'thin_column'].includes(e.type) && !gone.has(e.id)); }   // 실측에서 없다고 확인한 기둥 제외
  columns() { return this.allColumns().filter((e) => !isDemolished(this.s.design, e.id)); }   // 철거 계획 기둥은 디자인에서 뺌

  // ---------------- 번호 매긴 항목
  buildItems() {
    this.items = []; let n = 0;
    const deco = new Set(this.walls().map((w) => w.id));
    for (const w of this.allWalls()) { n++; w.num = n; if (deco.has(w.id)) this.items.push({ kind: 'wall', id: w.id, label: `벽 ${n}`, el: w }); }
    let c = 0; for (const col of this.allColumns()) { c++; col.num = c; if (isDemolished(this.s.design, col.id)) continue; this.items.push({ kind: 'column', id: col.id, label: `기둥 ${c}${col.id === this.meta.central_wide_column ? ' (넓은 가벽)' : ''}`, el: col }); }
    // 천장/바닥 타일: 바닥 bbox 를 TILE 격자로
    const b = this.meta.bounds_world_m; const x0 = b.min[0], z0 = b.min[2]; const nx = Math.ceil((b.max[0] - x0) / TILE), nz = Math.ceil((b.max[2] - z0) / TILE);
    this.tiles = []; let t = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const tile = { i, j, x: [x0 + i * TILE, Math.min(x0 + (i + 1) * TILE, b.max[0])], z: [z0 + j * TILE, Math.min(z0 + (j + 1) * TILE, b.max[2])], last: { x: i === nx - 1, z: j === nz - 1 } };
      if (!this.tileOnFloor(tile)) continue; t++; tile.num = t; this.tiles.push(tile);
      this.items.push({ kind: 'floor', id: `floor_t${t}`, label: `바닥 ${t}`, tile });
    }
    this.items.push({ kind: 'ceiling', id: 'ceiling', label: '천장 전체' }); this.items.push({ kind: 'floor', id: 'floor', label: '바닥 전체' });
  }
  // 복원 바닥 격자(0.1 m 칸)의 삼각형 — 바닥 칠은 이 모양 그대로 덮어 벽 가장자리까지 빈틈이 없게 한다
  floorTris() {
    if (this._floorTris !== undefined) return this._floorTris; this._floorTris = null;
    let src = null; this.v.loaded?.reconstructed?.traverse((o) => { if (o.isMesh && o.name === 'floor') src = o; }); if (!src) return null;
    src.updateWorldMatrix(true, false); const g = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry.clone(); g.applyMatrix4(src.matrixWorld);
    const p = g.attributes.position.array; const keep = [];
    for (let i = 0; i < p.length; i += 9) if (!inOutside(this.meta, (p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3)) keep.push(i);   // 매장 밖 바닥은 뺌
    // 12/12: 복원 격자에서 빠진 바닥 칸(meta.floor_patches — 벽 가장자리의 빈 줄)을 사각형으로 메운다
    const fy = p.length ? p[1] : 0, extra = []; for (const r of this.meta.floor_patches || []) { const [x0, x1] = r.x, [z0, z1] = r.z; extra.push(x0, fy, z0, x0, fy, z1, x1, fy, z1, x0, fy, z0, x1, fy, z1, x1, fy, z0); }
    const out = new Float32Array(keep.length * 9 + extra.length); keep.forEach((i, k) => out.set(p.subarray(i, i + 9), k * 9)); out.set(extra, keep.length * 9);
    this._floorTris = out; return this._floorTris;
  }
  tileGeometry(tile, last, paintOnly = false) {
    const pos = this.floorTris(); if (!pos) return null; const out = [];
    for (let i = 0; i < pos.length; i += 9) {
      const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
      if (paintOnly) { const bx = (Math.min(pos[i], pos[i + 3], pos[i + 6]) + Math.max(pos[i], pos[i + 3], pos[i + 6])) / 2, bz = (Math.min(pos[i + 2], pos[i + 5], pos[i + 8]) + Math.max(pos[i + 2], pos[i + 5], pos[i + 8])) / 2; if (floorKept(this.meta, bx, bz)) continue; }   // 칠: 입구 밖·주방·화장실 바닥은 그대로
      if (cx >= tile.x[0] && (cx < tile.x[1] || (last.x && cx <= tile.x[1] + 0.2)) && cz >= tile.z[0] && (cz < tile.z[1] || (last.z && cz <= tile.z[1] + 0.2))) for (let k = 0; k < 9; k++) out.push(pos[i + k]);
    }
    if (!out.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); geo.computeVertexNormals(); this.floorUV(geo); return geo;
  }
  // 바닥 텍스처 좌표: 실제 m 단위. 원목 판 길이 방향 = Z(스캔 위에서 본 판 방향), 텍스처 한 장 = FLOOR_TEX_M
  floorUV(geo) { const p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) / Editor.FLOOR_TEX_M; uv[i * 2 + 1] = p.getX(i) / Editor.FLOOR_TEX_M; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }
  floorMat(paint) {
    if (!paint?.startsWith('tex:')) return this.paintMat(paint);
    this._floorTex = this._floorTex || {}; if (this._floorTex[paint]) return this._floorTex[paint];
    const tex = new THREE.TextureLoader().load(`../assets/textures/floor_${paint.slice(4)}.jpg`); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; { const sz = Editor.FLOOR_TEX_SIZE[paint.slice(4)]; if (sz) tex.repeat.set(Editor.FLOOR_TEX_M / sz, Editor.FLOOR_TEX_M / sz); } tex.anisotropy = Math.min(8, this.v.renderer.capabilities.getMaxAnisotropy());
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1 }); m.userData.shared = true; return (this._floorTex[paint] = m);
  }
  // 임의 사각 영역의 바닥 형상(0.1 m 복원 격자 기준) — 카펫 등
  regionGeometry(r) {
    const pos = this.floorTris(); if (!pos) return null; const out = [];
    for (let i = 0; i < pos.length; i += 9) { const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3; if (cx >= r.x[0] && cx <= r.x[1] && cz >= r.z[0] && cz <= r.z[1]) for (let k = 0; k < 9; k++) out.push(pos[i + k]); }
    if (!out.length) return null; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); geo.computeVertexNormals(); return geo;
  }
  tileOnFloor(tile) { if (!this.floorTris()) return true; tile.geo = this.tileGeometry(tile, tile.last || {}); return !!tile.geo; }
  itemById(id) { return this.items.find((x) => x.id === id); }

  // 벽 세그먼트: 분할 수에 따라 구간 나눔
  segmentsOf(w) {
    const sp = this.s.getSurface(w.id); const n = Math.max(1, Math.min(8, sp.splits || 1)); const L = w.to - w.from; const out = [];
    for (let k = 0; k < n; k++) out.push({ key: `${w.id}#${k}`, idx: k, from: w.from + (L * k) / n, to: w.from + (L * (k + 1)) / n });
    return out;
  }
  placeOnWall(obj, w, t, y, off) { this.i.placeOnWall(obj, w, t, y, off); }
  // 벽 안쪽(또는 양면) 사각형 메쉬
  wallQuad(w, t0, t1, y0, y1, off, mat, side = null) {
    const geo = new THREE.PlaneGeometry(t1 - t0, y1 - y0); const S0 = mat?.userData?.wallpaperSize, S = S0 ? (Array.isArray(S0) ? S0 : [S0, S0]) : null;   // 한 장 크기: 숫자(정사각) 또는 [가로, 세로]
    if (S) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (t0 + uv.getX(i) * (t1 - t0)) / S[0], (y0 + uv.getY(i) * (y1 - y0)) / S[1]); }   // 벽 길이방향 t·높이 y 기준 → 조각이 갈려도 무늬가 이어진다
    const m = new THREE.Mesh(geo, mat); const sw = side ? { ...w, inward: side } : w;
    this.placeOnWall(m, sw, (t0 + t1) / 2, (y0 + y1) / 2, off); return m;
  }
  // 꾸밈을 하지 않을 벽면 구멍 [t0,t1,y0,y1]: 창(틀 포함), 문 개구부, 입구 밖 구간
  holesOf(w) {
    if (!w || w.key) return [];   // 기둥 면
    const H = [];
    for (const win of this.s.windowsOf(w.id)) H.push([win.from - 0.04, win.to + 0.04, win.y0 - 0.04, win.y1 + 0.04]);
    for (const d of doorOpenings(this.meta, w.id, this.s.design)) H.push([d.from - 0.03, d.to + 0.03, -1, d.y1 + 0.03]);
    for (const [a, b] of exteriorSpans(this.meta, w)) H.push([a, b, -1, 99]);
    return H;
  }
  // 벽면 사각형을 구멍을 피해 여러 장으로 — 각 조각마다 fn(t0, t1, y0, y1)
  eachPiece(w, t0, t1, y0, y1, fn) { for (const r of subtractRects([t0, t1, y0, y1], this.holesOf(w))) fn(...r); }
  // 벽 위끝: 천장에서 띄운 신설 벽(closure.height)은 그 높이까지만 — 칠·픽·띠가 모두 같은 값을 쓴다
  wallTop(w) { if (!w?.virtual) return this.ceil; const c = closureOf(this.meta, w.id); return c?.height || this.ceil; }
  zoneRange(zone, w = null) { const top = this.wallTop(w); return zone === 'upper' ? [this.chair, top] : zone === 'lower' ? [this.base, this.chair] : [0, top]; }

  // ---------------- 픽 메쉬 (투명) & 라벨
  buildPicks() {
    disposeTree(this.picks); const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
    for (const w of this.walls()) for (const seg of this.segmentsOf(w)) {
      const sides = w.two_sided ? [w.inward, -w.inward] : [w.inward];
      for (const sd of sides) { const q = this.wallQuad(w, seg.from, seg.to, 0, this.wallTop(w), 0.03, mat, sd); q.userData.pick = { kind: 'wall', id: w.id, seg: seg.key }; this.picks.add(q); }
    }
    for (const col of this.columns()) { const fp = this.s.footprint(col); const m = new THREE.Mesh(new THREE.BoxGeometry(fp.x[1] - fp.x[0] + 0.06, this.ceil, fp.z[1] - fp.z[0] + 0.06), mat); m.position.set((fp.x[0] + fp.x[1]) / 2, this.ceil / 2, (fp.z[0] + fp.z[1]) / 2); m.userData.pick = { kind: 'column', id: col.id }; this.picks.add(m); }
    for (const tile of this.tiles) for (const [kind, y] of [['ceiling', this.ceil - 0.03], ['floor', 0.03]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(tile.x[1] - tile.x[0], tile.z[1] - tile.z[0]), mat); m.rotation.x = -Math.PI / 2; m.position.set((tile.x[0] + tile.x[1]) / 2, y, (tile.z[0] + tile.z[1]) / 2); m.userData.pick = { kind, id: kind === 'ceiling' ? 'ceiling' : `${kind}_t${tile.num}` }; this.picks.add(m);
    }
  }
  buildLabels() {
    disposeTree(this.labels);
    const add = (text, pos, color) => { const sp = this.v.textSprite(text, color); sp.scale.set(0.9, 0.22, 1); sp.position.copy(pos); this.labels.add(sp); };
    for (const w of this.walls()) { const p = new THREE.Vector3(); const t = (w.from + w.to) / 2; if (w.axis === 'x') p.set(w.offset + w.inward * 0.25, this.ceil - 0.25, t); else p.set(t, this.ceil - 0.25, w.offset + w.inward * 0.25); add(`벽 ${w.num}`, p, '#ffe08a'); }
    for (const col of this.columns()) { const fp = this.s.footprint(col); add(`기둥 ${col.num}`, new THREE.Vector3((fp.x[0] + fp.x[1]) / 2, this.ceil - 0.15, (fp.z[0] + fp.z[1]) / 2), '#ffb0b0'); }
    if (!this.tileLabels) { this.tileLabels = new THREE.Group(); this.tileLabels.visible = false; this.root.add(this.tileLabels); }
    disposeTree(this.tileLabels);
    const addT = (text, pos, color) => { const sp = this.v.textSprite(text, color); sp.scale.set(0.6, 0.15, 1); sp.position.copy(pos); this.tileLabels.add(sp); };
    for (const t of this.tiles) { const cx = (t.x[0] + t.x[1]) / 2, cz = (t.z[0] + t.z[1]) / 2; addT(`바닥 ${t.num}`, new THREE.Vector3(cx, 0.08, cz), '#d2ffc9'); }
  }
  setLabels(on) { this.labels.visible = on; }
  // ①②(스캔 비교)에서는 디자인·설비 그림을 숨기고 스캔만 보인다
  setModelVisible(on) { this.modelOn = on; for (const g of [this.overlays, this.bands, this.windows, this.doors, this.fixtures, this.props, this.closureG]) if (g) g.visible = on; this.applyHidden(); }
  setTileLabels(on) { if (this.tileLabels) this.tileLabels.visible = on; }

  // ---------------- 디자인 적용 (오버레이·창·커튼·소품·랜드마크)
  rebuildAll() {
    const keep = this.selected; this.tc.detach();           // 다시 그리기 전에 기즈모를 떼야 사라진 객체를 붙잡지 않는다
    this.buildOverlays(); this.buildWindows(); this.buildProps(); this.buildMarks(); this.buildPicks();
    this.i.rebuild('molding'); this.i.rebuild('gallery_art'); this.i.rebuild('mirror_4_sides'); this.applyColumnSizes(); this.buildLabels();
    this.v.updateHighlight(); this.refreshHighlight();
    if (keep?.kind === 'prop' || keep?.kind === 'landmark') this.reattach(keep);
    this.buildBands(); this.buildInteriorCeiling(); this.buildDoors(); this.buildClosures(); this.applyScanScope(); this.applyHidden();
  }
  // 막기 벽(주방 입구 등): 디자인에서 켠 것만 회색 벽지 벽으로 세운다. 켜고 끌 때 번호 목록도 다시 만든다
  buildClosures() {
    if (!this.closureG) { this.closureG = new THREE.Group(); this.closureG.name = 'closures'; this.root.add(this.closureG); }
    disposeTree(this.closureG); this.closureG.visible = this.modelOn !== false; const mat = new THREE.MeshStandardMaterial({ color: 0xa9a59f, roughness: 0.9 });
    const on = []; for (const c of this.meta.closures || []) { if (!this.s.design.closures?.[c.id]) continue; const xf = closureXform(this.s.design, c.id); on.push(`${c.id}:${xf.dx},${xf.dz},${xf.rot}`); const T = this.meta.wall_thickness_m || 0.1;
      if (c.kind === 'tile') { this.closureG.add(buildWashroomTile(this.meta, c.region, this.ceil, this.washroomFinish())); continue; }   // 세면실 타일 벽(끌기 없음)
      const cg = new THREE.Group(); cg.name = 'closure'; cg.userData.pick = { kind: 'closure', id: c.id, axis: closureWalls(c, this.s.design)[0].axis }; this.closureG.add(cg);   // 길게 눌러 끌면 앞뒤로 옮겨진다(현재 방향 기준)
      const HT = c.height || this.ceil;   // 11/18: N2~N7 은 천장에서 띄움(에어컨 바람) — closure.height
      if (HT < this.ceil - 0.05) {   // 띄운 구간(벽 위끝~천장)에 세로 살 격자(欄間): 위 가로대 + 0.10 간격 세로 살, 살 사이로 공기가 통한다
        const ws0 = closureWalls(c, this.s.design); const w0 = ws0[0]; const mid = ws0.reduce((s, x) => s + x.offset, 0) / ws0.length; const gap = this.ceil - HT; const railH = 0.035, barW = 0.022, barD = 0.04, pitch = 0.10;
        const tc = this.s.design.trim || ''; const woodM = (this._slatMs || (this._slatMs = {}))[tc] || (this._slatMs[tc] = new THREE.MeshStandardMaterial({ color: tc ? Editor.trimColor(tc) : '#3a2a1f', roughness: 0.55 })); const L = w0.to - w0.from; const grille = new THREE.Group(); grille.name = 'slats'; grille.userData.surface = c.id;
        const place = (m, t, y) => { if (w0.axis === 'z') m.position.set(t, y, mid); else m.position.set(mid, y, t); grille.add(m); };
        place(new THREE.Mesh(new THREE.BoxGeometry(w0.axis === 'z' ? L : barD, railH, w0.axis === 'z' ? barD : L), woodM), (w0.from + w0.to) / 2, this.ceil - railH / 2);
        place(new THREE.Mesh(new THREE.BoxGeometry(w0.axis === 'z' ? L : barD, 0.025, w0.axis === 'z' ? barD : L), woodM), (w0.from + w0.to) / 2, HT + 0.0125);   // 벽 위 笠木
        if ((this.s.design.slatStyle || 'v') === 'h') {   // 가로 살: 위 가로대·笠木 사이에 가로 살 2개(12/20: 3 → 2) + 양 끝 세로 기둥
          const y0 = HT + 0.025, y1 = this.ceil - railH, k = 2; for (let i = 1; i <= k; i++) place(new THREE.Mesh(new THREE.BoxGeometry(w0.axis === 'z' ? L : barD, barW, w0.axis === 'z' ? barD : L), woodM), (w0.from + w0.to) / 2, y0 + ((y1 - y0) * i) / (k + 1));
          for (const t of [w0.from + barW / 2, w0.to - barW / 2]) place(new THREE.Mesh(new THREE.BoxGeometry(w0.axis === 'z' ? barW : barD, y1 - y0, w0.axis === 'z' ? barD : barW), woodM), t, (y0 + y1) / 2);
        } else { const n = Math.max(1, Math.round(L / pitch)); for (let i = 1; i < n; i++) place(new THREE.Mesh(new THREE.BoxGeometry(w0.axis === 'z' ? barW : barD, gap - railH - 0.025, w0.axis === 'z' ? barD : barW), woodM), w0.from + (L * i) / n, HT + 0.025 + (gap - railH - 0.025) / 2); }
        grille.traverse((o) => { if (o.isMesh) o.userData.surface = c.id; }); cg.add(grille); }
      if (c.arch) { const ws = closureWalls(c, this.s.design); const w = ws[0]; const W = w.to - w.from, spring = c.arch.spring || 1.62, r = W / 2;   // 아치 출입구: 위쪽 스팬드럴만 벽(반원 구멍)
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(W, 0); sh.lineTo(W, HT); sh.lineTo(0, HT); sh.closePath();
        const hole = new THREE.Path(); hole.moveTo(0, 0); hole.lineTo(W, 0); hole.lineTo(W, spring); hole.absarc(r, spring, r, 0, Math.PI, false); hole.lineTo(0, 0); sh.holes.push(hole);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }); const paint = this.s.getSurface(c.id).paint || this.s.getSurface('wall_x_1').paint || '#39433a';
        const am = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: paint, roughness: 0.9 })); am.userData.surface = c.id; { const rc = REAL_COLORS[String(paint).toLowerCase()]; if (rc?.wall) am.material.color.setRGB(...rc.wall); }   // 12/19: 아치 위 벽도 실제 자재 색 보정값으로(다른 벽과 같은 색)
        // 금색 아치 몰딩(11/26 재작성): 양쪽 면(앞·뒤)에 반원 + 바닥까지 곧은 다리를 하나의 연속된 테로 만든다.
        //  개구 옆이 직각으로 붙은 벽(날개벽·가림벽·뒤 벽)이 있으면 몰딩 중심선을 개구 가장자리(x=0, x=W)에 두어 반원 끝이 벽에 묻히지 않고 다리와 이어지게 하고,
        //  옆이 같은 면으로 이어지는 벽뿐이면 개구 바깥 3.5 cm 에 둔다.
        const zmin = Math.min(...ws.map((x) => x.offset)), xmin = Math.min(...ws.map((x) => x.offset));
        if (w.axis === 'z') { am.position.set(w.from, 0, zmin); } else { am.rotation.y = Math.PI / 2; am.position.set(xmin, 0, w.to); }   // 로컬 +x→월드 −z, 로컬 +z→월드 +x
        am.updateMatrix();
        const arSet = new Set(ws.map((x) => x.id)); const others = this.walls().filter((x) => !arSet.has(x.id) && x.axis !== w.axis);
        const boxOf = (x) => { const o2 = x.two_sided ? [x.offset - T / 2, x.offset + T / 2] : [Math.min(x.offset, x.offset - x.inward * T), Math.max(x.offset, x.offset - x.inward * T)]; return x.axis === 'x' ? { x: o2, z: [x.from, x.to] } : { x: [x.from, x.to], z: o2 }; };
        const inside = (lx, lz) => { const wp = new THREE.Vector3(lx, 0.5, lz).applyMatrix4(am.matrix); return others.some((x) => { const b = boxOf(x); return wp.x > b.x[0] + 0.004 && wp.x < b.x[1] - 0.004 && wp.z > b.z[0] + 0.004 && wp.z < b.z[1] - 0.004; }); };
        const perp = [-0.05, W + 0.05].some((lx) => [-0.014, T / 2, T + 0.014].some((lz) => inside(lx, lz)));   // 개구 옆에 직각 벽이 붙어 있나
        const Rr = perp ? r : r + 0.035, tubeR = 0.03;
        const goldM = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.6, roughness: 0.4 }); const trimM = new THREE.Group();
        const OFF = 0.03;   /* 몰딩이 벽면에서 3 cm 나오게 — 허리 판넬(약 6 cm 두께)과 비슷하게 튀어나와 판넬 끝에 가려지지 않는다 */
        for (const zz of [-OFF, T + OFF]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(Rr, tubeR, 10, 48, Math.PI), goldM); ring.position.set(r, spring, zz); trimM.add(ring);
          for (const lx of [r - Rr, r + Rr]) {   // 반원 끝에서 바닥까지 다리 + 받침
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(tubeR, tubeR, spring, 16), goldM); leg.position.set(lx, spring / 2, zz); leg.userData.archLeg = true; trimM.add(leg);
            const foot = new THREE.Mesh(new THREE.CylinderGeometry(tubeR + 0.008, tubeR + 0.008, 0.03, 16), goldM); foot.position.set(lx, 0.015, zz); foot.userData.archLeg = true; trimM.add(foot);
          }
        }
        // 11/26: 개구 안쪽 면(벽 두께 부분)도 금색으로 채운다 — 앞·뒤 테 사이를 메워 하나의 금색 틀(단면이 둥근 띠)로.
        //  위: 반고리 모양을 벽 두께만큼 밀어낸 띠, 옆: 다리 사이를 메우는 판(바닥~스프링)
        { const z0 = -OFF, depth = T + 2 * OFF; const Ro = Rr + tubeR, Ri = Math.min(Rr - tubeR, r - 0.006);
          const band = new THREE.Shape(); band.moveTo(r + Ro, spring); band.absarc(r, spring, Ro, 0, Math.PI, false); band.lineTo(r - Ri, spring); band.absarc(r, spring, Ri, Math.PI, 0, true); band.closePath();
          const soffit = new THREE.Mesh(new THREE.ExtrudeGeometry(band, { depth, bevelEnabled: false, curveSegments: 36 }), goldM); soffit.position.z = z0; soffit.userData.archFill = true; trimM.add(soffit);
          for (const [xa, xb] of [[r - Ro, r - Ri], [r + Ri, r + Ro]]) { const jamb = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, spring, depth), goldM); jamb.position.set((xa + xb) / 2, spring / 2, z0 + depth / 2); jamb.userData.archFill = true; trimM.add(jamb);
            const base = new THREE.Mesh(new THREE.BoxGeometry(xb - xa + 0.016, 0.03, depth), goldM); base.position.set((xa + xb) / 2, 0.015, z0 + depth / 2); base.userData.archFill = true; trimM.add(base); } }
        am.add(trimM);
        cg.add(am); continue; }
      for (const w of closureWalls(c, this.s.design)) { const m = new THREE.Mesh(new THREE.BoxGeometry(w.to - w.from, HT, T), mat); m.userData.surface = w.id; this.placeOnWall(m, { ...w, sid: w.id }, (w.from + w.to) / 2, HT / 2, -T / 2); cg.add(m); }
      // 11/26: 아무 벽과도 이어지지 않은 벽 끝(날개벽·가림벽의 노출 단면)은 회색 단면이 그대로 보인다 → 그 벽 색으로 끝을 감싼다: 허리 판넬 높이까지는 판넬색, 그 위는 벽 칠(양 면으로 0.8 cm 씩 나옴)
      { const lowG = this.s.design.global?.lower; const hasWs = lowG?.style === 'wainscot'; const WH = Editor.WAINSCOT_H; const wsMat = hasWs ? (this._wsLit?.[lowG.paint || '#a8672f'] || new THREE.MeshStandardMaterial({ color: Editor.wainscotLit(lowG.paint || '#a8672f'), roughness: 0.7 })) : null; const all = this.allWalls().concat((this.meta.closures || []).filter((cc) => cc.arch).flatMap((cc) => closureWalls(cc, this.s.design))); const seen = this._capSeen = new Set(); const sizeOf = (x) => x.two_sided ? [x.offset - T / 2, x.offset + T / 2] : [Math.min(x.offset, x.offset - x.inward * T), Math.max(x.offset, x.offset - x.inward * T)];
        for (const w of closureWalls(c, this.s.design)) { const mid = w.two_sided ? w.offset : w.offset - w.inward * T / 2;
          for (const end of ['from', 'to']) { const e = w[end], q = e + (end === 'from' ? -0.03 : 0.03);
            const covered = all.some((x) => { if (x.id === w.id) return false; const o2 = sizeOf(x); return x.axis === w.axis ? (Math.abs(x.offset - w.offset) < 0.12 && q > x.from - 0.004 && q < x.to + 0.004) : (q > o2[0] - 0.004 && q < o2[1] + 0.004 && mid > x.from - 0.004 && mid < x.to + 0.004); });
            const ck = `${w.axis}:${Math.round(e * 100)}:${Math.round(mid * 100)}`; if (covered || seen.has(ck)) continue; seen.add(ck); const sfp = closureWalls(c, this.s.design).map((x) => this.s.getSurface(x.id).paint).find((pp) => pp && !String(pp).startsWith('tex:')) || this.s.getSurface(w.id).paint;   /* 무늬 벽지 면이 아니라 단색 면의 칠을 따른다 */ const upM = sfp ? this.paintMat(sfp) : mat; const y0 = hasWs ? WH : 0;
              const mk = (ya, yb, mm) => { const cap = new THREE.Mesh(new THREE.BoxGeometry(0.03, yb - ya, T + 0.016), mm); cap.userData.surface = w.id; this.placeOnWall(cap, { ...w, sid: w.id }, end === 'from' ? e + 0.003 : e - 0.003, (ya + yb) / 2, -T / 2); cg.add(cap); };
              if (hasWs) mk(0, WH, wsMat); mk(y0, HT, upM); } } }
      // 바닥(카펫): 복원 바닥 삼각형 중 영역 안의 것만 — 바닥 칠 위(y 0.016)에 깐다
      const cp = this.s.design.carpet;   // 12/20: design.carpet = { color } — 입구 ~ 레지 앞 ~ 간판 앞까지 카펫(ext 구간 포함, 색 지정). 없으면 예전 규칙
      for (const r of (cp ? c.floor || [] : this.s.design.floorOff?.[c.id] ? [] : (c.floor || []).filter((x) => !x.ext))) {   /* 12/12: design.floorOff[막기 id] 가 켜지면 카펫 없이 원래 마루 */ const geo = new THREE.PlaneGeometry(r.x[1] - r.x[0], r.z[1] - r.z[0]); geo.rotateX(-Math.PI / 2); geo.translate((r.x[0] + r.x[1]) / 2, 0, (r.z[0] + r.z[1]) / 2); const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cp?.color || r.color || '#6e1620', roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -3 })); f.position.y = 0.016; f.userData.surface = 'floor'; f.name = 'carpet'; this.closureG.add(f); } }
    this.curtainOpen = this.curtainOpen || {};
    for (const d of this.meta.door_openings || []) if (d.curtain && openingOn(d, this.s.design)) this.closureG.add(buildPassCurtain(d, !!this.curtainOpen[d.id], (open) => { this.curtainOpen[d.id] = open; }));
    const key = on.join(','); if (this._closureKey !== undefined && key !== this._closureKey) { this.buildItems(); this.buildPicks(); this.buildLabels(); this.renderChips?.(); } this._closureKey = key;
    this.buildClosureGaps();
  }
  // 막기 벽 옮기기/돌리기: dx·dz(m, 월드)와 90° 회전 횟수를 디자인에 더한다
  nudgeClosure(id, ddx, ddz, drot) {
    const t = closureXform(this.s.design, id); this.s.design.closureXform = { ...(this.s.design.closureXform || {}), [id]: { dx: +(t.dx + ddx).toFixed(3), dz: +(t.dz + ddz).toFixed(3), rot: ((t.rot + drot) % 4 + 4) % 4 } }; this.s.commit('closure');
  }
  // 막기 벽과 주변의 거리 표시(편집 모드): 벽 양면에서 가장 가까운 레지(남쪽)·기둥(북쪽)까지. 끌 때는 liveShift 로 미리 보여 준다
  buildClosureGaps(liveShift = null) {
    if (!this.closureDims) { this.closureDims = new THREE.Group(); this.closureDims.name = 'closure_dims'; this.root.add(this.closureDims); }
    disposeTree(this.closureDims); this.closureDims.visible = this.enabled && this.modelOn !== false;
    const line = (a, b, text, color = '#9fe9ff') => { const g = new THREE.Group(); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, depthTest: false })));
      for (const p of [a, b]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), new THREE.MeshBasicMaterial({ color, depthTest: false })); t.position.copy(p); g.add(t); }
      const lbl = this.v.textSprite(text, color); lbl.scale.set(0.25 * lbl.userData.aspect, 0.25, 1); lbl.position.copy(a).lerp(b, 0.5).add(new THREE.Vector3(0, 0.18, 0)); g.add(lbl); g.traverse((o) => { o.renderOrder = 998; o.userData.zone = true; }); return g; };
    for (const c of this.meta.closures || []) {
      if (!this.s.design.closures?.[c.id]) continue; const walls = closureWalls(c, this.s.design); if (!walls.length || walls[0].axis !== 'z') continue;
      const sh = (liveShift && liveShift.id === c.id) ? liveShift.dz : 0; const zs = walls.map((w) => w.offset + sh); const zS = Math.max(...zs), zN = Math.min(...zs); const x0 = Math.min(...walls.map((w) => w.from)), x1 = Math.max(...walls.map((w) => w.to));
      // 남쪽(입구 쪽): 레지 뒷면까지
      const reg = (this.s.design.props || []).find((p) => p.type === 'register' && p.x > x0 && p.x < x1 && p.z > zS); if (reg) { const back = reg.z - Math.abs(Math.cos(reg.rot || 0)) * 0.2275 - Math.abs(Math.sin(reg.rot || 0)) * (reg.v === 2 ? 0.76 : 0.55); /* 레지 1.10(12/12 새 레지 1.52) × 0.455 의 북쪽 끝 */ this.closureDims.add(line(new THREE.Vector3(reg.x, 1.0, zS), new THREE.Vector3(reg.x, 1.0, back), `레지 ↔ 벽 ${(back - zS).toFixed(2)} m`)); }
      // 남쪽에 문(화장실 문 등)이 있으면 문 벽 면까지
      for (const dd of this.meta.door_openings || []) { if (dd.when) continue; const dw = this.allWalls().find((w) => w.id === dd.wall); if (!dw || dw.axis !== 'z' || dw.offset <= zS) continue; const cx = (dd.from + dd.to) / 2; if (cx < x0 - 0.3 || cx > x1 + 0.3) continue;
        const face = dw.offset - (dw.two_sided ? 0.05 : 0); this.closureDims.add(line(new THREE.Vector3(Math.min(Math.max(cx, x0), x1), 1.0, zS), new THREE.Vector3(Math.min(Math.max(cx, x0), x1), 1.0, face), `${dd.id === 'toilet_door' ? '화장실 문' : '문'} ↔ 벽 ${(face - zS).toFixed(2)} m`, '#ffb3b3')); }
      // 북쪽(홀 쪽): 벽 길이 안에 있는 가장 가까운 기둥까지
      let best = null; for (const col of this.columns()) { const fp = this.s.footprint(col); const cx = (fp.x[0] + fp.x[1]) / 2; if (cx < x0 || cx > x1 || fp.z[1] > zN) continue; const gap = zN - fp.z[1]; if (!best || gap < best.gap) best = { gap, cx, z: fp.z[1], num: col.num }; }
      if (best && best.gap <= 1.5) this.closureDims.add(line(new THREE.Vector3(best.cx, 1.0, zN), new THREE.Vector3(best.cx, 1.0, best.z), `기둥 ${best.num} ↔ 벽 ${best.gap.toFixed(2)} m (통로)`, '#ffe08a'));
    }
  }
  // 스캔 복원 모델 정리(한 번): 싱크대 앞면·수납 상자처럼 잘못 잡힌 면은 숨기고 주방·화장실 설비로 대체, 화장실 문 구멍 내기.
  // 입구 밖 벽은 스캔 그대로(텍스처·창·띠 보임)
  applyScanScope() {
    const rec = this.v.loaded?.reconstructed; if (!rec) return;
    if (!this.fixtures) { this.fixtures = buildFixtures(this.meta); this.fixtures.visible = this.modelOn !== false; this.root.add(this.fixtures); }
    const hideIds = [...Object.keys(this.meta.fixture_walls || {}), ...Object.keys(this.meta.hidden_scan_blobs || {}), ...(this.meta.removed_elements || [])];
    const ext = this.allWalls().filter((w) => isExteriorWall(this.meta, w)).map((w) => w.id);
    const owner = (name, ids) => ids.find((id) => name === id || name.startsWith(id + '_'));
    const demo = this.allColumns().map((c) => c.id); rec.traverse((o) => { if (o.isMesh && owner(o.name, demo)) o.userData.keepVisible = !isDemolished(this.s.design, owner(o.name, demo)); });   // 철거 계획 기둥 숨김(되돌리면 보임)
    if (!this._outsideCut && this.meta.outside_zones?.length) { this._outsideCut = true; const inside = (x, z) => inOutside(this.meta, x, z); const xmax = Math.min(...this.meta.outside_zones.map((r) => r.x[0]));
      rec.traverse((o) => { if (!o.isMesh) return; if (o.name === 'floor' || o.name === 'ceiling') cutRegion(o, inside);
        else if (o.name === 'floor_tex' || o.name === 'ceiling_tex') { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const mm of ms) mm.clippingPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), xmax)]; } }); }
    rec.traverse((o) => {
      if (!o.isMesh) return;
      if (owner(o.name, hideIds)) { o.userData.keepVisible = false; return; }
      if (owner(o.name, ext) && (o.name.includes('_tex') || /_window_\d+$/.test(o.name))) o.userData.keepVisible = true;
    });
    for (const d of this.meta.door_openings || []) {
      const w = this.allWalls().find((x) => x.id === d.wall); if (!w) continue; const on = openingOn(d, this.s.design); const meshes = [];
      rec.traverse((o) => { if (o.isMesh && owner(o.name, [d.wall])) meshes.push(o); });
      for (const o of meshes) {
        const cut = (o.userData.cut || []).includes(d.id);
        if (on && !cut) { if (d.when && !o.userData.base) o.userData.base = o.geometry.clone(); cutWallOpening(o, w.axis, d.from, d.to, -1, d.y1); (o.userData.cut = o.userData.cut || []).push(d.id); }
        else if (!on && cut && o.userData.base) { o.geometry.dispose(); o.geometry = o.userData.base.clone(); o.userData.cut = o.userData.cut.filter((x) => x !== d.id); }   // 막기 벽을 끄면 원래 벽으로
      }
    }
  }
  // ---------------- 문 열고 닫기: 화면에서 문짝을 누르면 경첩을 돌린다(가려진 문은 안 잡힘)
  // 화면에서 실제로 보이는 맨 앞 물체 — 숨김·라벨·투명 선택판은 건너뛰고, 위에서 볼 때 잘려 안 보이는 천장 위쪽도 건너뛴다
  frontHit(ev) {
    const r = this.v.renderer.domElement.getBoundingClientRect(); const p = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(p, this.v.camera);
    const shown = (o) => { if (o.userData.zone) return false; for (let q = o; q; q = q.parent) if (!q.visible || q === this.picks || q === this.labels || q === this.hl) return false; return true; };
    const objs = []; this.v.scene.traverse((o) => { if (o.isMesh && shown(o)) objs.push(o); });
    const cut = this.v.clipPlane?.constant ?? Infinity;
    return rc.intersectObjects(objs, false).find((h) => h.point.y <= cut + 1e-3) || null;
  }
  doorAt(ev) { if (!this.fixtures?.visible) return null; const pv = this.frontHit(ev)?.object.userData.doorPivot || null; if (pv?.userData.swing?.prop && this.enabled) return null; return pv; }   // 소품에 달린 것(레지 보조판)은 편집 모드에선 선택이 우선
  toggleDoor(pivot) {
    const sw = pivot.userData.swing; sw.isOpen = !sw.isOpen; sw.onToggle?.(sw.isOpen);
    const ps = sw.pivots || [pivot]; const ax = sw.axis || 'y'; const get = () => (sw.kind === 'scale' ? ps[0].scale.x : ps[0].rotation[ax]), set = (v) => { for (const q of ps) { if (sw.kind === 'scale') q.scale.x = v; else q.rotation[ax] = v; } };
    const from = get(), to = sw.isOpen ? sw.open : sw.closed; let t = 0;
    this.v.onFrame.push((dt) => { t = Math.min(1, t + dt * 1.8); const k = t * t * (3 - 2 * t); set(from + (to - from) * k); return t < 1; });
    return sw.isOpen;
  }
  // ---------------- 띠(체어레일)·걸레받이: 벽/기둥별. 기본(검정·평면)과 다른 면만 GLB 띠를 숨기고 직접 그린다
  // 주방·화장실 안쪽 벽은 실제로 띠가 없다(타일·회색 벽) — 그 벽만의 띠 설정을 하지 않았으면 전체 설정(띠·하부 벽)을 적용하지 않는다
  plainService(id) { return !!serviceOf(this.meta, id) && !this.s.hasOwnTrim(id); }
  // 화장실·주방 바닥 구역 안(가장자리 15 cm 포함)에 선 기둥 — 홀 마감(허리 판넬·천장 몰딩)을 입히지 않는다. 기둥에 직접 띠 설정을 하면 예외
  serviceColumn(col) { if (this.s.hasOwnTrim(col.id)) return false; const fp = this.s.footprint(col); const cx = (fp.x[0] + fp.x[1]) / 2, cz = (fp.z[0] + fp.z[1]) / 2; return (this.meta.service_floors || []).some((r) => cx > r.x[0] - 0.15 && cx < r.x[1] + 0.15 && cz > r.z[0] - 0.15 && cz < r.z[1] + 0.15); }
  isDefaultTrim(t) { return t.rail.color === '#1c1c1c' && t.rail.style === 'flat' && t.base.color === '#1c1c1c' && t.base.style === 'flat' && !['air_panel', 'wainscot'].includes(t.lower?.style); }
  // 방법 ③ — エアサーモパネルlite(두께 7 mm, 폭 313 mm)를 바닥부터 검은 띠 위끝까지 세워 붙임.
  // 띠·걸레받이는 판 뒤 받침(벽에서 BAND_PROJ 만큼 뜸)이 되어 가려지고, 위끝은 전용 見切り材(깊이 25 × 높이 12 mm)로 덮는다.
  // 창·문 구간은 피하고, 잘린 위끝마다 見切り材. 기둥은 바깥 모서리가 맞물리게 판을 두께만큼 늘린다
  airPanel(f, sid, sd, color, isCol) {
    const P = Editor.AIR_PANEL, off0 = P.bandProj, face = off0 + P.t, top = this.chair, ww = { ...f, inward: sd, sid };
    this._apMats = this._apMats || {}; const mk = (c) => this._apMats[c] || (this._apMats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }));
    const cap = mk(this.shade(color, 0.86)), joint = mk('#141414');
    // 판 겉면: 실제 원목 사진 텍스처를 세로 결로(판 길이 = 세로). 고른 색 쪽으로 물들임(텍스처 평균색 ≈ #7e522a)
    if (!this._apTex) { this._apTex = new THREE.TextureLoader().load('../assets/textures/floor_wood_real.jpg'); this._apTex.wrapS = this._apTex.wrapT = THREE.RepeatWrapping; this._apTex.colorSpace = THREE.SRGBColorSpace; }
    const c0 = new THREE.Color(color), tint = new THREE.Color(Math.min(1, c0.r / 0.21), Math.min(1, c0.g / 0.085), Math.min(1, c0.b / 0.023));   // sRGB 7e522a → 선형값으로 나눔
    // 텍스처를 2배로 늘려 판 하나(31 cm)≈결 한 줄, 가로 이음이 거의 안 보이게. 판마다 위치를 흩뜨림
    const woodMat = (wdt, hgt) => { const t = this._apTex.clone(); t.needsUpdate = true; t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; t.repeat.set(hgt / 4.3, wdt / 4.3); t.offset.set(Math.random(), Math.random()); return new THREE.MeshStandardMaterial({ color: tint, map: t, roughness: 0.6 }); };
    const ext = isCol ? face : 0, from = f.from - ext, to = f.to + ext;
    const box = (a, b, y0, y1, depth, off, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1 - y0, depth), mat); this.placeOnWall(m, ww, (a + b) / 2, (y0 + y1) / 2, off); m.userData.surface = sid; this.bands.add(m); };
    this.eachPiece(f, from, to, 0.003, top, (a, b, c, d) => {
      box(a, b, c, d, P.t, off0 + P.t / 2, woodMat(b - a, d - c));
      const step = P.w / (P.grooves || 1); for (let t = f.from + step; t < to - 0.01; t += step) if (t > a + 0.004 && t < b - 0.004) box(t - 0.003, t + 0.003, c, d, 0.002, face + 0.0005, joint);   // 검은 홈(판 이음 + 판 가운데)
      if (d - c > 0.15) { box(a, b, d, d + P.capH, P.capD, P.capD / 2, cap); }                                                                  // 위끝 見切り材
    });
  }
  // 허리 판넬(웨인스코팅, 액자형 몰딩) — 11/26: 나무 결 없이 단색 도장 + 액자형 몰딩(壁紙屋本舗 FX-02 같은 계단 단면 몰딩).
  //  바닥~H 0.95 로 검은 띠(위끝 0.89)·걸레받이를 통째로 덮는다. 구성: 단색 뒷판 + 하단 걸레받이(계단 단면) + 판마다 덧댄 액자 프레임(바깥 35 mm 띠 + 안쪽 15 mm 단) + 위끝 캡(3단 계단)
  wainscot(f, sid, sd, color, isCol) {
    const H = Editor.WAINSCOT_H, off0 = 0.012, tBack = 0.016, face = off0 + tBack, ww = { ...f, inward: sd, sid };
    this._wsMats = this._wsMats || {}; const mk = (c) => this._wsMats[c] || (this._wsMats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0 }));
    // 장면 조명이 세로 벽면에 어둡게 닿아(≈ 0.27 배) 같은 색이 화면에서 어둡게 보인다 → 고른 색이 화면에서 그 색으로 보이도록 선형 보정(실측: 이전 허니 오크 판넬 #a66431 에 맞춤)
    const lit = Editor.wainscotLit(color);
    this._wsLit = this._wsLit || {}; const m0 = this._wsLit[color] || (this._wsLit[color] = new THREE.MeshStandardMaterial({ color: lit, roughness: 0.7, metalness: 0 }));   // 뒷판·몰딩 모두 같은 도장 색(단색)
    const ext = isCol ? face : 0; let from = f.from - ext, to = f.to + ext;
    // 12/12: 한 평면으로 이어진 벽 묶음(design.global.lower.join — 예: 사진 코너 뒤 벽 15 + 막은 주방 입구)은 첫 벽이 전체 길이를 한 줄로 그린다 → 판넬이 이음 없이 이어지고 액자 프레임도 전체 폭 기준으로 나뉜다
    const run = !isCol && !f.key ? (this.s.design.global?.lower?.join || []).find((r) => r.includes(sid)) : null; let mates = [];
    if (run) { const ws = this.walls(), lead = ws.find((w) => w.id === run[0]);
      if (run[0] !== sid) { if (lead && this.s.trimOf(lead.id).lower.style === 'wainscot' && !this.plainService(lead.id)) return; }
      else { mates = run.slice(1).map((id) => ws.find((w) => w.id === id)).filter((w) => w && w.axis === f.axis); for (const m of mates) { from = Math.min(from, m.from); to = Math.max(to, m.to); } } }
    const holes = this.holesOf(f).concat(...mates.map((m) => this.holesOf(m)));
    // 12/12: 화장실 앞 포토 스폿(closures kind 'tile' 의 region — 타일·크림 페인트 + 크림 체어레일로 따로 마감)을 향한 경계 면에는 허리 판넬을 대지 않는다(꿀색 판넬이 타일·크림 벽 위로 비쳐 나왔다)
    if (!isCol && !f.key) for (const c of this.meta.closures || []) { if (c.kind !== 'tile' || !c.region || !this.s.design.closures?.[c.id]) continue; const R = c.region, oth = f.axis === 'x' ? 'z' : 'x';
      const pl = f.two_sided ? f.offset + sd * (this.meta.wall_thickness_m || 0.1) / 2 : f.offset; if (!((Math.abs(pl - R[f.axis][0]) < 0.06 && sd > 0) || (Math.abs(pl - R[f.axis][1]) < 0.06 && sd < 0))) continue;
      holes.push([R[oth][0] - 0.001, R[oth][1] + 0.001, -1, 99]); }
    // 11/26: 아치 개구와 같은 줄로 이어지는 벽(날개벽 등)은 판넬이 금색 아치 다리 중심까지 닿아 몰딩 앞으로 튀어나온다 → 다리 굵기(반지름 3 cm)+여유만큼 판넬을 물려 금색 몰딩이 좌우를 가르게 한다
    if (!isCol && !f.key) { let a0 = 0, a1 = 0; for (const c of this.meta.closures || []) { if (!c.arch) continue; for (const aw of closureWalls(c, this.s.design)) { if (aw.axis !== f.axis || Math.abs(aw.offset - f.offset) > 0.25) continue; if (Math.abs(aw.to - f.from) < 0.03) a0 = 0.07; if (Math.abs(aw.from - f.to) < 0.03) a1 = 0.07; } } from += a0; to -= a1; }
    // 11/26: 이 벽에 직각으로 닿는 아치 벽(예: 날개벽에 붙은 화장실 아치)은 개구 두께 구간 + 금색 몰딩 폭만큼 판넬을 끊는다 — 안 끊으면 판넬이 아치 안쪽 금색 면 위로 지나간다
    const archCut = []; if (!isCol && !f.key) for (const c of this.meta.closures || []) { if (!c.arch) continue; const aws = closureWalls(c, this.s.design); const aw0 = aws[0]; if (!aw0 || aw0.axis === f.axis) continue;
      if (f.offset < aw0.from - 0.03 || f.offset > aw0.to + 0.03) continue; const offs = aws.map((x) => x.offset); const lo = Math.min(...offs) - 0.065, hi = Math.max(...offs) + 0.065; if (hi < f.from || lo > f.to) continue; archCut.push([lo, hi, -1, 99]); }
    const hi = this._wsLit[color + '#hi'] || (this._wsLit[color + '#hi'] = new THREE.MeshStandardMaterial({ color: m0.color.clone().multiplyScalar(1.22), roughness: 0.7 }));   // 몰딩 안쪽 단은 살짝 밝게(같은 색 계열 — 단이 눈에 읽히도록)
    const box = (a, b, y0, y1, depth, offStart, mat = m0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1 - y0, depth), mat); this.placeOnWall(m, ww, (a + b) / 2, (y0 + y1) / 2, offStart + depth / 2); m.userData.surface = sid; this.bands.add(m); return m; };
    const plinthH = 0.11, capH = 0.075, yb = plinthH + 0.08, yt = H - capH - 0.08, fw = 0.035, fi = 0.015;
    const lay = { sid, side: sd, axis: f.axis, offset: f.offset, isCol: !!isCol, from, to, H, pieces: [], frames: [] }; (this.wsLayout = this.wsLayout || []).push(lay);   // 도면(腰壁 割付図)용 기록
    for (const [a, b, c, d] of subtractRects([from, to, 0.003, H], holes.concat(archCut))) { lay.pieces.push([+a.toFixed(3), +b.toFixed(3), +c.toFixed(3), +d.toFixed(3)]);
      box(a, b, c, d - 0.04, tBack, off0);                                                               // 단색 뒷판
      box(a, b, c, plinthH - 0.025, 0.030, off0); box(a, b, plinthH - 0.025, plinthH, 0.040, off0);       // 걸레받이: 본체 + 윗 단(두 단 계단)
      box(a, b, d - 0.025, d, 0.050, off0, hi); box(a, b, d - 0.05, d - 0.025, 0.038, off0); box(a, b, d - capH, d - 0.05, 0.026, off0, hi);   // 위끝 캡: 3단 계단 몰딩
    }
    // 액자형 몰딩 프레임(11/26): 벽 하나하나 폭을 계산해서 배치한다.
    //  · 창 벽처럼 design.global.lower.noFrame 에 든 벽은 프레임 없이 판넬만
    //  · 직각으로 만나는 벽(두께 포함)·문·창 개구 구간은 빼고, 남은 구간마다 양 끝 여백 0.14 · 프레임 사이 0.16 · 목표 폭 0.72 로 개수를 정해 폭을 똑같이 나눈다 → 프레임이 옆 벽·모서리로 넘어가지 않는다
    const noFrame = (this.s.design.global?.lower?.noFrame || []).includes(sid); lay.yb = yb; lay.yt = yt; lay.noFrame = noFrame; if (noFrame) return;
    const spans = subtractRects([from, to, 0.003, H], (isCol ? [] : holes).concat(isCol ? [] : this.perpBlocked(mates.length ? { ...f, from, to } : f), archCut));
    //  · 12/12: 창 아래처럼 판넬이 낮은 구간(위끝 d < H)은 그 높이에 맞춘 낮은 프레임을 넣는다(걸레받이 위 5 cm ~ 캡 아래 5 cm) — 프레임이 창으로 올라가지 않는다
    const margin = isCol ? 0.07 : 0.14, gap = 0.16, target = 0.72, frame = (l, r, yb, yt) => {
      // 바깥 띠(폭 fw, 두께 8 mm) + 안쪽 단(폭 fi, 두께 +7 mm) — 계단 단면
      const fr = (a, b, y0, y1, d, o, mat) => { const m = box(a, b, y0, y1, d, o, mat); m.userData.wsFrame = true; return m; };
      fr(l, r, yb, yb + fw, 0.008, face); fr(l, r, yt - fw, yt, 0.008, face); fr(l, l + fw, yb, yt, 0.008, face); fr(r - fw, r, yb, yt, 0.008, face);
      const m = (fw - fi) / 2; fr(l + m, r - m, yb + m, yb + m + fi, 0.007, face + 0.008, hi); fr(l + m, r - m, yt - m - fi, yt - m, 0.007, face + 0.008, hi);
      fr(l + m, l + m + fi, yb + m, yt - m, 0.007, face + 0.008, hi); fr(r - m - fi, r - m, yb + m, yt - m, 0.007, face + 0.008, hi); };
    lay.frameY = [];
    for (const [a, b, c, d] of spans) {
      const low = !isCol && d < H - 0.01; if (c > 0.01) continue;                                         // 바닥에서 시작하지 않는 조각(개구 위)은 프레임 없음
      const y0 = low ? plinthH + 0.05 : yb, y1 = low ? d - capH - 0.05 : yt; if (y1 - y0 < 0.16) continue;
      const L = b - a - 2 * margin; if (L < 0.30) continue;
      const n = Math.max(1, Math.round((L + gap) / (target + gap))), w = (L - (n - 1) * gap) / n; if (w < 0.28) continue;
      for (let k = 0; k < n; k++) { const l = a + margin + k * (w + gap); frame(l, l + w, y0, y1); lay.frames.push([+l.toFixed(3), +(l + w).toFixed(3)]); lay.frameY.push([+y0.toFixed(3), +y1.toFixed(3)]); }
    }
  }
  // 이 면(f)에 직각으로 닿아 있는 벽이 면 위에서 차지하는 구간들 [t0,t1,y0,y1] — 두께를 포함한다(프레임·몰딩이 옆 벽으로 넘어가지 않게)
  perpBlocked(f) {
    if (f.key) return []; const T = this.meta.wall_thickness_m || 0.1; const out = [];
    for (const o of this.walls()) {
      if (o.axis === f.axis || o.id === f.id) continue; if (f.offset < o.from - 0.05 || f.offset > o.to + 0.05) continue;
      const a = o.two_sided ? o.offset - T / 2 : Math.min(o.offset, o.offset - o.inward * T), b = o.two_sided ? o.offset + T / 2 : Math.max(o.offset, o.offset - o.inward * T);
      if (b < f.from || a > f.to) continue; out.push([a, b, -1, 99]);
    }
    return out;
  }
  buildBands() {
    disposeTree(this.bands); this.wsLayout = [];
    const rec = this.v.loaded?.reconstructed;
    // 스캔 띠(GLB)는 기본(검정·평면) 띠이면서 창·문이 없는 벽에서만 쓴다. 창·문이 있으면 띠를 끊어야 해서 직접 그린다
    const byId = new Map(this.allWalls().map((w) => [w.id, w]));
    if (rec) rec.traverse((o) => { const m = o.isMesh && o.name.match(/^(.*)_(chairrail|baseboard)(_b)?$/); if (!m) return; const w = byId.get(m[1]);
      if (w && (isFixtureWall(this.meta, w.id) || this.plainService(w.id) || this.meta.hidden_scan_blobs?.[w.id])) o.userData.keepVisible = false; else if (w && isExteriorWall(this.meta, w)) o.userData.keepVisible = true;
      else o.userData.keepVisible = this.isDefaultTrim(this.s.trimOf(m[1])) && !(w && this.holesOf(w).length); });
    const railT = this.meta.chair_rail_thickness_m || 0.08; const base = this.base, chair = this.chair;
    const mats = {}; const mk = (color) => mats[color] || (mats[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: color === '#c9a24a' ? 0.6 : 0.0 }));
    // 창·문·입구 밖 구간은 띠를 끊는다(창 유리 뒤로 띠가 비치지 않게)
    const strip = (w, y0, y1, depth, mat, sd, sid) => { const ww = { ...w, inward: sd, sid }; this.eachPiece(w, w.from, w.to, y0, y1, (a, b, c, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, d - c, depth), mat); this.placeOnWall(m, ww, (a + b) / 2, (c + d) / 2, depth / 2 + 0.002); this.bands.add(m); }); };
    const addBands = (faces, sid, force = false, isCol = false) => {
      const g = this.s.trimOf(sid); if ((this.isDefaultTrim(g) && !force) || this.plainService(sid)) return;
      for (const f of faces) {
        const sides = f.two_sided ? [f.inward, -f.inward] : [f.inward];
        for (const sd of sides) {
          if (g.lower.style === 'air_panel') { this.airPanel(f, sid, sd, g.lower.paint || '#8b5e3c', isCol); continue; }
          if (g.lower.style === 'wainscot') { const only = g.lower.oneSide?.[sid]; if (only && sd !== only) continue;   // 양면 벽인데 한쪽이 주방 같은 뒷공간이면 홀 쪽 면에만 판넬
            this.wainscot(f, sid, sd, g.lower.paint || '#a8672f', isCol); continue; }
          if (g.base.style === 'none') {}   // 걸레받이 없음(알코브 레드 벽처럼 바닥까지 한 색)
          else if (g.base.style === 'molding') { strip(f, 0, base, 0.014, mk(g.base.color), sd, sid); strip(f, base - 0.02, base, 0.022, mk(g.base.color), sd, sid); }
          else strip(f, 0, base, 0.012, mk(g.base.color), sd, sid);
          if (g.rail.style === 'molding') { strip(f, chair - railT, chair, 0.012, mk(g.rail.color), sd, sid); strip(f, chair - railT * 0.65, chair - railT * 0.35, 0.03, mk(g.rail.color), sd, sid); strip(f, chair - 0.006, chair, 0.02, mk(g.rail.color), sd, sid); }
          else if (g.rail.style !== 'none') strip(f, chair - railT, chair, 0.012, mk(g.rail.color), sd, sid);
        }
      }
    };
    for (const w of this.walls()) addBands([w], w.id, this.holesOf(w).length > 0 || !!w.virtual);   // 막기 벽은 스캔 띠가 없어 직접 그림
    for (const col of this.columns()) { if (this.serviceColumn(col)) continue; const c = this.s.getColumn(col.id), fullMirror = (c.mirror ?? (col.id === this.meta.central_wide_column)) && c.mirrorFit !== 'upper' && this.i.layers.mirror_4_sides.visible;
      if (fullMirror && ['air_panel', 'wainscot'].includes(this.s.trimOf(col.id).lower.style)) continue;   // 바닥까지 거울인 기둥은 판 대신 거울
      addBands(this.i.columnFaces(col).map((f) => ({ ...f, two_sided: false })), col.id, false, true); }
    this.crown();
  }
  // 11/26: 천장 몰딩(廻り縁) — 천장에 닿는 모든 벽·기둥 윗끝을 따라 흰색 계단식 코니스(높이 13 cm, 벽에서 7 cm 나옴). design.global.crown 이 켜져 있을 때만
  crown() {
    if (!this.s.design.global?.crown) return; const C = this.ceil;
    this._crownM = this._crownM || new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0 });
    const steps = [[C - 0.13, C - 0.105, 0.012], [C - 0.105, C - 0.075, 0.03], [C - 0.075, C - 0.04, 0.05], [C - 0.04, C, 0.07]];   // [아래, 위, 벽에서 나온 깊이]
    this.crownLayout = [];
    const run = (f, sid, sd, ext) => { const ww = { ...f, inward: sd, sid }; const rec = { sid, side: sd, isCol: !!ext, pieces: [] }; this.crownLayout.push(rec);
      for (const [a, b, c, d] of subtractRects([f.from - ext, f.to + ext, C - 0.13, C], ext ? [] : this.holesOf(f))) if (rec.pieces.push([+a.toFixed(3), +b.toFixed(3)])) for (const [y0, y1, dep] of steps) { const y0c = Math.max(y0, c), y1c = Math.min(y1, d); if (y1c - y0c < 0.004) continue;
        const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1c - y0c, dep), this._crownM); this.placeOnWall(m, ww, (a + b) / 2, (y0c + y1c) / 2, dep / 2); m.userData.surface = sid; m.userData.crown = true; this.bands.add(m); } };
    for (const w of this.walls()) { if (this.wallTop(w) < C - 0.05 || this.plainService(w.id)) continue; for (const sd of (w.two_sided ? [w.inward, -w.inward] : [w.inward])) run(w, w.id, sd, 0); }
    for (const col of this.columns()) { if (this.serviceColumn(col)) continue; for (const f of this.i.columnFaces(col)) run({ ...f, two_sided: false }, col.id, f.inward, 0.07); }
  }
  // 하부 벽(띠 사이) 마감 오버레이 — 벽/기둥별
  addLower(face, sid, sides) {
    const lower = this.s.trimOf(sid).lower; if (!lower.paint || this.plainService(sid) || ['air_panel', 'wainscot'].includes(lower.style)) return;   // 판이 덮음
    const top = this.chair - (this.meta.chair_rail_thickness_m || 0.08);
    const mat = this.paintMat(lower.paint), dark = lower.style === 'wood_panel' ? this.paintMat(this.shade(lower.paint, 0.7)) : null;
    for (const sd of sides) {
      this.eachPiece(face, face.from, face.to, this.base, top, (a, b, c, d) => { const q = this.wallQuad(face, a, b, c, d, 0.0012, mat, sd); q.userData.surface = sid; this.overlays.add(q); });
      if (dark) for (let t = face.from + 0.1; t < face.to - 0.02; t += 0.1) this.eachPiece(face, t, t + 0.006, this.base, top, (a, b, c, d) => { const line = this.wallQuad(face, a, b, c, d, 0.0014, dark, sd); line.userData.surface = sid; this.overlays.add(line); });
    }
  }
  // ---------------- 입구 자동문 (스캔의 문짝 블롭 → 문). 양옆 0.45 m 안의 벽까지 폭을 넓혀 복도를 막는다
  buildDoors() {
    if (!this.doors) { this.doors = new THREE.Group(); this.doors.name = 'doors'; this.root.add(this.doors); }
    disposeTree(this.doors); const doors = (this.meta.elements || []).filter((e) => e.type === 'door_panel');
    this.v.loaded?.reconstructed?.traverse((o) => { if (o.isMesh && doors.some((d) => o.name === d.id)) o.userData.keepVisible = false; });
    const frame = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.55 }); const wood = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xdfe9f2, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
    for (const d of doors) {
      const fx = d.footprint.x, fz = d.footprint.z; const alongX = (fx[1] - fx[0]) >= (fz[1] - fz[0]);
      let a0 = alongX ? fx[0] : fz[0], a1 = alongX ? fx[1] : fz[1]; const c = alongX ? (fz[0] + fz[1]) / 2 : (fx[0] + fx[1]) / 2;
      let lo = null, hi = null;
      for (const w of this.walls()) { if ((w.axis === 'x') !== alongX) continue; if (c < w.from - 0.05 || c > w.to + 0.05) continue;
        if (w.offset <= a0 + 0.05 && a0 - w.offset < 0.45 && (lo === null || w.offset > lo)) lo = w.offset; if (w.offset >= a1 - 0.05 && w.offset - a1 < 0.45 && (hi === null || w.offset < hi)) hi = w.offset; }
      if (lo !== null) a0 = lo; if (hi !== null) a1 = hi;
      const W = a1 - a0, H = 2.02, head = Math.min(0.2, this.ceil - H - 0.02); const g = new THREE.Group(); g.name = 'door'; g.userData.doorOf = d.id;
      const box = (w, h, dz, mat, x, y, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), mat); m.position.set(x, y, z); g.add(m); return m; };
      box(0.05, H, 0.07, frame, -W / 2 + 0.025, H / 2); box(0.05, H, 0.07, frame, W / 2 - 0.025, H / 2);           // 양옆 프레임
      if (head > 0.02) box(W, head, 0.14, frame, 0, H + head / 2);                                                       // 상부 헤더(도어 클로저)
      box(W, 0.03, 0.08, frame, 0, 0.015);                                                                                 // 하부 레일
      // 나무 고정 패널은 실내에서 문을 바라볼 때 왼쪽(사진 기준). 문이 X 방향이면 실내가 어느 쪽인지로 좌우를 정한다
      const bb = this.meta.bounds_world_m; const roomZ = (bb.min[2] + bb.max[2]) / 2; const sgn = alongX ? (c > roomZ ? 1 : -1) : 1;
      const side = Math.min(0.3, W * 0.3); const sx = (x) => sgn * x;
      box(side, H - 0.06, 0.04, wood, sx(W / 2 - 0.05 - side / 2), H / 2, -0.02);                                          // 나무 고정 패널
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.06, H - 0.4), glass); slit.position.set(sx(W / 2 - 0.05 - side + 0.06), H / 2, 0.001); g.add(slit);
      const gw = W - 0.1 - side; box(0.04, H - 0.06, 0.05, frame, sx(W / 2 - 0.05 - side - 0.02), H / 2, 0.01);           // 유리문 세로 틀
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(gw - 0.04, H - 0.12), glass); pane.position.set(sx(W / 2 - 0.05 - side - 0.04 - (gw - 0.04) / 2), H / 2, 0.01); g.add(pane);
      if (alongX) g.position.set((a0 + a1) / 2, 0, c); else { g.position.set(c, 0, (a0 + a1) / 2); g.rotation.y = Math.PI / 2; }
      g.traverse((o) => { o.userData.surface = 'door'; }); this.doors.add(g);
      const sp = this.v.textSprite('입구 (자동문)', '#9be28a'); sp.scale.set(0.9, 0.22, 1); sp.position.set(g.position.x, H + 0.35, g.position.z); this.labels.add(sp);
    }
  }
  // ---------------- 숨기기 / 보이기
  surfaceOfMesh(o) {
    if (o.userData.surface) return o.userData.surface;
    const n = o.name || ''; const m = n.match(/^(wall_[xz]_\d+|wide_column_\d+|thin_column_\d+|enclosure_\d+|door_panel_\d+|fixture_candidate_\d+)/); if (m) return m[1];
    if (n.startsWith('ceiling')) return 'ceiling'; if (n.startsWith('floor')) return 'floor'; return null;
  }
  isHidden(id) { return this.hidden.has(id) || this._autoHidden.has(id); }
  applyHidden() {
    const ceilHidden = this.isHidden('ceiling'); const scan = this.ceilPaint() === 'scan';
    const rec = this.v.loaded?.reconstructed;
    const visit = (o) => {
      if (!o.isMesh) return; const sid = this.surfaceOfMesh(o); if (!sid) return;
      // 천장: 기본은 편집기 내부 천장(단색). '스캔 원본'을 고르면 구운 천장 텍스처. 복원 회색 격자 천장은 항상 숨김
      if (sid === 'ceiling') { o.visible = o.name === 'ceiling_tex' ? (scan && !ceilHidden && !this.v.clipping) : false; return; }
      if (o.userData.windowOf) { o.visible = !this.isHidden(o.userData.windowOf); return; }
      o.visible = !this.isHidden(sid) && (o.userData.keepVisible ?? true);
    };
    if (rec) rec.traverse(visit); this.i.root.traverse(visit); this.overlays.traverse(visit); this.bands.traverse(visit); if (this.closureG) this.closureG.traverse((o) => { if (o.isMesh && o.userData.surface && !o.userData.swing && !o.userData.doorPivot) visit(o); }); this.windows.traverse((o) => { if (o.isMesh) { const w = o.userData.windowOf; o.visible = !(w && this.isHidden(w)); } });
    if (this.intCeil) this.intCeil.visible = this.modelOn !== false && !scan && !ceilHidden && !this.v.clipping;
    this.renderHiddenChips?.();
  }
  ceilPaint() { const p = this.s.getSurface('ceiling').paint; return p === 'scan' ? 'scan' : (p || '#f2efe9'); }
  // 내부 천장: 복원 바닥 점유와 같은 모양(천장 높이)의 단일 면. 실내에서 올려다볼 때만 보이고, 카메라가 천장 위로 가면 뷰어가 잘라낸다
  buildInteriorCeiling() {
    if (this.intCeil) { this.intCeil.removeFromParent(); this.intCeil.geometry.dispose(); this.intCeil.material.dispose(); this.intCeil = null; }
    const rec = this.v.loaded?.reconstructed; if (!rec) return;
    let src = null; rec.traverse((o) => { if (o.isMesh && o.name === 'ceiling') src = o; }); if (!src) return;
    src.updateWorldMatrix(true, false);
    let geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    if (this.meta.exterior_zones?.length || this.meta.outside_zones?.length) {   // 입구 밖(계단참)·매장 밖 천장은 그리지 않는다
      const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position.array; const keep = [];
      for (let i = 0; i < p.length; i += 9) { const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3; if (!inExterior(this.meta, cx, cz) && !inOutside(this.meta, cx, cz)) keep.push(i); }
      const out = new Float32Array(keep.length * 9); keep.forEach((i, k) => out.set(p.subarray(i, i + 9), k * 9));
      if (g !== geo) g.dispose(); geo.dispose(); geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
    }
    // 복원 GLB 에는 법선이 없다(로더가 원본에만 flatShading 을 켜 준다) → 복제본은 직접 계산하지 않으면 조명이 NaN 이 되어 검게 나온다
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const paint = this.ceilPaint();
    // 천장 아랫면은 위에서 오는 조명(반구광·직사광)을 받지 못해 검게 나온다 → 자기 색으로 은은하게 발광시켜 실제 천장 밝기에 가깝게
    const col = paint === 'scan' ? '#f2efe9' : paint;
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.92, side: THREE.DoubleSide, clippingPlanes: [this.v.clipPlane] });
    const m = new THREE.Mesh(geo, mat); m.name = 'interior_ceiling'; m.position.y -= 0.006; m.userData.surface = 'ceiling';
    this.root.add(m); this.intCeil = m;
  }
  setHidden(id, on) { if (on) this.hidden.add(id); else this.hidden.delete(id); try { localStorage.setItem('kobe3d.hidden', JSON.stringify([...this.hidden])); } catch {} this.applyHidden(); this.renderInspector(); }
  showAll() { this.hidden.clear(); this._autoHidden.clear(); try { localStorage.removeItem('kobe3d.hidden'); } catch {} this.applyHidden(); this.renderInspector(); }
  // 자동 숨김: 카메라가 벽의 바깥쪽에 있거나 벽이 카메라와 주시점 사이에 끼면 숨김. 카메라가 천장 가까이/위면 천장 숨김.
  setAutoHide(on) { this.autoHide = on; try { localStorage.setItem('kobe3d.autoHide', on ? '1' : '0'); } catch {} if (!on) { this._autoHidden.clear(); this.applyHidden(); } else this.runAutoHide(); }
  scheduleAutoHide() { if (this._ah) return; this._ah = setTimeout(() => { this._ah = null; this.runAutoHide(); }, 120); }
  runAutoHide() {
    const cam = this.v.camera.position, tgt = this.v.controls.target; const next = new Set();
    const rb = this.meta.room_bounds, C = this.meta.ceiling_height_m || 2.38;
    const outside = cam.y > C + 0.05 || !rb || cam.x < rb.x[0] || cam.x > rb.x[1] || cam.z < rb.z[0] || cam.z > rb.z[1] || inExterior(this.meta, cam.x, cam.z) || inOutside(this.meta, cam.x, cam.z);
    const len = cam.distanceTo(tgt), spread = 0.7 * Math.tan(((this.v.camera.fov || 55) * Math.PI) / 360) * Math.max(this.v.camera.aspect || 1, 0.75);
    for (const w of this.walls()) {
      if (w.two_sided) continue; const ax = w.axis === 'x' ? 0 : 2; const other = 2 - ax; const c = [cam.x, cam.y, cam.z], t = [tgt.x, tgt.y, tgt.z];
      const sideCam = (c[ax] - w.offset) * w.inward, sideTgt = (t[ax] - w.offset) * w.inward;
      const inSpan = (p) => p[other] > w.from - 0.3 && p[other] < w.to + 0.3;
      // 카메라가 벽 바깥(안쪽 반대)이고 주시점이 안쪽이면 이 벽이 시야를 막는다
      if (!(sideCam < 0.05 && sideTgt > 0)) continue;
      if (inSpan(c) || inSpan(t)) { next.add(w.id); continue; }
      // 12/12: 매장 밖·천장 위에서 비스듬히 내려다볼 때(예: 남서쪽에서 레지 밑 선반 보기)는 카메라도 주시점도 벽 길이 범위 밖이라 위 조건에 안 걸린다
      //  → 시선(카메라→주시점)이 벽 평면을 지나는 점이 벽 길이 범위 근처(거리에 비례한 화면 폭만큼 여유)면 숨긴다
      if (!outside || Math.abs(t[ax] - c[ax]) < 1e-6) continue;
      const k = (w.offset - c[ax]) / (t[ax] - c[ax]); if (k <= 0 || k >= 1) continue;
      const u = c[other] + k * (t[other] - c[other]), m = 0.3 + spread * k * len;
      if (u > w.from - m && u < w.to + m) next.add(w.id);
    }
    const changed = next.size !== this._autoHidden.size || [...next].some((x) => !this._autoHidden.has(x));
    if (changed) { this._autoHidden = next; this.applyHidden(); }
  }
  reattach() {}   // 소품·핀은 화살표 기즈모 대신 길게 눌러 끌어 옮긴다(dragTargetAt·beginDrag)
  // ---------------- 소품 끌어 옮기기: 화면 맨 앞에 보이는 것이 소품(편집 중이면 위치 핀도)일 때만 잡는다
  dragTargetAt(ev) {
    const hit = this.frontHit(ev); if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) { const k = o.userData.pick?.kind; if (k === 'closure' && this.meta.closures.find((c) => c.id === o.userData.pick.id)?.arch) return null;   // 아치는 끌지 않는다(옆 벽에 맞물려 있고, 벽 목록에 없어 고르면 오류가 났다)
      if (k === 'prop' || k === 'landmark' || k === 'closure') return o; if (o === this.props || o === this.marks || o === this.closureG) break; }
    return null;
  }
  // 길게 누르기(LONG_PRESS ms) 전에 손가락이 움직이면 화면 돌리기로 넘기고, 오래 누르고 있으면 그때부터 소품이 손가락을 따라온다
  beginDrag(g, ev) {
    const d = { g, x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, active: false, moved: false };
    d.timer = setTimeout(() => { if (this.drag !== d) return; d.active = true; this.v.controls.enabled = false;
      const wp = this.wallPropOf(g);
      if (wp) {   // 벽 소품: 지금 붙어 있는 벽면(소품 정면 방향이 법선) 위에서만 — 좌우·위아래로 미끄러진다
        const n = new THREE.Vector3(Math.sin(wp.rot || 0), 0, Math.cos(wp.rot || 0)); d.wall = { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, g.position.clone()), tan: new THREE.Vector3(Math.cos(wp.rot || 0), 0, -Math.sin(wp.rot || 0)), p0: g.position.clone() };
        const q = this.planePoint({ clientX: d.lx, clientY: d.ly }, d.wall.plane); d.off = q ? g.position.clone().sub(q) : new THREE.Vector3(); d.y0 = g.position.y; this.toast('옮기는 중 — 벽면 위에서 좌우·위아래로 움직입니다'); return; }
      const p = this.floorPoint({ clientX: d.lx, clientY: d.ly }); d.off = p ? g.position.clone().sub(p).setY(0) : new THREE.Vector3(); d.y0 = g.position.y; g.position.y = d.y0 + 0.04;   // 살짝 들어 올려 '잡힘' 표시
      this.toast('옮기는 중 — 손을 떼면 그 자리에 놓습니다'); }, Editor.LONG_PRESS);
    this.drag = d;
  }
  cancelDrag() { const d = this.drag; if (!d) return; clearTimeout(d.timer); if (d.active) { if (d.wall) d.g.position.copy(d.wall.p0); else d.g.position.y = d.y0; } this.drag = null; }
  wallPropOf(g) { const pk = g?.userData?.pick; if (pk?.kind !== 'prop') return null; const p = this.s.design.props.find((x) => x.id === pk.id); return p && WALL_MOUNT.has(p.type) ? p : null; }
  planePoint(ev, plane) { const r = this.v.renderer.domElement.getBoundingClientRect(); const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), this.v.camera); const pt = new THREE.Vector3(); return rc.ray.intersectPlane(plane, pt) ? pt : null; }
  // 벽 소품 미세 조정(화면 아래 버튼): 벽면 따라 좌우(du)·위아래(dv) m, 크기 배율(ds). 처음 손대기 전 자리를 p.home 에 적어 두어 '원위치'로 되돌린다
  nudgeWallProp(p, du, dv, ds) { if (!p.home) p.home = { x: p.x, y: p.y || 0, z: p.z, scale: p.scale || 1 }; const r = p.rot || 0;
    p.x = +(p.x + Math.cos(r) * du).toFixed(3); p.z = +(p.z - Math.sin(r) * du).toFixed(3); p.y = +Math.min(this.ceil - 0.1, Math.max(0, (p.y || 0) + dv)).toFixed(3); p.scale = +Math.min(3, Math.max(0.3, (p.scale || 1) + ds)).toFixed(2); this.s.commit('prop-move'); this.updateFab(); }
  resetWallProp(p) { const h = p.home || this.wallHome?.(p); if (!h) { this.toast('원위치 정보가 없습니다'); return; } p.x = h.x; p.y = h.y; p.z = h.z; p.scale = h.scale || 1; delete p.home; this.s.commit('prop-move'); this.updateFab(); this.toast('원위치로 되돌렸습니다'); }
  updateFab() { const sel = this.selected; const p = sel?.kind === 'prop' ? this.s.design.props.find((x) => x.id === sel.id) : null; const wall = !!p && WALL_MOUNT.has(p.type); const w = $('#fabWall'); if (!w) return; w.hidden = !wall;
    for (const id of ['fabRotL', 'fabRotR']) { const b = $('#' + id); if (b) b.hidden = wall; }   // 벽 소품은 돌리지 않는다(벽에서 떨어짐)
    const sgn = !!p && p.type === 'halo_sign'; const pb = $('#fabPanel'); if (pb) { pb.hidden = !sgn; pb.textContent = p?.mount === 'panel' ? '방식: 아크릴 판 ▸' : p?.mount === 'box' ? '방식: 타공 박스 ▸' : p?.mount === 'wood' ? '방식: 원목 현판 ▸' : '방식: 글자 개별 ▸'; } const wb = $('#fabWire'); if (wb) { wb.hidden = !sgn || p?.mount === 'wood'; wb.textContent = p?.wire ? '배선 숨기기' : '배선 보기'; }
    const lb = $('#fabLight'); if (lb) { lb.hidden = !(p && p.type === 'halo_sign') || p?.mount === 'wood';   /* 원목 현판은 조명·배선이 없다 */ lb.textContent = p?.light === 'white' ? '조명: 흰색 → 전구색' : '조명: 전구색 → 흰색'; }
    const info = $('#fabInfo'); if (info && wall) info.textContent = `높이 ${Math.round((p.y || 0) * 100)} cm · 크기 ${Math.round((p.scale || 1) * 100)} %`; }
  dragMove(ev) {
    const d = this.drag; if (!d) return; d.lx = ev.clientX; d.ly = ev.clientY;
    if (!d.active) { if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 8) this.cancelDrag(); return; }   // 짧게 누르고 끌면 화면 회전
    if (!d.moved) { d.moved = true; disposeTree(this.hl); }
    if (d.wall) { const q = this.planePoint(ev, d.wall.plane); if (!q) return; const v = q.add(d.off).sub(d.wall.p0); const u = v.dot(d.wall.tan); d.g.position.set(d.wall.p0.x + d.wall.tan.x * u, Math.min(this.ceil - 0.1, Math.max(0, d.wall.p0.y + v.y)), d.wall.p0.z + d.wall.tan.z * u); return; }
    const p = this.floorPoint(ev); if (!p) return;
    if (d.g.userData.pick.kind === 'closure') {   // 막기 벽: 벽 법선 방향으로만, 거리 표시를 같이 갱신
      const ax = d.g.userData.pick.axis === 'z' ? 'z' : 'x'; d.g.position[ax] = p[ax] + d.off[ax]; this.buildClosureGaps({ id: d.g.userData.pick.id, dz: d.g.position[ax] }); return;
    }
    d.g.position.x = p.x + d.off.x; d.g.position.z = p.z + d.off.z;
  }
  // 손을 떼면: 움직였으면 위치 저장, 그냥 눌렀으면 선택. 편집 모드가 꺼져 있으면 켠다
  endDrag() {
    const d = this.drag; this.drag = null; if (!d) return false; clearTimeout(d.timer); if (d.active && !d.wall) d.g.position.y = d.y0; const pk = d.g.userData.pick;
    if (!this.enabled) { const cb = $('#editMode'); if (cb) cb.checked = true; this.setEnabled(true); }
    if (d.moved) {
      if (pk.kind === 'prop') { const p = this.s.design.props.find((x) => x.id === pk.id); if (p && d.wall) { if (!p.home) p.home = { x: p.x, y: p.y || 0, z: p.z, scale: p.scale || 1 }; p.x = +d.g.position.x.toFixed(3); p.z = +d.g.position.z.toFixed(3); p.y = +d.g.position.y.toFixed(3); this.s.commit('prop-move'); } else if (p) { p.x = +d.g.position.x.toFixed(2); p.z = +d.g.position.z.toFixed(2); this.s.commit('prop-move'); } }
      else if (pk.kind === 'closure') { const ax = pk.axis === 'z' ? 'z' : 'x'; this.nudgeClosure(pk.id, ax === 'x' ? d.g.position.x : 0, ax === 'z' ? d.g.position.z : 0, 0); this.toast(`벽을 ${(d.g.position[ax] * 100).toFixed(0)} cm 옮겼습니다`); }
      else { this.s.design.landmarks[pk.id] = { x: +d.g.position.x.toFixed(2), z: +d.g.position.z.toFixed(2), status: 'user' }; this.s.commit('landmark'); this.onLandmarks?.(); }
    }
    if (pk.kind === 'closure') { const w = closureWalls(this.meta.closures.find((c) => c.id === pk.id), this.s.design)[0]; this.select(w && this.walls().some((x) => x.id === w.id) ? { kind: 'wall', id: w.id } : null); return true; }
    this.select({ kind: pk.kind, id: pk.id }); return true;
  }
  shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
  static WALLPAPER = { damask_red: { file: 'wall_damask_red.jpg', size: 0.64, fallback: '#8d1c2c' },
    // 12/19: 실제 벽지(산게츠 FINE 2026-2029) — 리피트 한 장 크기 [가로, 세로] m. tint = 화면에서 견본 색으로 보이게 하는 재질 색(선형 RGB 배수)
    fe78746: { file: 'wall_fe78746.jpg', size: [0.308, 0.642], fallback: '#90614f', tint: [1.168, 0.974, 0.933] }, fe78750: { file: 'wall_fe78750.jpg', size: [0.463, 0.32], fallback: '#6a3940', tint: [1.397, 1.585, 1.568] } /* 12/20: 간판 벽 선택지 — 와인색 다마스크(리피트 ヨコ 463 × タテ 320) */, fe78759: { file: 'wall_fe78759.jpg', size: [0.231, 0.214], fallback: '#fdfaf0', tint: [1.332, 1.381, 1.31] } };   // 'tex:wall_<id>' — 무늬 벽지(칠 대신). size = 한 장 크기(m)
  paintMat(hex) {
    if (typeof hex === 'string' && hex.startsWith('tex:wall_')) {   // 벽지: 한 장 크기마다 반복. 면 위치(월드)를 기준으로 UV 를 잡아 조각이 이어진다 → wallQuad 에서 uv 보정
      const id = hex.slice(9), wp = Editor.WALLPAPER[id]; if (wp) {
        this._wpMat = this._wpMat || {}; if (this._wpMat[id]) return this._wpMat[id];
        const tex = new THREE.TextureLoader().load(`../assets/textures/${wp.file}`); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, this.v.renderer.capabilities.getMaxAnisotropy());
        const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }); if (wp.tint) m.color.setRGB(...wp.tint); m.userData.shared = true; m.userData.wallpaperSize = wp.size; return (this._wpMat[id] = m);
      }
    }
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    const rc = typeof hex === 'string' ? REAL_COLORS[hex.toLowerCase()] : null; if (rc?.wall) m.color.setRGB(...rc.wall);   // 실제 자재 색: 화면에서 견본 색으로 보이게 보정
    return m;
  }
  // 허리 판넬 재질 색: 실제 자재 색(REAL_COLORS.ws)이면 그 보정값, 아니면 예전 선형 보정(WAINSCOT_GAIN)
  // 커튼박스 · 벽 위 격자 색: 실제 도료 색(REAL_COLORS.trim)이면 화면에서 견본 색으로 보이게 보정
  static trimColor(hex) { const rc = REAL_COLORS[String(hex).toLowerCase()]; return rc?.trim ? new THREE.Color().setRGB(...rc.trim) : new THREE.Color(hex); }
  static wainscotLit(hex) { const rc = REAL_COLORS[String(hex).toLowerCase()]; return rc?.ws ? new THREE.Color().setRGB(...rc.ws) : new THREE.Color(hex).multiply(new THREE.Color(...Editor.WAINSCOT_GAIN)); }
  // 화장실 앞 포토 스폿 마감(design.washroom = { wall, upper, lower }): 거울 벽 벽지 · 나머지 벽 위쪽 벽지 · 아래쪽(체어레일·걸레받이 포함) 색. 없으면 예전 리프 타일 + 크림 페인트
  washroomFinish() { const f = this.s.design.washroom; if (!f) return null; const mk = (p) => { if (!p) return null; const m = this.paintMat(p); if (!m.userData.shared) m.polygonOffsetFactor = -2; return m; };
    return { tileMat: mk(f.wall), upperMat: mk(f.upper), lowerMat: mk(f.lower), frames: !!f.frames }; }
  buildOverlays() {
    disposeTree(this.overlays);
    for (const w of this.walls()) {
      const sides = w.two_sided ? [w.inward, -w.inward] : [w.inward];
      for (const seg of this.segmentsOf(w)) {
        const sf = this.s.getSurface(seg.key); if (!sf.paint) continue; const [y0, y1] = this.zoneRange(sf.zone || 'all', w);
        const mat = this.paintMat(sf.paint); for (const sd of sides) this.eachPiece(w, seg.from, seg.to, y0, y1, (a, b, c, d) => { const q = this.wallQuad(w, a, b, c, d, 0.0015, mat, sd); q.userData.surface = w.id; this.overlays.add(q); });
      }
      // 하부 벽(띠 사이) 마감 — 이 벽 설정. 벽 '색'을 띠 아래(하부)로 칠했으면 그쪽 우선, 상부/전체 칠과는 함께 쓴다(하부가 위에 그려짐)
      const sfw0 = this.s.getSurface(w.id);
      if (!(sfw0.paint && sfw0.zone === 'lower')) this.addLower(w, w.id, sides);
      // 벽 전체 설정(세그먼트 없이 칠한 경우)
      const sfw = this.s.getSurface(w.id); if (sfw.paint) { const [y0, y1] = this.zoneRange(sfw.zone || 'all', w); const mat = this.paintMat(sfw.paint); for (const sd of sides) this.eachPiece(w, w.from, w.to, y0, y1, (a, b, c, d) => { const q = this.wallQuad(w, a, b, c, d, 0.001, mat, sd); q.userData.surface = w.id; this.overlays.add(q); }); }
    }
    // 12/12: meta.paint_patches — 스캔 벽의 끝 단면이 옆 벽 칠보다 몇 mm 앞으로 나와 회색 띠로 보이는 곳(예: 통로 벽 북쪽 끝 ↔ 레지 남쪽 벽)을 옆 벽(like) 색으로 덮는다
    for (const pp of this.meta.paint_patches || []) { const w = this.walls().find((x) => x.id === pp.like); if (!w) continue;
      const paint = this.s.getSurface(w.id).paint || this.segmentsOf(w).map((sg) => this.s.getSurface(sg.key).paint).find(Boolean); if (!paint) continue;
      const q = this.wallQuad(w, pp.t[0], pp.t[1], pp.y?.[0] ?? 0, pp.y?.[1] ?? this.wallTop(w), pp.off ?? 0.006, this.paintMat(paint), w.inward); q.userData.surface = w.id; this.overlays.add(q); }
    for (const col of this.columns()) {
      const sf = this.s.getSurface(col.id);
      if (!(sf.paint && sf.zone === 'lower')) for (const f of this.i.columnFaces(col)) this.addLower(f, col.id, [f.inward]);
      if (!sf.paint) continue; const [y0, y1] = this.zoneRange(sf.zone || 'all'); const fp = this.s.footprint(col);
      for (const f of this.i.columnFaces({ footprint: fp })) { const q = this.wallQuad(f, f.from, f.to, y0, y1, 0.0015, this.paintMat(sf.paint)); q.userData.surface = col.id; this.overlays.add(q); }
    }
    // 바닥 칠: 칸마다 복원 바닥 모양 그대로(벽 가장자리 포함). 스캔 바닥 텍스처(y 0.003)보다 위(0.006)에 놓는다
    for (const t of this.tiles) {
      const sf = this.s.getSurface(`floor_t${t.num}`); const sfa = this.s.getSurface('floor'); const paint = sf.paint || sfa.paint; if (!paint) continue;
      if (t.pgeo === undefined) t.pgeo = t.geo ? this.tileGeometry(t, t.last || {}, true) : null;
      if (t.geo && !t.pgeo) continue;
      if (t.pgeo) { const m = new THREE.Mesh(t.pgeo, this.floorMat(paint)); m.position.y = 0.011; m.userData.surface = 'floor'; this.overlays.add(m); }
      else { const pg = new THREE.PlaneGeometry(t.x[1] - t.x[0], t.z[1] - t.z[0]); pg.rotateX(-Math.PI / 2); pg.translate((t.x[0] + t.x[1]) / 2, 0, (t.z[0] + t.z[1]) / 2); this.floorUV(pg); pg.translate(-(t.x[0] + t.x[1]) / 2, 0, -(t.z[0] + t.z[1]) / 2); const m = new THREE.Mesh(pg, this.floorMat(paint)); m.position.set((t.x[0] + t.x[1]) / 2, 0.006, (t.z[0] + t.z[1]) / 2); m.userData.surface = 'floor'; this.overlays.add(m); }
    }
    // 스캔 텍스처 끄기(단색 보기) — 면별 texture=false 면 해당 _tex 숨김
    const rec = this.v.loaded?.reconstructed; if (rec) rec.traverse((o) => {
      if (!o.isMesh) return; const base = o.name.replace(/_tex(_.*)?$/, '');
      if (o.name.includes('_tex')) { const sf = this.s.getSurface(base); const on = sf.texture !== false && !(base === 'floor' && sf.paint); o.userData.keepVisible = on; o.visible = on; }
      if (/_window_\d+$/.test(o.name)) { o.userData.keepVisible = false; o.visible = false; }   // 창은 편집기가 그린다 (숨김 처리에 덮이지 않게)
    });
  }
  buildWindows() {
    disposeTree(this.windows);
    for (const w of this.walls()) for (const win of this.s.windowsOf(w.id)) {
      const place = (obj, t, y, off) => this.placeOnWall(obj, w, t, y, off);
      const wm = buildWindow(win, place, { trim: this.s.design.trim ? Editor.trimColor(this.s.design.trim) : null }); wm.userData.pick = { kind: 'window', id: win.id, wall: w.id }; wm.traverse((o) => { o.userData.windowOf = w.id; }); this.windows.add(wm);
      if (win.curtain?.on) {
        const others = this.s.windowsOf(w.id).filter((x) => x !== win); let ext = 0.18;   // 옆 창과 봉이 겹치지 않게
        for (const o of others) { const gap = o.from >= win.to ? o.from - win.to : win.from >= o.to ? win.from - o.to : null; if (gap !== null) ext = Math.min(ext, gap / 2 - 0.015); }
        ext = Math.min(ext, win.from - w.from - 0.03, w.to - win.to - 0.03); this.curtainOpen = this.curtainOpen || {};
        const after = others.some((o) => o.from >= win.to), before = others.some((o) => o.to <= win.from); const gather = after && !before ? 'from' : before && !after ? 'to' : undefined;   // 옆 창 반대쪽(바깥)으로 걷음
        const cm = buildCurtain(win, this.ceil, place, { gather, ext: Math.max(0.02, ext), isOpen: this.curtainOpen[win.id] ?? (win.curtain.style !== 'closed'), onToggle: (open) => { this.curtainOpen[win.id] = open; } });
        cm.traverse((o) => { o.userData.windowOf = w.id; }); this.windows.add(cm);
      }
    }
  }
  buildProps() { disposeTree(this.props); for (const p of this.s.design.props) { const g = buildProp(p); g.userData.pick = { kind: 'prop', id: p.id }; g.traverse((o) => { if (o.name === 'zone') o.visible = this.enabled; }); this.props.add(g); } }
  buildMarks() {
    disposeTree(this.marks); const lm = { ...(this.meta.landmarks || {}), ...(this.s.design.landmarks || {}) }; this.meta.landmarks = lm;
    const names = { entrance: '입구', kitchen: '주방', toilet: '화장실', windows: '창가', main: '메인' };
    for (const [k, label] of Object.entries(names)) { const p = lm[k]; if (!p) continue; const g = new THREE.Group(); g.name = 'mark'; g.userData.pick = { kind: 'landmark', id: k };
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xff4fd8 })); pin.rotation.x = Math.PI; pin.position.y = 0.2; g.add(pin);
      const sp = this.v.textSprite(`📍 ${label}`, '#ff9be8'); sp.scale.set(0.8, 0.2, 1); sp.position.y = 0.5; g.add(sp); g.position.set(p.x, 0, p.z); this.marks.add(g); }
    this.marks.visible = this.enabled;
  }
  applyColumnSizes() {
    const rec = this.v.loaded?.reconstructed; if (!rec) return;
    for (const col of this.columns()) {
      const c = this.s.colSize(col.id, col); const fx = col.footprint.x, fz = col.footprint.z; const ow = fx[1] - fx[0], od = fz[1] - fz[0];
      const sx = c.w / ow, sz = c.d / od; const cx = (fx[0] + fx[1]) / 2, cz = (fz[0] + fz[1]) / 2;
      rec.traverse((o) => {
        if (!o.isMesh || !(o.name === col.id || o.name.startsWith(col.id + '_'))) return;
        if (!o.userData.orig) o.userData.orig = { p: o.position.clone(), s: o.scale.clone() };
        const op = o.userData.orig.p; o.position.set(cx + (op.x - cx) * sx + c.dx, op.y, cz + (op.z - cz) * sz + c.dz); o.scale.set(o.userData.orig.s.x * sx, o.userData.orig.s.y, o.userData.orig.s.z * sz);
      });
    }
  }

  // ---------------- 선택
  setEnabled(on) { this.enabled = on; this.marks.visible = on; this.props.traverse((o) => { if (o.name === 'zone') o.visible = on; }); if (this.closureDims) this.closureDims.visible = on && this.modelOn !== false; if (!on) { this.select(null); this.tc.detach(); this.placing = null; } $('#editorPanel').classList.toggle('on', on); }
  onClick(ev) {
    if (!this.enabled) return false;
    if (this.placing) { const p = this.floorPoint(ev); if (p) { const prop = this.s.addProp({ type: this.placing, x: +p.x.toFixed(2), z: +p.z.toFixed(2), rot: 0, scale: 1, color: null }); this.placing = null; $('#placingHint').textContent = ''; this.s.commit('prop'); this.select({ kind: 'prop', id: prop.id }); this.toast('놓았습니다 — 길게 누른 채 끌어 옮기고, 아래 버튼으로 회전·복제·삭제'); } return true; }
    if (this.measuring) { const p = this.hitPoint(ev); if (p) { this.measuring.push(p); if (this.measuring.length === 2) { this.measures.add(measureLine(this.measuring[0], this.measuring[1], (t) => this.v.textSprite(t))); this.measuring = []; this.toast('두 점을 다시 찍으면 다른 거리를 잽니다'); } } return true; }
    const hit = this.pickAll(ev); this.select(hit ? hit.userData.pick : null); return true;
  }
  pickAll(ev) {
    const r = this.v.renderer.domElement.getBoundingClientRect(); const p = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(p, this.v.camera); const objs = [];
    for (const g of [this.props, this.marks, this.windows]) g.traverse((o) => { if (o.isMesh && !o.userData.zone) objs.push(o); });
    this.picks.traverse((o) => { if (o.isMesh) objs.push(o); });
    const hits = rc.intersectObjects(objs, false).filter((h) => h.object.visible !== false);
    for (const h of hits) { let o = h.object; while (o && !o.userData.pick) o = o.parent; if (o) return o; }
    return null;
  }
  floorPoint(ev) { const r = this.v.renderer.domElement.getBoundingClientRect(); const p = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(p, this.v.camera); const pt = new THREE.Vector3(); return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? pt : null; }
  hitPoint(ev) { const h = this.v.pick(ev, (o) => o.userData.model === 'reconstructed' || o.userData.model === 'cleaned' || o.userData.model === 'original'); return h ? h.point.clone() : this.floorPoint(ev); }
  select(sel) {
    if (sel?.kind === 'wall') { const w = this.walls().find((x) => x.id === sel.id); if (!w) sel = null; else if (sel.seg && !this.segmentsOf(w).some((x) => x.key === sel.seg)) sel = { kind: 'wall', id: sel.id }; }   // 목록에 없는 벽·없어진 칸을 가리키면 오류 대신 선택을 푼다
    this.selected = sel; this.tc.detach();
    if (sel?.kind === 'prop' || sel?.kind === 'landmark') this.reattach(sel);
    this.refreshHighlight(); this.renderInspector();
    document.querySelectorAll('#itemChips button').forEach((b) => b.classList.toggle('active', !!sel && b.dataset.id === (sel.seg || sel.id)));
    const fab = $('#propFab'); if (fab) { fab.hidden = !(sel && (sel.kind === 'prop' || sel.kind === 'window')); const fh = $('#fabHint'); if (fh) fh.textContent = sel?.kind === 'window' ? '위치·폭·커튼은 ☰ 패널 아래에서' : '길게 누른 채 끌어서 옮기기'; if (sel?.kind === 'prop') { const p = this.s.design.props.find((x) => x.id === sel.id); $('#fabName').textContent = (PROP_TYPES.find((x) => x[1] === p?.type) || ['소품'])[0]; } if (sel?.kind === 'window') $('#fabName').textContent = '창'; } this.updateFab();
  }
  onDragEnd() {
    const o = this.tc.object; if (!o) return; const pk = o.userData.pick;
    if (pk?.kind === 'prop') { const p = this.s.design.props.find((x) => x.id === pk.id); if (p) { p.x = +o.position.x.toFixed(2); p.z = +o.position.z.toFixed(2); this.s.commit('prop-move'); } }
    if (pk?.kind === 'landmark') { this.s.design.landmarks[pk.id] = { x: +o.position.x.toFixed(2), z: +o.position.z.toFixed(2), status: 'user' }; this.s.commit('landmark'); this.onLandmarks?.(); }
  }
  // 다시 그린 뒤(벽을 끄거나 칸 수를 바꾼 뒤) 고른 벽·칸이 없어졌으면 선택을 푼다 — 없는 벽을 읽다가 '로딩 오류'가 뜨던 문제
  dropStaleSel() { const sel = this.selected; if (sel?.kind !== 'wall') return; const w = this.walls().find((x) => x.id === sel.id); if (!w) this.selected = null; else if (sel.seg && !this.segmentsOf(w).some((x) => x.key === sel.seg)) this.selected = { kind: 'wall', id: sel.id }; }
  refreshHighlight() {
    disposeTree(this.hl); this.dropStaleSel(); const sel = this.selected; if (!sel) return;
    const mat = new THREE.LineBasicMaterial({ color: 0x4fd8ff, depthTest: false }); const add = (geo, pos, rot) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat); e.position.copy(pos); if (rot) e.rotation.copy(rot); e.renderOrder = 999; this.hl.add(e); };
    if (sel.kind === 'wall') { const w = this.walls().find((x) => x.id === sel.id); const seg = sel.seg ? this.segmentsOf(w).find((s) => s.key === sel.seg) : { from: w.from, to: w.to }; const q = this.wallQuad(w, seg.from, seg.to, 0.02, this.ceil - 0.02, 0.05, mat); add(q.geometry, q.position, q.rotation); }
    if (sel.kind === 'column') { const col = this.columns().find((x) => x.id === sel.id); const fp = this.s.footprint(col); add(new THREE.BoxGeometry(fp.x[1] - fp.x[0] + 0.08, this.ceil, fp.z[1] - fp.z[0] + 0.08), new THREE.Vector3((fp.x[0] + fp.x[1]) / 2, this.ceil / 2, (fp.z[0] + fp.z[1]) / 2)); }
    if (sel.kind === 'ceiling' && this.intCeil) { const b = new THREE.Box3().setFromObject(this.intCeil); const sz = b.getSize(new THREE.Vector3()); add(new THREE.BoxGeometry(sz.x, 0.02, sz.z), b.getCenter(new THREE.Vector3())); }
    if (sel.kind === 'floor') { const t = this.tiles.find((x) => `${sel.kind}_t${x.num}` === sel.id); if (t) add(new THREE.BoxGeometry(t.x[1] - t.x[0], 0.02, t.z[1] - t.z[0]), new THREE.Vector3((t.x[0] + t.x[1]) / 2, sel.kind === 'ceiling' ? this.ceil - 0.02 : 0.02, (t.z[0] + t.z[1]) / 2)); }
    if (sel.kind === 'window') { const g = this.windows.children.find((c) => c.userData.pick?.id === sel.id); if (g) { const b = new THREE.Box3().setFromObject(g); const s = b.getSize(new THREE.Vector3()); add(new THREE.BoxGeometry(s.x + 0.05, s.y + 0.05, s.z + 0.05), b.getCenter(new THREE.Vector3())); } }
  }

  // ---------------- 패널
  renderChips() {
    const box = $('#itemChips'); if (!box) return; box.innerHTML = '';
    const mk = (label, sel, cls = '') => { const b = document.createElement('button'); b.textContent = label; b.className = 'chip ' + cls; b.dataset.id = sel.seg || sel.id; b.addEventListener('click', () => this.select(sel)); box.appendChild(b); };
    for (const w of this.walls()) { const segs = this.segmentsOf(w); if (segs.length === 1) mk(`벽 ${w.num}`, { kind: 'wall', id: w.id }); else segs.forEach((s) => mk(`벽 ${w.num}-${s.idx + 1}`, { kind: 'wall', id: w.id, seg: s.key })); }
    for (const c of this.columns()) mk(`기둥 ${c.num}`, { kind: 'column', id: c.id }, 'col');
    mk('천장', { kind: 'ceiling', id: 'ceiling' }, 'ceil');
    for (const t of this.tiles) mk(`바닥 ${t.num}`, { kind: 'floor', id: `floor_t${t.num}` }, 'floor'); mk('바닥 전체', { kind: 'floor', id: 'floor' }, 'floor');
    for (const w of this.walls()) for (const win of this.s.windowsOf(w.id)) mk(`창 (벽 ${w.num})`, { kind: 'window', id: win.id, wall: w.id }, 'win');
  }
  // 이 벽/기둥의 띠·걸레받이·흰 몰딩·하부 벽 편집 (인스펙터 안)
  renderTrimControls(box, id, noun) {
    const own = this.s.hasOwnTrim(id); const t = this.s.trimOf(id); const commit = () => this.s.commit('trim'); const ed = () => this.s.trimEdit(id);
    const h = document.createElement('h4'); h.innerHTML = `띠 · 몰딩 · 하부 벽 <small>${own ? `이 ${noun}만의 설정` : '기본값 따름 — 바꾸면 이 ' + noun + '만 적용'}</small>`; box.appendChild(h);
    const row = (label, node) => { const d = document.createElement('div'); d.className = 'irow'; const l = document.createElement('span'); l.textContent = label; d.append(l, node); box.appendChild(d); };
    const selectEl = (opts, val, onChange) => { const sEl = document.createElement('select'); for (const [tx, v] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = tx; if (v === val) o.selected = true; sEl.appendChild(o); } sEl.addEventListener('change', () => onChange(sEl.value)); return sEl; };
    const btn = (text, fn, cls = 'ghost') => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.addEventListener('click', fn); return b; };
    row('띠 색', this.palette(PALETTE_TRIM, t.rail.color, (hex) => { ed().rail.color = hex; commit(); }));
    row('띠 형태', selectEl([['평면 띠', 'flat'], ['액자 몰드(단 있음)', 'molding'], ['없음', 'none']], t.rail.style, (v) => { ed().rail.style = v; commit(); }));
    row('걸레받이 색', this.palette(PALETTE_TRIM, t.base.color, (hex) => { ed().base.color = hex; commit(); }));
    row('걸레받이 형태', selectEl([['평면', 'flat'], ['몰드', 'molding'], ['없음', 'none']], t.base.style, (v) => { ed().base.style = v; commit(); }));
    row('흰 몰딩 색', this.palette([['화이트', '#f4f1ea'], ['웜 화이트', '#efe6d6'], ['원목', '#a98457'], ['월넛', '#6b4a2e'], ['골드', '#c9a24a'], ['블랙', '#1c1c1c']], t.moldingColor, (hex) => { ed().moldingColor = hex; commit(); }));
    row('하부 벽(띠 사이)', this.palette(PALETTE_LOWER, t.lower.paint, (hex) => { const e = ed(); e.lower.paint = hex; if (hex && /#a98457|#6b4a2e/.test(hex)) e.lower.style = 'wood_panel'; commit(); }));
    row('하부 형태', selectEl([['단색', 'flat'], ['원목 패널(세로 홈)', 'wood_panel'], ['エアサーモパネル · 띠까지 덮기(방법 ③)', 'air_panel'], ['허리 판넬(액자형 몰딩·단색, 띠까지 덮기)', 'wainscot']], t.lower.style, (v) => { ed().lower.style = v; commit(); }));
    const r = document.createElement('div'); r.className = 'row wrap';
    if (own) r.appendChild(btn('기본값 따르기(이 설정 지우기)', () => { this.s.clearTrim(id); commit(); }));
    r.appendChild(btn(`이 ${noun} 설정을 모든 벽·기둥에`, () => { this.s.applyTrimToAll(id); commit(); this.toast('모든 벽·기둥에 적용'); }));
    r.appendChild(btn('모두 검정 띠·흰 몰딩으로', () => { this.s.resetAllTrim(); commit(); this.toast('모든 벽·기둥 초기화'); }));
    box.appendChild(r);
  }
  renderHiddenChips() {
    const box = $('#hiddenChips'); if (!box) return; box.innerHTML = '';
    const label = (id) => { const it = this.itemById(id); return it ? it.label : id; };
    for (const id of this.hidden) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = `${label(id)} ✕`; b.title = '다시 보이기'; b.addEventListener('click', () => this.setHidden(id, false)); box.appendChild(b); }
    for (const col of this.allColumns()) if (isDemolished(this.s.design, col.id)) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = `기둥 ${col.num} 철거됨 ↩`; b.title = '철거 취소'; b.addEventListener('click', () => { this.s.design.demolished = { ...(this.s.design.demolished || {}), [col.id]: false }; this.s.commit('demolish'); this.buildItems(); this.buildPicks(); this.buildLabels(); this.renderChips(); }); box.appendChild(b); }
    for (const id of this._autoHidden) if (!this.hidden.has(id)) { const b = document.createElement('button'); b.className = 'chip auto'; b.textContent = `${label(id)} (자동)`; b.disabled = true; box.appendChild(b); }
    if (!box.children.length) box.innerHTML = '<span class="hint">숨긴 면 없음</span>';
  }
  palette(list, cur, onPick) {
    const d = document.createElement('div'); d.className = 'swatches';
    for (const [name, hex, swatch] of list) { const b = document.createElement('button'); b.className = 'sw' + ((cur || null) === hex ? ' active' : ''); b.title = name; b.style.background = swatch || (hex && hex.startsWith('#') ? hex : 'linear-gradient(135deg,#9a9892,#6a4f35)'); b.addEventListener('click', () => onPick(hex)); d.appendChild(b); }
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = (cur && /^#[0-9a-f]{6}$/i.test(cur)) ? cur : '#c9c7c1'; inp.title = '직접 선택'; inp.addEventListener('input', () => onPick(inp.value)); d.appendChild(inp);
    return d;
  }
  renderInspector() {
    const box = $('#inspector'); if (!box) return; this.dropStaleSel(); const sel = this.selected; box.innerHTML = '';
    if (!sel) { box.innerHTML = '<div class="hint">③/④ 화면에서 벽·기둥·천장·바닥·창·소품을 클릭하거나 위 번호를 누르세요.</div>'; return; }
    const h = (html) => { const d = document.createElement('div'); d.innerHTML = html; box.appendChild(d); return d; };
    const row = (label, node) => { const d = document.createElement('div'); d.className = 'irow'; const l = document.createElement('span'); l.textContent = label; d.append(l, node); box.appendChild(d); return d; };
    const num = (val, step, onChange, unit = 'cm') => { const w = document.createElement('span'); const i = document.createElement('input'); i.type = 'number'; i.step = step; i.value = val; i.addEventListener('change', () => onChange(+i.value)); w.append(i, document.createTextNode(' ' + unit)); return w; };
    const check = (val, onChange, text = '') => { const l = document.createElement('label'); const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!val; c.addEventListener('change', () => onChange(c.checked)); l.append(c, document.createTextNode(' ' + text)); return l; };
    const selectEl = (opts, val, onChange) => { const s = document.createElement('select'); for (const [t, v] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (v === val) o.selected = true; s.appendChild(o); } s.addEventListener('change', () => onChange(s.value)); return s; };
    const btn = (text, fn, cls = '') => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.addEventListener('click', fn); return b; };
    const commit = (why) => this.s.commit(why);

    if (sel.kind === 'wall') {
      const w = this.walls().find((x) => x.id === sel.id); const key = sel.seg || w.id; const sf = this.s.surface(key); const sfw = this.s.surface(w.id);
      h(`<h4>벽 ${w.num}${sel.seg ? '-' + (this.segmentsOf(w).find((s) => s.key === sel.seg).idx + 1) : ''} <small>길이 ${(w.to - w.from).toFixed(2)} m · ${w.two_sided ? '양면' : '단면'} · ${esc(w.id)}</small></h4>`);
      row('분할', selectEl([['1 (전체)', 1], ['2', 2], ['3', 3], ['4', 4], ['6', 6], ['8', 8]], sfw.splits || 1, (v) => { sfw.splits = +v; commit('split'); this.renderChips(); this.select({ kind: 'wall', id: w.id }); }));
      row('칠할 영역', selectEl([['전체', 'all'], ['띠 위(상부)', 'upper'], ['띠 아래(하부)', 'lower']], sf.zone || 'all', (v) => { sf.zone = v; commit('zone'); }));
      row('색', this.palette(PALETTE_WALL, sf.paint, (hex) => { sf.paint = hex; commit('paint'); }));
      row('스캔 텍스처', check(sfw.texture !== false, (v) => { sfw.texture = v; commit('tex'); }, '보이기 (끄면 단색)'));
      const svc = serviceOf(this.meta, w.id); const dflt = (v) => v === true || (v !== false && !svc);
      if (svc) h(`<div class="hint">${svc} 안쪽 벽 — 몰딩·액자는 기본으로 달지 않습니다(체크하면 표시).</div>`);
      row('화이트 몰딩', check(dflt(sfw.molding), (v) => { sfw.molding = v; commit('molding'); }, '이 벽에 몰딩'));
      row('액자', check(dflt(sfw.art), (v) => { sfw.art = v; commit('art'); }, '이 벽에 작품 걸기'));
      row('액자 수', num(sfw.artCount ?? '', 1, (v) => { sfw.artCount = v || null; commit('art'); }, '개 (비우면 자동)'));
      row('액자 틀', selectEl(FRAME_STYLES, sfw.frame || 'gold', (v) => { sfw.frame = v; commit('frame'); }));
      if (w.virtual) { const c = closureOf(this.meta, w.id); if (c) { const sh = closureShift(this.s.design, c.id);
        const xf = closureXform(this.s.design, c.id); const cur = closureWalls(c, this.s.design)[0]; const alongZ = cur.axis === 'x';   // 벽이 z 방향으로 뻗음
        h(`<div class="hint">신설 벽(막기 벽) — 버튼은 한 번에 5 cm. 화면에서 길게 눌러 끌어도 됩니다. 지금: 앞뒤 ${Math.round((alongZ ? xf.dx : xf.dz) * 100)} cm · 양옆 ${Math.round((alongZ ? xf.dz : xf.dx) * 100)} cm · 회전 ${xf.rot * 90}°</div>`);
        const step = 0.05; const mv = (ddx, ddz) => this.nudgeClosure(c.id, ddx, ddz, 0);
        const r1 = document.createElement('div'); r1.className = 'row wrap'; r1.append(btn('◀ 앞뒤 −5', () => (alongZ ? mv(-step, 0) : mv(0, -step))), btn('앞뒤 +5 ▶', () => (alongZ ? mv(step, 0) : mv(0, step)))); row('앞뒤', r1);
        const r2 = document.createElement('div'); r2.className = 'row wrap'; r2.append(btn('◀ 양옆 −5', () => (alongZ ? mv(0, -step) : mv(-step, 0))), btn('양옆 +5 ▶', () => (alongZ ? mv(0, step) : mv(step, 0)))); row('양옆', r2);
        const r3 = document.createElement('div'); r3.className = 'row wrap'; r3.append(btn('↺ 90°', () => this.nudgeClosure(c.id, 0, 0, -1)), btn('↻ 90°', () => this.nudgeClosure(c.id, 0, 0, 1))); row('회전(가운데 기준)', r3);
        if (xf.dx || xf.dz || xf.rot || sh) box.appendChild(btn('원래 위치로', () => { this.s.design.closureXform = { ...(this.s.design.closureXform || {}), [c.id]: { dx: 0, dz: 0, rot: 0 } }; if (this.s.design.closureShift) delete this.s.design.closureShift[c.id]; commit('closure'); }, 'ghost')); } }
      this.renderTrimControls(box, w.id, '벽');
      box.appendChild(btn(this.hidden.has(w.id) ? '👁 이 벽 보이기' : '🙈 이 벽 숨기기', () => this.setHidden(w.id, !this.hidden.has(w.id)), 'ghost'));
      const wins = this.s.windowsOf(w.id); h(`<h4>창 (${wins.length})</h4>`);
      box.appendChild(btn('+ 이 벽에 창 추가', () => { const L = w.to - w.from; this.s.addWindow(w.id, { id: `${w.id}_w${Date.now() % 100000}`, from: +(w.from + L * 0.3).toFixed(2), to: +(w.from + L * 0.7).toFixed(2), y0: 0.55, y1: 1.78, frame: '#9a9da0', style: 'jp_sliding', panes: 4, transom: 0.93, valance: true, curtain: { on: false, color: '#5a3a22', style: 'open' } }); commit('window'); this.renderChips(); }));
      for (const win of wins) box.appendChild(btn(`창 ${win.from.toFixed(2)}~${win.to.toFixed(2)} m 편집`, () => this.select({ kind: 'window', id: win.id, wall: w.id }), 'ghost'));
    }
    if (sel.kind === 'column') {
      const col = this.columns().find((x) => x.id === sel.id); const c = this.s.column(col.id); const sf = this.s.surface(col.id); const fx = col.footprint.x, fz = col.footprint.z;
      h(`<h4>기둥 ${col.num} <small>스캔 ${((fx[1] - fx[0]) * 100).toFixed(0)}×${((fz[1] - fz[0]) * 100).toFixed(0)} cm · ${esc(col.id)}</small></h4>`);
      const cs = this.s.colSize(col.id, col); row('실측 가로(X)', num(Math.round(cs.w * 100), 1, (v) => { c.w = v / 100; commit('size'); }));
      row('실측 세로(Z)', num(Math.round(cs.d * 100), 1, (v) => { c.d = v / 100; commit('size'); }));
      row('위치 보정 X', num(Math.round((c.dx || 0) * 100), 1, (v) => { c.dx = v / 100; commit('size'); }));
      row('위치 보정 Z', num(Math.round((c.dz || 0) * 100), 1, (v) => { c.dz = v / 100; commit('size'); }));
      box.appendChild(btn((this.meta.measured_columns || {})[col.id] ? '현장 실측 치수로 되돌리기' : '스캔 치수로 되돌리기', () => { c.w = c.d = null; c.dx = c.dz = 0; commit('size'); }, 'ghost'));
      row('철거 계획', check(isDemolished(this.s.design, col.id), (v) => { this.s.design.demolished = { ...(this.s.design.demolished || {}), [col.id]: v }; commit('demolish'); this.buildItems(); this.buildPicks(); this.buildLabels(); this.renderChips(); }, '이 기둥 없애기 (구조 확인 필요)'));
      row('4면 거울', check(c.mirror ?? (col.id === this.meta.central_wide_column), (v) => { c.mirror = v; commit('mirror'); }, '이 기둥에 거울'));
      row('거울 범위', selectEl([['바닥 위~거울 높이, 좌우 여백', 'frame'], ['띠(몰드) 위~천장, 좌우 꽉 차게', 'upper']], c.mirrorFit || 'frame', (v) => { c.mirrorFit = v; if (v === 'upper') c.mirror = true; commit('mirror'); }));
      const faces = document.createElement('span'); for (const [k, t] of [['xn', '서(−X)'], ['xp', '동(+X)'], ['zn', '북(−Z)'], ['zp', '남(+Z)']]) faces.appendChild(check(c.mirrorFaces.includes(k), (v) => { c.mirrorFaces = v ? [...new Set([...c.mirrorFaces, k])] : c.mirrorFaces.filter((x) => x !== k); commit('mirror'); }, t)); row('거울 면', faces);
      row('칠할 영역', selectEl([['전체', 'all'], ['띠 위', 'upper'], ['띠 아래', 'lower']], sf.zone || 'all', (v) => { sf.zone = v; commit('zone'); }));
      row('색', this.palette(PALETTE_WALL, sf.paint, (hex) => { sf.paint = hex; commit('paint'); }));
      row('스캔 텍스처', check(sf.texture !== false, (v) => { sf.texture = v; commit('tex'); }, '보이기'));
      row('화이트 몰딩', check(sf.molding !== false, (v) => { sf.molding = v; commit('molding'); }, '이 기둥에 몰딩'));
      this.renderTrimControls(box, col.id, '기둥');
      box.appendChild(btn(this.hidden.has(col.id) ? '👁 이 기둥 보이기' : '🙈 이 기둥 숨기기', () => this.setHidden(col.id, !this.hidden.has(col.id)), 'ghost'));
    }
    if (sel.kind === 'ceiling' || sel.kind === 'floor') {
      const sf = this.s.surface(sel.id); const isFloor = sel.kind === 'floor'; const t = this.tiles.find((x) => `${sel.kind}_t${x.num}` === sel.id);
      h(isFloor ? `<h4>바닥 ${t ? t.num : '전체'} <small>${t ? `x ${t.x[0].toFixed(1)}~${t.x[1].toFixed(1)} · z ${t.z[0].toFixed(1)}~${t.z[1].toFixed(1)}` : '모든 타일 기본값'}</small></h4>` : `<h4>천장 <small>내부 천장 전체 · 기본 흰색 · 위에서 볼 때는 투명</small></h4>`);
      row('색', this.palette(isFloor ? PALETTE_FLOOR : PALETTE_CEIL, sf.paint, (hex) => { if (t) sf.paint = hex; else this.s.paintAll(sel.kind, hex); commit('paint'); }));
      if (!t && isFloor) h(`<div class="hint">전체 색을 고르면 타일별 색은 지워지고 한 번에 바뀝니다. 타일별로 다르게 하려면 바닥 N 번호를 고르세요.</div>`);
      if (!t && isFloor) row('스캔 텍스처', check(sf.texture !== false, (v) => { sf.texture = v; commit('tex'); }, '보이기 (끄면 복원 단색)'));
      if (t) box.appendChild(btn('이 타일 색 지우기(전체 설정 따름)', () => { sf.paint = null; commit('paint'); }, 'ghost'));
      if (!isFloor) box.appendChild(btn(this.hidden.has('ceiling') ? '👁 천장 보이기' : '🙈 천장 숨기기', () => this.setHidden('ceiling', !this.hidden.has('ceiling')), 'ghost'));
      if (isFloor) h(`<div class="hint">스캔 바닥 중간색 #${(this.meta.sampled_colors?.floor_wood?.median || [106, 79, 53]).map((v) => v.toString(16).padStart(2, '0')).join('')} 기준 밝게/어둡게 프리셋 제공</div>`);
    }
    if (sel.kind === 'window') {
      const w = this.walls().find((x) => x.id === sel.wall); const win = this.s.windowsOf(w.id).find((x) => x.id === sel.id); if (!win) return;
      h(`<h4>창 — 벽 ${w.num} <small>${esc(win.id)}</small></h4>`);
      row('시작 위치', num(Math.round((win.from - w.from) * 100), 1, (v) => { win.from = +(w.from + v / 100).toFixed(2); commit('window'); }, 'cm (벽 시작점부터)'));
      row('폭', num(Math.round((win.to - win.from) * 100), 1, (v) => { win.to = +(win.from + v / 100).toFixed(2); commit('window'); }));
      row('하단 높이', num(Math.round(win.y0 * 100), 1, (v) => { win.y0 = v / 100; commit('window'); }));
      row('상단 높이', num(Math.round(win.y1 * 100), 1, (v) => { win.y1 = v / 100; commit('window'); }));
      row('창 형태', selectEl([['알루미늄 미닫이(일본식)', 'jp_sliding'], ['단순 창', 'simple']], win.style || 'simple', (v) => { win.style = v; if (v === 'jp_sliding') { win.panes = win.panes || 4; win.transom = win.transom ?? +(win.y0 + (win.y1 - win.y0) * 0.3).toFixed(2); } commit('window'); }));
      if (win.style === 'jp_sliding') {
        row('짝 수', selectEl([['2짝', 2], ['4짝', 4], ['6짝', 6]], win.panes || 4, (v) => { win.panes = +v; commit('window'); }));
        row('가로살 높이', num(Math.round((win.transom ?? win.y0 + 0.4) * 100), 1, (v) => { win.transom = v / 100; commit('window'); }));
        row('커튼박스', check(!!win.valance, (v) => { win.valance = v; commit('window'); }, '창 위 박스'));
      }
      row('프레임 색', this.palette([['알루미늄', '#9a9da0'], ['실버', '#8a8f94'], ['블랙', '#1c1c1c'], ['화이트', '#f1f1f1'], ['브론즈', '#6b4b2a']], win.frame, (hex) => { win.frame = hex; commit('window'); }));
      h('<h4>커튼</h4>');
      row('커튼', check(win.curtain.on, (v) => { win.curtain.on = v; commit('curtain'); }, '달기'));
      row('커튼 색', this.palette(PALETTE_CURTAIN, win.curtain.color, (hex) => { win.curtain.color = hex; commit('curtain'); }));
      row('스타일', selectEl([['걷힌 상태로 시작', 'open'], ['쳐진 상태로 시작', 'closed']], win.curtain.style, (v) => { win.curtain.style = v; commit('curtain'); }));
      if (win.valance) row('다는 방식', selectEl([['커튼박스 안 레일 · 창 길이 · 한 장', 'valance'], ['검은 봉 · 바닥까지 · 두 장', 'rod']], win.curtain.mount || 'valance', (v) => { win.curtain.mount = v; commit('curtain'); }));
      box.appendChild(btn('이 창 삭제', () => { this.s.removeWindow(w.id, win.id); commit('window'); this.renderChips(); this.select({ kind: 'wall', id: w.id }); }, 'danger'));
    }
    if (sel.kind === 'prop') {
      const p = this.s.design.props.find((x) => x.id === sel.id); if (!p) return; const name = (PROP_TYPES.find((x) => x[1] === p.type) || ['소품'])[0];
      h(`<h4>${esc(name)} <small>드래그로 이동 · ${esc(p.id)}</small></h4>`);
      const quick = document.createElement('div'); quick.className = 'row wrap'; quick.append(btn('↺ 15°', () => this.rotateProp(p, -15)), btn('↻ 15°', () => this.rotateProp(p, 15)), btn('복제', () => this.duplicateProp(p)), btn('🗑 삭제', () => this.deleteProp(p.id), 'danger')); box.appendChild(quick);
      const rot = document.createElement('input'); rot.type = 'range'; rot.min = -180; rot.max = 180; rot.step = 5; rot.value = Math.round((p.rot || 0) * 180 / Math.PI); rot.addEventListener('input', () => { p.rot = rot.value * Math.PI / 180; const g = this.props.children.find((c) => c.userData.pick?.id === p.id); if (g) g.rotation.y = p.rot; }); rot.addEventListener('change', () => commit('prop')); row('회전', rot);
      row('크기', num(Math.round((p.scale || 1) * 100), 5, (v) => { p.scale = v / 100; commit('prop'); }, '%'));
      if (WALL_MOUNT.has(p.type)) { row('높이', num(Math.round((p.y || 0) * 100), 1, (v) => { p.y = v / 100; commit('prop'); }, 'cm')); const rr = document.createElement('div'); rr.className = 'row wrap'; rr.append(btn('← 2', () => this.nudgeWallProp(p, -0.02, 0, 0)), btn('→ 2', () => this.nudgeWallProp(p, 0.02, 0, 0)), btn('↑ 2', () => this.nudgeWallProp(p, 0, 0.02, 0)), btn('↓ 2', () => this.nudgeWallProp(p, 0, -0.02, 0)), btn('원위치', () => this.resetWallProp(p), 'ghost')); box.appendChild(rr); }
      if (p.type === 'halo_sign') { row('전원', selectEl([['콘센트에 꽂기', 'outlet'], ['조명 스위치와 같은 회로 (벽 속 배선)', 'switch'], ['레일 조명과 같은 회로 · 전원 장치는 간판 뒤 (선 안 보임)', 'rail']], p.power || 'outlet', (v) => { p.power = v; commit('prop'); })); row('다는 방식', selectEl([['글자를 벽에 하나씩', 'wall'], ['투명 아크릴 판에 붙여서', 'panel'], ['타공 박스 (검은 박스에 글자를 뚫어 빛남)', 'box'], ['원목 현판 (나무에 글자를 새김 · 조명 없음)', 'wood']], p.mount || 'wall', (v) => { p.mount = v; commit('prop'); })); row('배선', check(!!p.wire, (v) => { p.wire = v; commit('prop'); }, '보기')); }
      if (p.type === 'wall_sconce') row('모양', selectEl([['황동 받침 + 흰 천 갓', 'shade'], ['검은 철제 케이지 (에디슨 전구)', 'cage'], ['황동 삿갓 갓 (구즈넥 팔)', 'brass']], p.style || 'shade', (v) => { if (v === 'shade') delete p.style; else p.style = v; commit('prop'); }));
      if (p.type === 'halo_sign') row('조명', selectEl([['전구색 — 금색 글씨 뒤에서 빛남', 'warm'], ['흰색 — 글씨 앞면이 빛남', 'white']], p.light || 'warm', (v) => { p.light = v; commit('prop'); }));
      row('위치 X', num(Math.round(p.x * 100), 1, (v) => { p.x = v / 100; commit('prop'); })); row('위치 Z', num(Math.round(p.z * 100), 1, (v) => { p.z = v / 100; commit('prop'); }));
      row('색', this.palette([['기본', null], ['우드', '#b08a5a'], ['월넛', '#5c3d26'], ['블랙', '#1c1c1c'], ['화이트', '#f3f1ec'], ['와인', '#7a2e2e'], ['네이비', '#2f3a4f'], ['세이지', '#9aa58d']], p.color, (hex) => { p.color = hex; commit('prop'); }));
      const r = document.createElement('div'); r.className = 'row'; r.append(btn('복제', () => { const q = this.s.addProp({ ...p, id: undefined, x: p.x + 0.6 }); commit('prop'); this.select({ kind: 'prop', id: q.id }); }), btn('삭제', () => { this.s.removeProp(p.id); commit('prop'); this.select(null); }, 'danger')); box.appendChild(r);
    }
    if (sel.kind === 'landmark') { const names = { entrance: '입구', kitchen: '주방', toilet: '화장실', windows: '창가', main: '메인' }; h(`<h4>📍 ${names[sel.id] || sel.id}</h4><div class="hint">핀을 드래그해 실제 위치로 옮기세요. 북마크와 라벨이 따라갑니다.</div>`); }
  }
  rotateProp(p, deg) { p.rot = (p.rot || 0) + deg * Math.PI / 180; this.s.commit('prop'); }
  duplicateProp(p) { const q = this.s.addProp({ ...p, id: undefined, x: p.x + 0.6 }); this.s.commit('prop'); this.select({ kind: 'prop', id: q.id }); }
  deleteProp(id) { this.s.removeProp(id); this.s.commit('prop'); this.select(null); this.toast('소품 삭제됨'); }
  // 소품 배치 시작
  startPlacing(type) { this.placing = type; const name = (PROP_TYPES.find((x) => x[1] === type) || [type])[0]; $('#placingHint').textContent = `${name}: 바닥을 눌러 놓을 자리를 고르세요`; this.toast(`${name} — 바닥에서 놓을 자리를 누르세요`); }
  startMeasure() { this.measuring = []; this.toast('두 점을 클릭하면 거리를 잽니다'); }
  clearMeasures() { disposeTree(this.measures); this.measuring = null; }
  screenshot() { this.v.renderer.render(this.v.scene, this.v.camera); const a = document.createElement('a'); a.href = this.v.renderer.domElement.toDataURL('image/png'); a.download = `kobe-design-${Date.now()}.png`; a.click(); }
}
