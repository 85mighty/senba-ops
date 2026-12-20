// 브라우저 검증 — vite preview 로 dist/ 를 띄우고 Chromium(Playwright)으로 4개 모드 + 토글을 실제 렌더링한다.
// 콘솔 오류·404·JS 예외를 모아 보고하고 screenshots/ 에 모드별 캡처를 남긴다. 실패 시 exit 1.
// 사용: npm run build && npm run test:browser  (app/ 을 python3 http.server 로 띄워 검증)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { console.error('playwright 를 찾을 수 없습니다. (이 테스트는 선택 사항 — 수동으로 Chrome 에서 확인해도 됩니다)'); process.exit(2); }

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = 4192;  // 4190 은 Node fetch "bad port" 목록(ManageSieve)이라 피한다 mkdirSync(path.join(root, 'screenshots'), { recursive: true });
// 사용자와 같은 방식(python3 -m http.server)으로 프로젝트 루트를 서빙하고 app/ 을 연다
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
const stopServer = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { try { server.kill(); } catch {} } };
process.on('exit', stopServer); process.on('SIGINT', () => { stopServer(); process.exit(130); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('로컬 서버 시작 시간 초과')), 20000); const probe = async () => { try { const r = await fetch(`http://127.0.0.1:${PORT}/app/`); if (r.ok) { clearTimeout(t); res(); return; } } catch {} setTimeout(probe, 300); }; probe(); });

const problems = [];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } }); page.setDefaultTimeout(90000);
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${PORT}/app/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__viewerReady === true, null, { timeout: 60000 });
  const loaded = await page.evaluate(() => window.__loadedModels); const errs = await page.evaluate(() => window.__viewerErrors);
  console.log('불러온 모델:', loaded); if (errs.length) problems.push(...errs.map((e) => `viewer: ${e}`));
  const modes = ['original', 'cleaned', 'reconstructed', 'interior'];
  for (const m of modes) {
    await page.click(`button[data-mode=${m}]`, { force: true }); await wait(300); await page.waitForFunction(() => !window.__viewer.loadingCount, null, { timeout: 120000 }); await wait(300);
    const f0 = await page.evaluate(() => window.__viewer.frames); await wait(400); const f1 = await page.evaluate(() => window.__viewer.frames);
    if (f1 <= f0) problems.push(`렌더 루프 정지 (mode=${m})`);
    const cam = await page.evaluate(() => window.__viewer.camera.position.toArray().map((v) => +v.toFixed(3)));
    await page.screenshot({ path: path.join(root, 'screenshots', `mode_${modes.indexOf(m) + 1}_${m}.png`) });
    console.log(`모드 ${m}: 카메라 ${JSON.stringify(cam)} · 프레임 ${f1 - f0}/0.4s`);
  }
  // 토글·북마크·단면
  await page.check('#hideCeiling'); await page.check('#showDims'); await wait(300); await page.screenshot({ path: path.join(root, 'screenshots', 'interior_section_dims.png') });
  await page.uncheck('#hideCeiling');
  // 큰 기둥 북마크로 이동한 뒤 실시간 반사 모드 캡처 (소프트웨어 GL 에선 매우 느리므로 캡처 후 환경맵으로 복귀)
  // 북마크마다 ① 원본 / ③ 복원 / ④ A안 캡처 → 사진과 대조용 (screenshots/compare_*.png)
  const bms = await page.$$('#bookmarks button');
  for (const b of bms) {
    const name = (await b.textContent()).replace(/[^가-힣a-zA-Z0-9]/g, '');
    await b.click({ timeout: 90000, force: true }); await wait(800);
    for (const m of ['original', 'reconstructed', 'interior']) { await page.click(`button[data-mode=${m}]`, { force: true }); await wait(500); await page.screenshot({ path: path.join(root, 'screenshots', `compare_${name}_${m}.png`) }); }
  }
  await page.click('button[data-mode=interior]');
  await page.screenshot({ path: path.join(root, 'screenshots', 'interior_column_mirror_env.png') });
  await page.selectOption('#mirrorMode', 'reflector'); await wait(1500);
  await page.screenshot({ path: path.join(root, 'screenshots', 'interior_column_mirror_reflector.png'), timeout: 60000 });
  await page.selectOption('#mirrorMode', 'env'); await wait(800);
  await page.check('[data-layer=wine_accent_optional]'); await wait(300);
  await page.screenshot({ path: path.join(root, 'screenshots', 'interior_options_on.png') });
  // 편집기: 번호 선택 → 칠하기/분할/몰딩·액자 끄기, 기둥 실측, 창+커튼, 소품, JSON 내보내기
  await page.check('#editMode'); await page.check('#showLabels'); await wait(300);
  const ed = await page.evaluate(() => {
    const e = window.__editor, s = window.__store; const autoDefault = e.autoHide && document.querySelector('#autoHide').checked; const walls = e.walls(); const w = walls.find((x) => x.length > 4) || walls[0]; const col = e.columns()[0];
    e.select({ kind: 'wall', id: w.id }); s.surface(w.id).splits = 3; s.commit('split'); e.renderChips();
    const seg = e.segmentsOf(w)[1]; e.select({ kind: 'wall', id: w.id, seg: seg.key }); const sf = s.surface(seg.key); sf.paint = '#7a2e2e'; sf.zone = 'upper'; s.commit('paint');
    const other = walls.find((x) => x.id !== w.id); if (other) { const so = s.surface(other.id); so.art = false; so.molding = false; s.commit('art'); }
    e.select({ kind: 'column', id: col.id }); const c = s.column(col.id); c.w = 0.4; c.mirror = true; s.commit('size');
    const wallWithWin = Object.keys(s.design.windows)[0]; const win = s.windowsOf(wallWithWin)[0]; if (win) { win.curtain.on = true; win.curtain.color = '#5a3a22'; s.commit('curtain'); e.select({ kind: 'window', id: win.id, wall: wallWithWin }); }
    s.surface('floor_t1').paint = '#5c3d26'; s.surface('ceiling').paint = '#f2efe9'; s.commit('paint');
    const p = s.addProp({ type: 'easel_canvas', x: 0.3, z: -1.2, rot: 2.6, scale: 1, color: null }); s.addProp({ type: 'couple_set', x: -1.2, z: -4.0, rot: 0, scale: 1, color: null }); s.commit('prop'); e.select({ kind: 'prop', id: p.id });
    const before = s.exportJSON().length; s.undo(); const afterUndo = s.exportJSON().length; s.redo(); const afterRedo = s.exportJSON().length;
    if (!(afterUndo !== before && afterRedo === before)) throw new Error('undo/redo 불일치');
    s.saveExplicit(); s.surface('ceiling').paint = '#333333'; s.commit('paint'); s.revertToSaved(); if (s.getSurface('ceiling').paint !== '#f2efe9') throw new Error('저장본 복원 실패');
    // 숨기기/자동 숨김
    e.setHidden(w.id, true); const hiddenOk = (() => { let anyVisible = false; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.isMesh && o.name.startsWith(w.id) && o.visible) anyVisible = true; }); return !anyVisible; })();
    e.setHidden('ceiling', true); const tileOk = !!e.intCeil && !e.intCeil.visible; e.showAll(); if (!e.intCeil.visible) throw new Error('천장 다시 보이기 실패');
    const v = window.__viewer; const ch = window.__viewer.meta.ceiling_height_m; v.camera.position.y = ch + 4; v.updateAutoCeiling(); const clipAbove = v.clipPlane.constant < ch; v.camera.position.y = 1.6; v.updateAutoCeiling(); const clipInside = v.clipPlane.constant > ch + 1;
    if (!clipAbove || !clipInside) throw new Error('위에서 천장 투명 실패 ' + JSON.stringify({ clipAbove, clipInside }));
    if (document.querySelectorAll('#itemChips .chip.ceil').length !== 1) throw new Error('천장 칩은 하나여야 함');
    e.setAutoHide(true); e.runAutoHide(); const auto = e._autoHidden.size; e.setAutoHide(false); e.setAutoHide(true);
    if (!hiddenOk || !tileOk) throw new Error('숨기기 검증 실패 ' + JSON.stringify({ hiddenOk, tileOk, auto }));
    // 띠/하부 벽/몰딩 전역 옵션 + 전체 바닥 덮어쓰기 + 소품 삭제
    // 벽별 띠·하부 벽: 한 벽만 원목 몰드 → 그 벽만 커스텀 띠, 다른 벽은 GLB 검정 띠 유지
    const tw = walls[0], other2 = walls[1]; const te = s.trimEdit(tw.id); te.rail = { color: '#a98457', style: 'molding' }; te.lower = { paint: '#a98457', style: 'wood_panel' }; te.moldingColor = '#efe6d6'; s.commit('trim');
    const bandSids = new Set(); e.bands.traverse((o) => { if (o.isMesh) bandSids.add(o.userData.surface); });
    let otherGlbBand = false; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.isMesh && o.name === other2.id + '_chairrail' && o.userData.keepVisible !== false) otherGlbBand = true; });
    for (const w of walls) if (e.holesOf(w).length) bandSids.delete(w.id);   // 창·문·입구 밖 구간이 있는 벽은 띠를 끊어야 해서 항상 직접 그림
    if (!bandSids.has(tw.id) || bandSids.size !== 1 || !otherGlbBand) throw new Error('벽별 띠 실패 ' + JSON.stringify({ sids: [...bandSids], otherGlbBand }));
    s.applyTrimToAll(tw.id); s.commit('trim'); if (s.hasOwnTrim(tw.id) || s.trimOf(other2.id).rail.color !== '#a98457') throw new Error('모든 벽 적용 실패');
    s.resetAllTrim(); s.commit('trim'); const te2 = s.trimEdit(tw.id); te2.rail = { color: '#a98457', style: 'molding' }; te2.lower = { paint: '#a98457', style: 'wood_panel' }; s.commit('trim');
    s.paintAll('floor', '#866752'); s.commit('paint'); if (s.getSurface('floor_t1').paint) throw new Error('전체 바닥 덮어쓰기 실패');
    const before2 = s.design.props.length; e.deleteProp(s.design.props[0].id); if (s.design.props.length !== before2 - 1) throw new Error('소품 삭제 실패');
    // 바닥 전체 칠 → 스캔 바닥 텍스처 숨김 + 칸 오버레이가 복원 바닥 모양
    s.paintAll('floor', '#5c3d26'); s.commit('paint'); let floorTex = null; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.isMesh && o.name === 'floor_tex') floorTex = o; });
    if (floorTex && floorTex.visible) throw new Error('바닥 전체 칠 후 스캔 바닥 텍스처가 보임');
    if (!e.tiles.every((t) => t.geo)) throw new Error('바닥 칸 형상 누락');
    // 입구 자동문
    if (!e.doors || e.doors.children.length < 1) throw new Error('입구 자동문 없음');
    // 디자인 안 전환: B안 새로 → 바꾸고 → A안으로 돌아가면 A 는 그대로
    const ceilA = s.getSurface('ceiling').paint; window.__switchSlot('B'); s.surface('ceiling').paint = '#1c1c1c'; s.commit('paint'); window.__switchSlot('A');
    if (s.active !== 'A' || s.getSurface('ceiling').paint !== ceilA) throw new Error('안 전환 실패');
    window.__switchSlot('B'); if (s.getSurface('ceiling').paint !== '#1c1c1c') throw new Error('B안 저장 실패'); window.__switchSlot('A');
    if (document.querySelectorAll('#slotBar button').length !== 6) throw new Error('안 버튼 6개 아님(A~F)');
    // D안(이케아 코너): 처음 열 때 C안을 바탕으로 자동 생성 — 주방 입구 막기 + 사이드보드·거울·흉상·장식
    const dd = s.getSlot('D'); if (!dd?.closures?.kitchen || !['sideboard', 'wall_mirror', 'sculpture', 'deco_set'].every((t) => dd.props.some((p) => p.type === t))) throw new Error('D안 이케아 코너 없음');
    window.__switchSlot('D'); if (!e.walls().some((w) => w.id === 'wall_kitchen_close') || !e.closureG.children.length) throw new Error('주방 입구 막기 벽 없음');
    // 옆 통로: 벽 4 끝이 뚫리고 검은 봉 커튼(누르면 걷힘/쳐짐), 다른 안으로 가면 원래 벽
    const cutOf = () => { let c = false; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.name === 'wall_x_3' && (o.userData.cut || []).includes('kitchen_side')) c = true; }); return c; };
    let cp = null; e.closureG.traverse((o) => { if (o.userData.swing?.kind === 'scale') cp = o; }); if (!cutOf() || !cp) throw new Error('주방 옆 통로·커튼 없음');
    if (!e.toggleDoor(cp) || !e.curtainOpen.kitchen_side) throw new Error('커튼 걷기 실패'); e.toggleDoor(cp);
    // D안: 큰방 기둥 3개 띠 위~천장 4면 거울(한 번만 적용 표시 포함)
    if (!(s.design.patches || []).includes('d_upper_mirrors_20261028') || !['thin_column_4', 'wide_column_11', 'thin_column_18'].every((k) => s.getColumn(k).mirrorFit === 'upper')) throw new Error('D안 기둥 거울 적용 안 됨');
    const mir = window.__interior.layers.mirror_4_sides.children.filter((m) => m.name === 'mirror'); const railTop = window.__viewer.meta.chair_rail_height_m;
    if (mir.length < 12 || !mir.every((m) => { m.geometry.computeBoundingBox(); const hh = m.geometry.boundingBox.max.y - m.geometry.boundingBox.min.y; return m.position.y - hh / 2 >= railTop - 0.01; })) throw new Error('띠 위 거울 범위 이상 ' + mir.length);
    // D안 창 커튼: 북쪽 큰 창 2세트에 같은 색 커튼, 누르면 두 장이 함께 걷힘/쳐짐
    const sws = new Set(); e.windows.traverse((o) => { if (o.userData.swing?.label === '창 커튼') sws.add(o.userData.swing); });
    if (sws.size !== 2) throw new Error('창 커튼 2세트 아님 ' + sws.size); const sw0 = [...sws][0]; const wasOpen = sw0.isOpen; e.toggleDoor(sw0.pivots[0]); if (sw0.isOpen === wasOpen) throw new Error('창 커튼 토글 실패'); e.toggleDoor(sw0.pivots[0]);
    // D안 바닥: 실제 원목 사진 텍스처(공용 재질, 다시 그려도 해제 안 됨)
    if (s.getSurface('floor').paint !== 'tex:wood_real') throw new Error('D안 바닥 텍스처 아님'); let fm = null; e.overlays.traverse((o) => { if (o.isMesh && o.material?.map && o.userData.surface === 'floor') fm = o; });
    if (!fm || !fm.geometry.attributes.uv) throw new Error('바닥 텍스처 메쉬·UV 없음');
    // D안 아래 벽 방법 ③: 판이 띠까지 덮고 스캔 검은 띠는 숨김, 판 위 見切り材
    if (s.trimOf('wall_x_0').lower.style !== 'air_panel') throw new Error('D안 방법 ③ 아님'); let rail0 = null; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.name === 'wall_x_0_chairrail') rail0 = o; });
    if (rail0?.visible) throw new Error('판 뒤 검은 띠가 보임'); let panels = 0; e.bands.traverse((o) => { if (o.isMesh && o.material?.map && o.userData.surface === 'wall_x_0') panels++; }); if (!panels) throw new Error('판 없음');
    // E안 리셉션 알코브: 레지 ② + ㄱ자 벽 4면 + 카펫 + 船場美術館·원형 거울
    const ee = s.getSlot('E'); if (!ee?.closures?.reception || !ee.props.some((p) => p.type === 'register' && p.id === 'reg_r2') || !['brand_sign', 'round_mirror'].every((t) => ee.props.some((p) => p.type === t))) throw new Error('E안 리셉션 알코브 없음');
    window.__switchSlot('E'); const recWalls = e.walls().filter((w) => w.id.startsWith('wall_rec_')); let carpet = 0; e.closureG.traverse((o) => { if (o.isMesh && o.userData.surface === 'floor') carpet++; });
    if (recWalls.length !== 2 || carpet < 2 || !['#8a1f2b', 'tex:wall_damask_red'].includes(s.getSurface('wall_rec_back_in').paint)) throw new Error('E안 ㄱ자 벽·카펫 이상 ' + recWalls.length + ' ' + carpet);
    // 막기 벽 앞뒤 이동 + 거리 표시
    const z0 = e.walls().find((w) => w.id === 'wall_rec_back_in').offset; s.design.closureShift = { reception: 0.2 }; s.commit('closure');
    const z1 = e.walls().find((w) => w.id === 'wall_rec_back_in').offset; if (Math.abs(z1 - z0 - 0.2) > 1e-6) throw new Error('막기 벽 이동 안 됨 ' + z0 + ' ' + z1);
    e.setEnabled(true); let gaps = 0; e.closureDims.traverse((o) => { if (o.isSprite) gaps++; }); if (gaps < 2) throw new Error('벽 거리 표시 없음 ' + gaps);
    s.design.closureShift = {}; s.commit('closure');
    // 아치 출입구 + 기둥 1·3 철거 계획
    if (!s.design.closures?.toilet_arch || !['thin_column_4', 'thin_column_18'].every((k) => s.design.demolished?.[k])) throw new Error('E안 아치·철거 없음');
    if (e.columns().some((c) => c.id === 'thin_column_4')) throw new Error('철거 기둥이 목록에 남음'); { let c4 = null; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.name === 'thin_column_4') c4 = o; }); if (c4?.visible) throw new Error('철거 기둥 메쉬가 보임'); }
    let arch = 0; e.closureG.traverse((o) => { if (o.isMesh && o.userData.surface === 'toilet_arch') arch++; }); if (!arch) throw new Error('아치 메쉬 없음');
    { let legs = 0, h = 0; e.closureG.traverse((o) => { if (o.userData.archLeg && o.geometry?.parameters?.height > 1) { legs++; h = o.geometry.parameters.height; } }); if (legs < 8 || h < 1.5) throw new Error('아치 금색 테가 바닥까지 내려오지 않음 ' + legs + ' ' + h); }
    { let fill = 0; e.closureG.traverse((o) => { if (o.userData.archFill) fill++; }); if (fill < 10) throw new Error('아치 안쪽 면 금색 채움 없음 ' + fill); }
    // 세면실 포토 스폿: 타일 벽 + 타원 거울 + 안여닫이 문(열림 각 +)
    if (!s.design.closures?.washroom_tile || !s.design.props.some((p) => p.type === 'oval_mirror')) throw new Error('E안 세면실 포토 스폿 없음');
    if (!s.design.props.some((p) => p.id === 'lr_rug' && p.type === 'rug_large')) throw new Error('E안 큰 러그 없음');
    { const sp = s.design.props.filter((p) => p.type === 'wall_speaker'); if (sp.length !== 4) throw new Error('E안 스피커 4대 아님 ' + sp.length); const near = (v, w, t = 0.25) => Math.abs(v - w) < t; const okc = (p) => ((near(p.x, -3.954) || near(p.x, 2.354)) && (near(p.z, -4.804, 0.6) || near(p.z, -0.19) || near(p.z, 1.463))) || (near(p.x, -3.05, 0.3) && near(p.z, 2.006)); if (!sp.every(okc) || sp.some((p) => p.y < 1.9)) throw new Error('스피커가 구석 천장 쪽이 아님 ' + JSON.stringify(sp.map((p) => [p.x, p.z, p.y]))); }
    { const pt = s.design.surfaces?.wall_rec_back_in?.paint; if (pt !== 'tex:wall_damask_red') throw new Error('레지 뒤 벽이 다마스크 벽지 아님 ' + pt); let wp = 0; e.overlays.traverse((o) => { if (o.isMesh && o.material?.userData?.wallpaperSize && o.material.map) wp++; }); if (!wp) throw new Error('다마스크 벽지 메쉬 없음'); }
    { const sc = s.design.props.filter((p) => p.type === 'wall_sconce'); const mi = s.design.props.find((p) => p.id === 'ik_mirror'); if (sc.length !== 2 || !mi || !(sc.some((q) => q.x < mi.x) && sc.some((q) => q.x > mi.x))) throw new Error('E안 거울 양옆 벽 조명 2개 아님 ' + JSON.stringify(sc.map((q) => q.x))); let n = 0; e.props.traverse((o) => { if (o.isMesh && o.geometry?.type === 'CylinderGeometry' && o.geometry.parameters.openEnded) n++; }); if (n < 2) throw new Error('벽 조명 갓 메쉬 부족 ' + n); }
    { const sets = s.design.props.filter((p) => p.type === 'couple_set'); if (sets.length !== 4 || sets.map((p) => p.spot).sort().join() !== '1,2,3,4') throw new Error('체험 스폿 번호 ①~④ 아님 ' + JSON.stringify(sets.map((p) => [p.id, p.spot]))); let plates = 0; e.props.traverse((o) => { if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.material?.map && o.position.y > 1.0 && o.position.y < 1.1) plates++; }); if (plates < 4) throw new Error('스폿 번호 스탠드 부족 ' + plates); }
    { const l = window.__tourAt(10); const V = window.__viewer; const k = [l, V.camera.position.x, window.__tourDuration]; if (k[0] !== '레지에서 계산' || Math.abs(k[1] + 2.35) > 0.05 || k[2] < 50) throw new Error('투어 경로 이상 ' + JSON.stringify(k)); }
    { let pv = null; e.props.traverse((o) => { if (o.name === 'register_leaf') pv = o; }); if (!pv || Math.abs(pv.rotation.z + Math.PI / 2) > 1e-3 || pv.userData.swing?.axis !== 'z') throw new Error('레지 보조판(접힌 상태) 없음'); const open = e.toggleDoor(pv); if (open !== true || !pv.userData.swing.isOpen) throw new Error('레지 보조판 안 올라감'); e.toggleDoor(pv); }
    { const r = s.design.props.find((p) => p.type === 'register'); if (!r || Math.abs(r.x + 3.132) > 1e-3 || Math.abs(r.z - 1.45) > 1e-3 || Math.abs(Math.abs(r.rot) - Math.PI / 2) > 1e-3) throw new Error('E안 레지 실측 위치 아님 ' + JSON.stringify(r)); if (s.design.closureXform && Object.keys(s.design.closureXform).length) throw new Error('closureXform 남음'); }
    let tiles = 0, paints = 0, rails = 0; e.closureG.traverse((o) => { if (!o.isMesh) return; if (o.userData.surface === 'washroom_tile') tiles++; if (o.userData.surface === 'washroom_paint') paints++; if (o.userData.surface === 'washroom_rail') rails++; }); if (tiles < 2 || paints < 3 || rails < 3) throw new Error(`포토 스폿 마감 부족 tile ${tiles} paint ${paints} rail ${rails}`);
    { let tz = null; e.closureG.traverse((o) => { if (o.isMesh && o.userData.surface === 'washroom_tile') tz = o.position.z; }); if (tz === null || Math.abs(tz - 1.593) > 0.01) throw new Error('타일이 거울 벽(가림벽 ③ 안쪽 면)에만 있어야 함 z=' + tz); }
    { let panels = 0; e.fixtures.traverse((o) => { if (o.name === 'toilet_door_leaf') panels = o.children.length; }); if (panels < 8) throw new Error('화장실 문 패널 없음 ' + panels); }
    { let pv = null; e.fixtures.traverse((o) => { if (o.name === 'toilet_door_leaf') pv = o; }); if (!pv || pv.userData.swing.open <= 0 || Math.abs(pv.position.x - (1.897 - 0.035)) > 1e-3) throw new Error('화장실 문 경첩·방향 안 바뀜 ' + pv?.position.x + ' ' + pv?.userData.swing.open); }
    e.nudgeClosure('toilet_screen', 0, 0, 1); const rot = e.walls().filter((w) => w.id.startsWith('wall_tscreen')); if (rot.length !== 2 || rot[0].axis !== 'x' || Math.abs((rot[0].to - rot[0].from) - 1.13) > 1e-6) throw new Error('막기 벽 회전 실패 ' + JSON.stringify(rot.map((w) => [w.axis, w.offset, w.from, w.to])));
    e.nudgeClosure('toilet_screen', 0.1, 0, 0); const mv = e.walls().find((w) => w.id === 'wall_tscreen_s'); if (Math.abs(mv.offset - rot[0].offset - 0.1) > 1e-6) throw new Error('막기 벽 옆 이동 실패');
    s.design.closureXform = {}; s.commit('closure');
    window.__switchSlot('A'); if (cutOf()) throw new Error('A안에 옆 통로 구멍이 남음');
    if (e.walls().some((w) => w.id === 'wall_kitchen_close') || e.closureG.children.length) throw new Error('A안에 막기 벽이 남음');
    // 북쪽 창: 사진대로 큰 미닫이창 2세트
    const nw = Object.entries(s.design.windows).find(([k]) => k === e.walls().find((x) => x.axis === 'z' && Math.abs(x.offset + 4.8) < 0.15)?.id)?.[1] || [];
    if (nw.length !== 2 || !nw.every((x) => x.style === 'jp_sliding' && x.valance)) throw new Error('북쪽 창 2세트 아님 ' + JSON.stringify(nw.map((x) => [x.from, x.to, x.style])));
    // 범위·설비: 싱크대 앞면은 벽 목록에서 빠지고, 입구 밖 벽은 꾸미지 않으며, 주방·화장실 문이 있다
    const ids = e.walls().map((w) => w.id); if (ids.includes('wall_z_15')) throw new Error('싱크대 앞면이 벽으로 남음'); if (ids.includes('wall_x_7')) throw new Error('벽 8(바깥 잡음)이 남음');
    { const vis = []; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.isMesh && (o.name === 'wall_z_11' || o.name.startsWith('wall_z_11_')) && o.visible) vis.push(o.name); }); if (vis.length) throw new Error('입구 밖 벽 12 메쉬가 보임 ' + vis.join()); }
    { let w8 = null; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.name === 'wall_x_7') w8 = o; }); if (w8?.visible) throw new Error('벽 8 메쉬가 보임'); const ft = e.floorTris(); let outside = 0; for (let i = 0; i < ft.length; i += 9) if ((ft[i] + ft[i + 3] + ft[i + 6]) / 3 > 2.4) outside++; if (outside) throw new Error('매장 밖 바닥 삼각형 ' + outside); } if (ids.includes('wall_z_11')) throw new Error('입구 밖 벽이 꾸밈 대상에 포함');
    const names = []; e.fixtures?.traverse((o) => { if (o.name) names.push(o.name); });
    for (const n of ['kitchen_sink_cabinet', 'kitchen_counter', 'kitchen_gray_cabinet', 'toilet_door']) if (!names.includes(n)) throw new Error('설비 없음: ' + n);
    let cut = false, blob = null; window.__viewer.loaded.reconstructed.traverse((o) => { if (o.name === 'wall_z_9_tex' && (o.userData.cut || []).includes('toilet_door')) cut = true; if (o.name === 'enclosure_8_w0') blob = o; });
    if (!cut) throw new Error('화장실 문 구멍이 안 뚫림'); if (blob?.visible) throw new Error('주방 수납 상자(enclosure_8)가 보임');
    // 창 뒤로 띠가 지나가지 않는다: 북쪽 창 벽 띠 조각이 창 구간과 겹치지 않음
    const nwWall = e.walls().find((x) => x.axis === 'z' && Math.abs(x.offset + 4.8) < 0.15);
    let through = 0; e.bands.traverse((o) => { if (!o.isMesh || o.userData.surface !== nwWall.id) return; o.geometry.computeBoundingBox(); const hw = (o.geometry.boundingBox.max.x - o.geometry.boundingBox.min.x) / 2; const x0 = o.position.x - hw, x1 = o.position.x + hw;
      for (const w of s.windowsOf(nwWall.id)) if (o.position.y > w.y0 && o.position.y < w.y1 && x1 > w.from + 0.01 && x0 < w.to - 0.01) through++; });
    if (through) throw new Error(`창 구간을 지나는 띠 ${through}개`);
    if (!autoDefault) throw new Error('시야 자동 숨김 기본값이 꺼짐');
    // 공유 링크 왕복은 아래에서 비동기로 확인
    const json = s.exportJSON();
    return { items: e.items.length, chips: document.querySelectorAll('#itemChips button').length, overlays: e.overlays.children.length, windows: e.windows.children.length, props: e.props.children.length, labels: e.labels.children.length, jsonLen: json.length, inspector: document.querySelector('#inspector').textContent.slice(0, 40) };
  });
  console.log('편집기:', JSON.stringify(ed));
  if (!ed.overlays || !ed.props || !ed.windows || ed.chips < 10) problems.push('편집기 기능 검증 실패: ' + JSON.stringify(ed));
  const shareOk = await page.evaluate(async () => { const s = window.__store; const code = await window.__share.encodeDesign(s.design); const back = await window.__share.decodeDesign(code); return { len: code.length, same: JSON.stringify(back) === JSON.stringify(s.design), seededC: s.hasSlot('C') }; });
  console.log('공유 링크:', JSON.stringify(shareOk)); if (!shareOk.same) problems.push('공유 링크 왕복 실패'); if (!shareOk.seededC) problems.push('보관 C안 자동 채움 실패');
  await page.click('button[data-mode=interior]', { force: true }); await wait(800);
  await page.evaluate(() => { const v = window.__viewer; v.camera.position.set(0.2, 1.5, 0.8); v.controls.target.set(-0.6, 1.0, -3.2); v.controls.update(); }); await wait(1200);
  await page.screenshot({ path: path.join(root, 'screenshots', 'editor_demo.png') });
  // 위에서 내려다보기: 천장이 투명해야 실내가 보인다
  await page.evaluate(() => { const v = window.__viewer; v.camera.position.set(3.5, 7.5, 5.5); v.controls.target.set(-0.8, 0.5, -1.2); v.controls.update(); }); await wait(1200);
  await page.screenshot({ path: path.join(root, 'screenshots', 'overview_above.png') });
  await page.evaluate(() => { window.__store.reset(); });   // 테스트 디자인은 남기지 않음
  // 화장실 문: 화면에서 문짝을 누르면 닫히고 다시 누르면 열린다
  await page.evaluate(() => { const v = window.__viewer; v.camera.position.set(1.0, 1.5, 0.2); v.controls.target.set(1.4, 1.0, 2.4); v.controls.update(); }); await wait(800);
  const tapDoor = async (name) => {
    const pt = await page.evaluate((name) => { const e = window.__editor; let pv = null; e.fixtures.traverse((o) => { if (o.name === name) pv = o; }); const leaf = pv.children[0]; const w = leaf.getWorldPosition(leaf.position.clone()); w.y = 1.3; const c = window.__viewer.renderer.domElement.getBoundingClientRect(); const q = w.project(window.__viewer.camera); return { x: c.left + (q.x + 1) / 2 * c.width, y: c.top + (1 - q.y) / 2 * c.height, rot: pv.rotation.y }; }, name);
    await page.mouse.click(pt.x, pt.y); await wait(300);
    await page.waitForFunction((name) => { let pv = null; window.__editor.fixtures.traverse((o) => { if (o.name === name) pv = o; }); const sw = pv.userData.swing; return Math.abs(pv.rotation.y - (sw.isOpen ? sw.open : sw.closed)) < 1e-3; }, name, { timeout: 120000 });   // 소프트웨어 렌더링은 느려서 애니메이션 끝까지 기다림
    const after = await page.evaluate((name) => { let pv = null; window.__editor.fixtures.traverse((o) => { if (o.name === name) pv = o; }); return pv.rotation.y; }, name);
    return [pt.rot, after];
  };
  { // 보기 모드에서 레지를 누르면 보조판이 올라간다(끌기 시작이 토글을 삼키던 문제)
    const prev = await page.evaluate(() => { const V = window.__viewer; return { slot: window.__store.active, edit: window.__editor.enabled, pos: V.camera.position.toArray(), tgt: V.controls.target.toArray() }; });
    await page.evaluate(() => { window.__switchSlot('E'); window.__editor.setEnabled(false); const cb = document.querySelector('#editMode'); if (cb) cb.checked = false; const r = window.__store.design.props.find((p) => p.type === 'register'); if (!r) throw new Error('E안에 레지 없음'); const V = window.__viewer; V.camera.position.set(r.x + 1.2, 1.5, r.z + 0.3); V.controls.target.set(r.x, 0.9, r.z); V.controls.update(); });
    await wait(600);
    const pt = await page.evaluate(() => { const r = window.__store.design.props.find((p) => p.type === 'register'); const V = window.__viewer; const w = new (V.camera.position.constructor)(r.x + 0.23, 0.6, r.z); const c = V.renderer.domElement.getBoundingClientRect(); const q = w.project(V.camera); return { x: c.left + (q.x + 1) / 2 * c.width, y: c.top + (1 - q.y) / 2 * c.height }; });
    await page.mouse.click(pt.x, pt.y); await wait(300);
    await page.waitForFunction(() => { let pv = null; window.__editor.props.traverse((o) => { if (o.name === 'register_leaf') pv = o; }); return pv && pv.userData.swing.isOpen && Math.abs(pv.rotation.z) < 1e-3; }, null, { timeout: 120000 });
    const st = await page.evaluate(() => ({ edit: window.__editor.enabled, sel: window.__editor.sel })); if (st.edit) throw new Error('레지 탭이 편집 모드를 켰음');
    await page.evaluate(() => { let pv = null; window.__editor.props.traverse((o) => { if (o.name === 'register_leaf') pv = o; }); window.__editor.toggleDoor(pv); });
    await page.evaluate((p) => { window.__switchSlot(p.slot); const V = window.__viewer; V.camera.position.set(...p.pos); V.controls.target.set(...p.tgt); V.controls.update(); if (p.edit) { window.__editor.setEnabled(true); const cb = document.querySelector('#editMode'); if (cb) cb.checked = true; } }, prev); await wait(600);
  }
  const [r0, r1] = await tapDoor('toilet_door_leaf'); const [, r2] = await tapDoor('toilet_door_leaf');
  console.log('화장실 문 회전:', [r0, r1, r2].map((x) => +x.toFixed(2)));
  if (!(Math.abs(r1) < 0.05 && Math.abs(r2 - r0) < 0.05)) problems.push('화장실 문 터치 열고 닫기 실패 ' + JSON.stringify([r0, r1, r2]));
  // 소품: 손가락(마우스)으로 바로 끌어 옮기기 — 편집 모드가 꺼져 있어도 누르면 선택·편집 모드 켜짐
  const dragRes = await page.evaluate(() => { const s = window.__store, e = window.__editor; window.__setMode('interior'); e.setEnabled(false); document.querySelector('#editMode').checked = false;
    const p = s.addProp({ type: 'pedestal', x: 0.4, z: -2.4, rot: 0, scale: 1, color: null }); s.commit('prop'); const v = window.__viewer; v.camera.position.set(0.4, 6, -0.4); v.controls.target.set(0.4, 0, -2.4); v.controls.update(); return p.id; });
  await wait(1200);
  const pp = await page.evaluate((id) => { const e = window.__editor; const g = e.props.children.find((c) => c.userData.pick?.id === id); const w = g.position.clone(); w.y = 0.9; const q = w.project(window.__viewer.camera); const c = window.__viewer.renderer.domElement.getBoundingClientRect(); return { x: c.left + (q.x + 1) / 2 * c.width, y: c.top + (1 - q.y) / 2 * c.height }; }, dragRes);
  // 짧게 누르고 바로 끌면 화면 회전 — 소품은 그대로
  await page.evaluate(({ x, y }) => { const c = window.__viewer.renderer.domElement; const ev = (t, dx) => new PointerEvent(t, { clientX: x + dx, clientY: y, isPrimary: true, pointerId: 7, pointerType: 'touch', bubbles: true });   // 느린 테스트 렌더링에서도 '짧게'가 되도록 한 번에 보냄
    const oc = window.__viewer.controls; oc.enabled = false;   // 합성 이벤트는 실제 포인터가 없어 화면 회전(포인터 캡처)은 끄고 소품 판정만 본다
    c.dispatchEvent(ev('pointerdown', 0)); for (let k = 1; k <= 6; k++) c.dispatchEvent(ev('pointermove', k * 15)); c.dispatchEvent(ev('pointerup', 90)); oc.enabled = true; }, pp); await wait(800);
  const quick = await page.evaluate((id) => window.__store.design.props.find((x) => x.id === id).x, dragRes); if (quick !== 0.4) problems.push('짧게 끌었는데 소품이 움직임 ' + quick);
  await page.evaluate(() => { const v = window.__viewer; v.controls.enableDamping = false; v.controls.update(); v.camera.position.set(0.4, 6, -0.4); v.controls.target.set(0.4, 0, -2.4); v.controls.update(); v.controls.enableDamping = true; }); await wait(1000);   // 회전 관성 제거 후 원위치
  // 길게 누른 뒤 끌면 이동
  await page.mouse.move(pp.x, pp.y); await page.mouse.down(); await page.waitForFunction(() => window.__editor.drag?.active, null, { timeout: 30000 }); for (let k = 1; k <= 6; k++) { await page.mouse.move(pp.x + k * 15, pp.y); await wait(60); } await page.mouse.up(); await wait(800);
  const moved = await page.evaluate((id) => { const p = window.__store.design.props.find((x) => x.id === id); return { x: p.x, z: p.z, sel: window.__editor.selected?.id === id, edit: window.__editor.enabled, fab: !document.querySelector('#propFab').hidden }; }, dragRes);
  console.log('소품 끌기:', JSON.stringify(moved));
  if (!(moved.x > 0.6 && Math.abs(moved.z + 2.4) < 0.3 && moved.sel && moved.edit && moved.fab)) problems.push('소품 끌어 옮기기 실패 ' + JSON.stringify(moved));
  await page.evaluate((id) => { window.__editor.deleteProp(id); }, dragRes);
  // ①②에서는 디자인·설비를 그리지 않는다
  const scanOnly = await page.evaluate(() => { window.__setMode('original'); const e = window.__editor; const r = [e.overlays, e.bands, e.fixtures, e.windows].every((g) => !g.visible) && !(e.intCeil?.visible); window.__setMode('interior'); return r && e.fixtures.visible; });
  if (!scanOnly) problems.push('① 원본 스캔에 디자인 오버레이가 겹쳐 보임');
  const counts = await page.evaluate(() => { const i = window.__interior; const o = {}; for (const k in i.layers) o[k] = i.layers[k].children.length; return o; });
  console.log('인테리어 레이어 객체 수:', counts);
  if (!counts.molding) problems.push('몰딩 프레임이 생성되지 않음'); if (!counts.mirror_4_sides) problems.push('거울이 생성되지 않음 (central_wide_column 확인)');
// F안: E안을 바탕으로 쑥빛 윗벽 + 꿀색 원목 허리 판넬(검은 띠 덮기)
{
  const pf = await browser.newPage({ viewport: { width: 1200, height: 800 } }); pf.setDefaultTimeout(180000); const errs = []; pf.on('pageerror', (e) => errs.push(e.message));
  await pf.goto(`http://127.0.0.1:${PORT}/app/`, { waitUntil: 'load' }); await pf.waitForFunction(() => window.__viewerReady === true);
  await pf.evaluate(() => document.querySelector('button[data-mode=interior]').click()); await pf.waitForFunction(() => !window.__viewer.loadingCount);
  const r = await pf.evaluate(() => { window.__switchSlot('F'); const s = window.__store; const e = window.__editor; const lo = s.design.global.lower; let ws = 0; e.bands.traverse((o) => { if (o.isMesh && o.userData.surface) ws++; });
    return { active: s.active, lower: lo, sage: s.design.surfaces.wall_x_1?.paint, damask: s.design.surfaces.wall_rec_back_in?.paint, hasE: s.hasSlot('E'), ws }; });
  if (errs.length) throw new Error('F안 오류: ' + errs.join(' | '));
  { const fr = await pf.evaluate(() => { const T = window.__THREE, e = window.__editor; e.bands.updateMatrixWorld(true); const frames = []; e.bands.traverse((o) => { if (o.userData.wsFrame) frames.push(o); });
      const walls = e.walls().map((w) => { const t = 0.1; const a = w.two_sided ? w.offset - t / 2 : Math.min(w.offset, w.offset - w.inward * t), b = w.two_sided ? w.offset + t / 2 : Math.max(w.offset, w.offset - w.inward * t); return { id: w.id, ax: w.axis, a, b, from: w.from, to: w.to }; });
      let win = 0, cross = 0, winTop = 0; for (const o of frames) { const bb = new T.Box3().setFromObject(o); if (o.userData.surface === 'wall_z_8') { win++; winTop = Math.max(winTop, bb.max.y); }
        for (const w of walls) { if (w.id === o.userData.surface) continue; const lo = w.ax === 'x' ? [w.a, w.b] : [w.from, w.to], lz = w.ax === 'x' ? [w.from, w.to] : [w.a, w.b];
          if (bb.min.x < lo[1] - 0.012 && bb.max.x > lo[0] + 0.012 && bb.min.z < lz[1] - 0.012 && bb.max.z > lz[0] + 0.012) { cross++; break; } } }
      const wl = e.wsLayout.find((l) => l.sid === 'wall_z_8'); return { n: frames.length, win, cross, winTop: +winTop.toFixed(3), wf: wl ? wl.frames : null, wy: wl ? wl.frameY : null, noFrame: window.__store.design.global.lower.noFrame }; });
    // 12/12: 창 벽(W9)에도 액자 프레임 — 창 아래마다 3 칸, 낮은 프레임이라 창(아래끝 0.55)으로 올라가지 않는다
    if (fr.n < 10 || fr.cross !== 0 || (fr.noFrame || []).includes('wall_z_8') || !fr.wf || fr.wf.length !== 6 || fr.win !== 48 || fr.winTop > 0.45 || fr.wy.some((y) => y[0] < 0.11 || y[1] > 0.45)
      || fr.wf.filter((f) => f[0] > -3.71 && f[1] < -0.93).length !== 3 || fr.wf.filter((f) => f[0] > -0.71 && f[1] < 2.07).length !== 3) throw new Error('F안 액자 프레임 배치 이상 ' + JSON.stringify(fr)); }
  // 12/12: F안은 입구 레드 카펫 없음(견적 외) → 12/20: 입구 ~ 레지 앞 ~ 간판 벽(z −0.09) 앞까지 붉은 카펫(design.carpet, 3 구간). 걷으면 0. E안은 예전 2 구간 그대로(간판 앞 구간 없음)
  { const cp = await pf.evaluate(() => { const T = window.__THREE, e = window.__editor, s = window.__store; const cnt = () => { let n = 0, z0 = 9, z1 = -9, col = null; e.closureG.traverse((o) => { if (o.isMesh && o.userData.surface === 'floor' && o.geometry.type === 'PlaneGeometry') { n++; const b = new T.Box3().setFromObject(o); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); col = '#' + o.material.color.getHexString(); } }); return { n, z0: +z0.toFixed(3), z1: +z1.toFixed(3), col }; };
      const f = cnt(), carpet = s.design.carpet, patched = (s.design.patches || []).includes('f_carpet_20261220'); const keep = s.design.carpet; delete s.design.carpet; e.rebuildAll(); const none = cnt(); s.design.carpet = keep; e.rebuildAll();
      window.__switchSlot('E'); const en = cnt(), ec = !!s.design.carpet; window.__switchSlot('F'); return { f, carpet, patched, none, en, ec, back: cnt() }; });
    if (cp.f.n !== 3 || cp.f.z0 !== -0.09 || cp.f.z1 !== 3.06 || cp.f.col !== '#6e1620' || cp.carpet?.color !== '#6e1620' || !cp.patched || cp.none.n !== 0 || cp.en.n !== 2 || cp.en.z0 !== 0.9 || cp.ec || cp.back.n !== 3) throw new Error('F안 카펫 이상 ' + JSON.stringify(cp)); console.log('F안 카펫(입구 ~ 간판 앞) OK', JSON.stringify(cp.f)); }
  // 12/12: '거울 기둥' 강조(분홍 선·글씨)는 기본 꺼짐, 켜면 실제 거울 기둥(wide_column_11) 자리에만
  { const hl = await pf.evaluate(() => { const V = window.__viewer; const cnt = () => { let n = 0; V.highlight.traverse((c) => { if (c.isLineSegments || c.isSprite) n++; }); return n; }; const off = cnt(); V.updateHighlight(true); let x = null; V.highlight.traverse((c) => { if (c.isLineSegments) x = c.position.x; }); const on = cnt(); V.updateHighlight(false);
      return { off, on, x, central: V.meta.central_wide_column, box: document.querySelector('#highlightColumn').checked }; });
    if (hl.off !== 0 || hl.on !== 2 || Math.abs(hl.x + 0.8) > 0.1 || hl.central !== 'wide_column_11' || hl.box) throw new Error('거울 기둥 강조 기본값 이상 ' + JSON.stringify(hl)); }
  { const sc = await pf.evaluate(() => { const ps = window.__store.design.props.filter((p) => p.type === 'wall_sconce'); return { n: ps.length, cable: ps.filter((p) => p.cable).length, win: ps.filter((p) => Math.abs(p.x + 0.82) < 0.05 && p.z < -4.7).length, w2: ps.filter((p) => p.x < -3.8 && p.z > -4.7 && p.z < 0).length, e: ps.filter((p) => p.x > 2.2).length, n2: ps.filter((p) => Math.abs(p.z + 0.194) < 0.01 && Math.abs(p.x + 2.426) < 0.002).length, cs: (window.__store.design.stash?.furniture || []).filter((p) => p.id === 'cs_w2').map((p) => [p.x, p.z, +p.rot.toFixed(3), p.spot])[0] }; });
    // 12/12: 벽 2 에는 1개, 레지 뒤 벽(N2) 홀 쪽 가운데(기둥 ↔ 벽 2 중점)에 1개 — 스폿 ② 세트(보관함)도 그 앞 가운데
    if (sc.n !== 7 || sc.cable !== 0 || sc.win !== 1 || sc.w2 !== 1 || sc.n2 !== 1 || sc.e !== 2 || !sc.cs || sc.cs[0] !== -2.426 || Math.abs(sc.cs[1] + 0.34) > 1e-9 || sc.cs[2] !== 3.142 || sc.cs[3] !== 2) throw new Error('F안 벽 조명 배치 이상 ' + JSON.stringify(sc)); }
  { const cr = await pf.evaluate(() => { let n = 0; window.__editor.bands.traverse((o) => { if (o.userData.crown) n++; }); return { on: !!window.__store.design.global.crown, ceil: window.__store.design.surfaces.ceiling?.paint, n }; });
    if (!cr.on || cr.ceil !== '#ffffff' || cr.n < 40) throw new Error('F안 천장 몰딩/흰 천장 이상 ' + JSON.stringify(cr)); }
  { const sg = await pf.evaluate(() => { const ps = window.__store.design.props; let letters = 0, glow = 0; window.__editor.props.traverse((o) => { if (o.userData.signLetter) letters++; if (o.userData.signGlow) glow++; }); const p = ps.find((q) => q.type === 'halo_sign'); return { n: ps.filter((q) => q.type === 'halo_sign').length, old: ps.filter((q) => q.type === 'brand_sign').length, letters, glow, x: p?.x, z: p?.z }; });
    if (sg.n !== 1 || sg.old !== 0 || sg.letters !== 8 || sg.glow !== 1 || Math.abs(sg.z + 0.088) > 0.01) throw new Error('F안 간접 조명 간판 이상 ' + JSON.stringify(sg)); }
  { // 12/12 F안 레지: 고정 1.52 × 0.445 × H 1.011 + 보조 상판 0.45, 남쪽 끝은 남쪽 벽·손님 쪽 면은 벽 2 에서 1.05, 2L 물감 36병·눕힌 포장 상자 2묶음. E안 레지는 그대로
    const rg = await pf.evaluate(() => { const s = window.__store, e = window.__editor; const r = s.design.props.find((p) => p.type === 'register'); const g = e.props.children.find((o) => o.userData?.propId === r.id) || e.props;
      let leaf = null, board = null, paint = null, stacks = 0; g.traverse((o) => { if (o.name === 'register_leaf') leaf = o; if (o.name === 'register_leaf_board') board = o; if (o.name === 'register_paint_2l') paint = o; if (o.name === 'register_flat_boxes') stacks++; });
      const E = s.getSlot('E').props.find((p) => p.type === 'register');
      return { v: r.v, x: r.x, z: r.z, leaf: !!leaf, ext: leaf?.userData.swing?.ext, lw: board?.geometry.parameters.width, n: paint?.count, stacks, ev: E?.v, ez: E?.z }; });
    if (rg.v !== 2 || Math.abs(rg.x + 3.0605) > 1e-3 /* 12/17 저녁: 앞면을 예전 세로 홈으로 되돌려 들임 없음(−3.0605). 이전 기록: 12/12: 손님 쪽 면 x −2.788 = 통로 벽 허리 판넬 바깥 선과 한 줄. 12/13: 깊이 0.545 로 직원 쪽으로만 늘어 중심 −3.0605. 12/17: 앞판 면을 벽 판넬 면에 맞춰 몸통을 0.034 들여 −3.0945(상판 앞선은 −2.788 그대로) */ || Math.abs(rg.z - 1.24) > 1e-3 || !rg.leaf || rg.ext !== 0.45 || Math.abs(rg.lw - 0.45) > 1e-6 || rg.n !== 10 /* 12/13: 그림 칸 구간에는 물감 없음 — 북쪽 구간 5개 × 4줄. 12/17: 북쪽 아래가 앉는 자리라 2L 물감은 위 칸에 5 × 2 = 10 */ || rg.stacks !== 3 /* 12/13: 상자 165 폭 3줄 */ || rg.ev === 2 || Math.abs(rg.ez - 1.45) > 1e-3) throw new Error('F안 새 레지 이상 ' + JSON.stringify(rg)); }
  { // 12/12 F안 사진 코너 뒤 벽(벽 15 + 막은 주방 입구): 허리 판넬이 한 줄로 이어지고 액자 프레임 2개가 사이드보드 중심(-0.70) 기준 대칭, 주방 쪽 면에는 판넬 없음. E안은 그대로(전용 띠)
    const pb = await pf.evaluate(() => { const s = window.__store, e = window.__editor; const ls = e.wsLayout.filter((l) => l.sid === 'wall_z_14' || l.sid === 'wall_kitchen_close'); const sb = s.design.props.find((p) => p.id === 'ik_sideboard');
      return { n: ls.length, sid: ls[0]?.sid, side: ls[0]?.side, from: ls[0]?.from, to: ls[0]?.to, frames: ls[0]?.frames, trim: !!s.design.surfaces.wall_z_14?.trim || !!s.design.surfaces.wall_kitchen_close?.trim, sbz: sb?.z, eTrim: !!s.getSlot('E').surfaces.wall_z_14?.trim }; });
    const fr = pb.frames || []; if (pb.n !== 1 || pb.sid !== 'wall_z_14' || pb.side !== -1 || Math.abs(pb.to - 0.26) > 0.01 || pb.from > -1.7 || fr.length !== 2 || Math.abs((fr[0][0] + fr[1][1]) / 2 + 0.70) > 0.01 || Math.abs((fr[0][1] - fr[0][0]) - (fr[1][1] - fr[1][0])) > 0.002 || pb.trim || !pb.eTrim) throw new Error('F안 사진 코너 뒤 벽 허리 판넬 이상 ' + JSON.stringify(pb)); }
  { // 12/12 F안: 견적에 없는 가구·소품은 치워져 있고(보관함에 있음) 다시 놓기로 되돌아온다. 기둥 거울(견적 항목)은 ③ 공간 보정에서도 보인다
    const q = await pf.evaluate(async () => { const s = window.__store, V = window.__viewer; const keep = ['register', 'halo_sign', 'brand_sign', 'round_mirror', 'oval_mirror', 'wall_mirror', 'wall_sconce', 'wall_speaker', 'conduit_box', 'spot_light', 'pendant'];
      const extra = s.design.props.filter((p) => !keep.includes(p.type)).map((p) => p.type); const stash = (s.design.stash?.furniture || []).map((p) => p.type); const mode0 = V.mode;
      const vis = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }; const mir = () => { let n = 0; V.interior.traverse((o) => { if (o.name === 'mirror' && vis(o)) n++; }); return n; };
      window.__setMode('reconstructed'); const rec = { mirrors: mir(), main: V.interiorMain.visible }; window.__setMode('interior'); const int = { mirrors: mir(), main: V.interiorMain.visible }; window.__setMode(mode0);
      return { extra, stash, n: s.design.props.length, rec, int, sb: stash.includes('sideboard'), sets: stash.filter((t) => t === 'couple_set').length }; });
    if (q.extra.length || !q.sb || q.sets !== 4 || q.rec.mirrors !== 4 || q.rec.main || q.int.mirrors !== 4 || !q.int.main) throw new Error('F안 견적 외 가구 정리/기둥 거울 표시 이상 ' + JSON.stringify(q)); }
  { // 12/12 자동 숨김: 남서쪽 위에서 비스듬히 볼 때 레지를 가리는 벽 11·입구 통로 벽이 숨겨진다(카메라·주시점이 벽 길이 범위 밖이어도). 실내 눈높이에서는 이전 규칙 그대로
    const ah = await pf.evaluate(() => { const e = window.__editor, V = window.__viewer; const p0 = V.camera.position.clone(), t0 = V.controls.target.clone(); const on0 = e.autoHide; e.setAutoHide(true);
      const at = (p, t) => { V.camera.position.set(...p); V.controls.target.set(...t); V.controls.update(); e.runAutoHide(); return [...e._autoHidden]; };
      const sw = at([-6.5, 4.2, 5.5], [-0.8, 1.0, -1.0]), inside = at([1.5, 1.5, -3.0], [-2.0, 1.0, 0.5]);
      V.camera.position.copy(p0); V.controls.target.copy(t0); V.controls.update(); e.setAutoHide(on0); if (on0) e.runAutoHide(); return { sw, inside }; });
    if (!ah.sw.includes('wall_z_10') || !ah.sw.includes('wall_x_2') || !ah.sw.includes('wall_x_1') || ah.inside.includes('wall_x_4') || ah.inside.includes('wall_z_10')) throw new Error('자동 숨김(비스듬히 보기) 이상 ' + JSON.stringify(ah)); }
  { const rm = await pf.evaluate(() => window.__store.design.props.filter((p) => p.type === 'round_mirror' && p.id !== 'wr_mirror').length); if (rm !== 0) throw new Error('F안에 레지 위 둥근 거울이 남아 있음 ' + rm); }
  // 12/12: 레지 뒤 벽(N2) 홀 쪽 면의 벽등은 큰 기둥 ↔ 벽 2 한가운데(x −2.426)로 — 그 면에 등이 없으면 그대로(순수 함수 검사 + 3D 에서 중점 확인)
  { const { applyN2SconceCenter, COLUMN_WALL2_MID_X } = await import('../src/presets/ikea_corner.js');
    const moved = applyN2SconceCenter({ props: [{ id: 'a', type: 'wall_sconce', x: -2.7, y: 1.7, z: -0.2, rot: 3 }, { id: 'b', type: 'wall_sconce', x: -3.95, y: 1.7, z: -1.64, rot: 1.57 }] }).props;
    const mid = await pf.evaluate(() => { const s = window.__store, V = window.__viewer; const fp = s.footprint(V.meta.elements.find((e) => e.id === 'wide_column_11')); const w2 = V.meta.elements.find((e) => e.id === 'wall_x_1').offset; return (fp.x[0] + w2) / 2; });
    if (moved[0].x !== COLUMN_WALL2_MID_X || Math.abs(moved[0].z + 0.194) > 1e-9 || moved[1].x !== -3.95 || moved[1].z !== -1.64 || Math.abs(mid - COLUMN_WALL2_MID_X) > 0.002) throw new Error('N2 벽등 가운데 맞춤 이상 ' + JSON.stringify({ moved, mid, COLUMN_WALL2_MID_X })); }
  // 12/12: 기존 설비 — 레지 남쪽 벽의 노출 전선관 + 둥근 박스(박스 중심 1.35, 관은 천장까지)
  { const cb = await pf.evaluate(() => { const s = window.__store, e = window.__editor, T = window.__THREE; const m = s.design.props.find((p) => p.type === 'conduit_box'); let bb = null; e.props.children.forEach((c) => { if (c.userData.pick?.id === 'cb_reg') bb = new T.Box3().setFromObject(c); });
      return { m, top: bb ? +bb.max.y.toFixed(2) : null, bot: bb ? +bb.min.y.toFixed(3) : null, zmin: bb ? +bb.min.z.toFixed(3) : null, zmax: bb ? +bb.max.z.toFixed(3) : null, e: s.getSlot('E').props.some((p) => p.type === 'conduit_box'), sp4: s.design.props.find((p) => p.id === 'sp_4')?.x, patch: (window.__viewer.meta.paint_patches || []).length }; });
    if (!cb.m || cb.m.id !== 'cb_reg' || cb.top !== 2.38 || Math.abs(cb.bot - 1.32) > 0.005 || cb.zmax > 2.006 || cb.zmin < 1.94 || cb.e || Math.abs(cb.sp4 + 1.931) > 1e-6 /* 12/12: SP4 는 입구 자동문 쪽 구석 */ || cb.patch !== 1) throw new Error('F안 노출 전선관 이상 ' + JSON.stringify(cb)); }
  // 12/12 다른 안: 레지 남쪽 끝 밑의 그림 종이 경사 수납 왜건(보관된 디자인 단추로 넣기 → 꺼낸 모습 → 빼기) — 기본 F안에는 없다
  { const { toggleRegisterRack, RACK_OUT } = await import('../src/presets/ikea_corner.js');
    const t0 = { props: [{ id: 'r', type: 'register', v: 2 }] }, t1 = toggleRegisterRack(t0), t2 = toggleRegisterRack(t1), t3 = toggleRegisterRack(t2);
    if (t0.props[0].rack || t1.props[0].rack !== true || t1.props[0].rackOut || t2.props[0].rackOut !== RACK_OUT || t3.props[0].rack || t3.props[0].rackOut) throw new Error('레지 수납 왜건 단추 순환 이상 ' + JSON.stringify([t1.props[0], t2.props[0], t3.props[0]]));
    const rk = await pf.evaluate((OUT) => { const s = window.__store, e = window.__editor, T = window.__THREE; const r = s.design.props.find((p) => p.type === 'register' && p.v === 2);
      const probe = () => { let bb = null, sheets = 0, bottles = 0; e.props.children.forEach((c) => { if (c.userData.pick?.id !== r.id) return; c.updateWorldMatrix(true, true); c.traverse((o) => { if (o.name === 'register_sheet_rack') bb = new T.Box3().setFromObject(o); if (o.name === 'register_sheets') sheets++; if (o.isInstancedMesh && !bottles) bottles = o.count; }); });
        return { sheets, bottles, box: bb && [bb.min.x, bb.max.x, bb.max.y, bb.min.z, bb.max.z].map((v) => +v.toFixed(3)) }; };
      const keep = { flat: r.flat, D: r.D, x: r.x }; delete r.flat; delete r.D; r.x = -2.788 - 0.2225; e.buildProps();   // 12/13: 기본 F안은 그림 선반(깊이 0.545) — 왜건 안은 원래 깊이에서 확인
      const def = { had: !!r.rack, ...probe() }; r.rack = true; e.buildProps(); const inn = probe(); r.rackOut = OUT; e.buildProps(); const out = probe(); delete r.rack; delete r.rackOut; e.buildProps(); const back = probe(); const rx = r.x; Object.assign(r, keep); e.buildProps();
      return { def, inn, out, back, rx, e: s.getSlot('E').props.some((p) => p.rack) }; }, RACK_OUT);
    const staff = rk.rx - 0.2225;   // 레지 직원 쪽 가장자리
    if (rk.def.had || rk.def.sheets || rk.def.bottles !== 36 || rk.e || rk.inn.sheets !== 10 || rk.inn.bottles !== 21 || rk.inn.box[2] > 0.95 /* 상판 밑 0.981 */ || rk.inn.box[0] < staff - 1e-3 || rk.inn.box[4] > 2.0 /* 레지 남쪽 벽 */
      || Math.abs(rk.out.box[0] - (rk.inn.box[0] - RACK_OUT)) > 1e-3 || rk.out.box[0] < -3.9 /* 벽 2 판넬 */ || rk.back.sheets || rk.back.bottles !== 36) throw new Error('F안 레지 수납 왜건 이상 ' + JSON.stringify(rk)); }
  // 12/17 확정: F안 레지 앞면 = 통로 벽 허리 판넬과 단차 없이 이어지는 액자 몰딩 — 앞판 면이 벽 판넬 면(x −2.822)과 한 면, 걸레받이·캡 돌출이 벽과 같고(캡 바깥 −2.788), 상판만 통로 선(−2.788)까지 내민다. 몸통은 직원 쪽으로 0.034 들임. 단추로 끄면 세로 홈(예전 모습)·원래 자리
  { const { toggleRegisterFront, applyRegisterFront, removeRegisterFront, FRONT_INSET } = await import('../src/presets/ikea_corner.js');
    const b0 = { global: { lower: { paint: '#123456', style: 'wainscot' } }, props: [{ id: 'r', type: 'register', v: 2, x: -3.0605, z: 1.24, rot: Math.PI / 2, flat: true, D: 0.545 }] };
    const f1 = toggleRegisterFront(b0), f2 = toggleRegisterFront(f1), a1 = applyRegisterFront(b0), a2 = applyRegisterFront(a1), q = (t) => t.props[0];
    const old = JSON.parse(JSON.stringify(b0)); old.props[0].front = 'wainscot'; old.props[0].frontColor = '#abcdef'; const a3 = applyRegisterFront(old);   // 예전 단추로 켜 둔 상태(들임 없음) → 들임만 맞춘다
    if (FRONT_INSET !== 0.034 || q(b0).front || q(f1).front !== 'wainscot' || q(f1).frontColor !== '#123456' || q(f1).frontInset !== 0.034 || Math.abs(q(f1).x + 3.0945) > 1e-9 || Math.abs(q(f1).z - 1.24) > 1e-9 || q(f2).front || q(f2).frontColor || q(f2).frontInset || Math.abs(q(f2).x + 3.0605) > 1e-9 || !q(f2).flat
      || q(a1).front !== 'wainscot' || Math.abs(q(a1).x + 3.0945) > 1e-9 || Math.abs(q(a2).x + 3.0945) > 1e-9 || q(a3).frontColor !== '#abcdef' || Math.abs(q(a3).x + 3.0945) > 1e-9 || q(a3).frontInset !== 0.034 || q(removeRegisterFront(a1)).front || q(removeRegisterFront(a1)).frontInset || q(removeRegisterFront(a1)).frontColor || Math.abs(q(removeRegisterFront(a1)).x + 3.0605) > 1e-9 || Math.abs(q(removeRegisterFront(b0)).x + 3.0605) > 1e-9) throw new Error('레지 앞면 단추·패치 이상 ' + JSON.stringify([q(f1), q(f2), q(a1), q(a2), q(a3)]));
    const fr = await pf.evaluate(() => { const T = window.__THREE, e = window.__editor, s = window.__store; const r = s.design.props.find((p) => p.type === 'register' && p.v === 2);
      const probe = () => { let n = 0, bb = null, top = null, leaf = null, grooves = 0; e.props.children.forEach((c) => { if (c.userData.pick?.id !== r.id) return; c.updateWorldMatrix(true, true); c.traverse((o) => { if (o.name === 'register_front_frame') n++; if (o.name === 'register_front_wainscot') bb = new T.Box3().setFromObject(o); if (o.name === 'register_top') top = new T.Box3().setFromObject(o); if (o.name === 'register_leaf_board') leaf = new T.Box3().setFromObject(o); }); });
        return { n, y: bb ? [+bb.min.y.toFixed(3), +bb.max.y.toFixed(3)] : null, x: bb ? [+bb.min.x.toFixed(3), +bb.max.x.toFixed(3)] : null, z: bb ? [+bb.min.z.toFixed(3), +bb.max.z.toFixed(3)] : null, top: top ? [+top.min.x.toFixed(3), +top.max.x.toFixed(3)] : null, leaf: leaf ? +leaf.max.x.toFixed(3) : null }; };
      // 통로 벽 허리 판넬(벽 끝 z 2.002 ~) 캡·판넬 면
      let wall = null; window.__viewer.scene.updateMatrixWorld(true); window.__viewer.scene.traverse((o) => { if (!o.isMesh) return; let nm = ''; for (let a = o; a && !nm; a = a.parent) nm = a.name; if (nm !== 'bands') return; const b = new T.Box3().setFromObject(o); if (Math.abs(b.min.z - 2.002) < 0.003 && b.max.z > 3 && b.min.x > -2.86 && b.max.x < -2.7 && Math.abs(b.max.y - 0.91) < 0.005) wall = +b.max.x.toFixed(3); });
      // 12/17 저녁: 기본은 예전 세로 홈 앞면(들임 없음) — 액자 몰딩은 단추로 켰을 때를 따로 잰다
      const off = { had: r.front, inset: r.frontInset, rx: r.x, ...probe() }; const x0 = r.x;
      r.front = 'wainscot'; r.frontInset = 0.034; r.frontColor = '#a8672f'; r.x = x0 - 0.034; e.buildProps(); const def = probe(); delete r.front; delete r.frontInset; delete r.frontColor; r.x = x0; e.buildProps(); const back = probe();
      return { def, off, back, wall, e: s.getSlot('E').props.some((p) => p.front), patched: (s.design.patches || []).includes('f_register_front_20261217') && (s.design.patches || []).includes('f_register_front_off_20261217') }; });
    const d = fr.def;
    if (fr.off.had || fr.off.inset || Math.abs(fr.off.rx + 3.0605) > 1e-3 || !fr.patched || fr.e || d.n !== 2 || d.y[0] !== 0 || d.y[1] !== 0.95 || fr.wall == null || Math.abs(d.x[0] - fr.wall) > 0.001 /* 앞판 면 = 벽 판넬 면(단차 없음) */ || Math.abs(d.x[0] + 2.822) > 0.001 || Math.abs(d.x[1] + 2.788) > 0.001 /* 캡 바깥 선 = 벽 캡 바깥 선 */
      || Math.abs(d.z[1] - 2.002) > 0.001 /* 벽 판넬 끝과 틈 없이 */ || Math.abs(d.top[1] + 2.788) > 0.001 || Math.abs(d.leaf + 2.788) > 0.001 || fr.off.n || Math.abs(fr.off.top[1] + 2.788) > 0.001 || Math.abs(fr.off.top[0] + 3.333) > 0.001 || fr.back.n || Math.abs(fr.back.top[0] + 3.333) > 0.001) throw new Error('레지 앞면 액자 몰딩 이상 ' + JSON.stringify(fr));
    console.log('레지 앞면: 기본 세로 홈 · 단추로 액자 몰딩(벽과 한 면) OK', JSON.stringify(fr.off), JSON.stringify(d), 'wall', fr.wall); }
  // 12/17 확정: F안 레지 높이 1.054 — 북쪽 구간 아래 680 = 직원이 앉는 자리(비움), 선반 1단(0.68 ~ 0.704), 그 위 칸 320. 단추로 끄면 예전(높이 1.011, 선반 2단, 2L 물감 20)
  { const { applyRegisterSit, toggleRegisterSit, applyRegisterPerson, toggleRegisterPerson, removeRegisterPerson } = await import('../src/presets/ikea_corner.js');
    const b0 = { props: [{ id: 'r', type: 'register', v: 2, flat: true, D: 0.545 }] }, b1 = { props: [{ id: 'r', type: 'register', v: 2 }] }, q = (t) => t.props[0];
    const s1 = applyRegisterSit(b0), s2 = toggleRegisterSit(s1), s3 = toggleRegisterSit(s2);
    if (!q(s1).sit || q(s2).sit || !q(s3).sit || q(applyRegisterSit(b1)).sit || q(toggleRegisterSit(b1)).sit || q(b0).sit) throw new Error('레지 앉는 자리 단추·패치 이상 ' + JSON.stringify([q(s1), q(s2), q(s3)]));
    const p1 = applyRegisterPerson(s1), p2 = toggleRegisterPerson(p1), p3 = toggleRegisterPerson(p2);   // 앉은 직원 모형: 앉는 자리 안에서만, 높이를 예전으로 돌리면 같이 사라진다
    if (!q(p1).person || q(p2).person || !q(p3).person || q(applyRegisterPerson(b0)).person || q(toggleRegisterPerson(b0)).person || q(toggleRegisterSit(p1)).person || q(toggleRegisterSit(p1)).sit || q(removeRegisterPerson(p1)).person || !q(removeRegisterPerson(p1)).sit || !q(p1).person) throw new Error('레지 앉은 직원 단추·패치 이상 ' + JSON.stringify([q(p1), q(p2), q(p3)]));
    const st = await pf.evaluate(() => { const T = window.__THREE, e = window.__editor, s = window.__store; const r = s.design.props.find((p) => p.type === 'register' && p.v === 2);
      const probe = () => { let top = null, paint = 0, stool = null, man = null, thigh = 0, py = null, head = null; const sh = []; e.props.children.forEach((c) => { if (c.userData.pick?.id !== r.id) return; c.updateWorldMatrix(true, true); c.traverse((o) => { if (o.name === 'register_top') top = new T.Box3().setFromObject(o); if (o.name === 'register_north_shelf') { const b = new T.Box3().setFromObject(o); sh.push([+b.min.y.toFixed(3), +b.max.y.toFixed(3), +(b.max.z - b.min.z).toFixed(3)]); } if (o.name === 'register_paint_2l') { paint = o.count; py = +new T.Box3().setFromObject(o).min.y.toFixed(3); } if (o.name === 'sub') stool = new T.Box3().setFromObject(o); if (o.name === 'register_staff') man = new T.Box3().setFromObject(o); if (o.name === 'register_staff_head') head = +new T.Box3().setFromObject(o).max.y.toFixed(3); if (o.name === 'register_staff_thigh') thigh = Math.max(thigh, new T.Box3().setFromObject(o).max.y); }); });
        return { h: top && +top.max.y.toFixed(3), under: top && +top.min.y.toFixed(3), sh, paint, py, stool: stool && +stool.max.y.toFixed(3), man: man && [man.min.x, man.max.x].map((v) => +v.toFixed(3)), head, thigh: +thigh.toFixed(3) }; };
      const on = { sit: r.sit, person: r.person, ...probe() }; r.person = true; e.buildProps(); const man = probe(); delete r.sit; e.buildProps(); const off = probe(); r.sit = true; e.buildProps(); const back = probe(); delete r.person; e.buildProps(); const noman = probe();   // 12/17: 기본은 사람 없음 — 단추로 켰을 때를 따로 잰다
      return { on, man, noman, off, back, e: s.getSlot('E').props.some((p) => p.sit || p.person), patched: (s.design.patches || []).includes('f_register_sit_20261217') && (s.design.patches || []).includes('f_register_staff_20261217') && (s.design.patches || []).includes('f_register_staff_off_20261217') }; });
    const o = st.on, m = st.man;
    if (o.sit !== true || !st.patched || st.e || o.h !== 1.054 || o.under !== 1.024 || o.sh.length !== 1 || o.sh[0][0] !== 0.68 /* 앉는 자리 높이 680 */ || o.sh[0][1] !== 0.704 || +(o.under - o.sh[0][1]).toFixed(3) !== 0.32 /* 위 칸 320 */ || o.sh[0][2] !== 0.696 || o.paint !== 10 || o.py !== 0.704 /* 2L 물감 10개는 위 칸 선반 위 */ || !(o.stool < 0.68) /* 의자가 선반 밑으로 들어간다 */
      || o.person || o.man /* 12/17: 사람 모형은 기본으로 없다 */ || !m.man || !(m.head > 1.30 && m.head < 1.35) /* 키 1.67 앉은 머리 끝 약 1.33 */ || !(m.thigh > 0.5 && m.thigh < 0.68) /* 허벅지가 선반(0.68) 밑으로 */ || m.man[0] < -3.9 /* 벽 2 판넬에 닿지 않는다 */ || st.noman.man || st.off.man || !st.back.man
      || st.off.h !== 1.011 || st.off.sh.length !== 2 || st.off.paint !== 20 || st.back.h !== 1.054 || st.back.sh.length !== 1) throw new Error('F안 레지 앉는 자리 이상 ' + JSON.stringify(st));
    console.log('레지 앉는 자리(높이 1054) · 사람 모형 기본 없음(단추로 보기) OK', JSON.stringify(o), JSON.stringify(m)); }
  // 12/16 확정: F안 레지 남쪽 구간(안 폭 770 × 깊이 525, 판 12 t) — 아래부터 옷·신발 칸 142 → 상자 선반(0.142 ~ 0.154) → 상자 칸 115 → 그림 칸 10개(칸 50) → 맨 위 판(0.889 ~ 0.901) → 앰프 자리 80. 레지 깊이 0.545(손님 쪽 선은 그대로, 직원 쪽으로 0.1). E안에는 없다
  { const { toggleRegisterFlat, toggleRegisterRack, applyRegisterFlat } = await import('../src/presets/ikea_corner.js');
    const base = { props: [{ id: 'r', type: 'register', v: 2, x: -3.0105, z: 1.24, rot: Math.PI / 2, rack: true, rackOut: 0.4 }] };
    const t1 = applyRegisterFlat(base), t1b = applyRegisterFlat(t1), t2 = toggleRegisterFlat(t1), t3 = toggleRegisterRack(t1), t4 = toggleRegisterFlat(t2), q = (t) => t.props[0];
    if (q(t1).flat !== true || q(t1).rack || q(t1).rackOut || q(t1).D !== 0.545 || Math.abs(q(t1).x + 3.0605) > 1e-9 || Math.abs(q(t1).z - 1.24) > 1e-9 || Math.abs(q(t1b).x + 3.0605) > 1e-9
      || q(t2).flat || q(t2).D || Math.abs(q(t2).x + 3.0105) > 1e-9 || q(t3).flat || q(t3).D || !q(t3).rack || Math.abs(q(t3).x + 3.0105) > 1e-9 || !q(t4).flat || Math.abs(q(t4).x + 3.0605) > 1e-9) throw new Error('레지 그림 선반 단추·패치 이상 ' + JSON.stringify([q(t1), q(t2), q(t3), q(t4)]));
    const fl = await pf.evaluate(() => { const s = window.__store, e = window.__editor, T = window.__THREE; const r = s.design.props.find((p) => p.type === 'register' && p.v === 2);
      let bb = null, reg = null, amp = null, bsh = null, sheets = 0, boards = [], bottles = 0; const boxes = []; e.props.children.forEach((c) => { if (c.userData.pick?.id !== r.id) return; c.updateWorldMatrix(true, true); c.traverse((o) => { if (o.name === 'register_sheet_shelves') bb = new T.Box3().setFromObject(o); if (o.name === 'register_sheets_flat') sheets++; if (o.name === 'register_sheet_board') boards.push(new T.Box3().setFromObject(o)); if (o.name === 'register_paint_2l') bottles = o.count; if (o.name === 'register_top') reg = new T.Box3().setFromObject(o); if (o.name === 'register_amp_shelf') amp = new T.Box3().setFromObject(o); if (o.name === 'register_box_shelf') bsh = new T.Box3().setFromObject(o); if (o.name === 'register_flat_boxes') { const b = new T.Box3().setFromObject(o); boxes.push([+b.min.y.toFixed(3), +(b.max.z - b.min.z).toFixed(3), +(b.max.x - b.min.x).toFixed(3), +b.max.y.toFixed(3), +b.min.x.toFixed(3)]); } }); });
      boards.sort((a, b) => a.min.y - b.min.y); const gaps = boards.slice(1).map((b, k) => +(b.min.y - boards[k].max.y).toFixed(4)), bt = boards.map((b) => +(b.max.y - b.min.y).toFixed(4));
      return { flat: r.flat, D: r.D, rx: r.x, sheets, bottles, gaps, bt, boxes, first: boards.length ? +boards[0].min.y.toFixed(4) : null, nb: boards.length, topGap: boards.length ? +(amp.min.y - boards[boards.length - 1].max.y).toFixed(4) : null, amp: amp && [+amp.min.y.toFixed(3), +amp.max.y.toFixed(3)], bsh: bsh && [+bsh.min.y.toFixed(3), +bsh.max.y.toFixed(3)], inner: boards[0] && [+(boards[0].max.z - boards[0].min.z).toFixed(3), +(boards[0].max.x - boards[0].min.x).toFixed(3)],
        box: bb && [bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z].map((v) => +v.toFixed(3)), top: reg && [reg.min.x, reg.max.x].map((v) => +v.toFixed(3)), e: s.getSlot('E').props.some((p) => p.flat || p.D), patched: (s.design.patches || []).includes('f_register_flat_20261213') }; });
    if (!fl.flat || fl.D !== 0.545 || Math.abs(fl.rx + 3.0605) > 1e-3 /* 12/17 저녁: 앞면 들임 없음 */ || !fl.patched || fl.e || fl.sheets !== 10 || fl.nb !== 10 || Math.abs(fl.first - 0.312) > 1e-3 /* 12/17: 높이 1.054 — 남쪽 구간 전체가 0.043 위로(맨 밑 칸 142 → 185) */ || fl.gaps.length !== 9 || fl.gaps.some((g) => Math.abs(g - 0.05) > 1e-3) || Math.abs(fl.topGap - 0.05) > 1e-3 || Math.abs(fl.amp[0] - 0.932) > 1e-3 || Math.abs(fl.amp[1] - 0.944) > 1e-3 /* 앰프 자리 0.944 ~ 1.024 = 80 */ || Math.abs(fl.bsh[0] - 0.185) > 1e-3 || Math.abs(fl.bsh[1] - 0.197) > 1e-3 || fl.boxes.length !== 3 || fl.boxes.some((b) => Math.abs(b[0] - 0.197) > 1e-3 || b[3] > 0.312 || b[1] !== 0.75 || b[2] !== 0.165 || b[3] > 1.024 || b[4] < fl.top[0] - 1e-3) || fl.bt.some((t) => Math.abs(t - 0.012) > 1e-3) || fl.inner[0] !== 0.77 || fl.inner[1] !== 0.525
      || Math.abs(fl.box[2] - 0.185) > 1e-3 || fl.box[0] < fl.top[0] - 1e-3 /* 선반이 상판 밖(직원 쪽)으로 나오지 않는다 */ || Math.abs(fl.top[1] + 2.788) > 1e-3 /* 손님 쪽 선은 그대로 */ || Math.abs(fl.top[0] + 3.333) > 1e-3 /* 12/17 저녁: 몸통 들임 없음 */ || fl.box[5] > 2.0 || fl.bottles !== 10) throw new Error('F안 레지 그림 선반 이상 ' + JSON.stringify(fl)); }
  // 12/12: F안 화장실 앞 거울 = 골드 테 원형 거울 지름 0.5(가는 테), 중심 높이 1.43 — E안은 타원 거울 그대로
  { const wm = await pf.evaluate(() => { const s = window.__store, e = window.__editor, T = window.__THREE; const m = s.design.props.find((p) => p.id === 'wr_mirror'); let bb = null; e.props.children.forEach((c) => { if (c.userData.pick?.id === 'wr_mirror') bb = new T.Box3().setFromObject(c); });
      const ee = s.getSlot('E').props.find((p) => p.id === 'wr_mirror'); return { type: m?.type, slim: m?.slim, dia: m?.dia, y: m?.y, w: bb ? +(bb.max.x - bb.min.x).toFixed(3) : null, h: bb ? +(bb.max.y - bb.min.y).toFixed(3) : null, cy: bb ? +((bb.max.y + bb.min.y) / 2).toFixed(3) : null, e: ee?.type }; });
    if (wm.type !== 'round_mirror' || !wm.slim || wm.dia !== 0.5 || Math.abs(wm.y - 1.16) > 1e-6 || wm.e !== 'oval_mirror' || wm.w === null || Math.abs(wm.w - 0.5) > 0.01 || Math.abs(wm.h - 0.5) > 0.01 || Math.abs(wm.cy - 1.43) > 0.01) throw new Error('F안 화장실 앞 거울 이상 ' + JSON.stringify(wm)); }
  { // 아치(벽 목록에 없는 벽)를 눌러도 오류가 나지 않는다 — 끌기 대상이 아니고, 없는 벽을 고르면 선택이 풀린다
    const r = await pf.evaluate(() => { const e = window.__editor; const errs0 = window.__viewerErrors.length; let arch = null; e.closureG.traverse((o) => { if (o.userData.pick?.kind === 'closure' && o.userData.pick.id === 'hall_arch') arch = o; });
      let threw = null; try { e.select({ kind: 'wall', id: 'wall_harch_w' }); e.refreshHighlight(); e.renderInspector(); e.select({ kind: 'wall', id: 'wall_x_1', seg: 'no_such_seg' }); e.select(null); } catch (x) { threw = String(x); }
      const V = window.__viewer; V.camera.position.set(-0.6, 1.5, 0.3); V.controls.target.set(-1.71, 1.2, 0.34); V.controls.update(); V.camera.updateMatrixWorld(); const q = new window.__THREE.Vector3(-1.655, 1.0, 0.75).project(V.camera); const rc = V.renderer.domElement.getBoundingClientRect();
      const g = e.dragTargetAt({ clientX: rc.left + (q.x + 1) / 2 * rc.width, clientY: rc.top + (1 - q.y) / 2 * rc.height }); return { hasArch: !!arch, threw, drag: g?.userData?.pick || null, errs: window.__viewerErrors.length - errs0 }; });
    if (!r.hasArch || r.threw || r.errs || r.drag?.id === 'hall_arch') throw new Error('아치를 눌렀을 때 오류/끌기 ' + JSON.stringify(r)); }
  { // 간판: F안은 타공 박스(500 × 1200) + 배선 표시로 시작하고, '방식' 버튼으로 타공 박스 → 원목 현판 → 글자 개별 → 아크릴 판 순으로 돈다. 원목 현판은 조명·배선이 없다
    const r = await pf.evaluate(async () => { const e = window.__editor, s = window.__store, T = window.__THREE; const cnt = () => { const c = { panel: 0, bolt: 0, wire: 0, label: 0, box: 0, wood: 0, letters: 0, glow: 0, size: null }; e.props.traverse((o) => { if (o.userData.signPanel) c.panel++; if (o.userData.signBolt) c.bolt++; if (o.userData.signWire) c.wire++; if (o.userData.signLabel) c.label++; if (o.userData.signWood) c.wood++; if (o.userData.signLetter) c.letters++; if (o.userData.signGlow) c.glow++; if (o.userData.signBox) { c.box++; const b = new T.Box3().setFromObject(o).getSize(new T.Vector3()); c.size = [+b.x.toFixed(3), +b.y.toFixed(3)]; } }); return c; };
      const mt = () => s.design.props.find((q) => q.type === 'halo_sign').mount; const wait = () => new Promise((q) => setTimeout(q, 200)); const hid = (id) => document.querySelector(id).hidden;
      const p = s.design.props.find((q) => q.type === 'halo_sign'); const start = { mount: p.mount, wire: p.wire, ...cnt() }; e.select({ kind: 'prop', id: p.id });
      document.querySelector('#fabWire').click(); await wait(); const on = { wire: s.design.props.find((q) => q.type === 'halo_sign').wire, ...cnt() };   // 12/12: F안은 배선 설명이 꺼진 채로 시작 → 버튼으로 켠다
      document.querySelector('#fabPanel').click(); await wait(); const wd = { mount: mt(), ...cnt(), noLight: hid('#fabLight') && hid('#fabWire') };
      document.querySelector('#fabPanel').click(); await wait(); const wall = { mount: mt(), ...cnt() };
      document.querySelector('#fabWire').click(); await wait(); const off = cnt();
      document.querySelector('#fabPanel').click(); await wait(); const pan = { mount: mt(), ...cnt() };
      document.querySelector('#fabPanel').click(); document.querySelector('#fabWire').click(); await wait(); const end = { mount: mt(), ...cnt() }; document.querySelector('#fabWire').click(); await wait(); const fin = { wire: s.design.props.find((q) => q.type === 'halo_sign').wire, ...cnt() }; e.select(null); return { start, on, wd, wall, off, pan, end, fin }; });
    if (r.start.mount !== 'box' || r.start.wire || r.start.label !== 0 || r.start.box !== 1 || r.start.panel !== 0 || r.start.letters !== 8 || r.start.glow !== 1 || r.start.size?.join() !== '0.5,1.2' || !r.on.wire || r.on.label !== 4 || r.fin.wire || r.fin.label !== 0) throw new Error('간판 타공 박스/배선 표시 이상 ' + JSON.stringify(r));
    if (r.wd.mount !== 'wood' || r.wd.wood !== 1 || r.wd.box !== 0 || r.wd.letters !== 8 || r.wd.glow !== 0 || r.wd.wire !== 0 || !r.wd.noLight) throw new Error('간판 원목 현판 이상 ' + JSON.stringify(r));
    if (r.wall.mount !== 'wall' || r.wall.box !== 0 || r.wall.wood !== 0 || r.wall.wire < 6 || r.off.wire !== 0 || r.off.label !== 0 || r.pan.mount !== 'panel' || r.pan.panel !== 1 || r.pan.bolt !== 6 || r.end.mount !== 'box' || r.end.box !== 1 || r.end.label !== 4) throw new Error('간판 방식·배선 전환 이상 ' + JSON.stringify(r)); }

  { // 벽 소품(간판): 버튼으로 옮겨도 벽면(z)에서 떨어지지 않고, 크기·조명·원위치가 동작한다. 벽에서 떨어진 간판은 패치 함수가 벽에 다시 붙인다
    const r = await pf.evaluate(async () => { const e = window.__editor, s = window.__store; const p = s.design.props.find((q) => q.type === 'halo_sign'); const z0 = p.z, x0 = p.x, y0 = p.y; e.select({ kind: 'prop', id: p.id });
      document.querySelector('#fabR').click(); document.querySelector('#fabU').click(); document.querySelector('#fabLg').click(); const moved = { x: p.x, y: p.y, z: p.z, scale: p.scale, wallBtns: !document.querySelector('#fabWall').hidden, rotHidden: document.querySelector('#fabRotL').hidden };
      document.querySelector('#fabLight').click(); await new Promise((q) => setTimeout(q, 300)); let lit = null; e.props.traverse((o) => { if (o.userData.signLight) lit = o.userData.signLight; }); let sx = null; e.props.traverse((o) => { if (o.userData.pick?.id === p.id) sx = [o.scale.x, o.scale.z]; });
      document.querySelector('#fabHome').click(); const p2 = s.design.props.find((q) => q.type === 'halo_sign'); const back = { x: p2.x, y: p2.y, z: p2.z, scale: p2.scale, home: !!p2.home }; p2.light = 'warm'; s.commit('prop'); e.select(null);
      return { z0, x0, y0, moved, lit, sx, back }; });
    if (Math.abs(r.moved.z - r.z0) > 1e-6 || Math.abs(r.moved.x - r.x0 - 0.02) > 1e-6 || Math.abs(r.moved.y - r.y0 - 0.02) > 1e-6 || r.moved.scale !== 1.05 || !r.moved.wallBtns || !r.moved.rotHidden) throw new Error('간판 미세 조정 이상 ' + JSON.stringify(r));
    if (r.lit !== 'white' || Math.abs(r.sx[0] - 1.05) > 1e-6 || r.sx[1] !== 1) throw new Error('간판 흰색 조명/배율 이상 ' + JSON.stringify(r));
    if (r.back.x !== r.x0 || r.back.y !== r.y0 || r.back.z !== r.z0 || r.back.scale !== 1 || r.back.home) throw new Error('간판 원위치 이상 ' + JSON.stringify(r)); }

  // 12/19: 고른 실제 자재 — 초록 벽지 FE78306(#939f8d) · 간판 벽 FE78746(리피트 0.308 × 0.642) · 화장실 앞 거울 벽 FE78759(0.231 × 0.214) · 허리 판넬 19-70L(#d1a768) · 화장실 앞 아래 22-50D / 위 LV-2153. E안에는 없다
  { const { applyRealMaterials, toggleRealMaterials, applyWashroomFrames, toggleWashroomFrames, toggleGreenWallpaper, toggleSignWallpaper, MATERIAL_ROWS, getMaterial, setMaterial, REAL, SAGE, HONEY } = await import('../src/presets/ikea_corner.js');
    const b0 = { global: { lower: { paint: HONEY, style: 'wainscot' } }, surfaces: { a: { paint: SAGE }, b: { paint: '#ffffff' }, wall_rec_back_in: { paint: 'tex:wall_damask_red' } }, props: [] };
    const a1 = applyRealMaterials(b0), a2 = applyRealMaterials(a1), t1 = toggleRealMaterials(a1), t2 = toggleRealMaterials(t1); const key = (d) => JSON.stringify([d.surfaces.a.paint, d.surfaces.b.paint, d.surfaces.wall_rec_back_in.paint, d.global.lower.paint, d.washroom || null]);
    { const f0 = toggleWashroomFrames(a1), f1 = toggleWashroomFrames(f0), f2 = applyWashroomFrames(f0), f3 = applyWashroomFrames(b0);   // 액자 몰딩 단추·패치: 실제 자재 마감이 있을 때만 켜고 끈다
      if (f0.washroom.frames || !f1.washroom.frames || !f2.washroom.frames || f3.washroom || !a1.washroom.frames) throw new Error('화장실 앞 액자 몰딩 단추·패치 이상'); }
    { const g1 = toggleGreenWallpaper(a1), g2 = toggleGreenWallpaper(g1), g3 = toggleRealMaterials(g1);   // 초록 벽지 FE78306 ↔ FE78236: 초록 면만 전부 바뀌고, 진한 초록에서 예전 색으로도 되돌아간다
      if (g1.surfaces.a.paint !== '#64715c' || REAL.green2 !== '#64715c' || g1.surfaces.b.paint !== '#ffffff' || g1.surfaces.wall_rec_back_in.paint !== REAL.sign || key(g2) !== key(a1) || key(g3) !== key(t1)) throw new Error('초록 벽지 선택지 단추 이상'); }
    { const s1 = toggleSignWallpaper(a1), s2 = toggleSignWallpaper(s1), s3 = toggleRealMaterials(s1), s0 = toggleSignWallpaper(b0);   // 간판 뒤 벽지 FE78746 ↔ FE78750: 간판 벽만 바뀌고, 예전 색으로도 되돌아간다. 실제 자재가 아닐 때는 그대로
      if (s1.surfaces.wall_rec_back_in.paint !== 'tex:wall_fe78750' || REAL.sign2 !== 'tex:wall_fe78750' || s1.surfaces.a.paint !== REAL.green || key(s2) !== key(a1) || key(s3) !== key(t1) || key(s0) !== key(b0)) throw new Error('간판 벽지 선택지 단추 이상'); }
    { // 자재 색 탭(12/20): 줄마다 고른 값이 디자인에 들어가고(get = set), 다른 줄은 그대로. 화장실 앞 값을 다 비우면 washroom 이 없어진다
      const m0 = { ...a1, surfaces: { ...a1.surfaces, wall_x_1: { paint: REAL.green } }, props: [{ type: 'register', v: 2 }] }; const all = (d) => JSON.stringify(MATERIAL_ROWS.map((r) => getMaterial(d, r.id)));
      if (all(m0) !== JSON.stringify([REAL.green, REAL.sign, REAL.mold, '' /* trim */, '', '', '' /* regFront */, REAL.mirror, REAL.wUpper, REAL.wLower, true])) throw new Error('자재 색 탭: 처음 값 이상 ' + all(m0));
      for (const r of MATERIAL_ROWS) for (const o of r.opts) { const d1 = setMaterial(m0, r.id, o.v); if (getMaterial(d1, r.id) !== o.v && !(r.id === 'wFrames')) throw new Error(`자재 색 탭: ${r.id} = ${o.v} 가 안 들어감`);
        for (const q of MATERIAL_ROWS) if (q.id !== r.id && !(r.id === 'wLower' && q.id === 'wFrames') && getMaterial(d1, q.id) !== getMaterial(m0, q.id)) throw new Error(`자재 색 탭: ${r.id} 를 바꿨는데 ${q.id} 도 바뀜`); }
      { const c1 = setMaterial(m0, 'carpet', '#6e1620'), c0 = setMaterial(c1, 'carpet', ''), t1 = setMaterial(m0, 'regTop', 'floor'), t0 = setMaterial(t1, 'regTop', '');   // 카펫 · 레지 상판
        { const w1 = setMaterial(m0, 'regFront', 'lv2269'), w0 = setMaterial(w1, 'regFront', ''); if (w1.props[0].frontWp !== 'lv2269' || 'frontWp' in w0.props[0]) throw new Error('자재 색 탭: 레지 앞면 벽지 값 이상'); }
        { const r1 = setMaterial(m0, 'trim', '#584338'), r0 = setMaterial(r1, 'trim', ''); if (r1.trim !== '#584338' || 'trim' in r0) throw new Error('자재 색 탭: 커튼박스 · 격자 색 값 이상'); }
        if (c1.carpet?.color !== '#6e1620' || c0.carpet || !c0.floorOff?.reception || t1.props[0].top !== 'floor' || 'top' in t0.props[0]) throw new Error('자재 색 탭: 카펫 · 레지 상판 값 이상'); }
      const g = setMaterial(m0, 'green', REAL.green2); if (g.surfaces.a.paint !== REAL.green2 || g.surfaces.b.paint !== '#ffffff' || g.surfaces.wall_rec_back_in.paint !== REAL.sign) throw new Error('자재 색 탭: 초록 벽지가 전부 바뀌지 않음');
      const fr = setMaterial(m0, 'wFrames', false), lo0 = setMaterial(m0, 'wLower', ''), lo1 = setMaterial(lo0, 'wLower', REAL.mold), none = setMaterial(setMaterial(lo0, 'wWall', ''), 'wUpper', '');
      if (fr.washroom.frames || getMaterial(fr, 'wFrames') || lo0.washroom.lower || lo0.washroom.frames || lo1.washroom.lower !== REAL.mold || !lo1.washroom.frames || none.washroom || m0.washroom.frames !== true) throw new Error('자재 색 탭: 화장실 앞 값 이상'); }
    if (key(a1) !== JSON.stringify([REAL.green, '#ffffff', REAL.sign, REAL.mold, { wall: REAL.mirror, upper: REAL.wUpper, lower: REAL.wLower, frames: true }]) || key(a2) !== key(a1) || key(t1) !== JSON.stringify([SAGE, '#ffffff', 'tex:wall_damask_red', HONEY, null]) || key(t2) !== key(a1) || key(b0) !== key(t1)
      || REAL.green !== '#939f8d' || REAL.mold !== '#d1a768' || REAL.wLower !== '#857862' || REAL.wUpper !== '#f7f6ef') throw new Error('실제 자재 단추·패치 이상 ' + [key(a1), key(a2), key(t1), key(t2)].join(' / '));
    const rm = await pf.evaluate(() => { const T = window.__THREE, e = window.__editor, s = window.__store, RC = window.__realColors; const c3 = (c) => [c.r, c.g, c.b].map((v) => +v.toFixed(3));
      const probe = () => { const o = { tile: 0, tileWp: null, lowerN: 0, upperN: 0, straddle: 0, rails: 0, frames: 0, lowTop: 0, lowC: null, upC: null, railC: null };
        e.closureG.traverse((m) => { if (!m.isMesh) return; const u = m.userData.surface; if (u === 'washroom_tile') { o.tile++; o.tileWp = m.material.userData.wallpaperSize || null; }
          if (u === 'washroom_paint') { const b = new T.Box3().setFromObject(m); if (b.max.y <= 0.966) { o.lowerN++; o.lowC = c3(m.material.color); o.lowTop = Math.max(o.lowTop, +b.max.y.toFixed(3)); } else { o.upperN++; o.upC = c3(m.material.color); if (b.min.y < 0.94) o.straddle++; } }
          if (u === 'washroom_frame') o.frames++;
          if (u === 'washroom_rail') { o.rails++; const c = c3(m.material.color); if (!o.railC || c[0] < o.railC[0]) o.railC = c; /* 가장 어두운 단 = 바탕 색(밝은 단은 × 1.22) */ } }); return o; };
      let sign = null, green = null; e.overlays.traverse((m) => { if (!m.isMesh) return; if (m.userData.surface === 'wall_rec_back_in' && m.material.map) sign = m.material.userData.wallpaperSize; if (m.userData.surface === 'wall_x_1' && !m.material.map) green = c3(m.material.color); });
      // 아치 위 벽(스팬드럴)도 초록 벽과 같은 보정 색이어야 한다 · 진한 초록(FE78236)으로 바꾸면 벽·아치 위 모두 따라 바뀐다
      const archC = () => { const o = []; e.closureG.traverse((m) => { if (m.isMesh && m.geometry.type === 'ExtrudeGeometry' && ['hall_arch', 'toilet_arch'].includes(m.userData.surface)) o.push(c3(m.material.color)); }); return o; };
      const greenC = () => { let g = null; e.overlays.traverse((m) => { if (m.isMesh && m.userData.surface === 'wall_x_1' && !m.material.map) g = c3(m.material.color); }); return g; };
      const arch1 = archC(); const sv = JSON.stringify(s.design.surfaces); for (const k in s.design.surfaces) if (s.design.surfaces[k]?.paint === '#64715c') s.design.surfaces[k].paint = '#939f8d'; /* 12/20: 기본값 = FE78236, 여기서 FE78306 으로 바꿔 본다 */ e.rebuildAll(); const arch2 = archC(), green2 = greenC(); s.design.surfaces = JSON.parse(sv); e.rebuildAll();
      const WP = e.constructor.WALLPAPER, wp750 = WP.fe78750 ? [WP.fe78750.file, WP.fe78750.size] : null;
      const on = probe(); const keep = s.design.washroom; delete s.design.washroom; e.rebuildAll(); const off = probe(); s.design.washroom = { ...keep, frames: false }; e.rebuildAll(); const plain = probe(); s.design.washroom = keep; e.rebuildAll(); const back = probe();
      return { wp750, arch1, arch2, green2, g2: RC['#64715c'].wall, on, off, plain, back, sign, green, ws: e._wsLit?.['#d1a768'] ? c3(e._wsLit['#d1a768'].color) : null, wash: keep, lower: s.design.global.lower.paint, rc: { g: RC['#939f8d'].wall, w: RC['#d1a768'].ws, l: RC['#857862'].wall, u: RC['#eae8d2'].wall },
        e: !!s.getSlot('E').washroom || Object.values(s.getSlot('E').surfaces || {}).some((x) => x?.paint === '#939f8d' || x?.paint === '#64715c'), patched: (s.design.patches || []).includes('f_green_fe78236_20261220') && (s.design.patches || []).includes('f_real_materials_20261219') && (s.design.patches || []).includes('f_washroom_frames_20261219') }; });
    const same = (x, y) => x && y && x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 2e-3);
    if (!rm.patched || rm.e || rm.lower !== '#d1a768' || JSON.stringify(rm.wash) !== JSON.stringify({ wall: 'tex:wall_fe78759', upper: '#eae8d2' /* 12/20 확정: LV-2155 */, lower: '#857862', frames: true })
      || !same(rm.sign, [0.308, 0.642]) /* 간판 벽 FE78746 리피트 */ || !same(rm.green, rm.g2) /* 초록 벽: FE78236 견본 색 보정값(12/20 확정) */ || !same(rm.ws, rm.rc.w) /* 허리 판넬 19-70L */
      || rm.on.tile < 2 || !same(rm.on.tileWp, [0.231, 0.214]) /* 거울 벽 FE78759 */ || rm.on.lowerN < 3 || rm.on.upperN < 3 || rm.on.straddle /* 체어레일 윗선에서 위·아래로 나뉜다 */ || rm.on.rails < 3 || !same(rm.on.lowC, rm.rc.l) || !same(rm.on.railC, rm.rc.l) || !same(rm.on.upC, rm.rc.u)
      || !rm.arch1.some((c) => same(c, rm.g2)) /* 아치 위 벽 = 초록 벽 색 */ || !same(rm.green2, rm.rc.g) || !rm.arch2.some((c) => same(c, rm.rc.g)) || rm.arch2.some((c) => same(c, rm.g2)) /* FE78236 으로 바꾸면 벽도 아치 위도 */
      || JSON.stringify(rm.wp750) !== JSON.stringify(['wall_fe78750.jpg', [0.463, 0.32]]) /* 간판 벽 선택지 FE78750 리피트 */
      || rm.on.frames !== 16 /* 액자 2개(북쪽 문 왼쪽 · 동쪽 벽) × 띠 4 + 안쪽 단 4 — 좁은 조각에는 없다 */ || Math.abs(rm.on.lowTop - 0.95) > 2e-3 /* 홀 허리 판넬과 같은 높이 */
      || rm.plain.frames || Math.abs(rm.plain.lowTop - 0.965) > 2e-3 || rm.plain.rails < 3 || rm.plain.straddle /* 액자 몰딩을 끄면 무지 면 + 체어레일 */ || rm.off.frames
      || rm.off.tileWp || rm.off.lowerN || !rm.off.straddle /* 끄면 예전 리프 타일 + 크림 페인트 */ || JSON.stringify(rm.back) !== JSON.stringify(rm.on)) throw new Error('F안 실제 자재 이상 ' + JSON.stringify(rm));
    // 자재 색 탭을 실제로 눌러 본다: 🎨 단추 → 창이 열리고, FE78236 · FE78750 을 누르면 디자인과 3D 가 바뀌고 표시(on)가 옮겨 간다. 다시 눌러 원래대로
    { const ui = async (fn) => pf.evaluate(fn); const state = () => { const s = window.__store, e = window.__editor; let c = null; e.overlays.traverse((m) => { if (m.isMesh && m.userData.surface === 'wall_x_1' && !m.material.map) c = [m.material.color.r, m.material.color.g, m.material.color.b].map((v) => +v.toFixed(3)); });
        const P = document.querySelector('#matPanel'); return { open: !P.classList.contains('hidden'), on: [...P.querySelectorAll('.matopt.on')].map((b) => b.textContent), n: P.querySelectorAll('.matopt').length, green: s.design.surfaces.wall_x_1.paint, sign: s.design.surfaces.wall_rec_back_in.paint, c }; };
      const click = (t) => pf.evaluate((t) => [...document.querySelectorAll('#matPanel .matopt')].find((b) => b.textContent.includes(t)).click(), t);
      await pf.evaluate(() => document.querySelector('#matToggle').click()); await pf.waitForTimeout(200); const u0 = await ui(state);
      await click('FE78306'); await click('FE78750'); await pf.waitForTimeout(400); const u1 = await ui(state);
      const topMap = () => pf.evaluate(() => { let t = null; window.__viewer.scene.traverse((o) => { if (o.name === 'register_top') t = o; }); return !!t?.material?.map; });
      const tm0 = await topMap(); await click('밝은 나무'); await pf.waitForTimeout(400); const tm1 = await topMap(); await click('바닥과 같은 나무'); await pf.waitForTimeout(400); const tm2 = await topMap();   // 12/20: 기본값 = 바닥과 같은 나무(패치 f_register_top_wood_20261220)
      if (!tm0 || tm1 || !tm2 || !(await pf.evaluate(() => (window.__store.design.patches || []).includes('f_register_top_wood_20261220')))) throw new Error('자재 색 탭: 레지 상판(바닥과 같은 나무) 이상 ' + [tm0, tm1, tm2]);
      await click('FE78236'); await click('FE78746'); await pf.waitForTimeout(400); const u2 = await ui(state); await pf.evaluate(() => document.querySelector('#matToggle').click()); const u3 = await ui(state);
      const n = MATERIAL_ROWS.reduce((a, r) => a + r.opts.length, 0);
      if (!u0.open || u0.n !== n || u0.on.length !== MATERIAL_ROWS.length || !u0.on.some((t) => t.includes('FE78236')) || u1.green !== '#939f8d' || u1.sign !== 'tex:wall_fe78750' || !same(u1.c, rm.rc.g) || !u1.on.some((t) => t.includes('FE78306')) || !u1.on.some((t) => t.includes('FE78750')) || u1.on.length !== MATERIAL_ROWS.length
        || u2.green !== '#64715c' || u2.sign !== 'tex:wall_fe78746' || !same(u2.c, rm.g2) || JSON.stringify(u2.on) !== JSON.stringify(u0.on) || u3.open) throw new Error('자재 색 탭 이상 ' + JSON.stringify({ u0, u1, u2, u3 }));
      console.log('자재 색 탭 OK', JSON.stringify({ rows: MATERIAL_ROWS.length, opts: u0.n, on: u0.on }));
      // 12/20: 커튼박스 · 벽 위 격자 색(日塗工 17-30F 기본 · 15-30D · 15-30B) + 가로 살 2단 + 화면 밝기 보정(이 기기만)
      const trimState = () => pf.evaluate(() => { const s = window.__store, e = window.__editor, R = window.__realColors; const col = (m) => [m.material.color.r, m.material.color.g, m.material.color.b].map((v) => +v.toFixed(4)); const val = [], sl = [], kids = [];
        e.windows.traverse((m) => { if (m.name === 'valance') val.push(col(m)); }); e.closureG.traverse((g) => { if (g.name === 'slats') { kids.push(g.children.length); sl.push(col(g.children[0])); } });
        return { trim: s.design.trim || '', style: s.design.slatStyle, patched: (s.design.patches || []).includes('f_trim_color_20261220') && (s.design.patches || []).includes('f_decided_20261220'), val, sl, kids, rc: R[s.design.trim]?.trim || null }; });
      await pf.evaluate(() => document.querySelector('#matToggle').click()); await pf.waitForTimeout(200);
      const t0 = await trimState(); await click('17-30F'); await pf.waitForTimeout(400); const t1 = await trimState(); await click('짙은 밤색'); await pf.waitForTimeout(400); const t2 = await trimState(); await click('15-30B'); await pf.waitForTimeout(400); const t3 = await trimState();
      const allc = (t) => t.val.length >= 2 && t.sl.length >= 5 && [...t.val, ...t.sl].every((c) => same(c, t.rc));
      if (t0.trim !== '#514540' /* 12/20 확정: 15-30B */ || !t0.patched || t0.style !== 'h' || !t0.kids.every((k) => k === 6) /* 위 가로대 + 笠木 + 가로 살 2 + 양 끝 기둥 2 */ || !allc(t0) || t1.trim !== '#5c422f' || !allc(t1) || same(t1.rc, t0.rc)
        || t2.trim !== '' || t2.rc || t2.val.some((c) => same(c, t0.rc)) || t2.sl.some((c) => same(c, t0.rc)) || JSON.stringify(t3) !== JSON.stringify(t0)) throw new Error('커튼박스 · 격자 색 이상 ' + JSON.stringify({ t0, t1, t2, t3 }));
      const bright = (v) => pf.evaluate((v) => { const r = document.querySelector('#brightRange'); if (v) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } return { v: +r.value, exp: +window.__viewer.renderer.toneMappingExposure.toFixed(4), ls: localStorage.getItem('kobe3d_bright'), txt: document.querySelector('#brightVal').textContent }; }, v);
      const b0 = await bright(), b1 = await bright(80), b2 = await bright(100); await pf.evaluate(() => { localStorage.removeItem('kobe3d_bright'); document.querySelector('#matToggle').click(); });
      if (b0.v !== 100 || b0.exp !== 0.85 || b1.exp !== 0.68 || b1.ls !== '80' || b1.txt !== '80%' || b2.exp !== 0.85) throw new Error('화면 밝기 보정 이상 ' + JSON.stringify({ b0, b1, b2 }));
      // 12/20: 레지 앞면 벽지 LV-2269(기본) ↔ 예전(짙은 초록 · 세로 홈)
      { const front = () => pf.evaluate(() => { let m = null, n = 0; window.__viewer.scene.traverse((o) => { if (o.name === 'register_front') m = o; }); m.parent.traverse((o) => { if (o.isMesh && Math.abs(o.geometry.parameters?.width - 0.006) < 1e-6) n++; });
          const r = window.__store.design.props.find((p) => p.type === 'register' && p.v === 2); return { map: !!m.material.map, grooves: n, wp: r.frontWp || '', patched: (window.__store.design.patches || []).includes('f_register_front_lv2269_20261220') }; });
        await pf.evaluate(() => document.querySelector('#matToggle').click()); const f0 = await front(); await click('세로 홈'); await pf.waitForTimeout(400); const f1 = await front(); await click('LV-2269'); await pf.waitForTimeout(400); const f2 = await front(); await pf.evaluate(() => document.querySelector('#matToggle').click());
        if (!f0.map || f0.grooves !== 11 /* 12/21: 벽지를 발라도 세로 홈은 그대로 */ || f0.wp !== 'lv2269' || !f0.patched || f1.map || f1.grooves !== 11 || f1.wp || JSON.stringify(f2) !== JSON.stringify(f0)) throw new Error('레지 앞면 벽지 이상 ' + JSON.stringify({ f0, f1, f2 }));
        console.log('레지 앞면 벽지 LV-2269 OK', JSON.stringify(f0)); }
      console.log('커튼박스 · 격자 색 + 가로 살 2단 + 밝기 보정 OK', JSON.stringify({ trim: t0.trim, kids: t0.kids, val: t0.val[0], b1 })); }
    console.log('실제 자재(벽지 · 도장 색) OK', JSON.stringify({ sign: rm.sign, green: rm.green, ws: rm.ws, wash: rm.on })); }
  if (r.active !== 'F' || r.lower?.style !== 'wainscot' || r.sage !== '#64715c' /* 12/20 확정: FE78236 */ || r.damask !== 'tex:wall_fe78746' /* 12/19: FE78746 */ || !r.hasE || r.ws < 200) throw new Error('F안 이상 ' + JSON.stringify(r));
  await pf.close(); console.log('F안 OK', JSON.stringify(r));
}
// 일본어 화면(ja.html): E안만, 패널·북마크에 한글이 남지 않아야 한다
{
  const pj = await browser.newPage({ viewport: { width: 1200, height: 800 } }); pj.setDefaultTimeout(180000); const errs = []; pj.on('pageerror', (e) => errs.push(e.message));
  await pj.goto(`http://127.0.0.1:${PORT}/app/ja.html`, { waitUntil: 'load' }); await pj.waitForFunction(() => window.__viewerReady === true);
  await pj.evaluate(() => document.querySelector('button[data-mode=interior]').click()); await pj.waitForFunction(() => !window.__viewer.loadingCount); await new Promise((r) => setTimeout(r, 1500));
  const j = await pj.evaluate(() => { const txt = (sel) => [...document.querySelectorAll(sel)].map((b) => b.textContent.trim());
    const ko = [...document.querySelectorAll('#panel *, #topbar *, #matPanel *')].filter((e) => e.children.length === 0 && /[가-힣]/.test(e.textContent)).map((e) => e.textContent.trim());
    let plates = 0; window.__editor.props.traverse((o) => { if (o.isMesh && o.material?.map?.image && o.position.y > 1.0 && o.position.y < 1.1) plates++; });
    return { active: window.__store.active, slots: txt('#slotBar button'), bookmarks: txt('#bookmarks button'), ko, lang: document.documentElement.lang, plates }; });
  if (errs.length) throw new Error('ja.html 오류: ' + errs.join(' | '));
  if (j.lang !== 'ja' || j.active !== 'E' || j.slots.join() !== 'E案') throw new Error('ja.html: E안만 보여야 함 ' + JSON.stringify(j));
  if (!j.bookmarks.includes('メイン') || !j.bookmarks.includes('トイレ')) throw new Error('ja.html 북마크 번역 안 됨 ' + j.bookmarks.join());
  if (j.ko.length) throw new Error('ja.html 에 한글 남음: ' + j.ko.slice(0, 5).join(' / '));
  if (j.plates < 4) throw new Error('ja.html 스폿 번호판 없음'); await pj.close(); console.log('ja.html OK', JSON.stringify(j.bookmarks));
}
// 일본어 F안 화면(ja-f.html): 처음 여는 업체 브라우저(빈 저장소)에서도 F안이 만들어져 F안만 보여야 한다
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const pj = await ctx.newPage(); pj.setDefaultTimeout(180000); const errs = []; pj.on('pageerror', (e) => errs.push(e.message));
  await pj.goto(`http://127.0.0.1:${PORT}/app/ja-f.html`, { waitUntil: 'load' }); await pj.waitForFunction(() => window.__viewerReady === true);
  await pj.evaluate(() => document.querySelector('button[data-mode=interior]').click()); await pj.waitForFunction(() => !window.__viewer.loadingCount); await pj.waitForFunction(() => window.__store.active === 'F'); await new Promise((r) => setTimeout(r, 1500));
  const j = await pj.evaluate(() => { const txt = (sel) => [...document.querySelectorAll(sel)].map((b) => b.textContent.trim()); const d = window.__store.design;
    const ko = [...document.querySelectorAll('#panel *, #topbar *, #matPanel *')].filter((e) => e.children.length === 0 && /[가-힣]/.test(e.textContent)).map((e) => e.textContent.trim());
    return { active: window.__store.active, slots: txt('#slotBar button'), ko, lang: document.documentElement.lang, title: document.title, lower: d.global.lower?.style, crown: !!d.global.crown, sconces: d.props.filter((p) => p.type === 'wall_sconce').length, speakers: d.props.filter((p) => p.type === 'wall_speaker').length }; });
  if (errs.length) throw new Error('ja-f.html 오류: ' + errs.join(' | '));
  if (j.lang !== 'ja' || j.active !== 'F' || j.slots.join() !== 'F案' || !j.title.includes('F案')) throw new Error('ja-f.html: F안만 보여야 함 ' + JSON.stringify(j));
  if (j.lower !== 'wainscot' || !j.crown || j.sconces !== 7 || j.speakers !== 4) throw new Error('ja-f.html: 새 브라우저의 F안 내용이 다름 ' + JSON.stringify(j));
  { const c = await pj.evaluate(() => { const vis = (q) => { const e = document.querySelector(q); return !!e && getComputedStyle(e).display !== 'none'; }; document.querySelector('#matToggle').click(); const d = window.__store.design, r = d.props.find((p) => p.type === 'register' && p.v === 2);
      return { tab: vis('#matToggle'), panel: vis('#matPanel'), presets: vis('#presetList'), fin: [d.surfaces.wall_x_1.paint, d.surfaces.wall_rec_back_in.paint, d.global.lower.paint, d.trim, d.washroom.wall, d.washroom.upper, d.washroom.lower, r.frontWp].join() }; });
    if (c.tab || c.panel || c.presets || c.fin !== '#64715c,tex:wall_fe78746,#d1a768,#514540,tex:wall_fe78759,#eae8d2,#857862,lv2269') throw new Error('ja-f.html: 업체용 화면에 선택지가 보이거나 확정 마감이 아님 ' + JSON.stringify(c)); }
  if (j.ko.length) throw new Error('ja-f.html 에 한글 남음: ' + j.ko.slice(0, 5).join(' / '));
  await ctx.close(); console.log('ja-f.html OK', JSON.stringify({ slots: j.slots, sconces: j.sconces, crown: j.crown }));
}
} finally { await browser.close(); stopServer(); }

if (problems.length) { console.error('\n❌ 문제 발견:'); problems.forEach((p) => console.error(' -', p)); process.exit(1); }
console.log('\n✅ 브라우저 검증 통과: 404/콘솔 오류 없음, 4개 모드 렌더링, 토글·북마크 동작. 캡처: screenshots/');
