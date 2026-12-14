/* Mood Collect × SIORÉ · B2B Partner Mall — front-end (GitHub Pages) */
(() => {
'use strict';
const API = (window.MALL_API || '').trim();
const TK = 'mcmall_token';
const S = { token: null, me: null, config: null, orders: [], sales: [], payments: [], users: [], page: 'home', cart: {}, f: {} };
try { S.token = localStorage.getItem(TK); } catch (e) {}

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
const pad = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ym = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const toD = v => v ? new Date(v) : null;
const fmtD = v => { const d = toD(v); return d && !isNaN(d) ? `${d.getMonth() + 1}/${d.getDate()}` : (v || ''); };
const fmtDT = v => { const d = toD(v); return d && !isNaN(d) ? `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
const monthOf = v => { const d = toD(v); return d && !isNaN(d) ? ym(d) : String(v || '').slice(0, 7); };
const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return ym(d); };
const isAdmin = () => S.me && S.me.role === 'admin';
const isAll = () => S.me && (S.me.role === 'admin' || S.me.scope === 'ALL');
const products = () => (S.config ? S.config.products : []).filter(p => p.active !== false);
const prod = sku => (S.config ? S.config.products : []).find(p => p.sku === sku) || { name: sku };
const branches = () => (S.config ? S.config.branches : []).filter(b => b.active !== false);
const brName = id => ((S.config ? S.config.branches : []).find(b => b.id === id) || {}).name || (id ? id : '전체');
const setting = k => (S.config && S.config.settings && S.config.settings[k]) || '';
const qtyOf = items => Object.values(items || {}).reduce((a, q) => a + (Number(q) || 0), 0);
const amountOf = items => Object.entries(items || {}).reduce((a, [s, q]) => a + (Number(q) || 0) * (Number(prod(s).supply) || 0), 0);
const itemsLine = items => Object.entries(items || {}).filter(([, q]) => q > 0).map(([s, q]) => `${esc(prod(s).name)} ${q}`).join(', ');
const SHIPPED = ['출고완료', '배송완료'];
const OPEN = ['접수대기', '접수완료', '승인', '출고완료'];
// 재고 반영: 출고·배송완료 또는 접수완료 후 재고 반영일(다음 영업일)이 지난 주문
const STOCKED = o => SHIPPED.includes(o.status) || (['접수완료', '승인'].includes(o.status) && o.stockDate && String(o.stockDate).slice(0, 10) <= ymd());
const pillOf = st => ({ '접수대기': 'p-wait', '접수완료': 'p-br', '승인': 'p-br', '출고완료': 'p-ship', '배송완료': 'p-ok', '반려': 'p-bad', '취소': 'p-gray', '입력': 'p-wait', '확정': 'p-ok', '확인대기': 'p-wait', '확인': 'p-ok', '불일치': 'p-bad', 'pending': 'p-wait', 'approved': 'p-ok', 'rejected': 'p-bad', 'suspended': 'p-gray' }[st] || 'p-gray');
const stLabel = st => ({ pending: '승인 대기', approved: '사용 중', rejected: '거절', suspended: '정지' }[st] || st);
const pill = st => `<span class="pill ${pillOf(st)}">${esc(stLabel(st))}</span>`;

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function busy(on) { $('#busy').classList.toggle('on', !!on); }
function openModal(html, bind) { $('#modal').innerHTML = html; $('#mbg').classList.add('on'); bind && bind($('#modal')); const f = $('#modal input:not([type=hidden])'); f && setTimeout(() => f.focus(), 50); }
function closeModal() { $('#mbg').classList.remove('on'); $('#modal').innerHTML = ''; }
$('#mbg').addEventListener('mousedown', e => { if (e.target.id === 'mbg' && !$('#modal [data-lock]')) closeModal(); });
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('복사했어요'); }
  catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('복사했어요'); } catch (x) { toast('복사하지 못했어요. 길게 눌러 직접 복사해 주세요'); } a.remove(); }
}

/* ---------- file helper ---------- */
async function readBizFile(file) {
  if (!file) return null;
  const okType = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(file.type);
  if (!okType) throw new Error('사업자등록증은 사진(JPG·PNG) 또는 PDF로 올려 주세요');
  const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('파일을 읽지 못했어요')); r.readAsDataURL(blob); });
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
      if (blob) return { name: file.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data: await toB64(blob) };
    } catch (e) { /* fall through to raw */ }
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('파일이 너무 커요. 5MB 이하로 올려 주세요');
  return { name: file.name, type: file.type, data: await toB64(file) };
}
function fileField(id, label, hint) {
  return `<div class="f" style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:var(--sub)">${label}
    <label style="display:flex;align-items:center;gap:10px;border:1.5px dashed var(--line);background:#fff;border-radius:10px;padding:11px 12px;cursor:pointer;font-weight:500;color:var(--ink)">
      <span style="font-size:20px">📎</span><span id="${id}_nm" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px">${hint}</span><span class="btn sec sm">파일 선택</span>
      <input type="file" id="${id}" accept="image/*,application/pdf" hidden></label></div>`;
}
function bindFileField(root, id) {
  const i = $('#' + id, root); i.onchange = () => { $('#' + id + '_nm', root).textContent = i.files[0] ? `${i.files[0].name} (${Math.max(1, Math.round(i.files[0].size / 1024))}KB)` : '선택된 파일 없음'; };
}
async function viewBizFile(uid) {
  try {
    const j = await api('adminFile', { id: uid });
    const bytes = Uint8Array.from(atob(j.data), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: j.type }));
    const isImg = /^image\//.test(j.type) && !/hei[cf]/.test(j.type);
    openModal(`<div class="row" style="margin-bottom:10px"><h2>사업자등록증</h2><span class="sp"></span><span class="muted" style="font-size:12px">${esc(j.name)}</span></div>
      ${isImg ? `<img src="${url}" alt="사업자등록증" style="width:100%;border-radius:10px;border:1px solid var(--line)">` : `<div class="note bl">PDF·HEIC 파일은 새 창에서 열어 주세요.</div>`}
      <div class="row" style="justify-content:flex-end;margin-top:14px"><a class="btn sec" href="${url}" target="_blank" rel="noopener">새 창에서 열기</a><a class="btn sec" href="${esc(j.url)}" target="_blank" rel="noopener">구글 드라이브</a><button class="btn" id="mx">닫기</button></div>`, m => { $('#mx', m).onclick = () => { URL.revokeObjectURL(url); closeModal(); }; });
  } catch (e) { if (e.message !== '__auth') toast(e.message); }
}

/* ---------- API ---------- */
async function api(action, data = {}, opt = {}) {
  if (!API) throw new Error('서버 주소가 아직 연결되지 않았어요 (config.js)');
  if (!opt.silent) busy(true);
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, token: S.token }, data)) });
    const j = await res.json();
    if (!j.ok) {
      if (j.code === 'AUTH') { logoutLocal('로그인이 만료됐어요. 다시 로그인해 주세요'); throw new Error('__auth'); }
      throw new Error(j.error || '처리하지 못했어요');
    }
    return j;
  } catch (e) {
    if (e.message === '__auth') throw e;
    if (e instanceof TypeError) throw new Error('인터넷 연결을 확인해 주세요');
    throw e;
  } finally { if (!opt.silent) busy(false); }
}
async function act(action, data, okMsg) {
  try { const r = await api(action, data); if (okMsg) toast(okMsg); await load(true); return r; }
  catch (e) { if (e.message !== '__auth') toast(e.message); return null; }
}
async function load(silent) {
  const j = await api('bootstrap', {}, { silent });
  S.me = j.me; S.config = j.config;
  S.orders = (j.orders || []).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  S.sales = (j.sales || []).sort((a, b) => String(b.month).localeCompare(String(a.month)));
  S.payments = (j.payments || []).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  S.users = j.users || [];
  render();
}
function logoutLocal(msg) {
  S.token = null; S.me = null; try { localStorage.removeItem(TK); } catch (e) {}
  S.loginMsg = msg || ''; render();
}
async function logout() { try { await api('logout', {}, { silent: true }); } catch (e) {} logoutLocal(); }

/* ---------- top-level render ---------- */
function render() {
  const app = $('#app');
  if (!S.token) { app.innerHTML = landingView(); bindLanding(); window.scrollTo(0, 0); return; }
  if (!S.me) { app.innerHTML = '<div class="loading"><span class="spin"></span>불러오는 중…</div>'; load().catch(e => { if (e.message !== '__auth') { app.innerHTML = `<div class="gate"><div class="card"><h2>연결하지 못했어요</h2><p class="sub" style="margin:8px 0 14px">${esc(e.message)}</p><button class="btn" id="rt">다시 시도</button> <button class="btn sec" id="lo">로그아웃</button></div></div>`; $('#rt').onclick = () => render(); $('#lo').onclick = () => logoutLocal(); } }); return; }
  if (S.me.mustChange) { app.innerHTML = headerView(false) + pwGateView(); bindHeader(); bindPwGate(); return; }
  if (S.me.status !== 'approved') { app.innerHTML = headerView(false) + pendingView(); bindHeader(); $('#rf') && ($('#rf').onclick = () => load()); return; }
  const pages = PAGES();
  if (!pages.find(p => p.id === S.page)) S.page = 'home';
  const pg = pages.find(p => p.id === S.page);
  const keep = captureInputs();
  app.innerHTML = headerView(true) + `<main>${pg.view()}</main>`;
  restoreInputs(keep);
  bindHeader(); pg.bind && pg.bind();
}
function captureInputs() { const m = {}; $$('main [data-keep]').forEach(i => m[i.dataset.keep] = i.value); return m; }
function restoreInputs(m) { $$('main [data-keep]').forEach(i => { if (m[i.dataset.keep] !== undefined && document.activeElement !== i) i.value = m[i.dataset.keep]; }); }
function go(p) { S.page = p; render(); window.scrollTo(0, 0); }

/* ---------- landing ---------- */
function landingView() {
  return `<div class="landing">
  <section class="dg">
    <div class="ia" role="img" aria-label="Mood Collect 컬러 원단"></div>
    <div class="ib"><img alt="SIORÉ 브랜드 이미지" src="img/siore-model.jpg"></div>
    <svg class="cut" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="64" y1="0" x2="36" y2="100" stroke="#fff" vector-effect="non-scaling-stroke" style="stroke-width:2px"/></svg>
    <div class="shade"></div>
    <div class="tagA"><b>Mood Collect</b>PERSONAL COLOR STUDIO</div>
    <div class="tagB"><b>SIORÉ</b>PHARMACY DERMA COSMETICS</div>
    <div class="center">
      <div class="lk"><span class="mc">Mood Collect</span><span class="x">×</span><span class="si">SIORÉ</span></div>
      <div class="hb">B2B PARTNER MALL</div>
      <div class="sl">좋은 컬러는 건강한 피부 위에서 완성됩니다</div>
    </div>
  </section>
  <form class="lbox" id="lf" autocomplete="on">
    <div class="gk">PARTNER LOGIN</div>
    ${S.loginMsg ? `<div class="err">${esc(S.loginMsg)}</div>` : ''}
    <input id="lid" name="username" autocomplete="username" placeholder="아이디" autocapitalize="off" spellcheck="false">
    <input id="lpw" name="password" type="password" autocomplete="current-password" placeholder="비밀번호">
    <button class="gb p" type="submit">로그인</button>
    <div class="or">처음 오셨나요?</div>
    <button class="gb s" type="button" id="su">회원가입</button>
    <div class="gn">승인 후 이용할 수 있어요 · <a id="fp">비밀번호 찾기</a></div>
  </form>
</div>
<div class="lfoot">Mood Collect × SIORÉ · B2B Partner Mall · ㈜파마브로스</div>`;
}
function bindLanding() {
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const id = $('#lid').value.trim(), pw = $('#lpw').value;
    if (!id || !pw) { S.loginMsg = '아이디와 비밀번호를 입력해 주세요'; render(); $('#lid').value = id; return; }
    try {
      const j = await api('login', { id, pw });
      S.token = j.token; S.me = null; S.loginMsg = ''; S.page = 'home';
      try { localStorage.setItem(TK, j.token); } catch (x) {}
      render();
    } catch (err) { S.loginMsg = err.message; render(); $('#lid').value = id; $('#lpw').focus(); }
  };
  $('#su').onclick = signupModal;
  $('#fp').onclick = resetModal;
}
async function signupModal() {
  let br = [];
  try { br = (await api('publicConfig')).branches || []; } catch (e) { toast(e.message); return; }
  openModal(`<div class="eyebrow">JOIN</div><h2 style="margin:4px 0 4px">파트너 회원가입</h2>
    <p class="sub" style="font-size:12.5px;margin-bottom:14px">가입 신청 후 시오레 담당자가 승인하면 이용할 수 있어요.</p>
    <form id="sf" class="grid" style="gap:10px">
      <label class="f">아이디<input id="s_id" placeholder="영문 소문자·숫자 4~20자" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <div class="grid g2" style="gap:10px">
        <label class="f">비밀번호<input id="s_pw" type="password" placeholder="영문+숫자 8자 이상" autocomplete="new-password"></label>
        <label class="f">비밀번호 확인<input id="s_pw2" type="password" autocomplete="new-password"></label>
      </div>
      <div class="grid g2" style="gap:10px">
        <label class="f">이름<input id="s_nm" autocomplete="name"></label>
        <label class="f">연락처<input id="s_ph" type="tel" placeholder="010-0000-0000" autocomplete="tel"></label>
      </div>
      <label class="f">이메일 <span class="muted" style="font-weight:400">(선택)</span><input id="s_em" type="email" autocomplete="email"></label>
      <label class="f">세금계산서 받을 이메일 <span class="muted" style="font-weight:400" id="s_ivh">(지점은 선택)</span><input id="s_iv" type="email" placeholder="예: tax@moodcollect.com"></label>
      ${fileField('s_bz', '사업자등록증 <span class="muted" style="font-weight:400" id="s_bzh">(지점은 선택)</span>', '사진 또는 PDF (5MB 이하)')}
      <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;color:var(--sub)">소속
        <div class="chips" id="s_org"><span class="chip on" data-v="BRANCH">지점</span><span class="chip" data-v="HQ">무드컬렉트 본사</span></div>
      </div>
      <label class="f" id="s_brw">지점 선택
        <select id="s_br">${br.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}<option value="__etc">목록에 없어요 (직접 입력)</option></select>
      </label>
      <label class="f" id="s_bnw" ${br.length ? 'hidden' : ''}>지점명<input id="s_bn" placeholder="예: 성수점"></label>
      <label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--sub);line-height:1.5"><input type="checkbox" id="s_ag" style="margin-top:3px">
        <span>입력한 이름·연락처·이메일과 사업자등록증은 시오레와의 거래(발주·정산·세금계산서 발행) 관리와 연락 목적으로만 사용되는 것에 동의해요.</span></label>
      <div class="row" style="justify-content:flex-end;margin-top:6px"><button type="button" class="btn sec" id="mx">닫기</button><button class="btn" type="submit">가입 신청</button></div>
    </form>`, m => {
    let org = 'BRANCH';
    if (!br.length) $('#s_br', m).value = '__etc';
    $('#s_org', m).onclick = e => { const c = e.target.closest('.chip'); if (!c) return; org = c.dataset.v; $$('#s_org .chip', m).forEach(x => x.classList.toggle('on', x === c)); $('#s_brw', m).hidden = org === 'HQ' || !br.length; $('#s_bnw', m).hidden = org === 'HQ' || $('#s_br', m).value !== '__etc'; $('#s_ivh', m).textContent = org === 'HQ' ? '(필수)' : '(지점은 선택)'; $('#s_bzh', m).textContent = org === 'HQ' ? '(필수)' : '(지점은 선택)'; };
    bindFileField(m, 's_bz');
    $('#s_br', m).onchange = () => { $('#s_bnw', m).hidden = $('#s_br', m).value !== '__etc'; };
    $('#mx', m).onclick = closeModal;
    $('#sf', m).onsubmit = async e => {
      e.preventDefault();
      const v = k => $('#' + k, m).value.trim();
      if (!/^[a-z0-9._-]{4,20}$/.test(v('s_id').toLowerCase())) return toast('아이디는 영문 소문자·숫자 4~20자로 만들어 주세요');
      if ($('#s_pw', m).value.length < 8 || !/[A-Za-z]/.test($('#s_pw', m).value) || !/\d/.test($('#s_pw', m).value)) return toast('비밀번호는 영문과 숫자를 섞어 8자 이상으로 정해 주세요');
      if ($('#s_pw', m).value !== $('#s_pw2', m).value) return toast('비밀번호 확인이 일치하지 않아요');
      if (!v('s_nm') || !v('s_ph')) return toast('이름과 연락처를 입력해 주세요');
      if (v('s_iv') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('s_iv'))) return toast('계산서 받을 이메일 형식을 확인해 주세요');
      if (org === 'HQ' && !v('s_iv')) return toast('본사 담당자는 계산서 받을 이메일을 입력해 주세요');
      if (org === 'HQ' && !$('#s_bz', m).files[0]) return toast('본사 담당자는 사업자등록증을 첨부해 주세요');
      if (!$('#s_ag', m).checked) return toast('정보 이용 동의에 체크해 주세요');
      const sel = $('#s_br', m).value;
      try {
        busy(true); let bizFile = null; try { bizFile = await readBizFile($('#s_bz', m).files[0]); } finally { busy(false); }
        await api('signup', { id: v('s_id').toLowerCase(), pw: $('#s_pw', m).value, name: v('s_nm'), phone: v('s_ph'), email: v('s_em'), invoiceEmail: v('s_iv'), bizFile, orgType: org,
          branchId: org === 'HQ' || sel === '__etc' ? '' : sel, branchName: org === 'HQ' ? '' : (sel === '__etc' ? v('s_bn') : '') });
        openModal(`<div style="text-align:center;padding:10px 4px"><div style="font-size:40px">🎉</div><h2 style="margin:8px 0">가입 신청을 보냈어요</h2>
          <p class="sub" style="font-size:13px">시오레 담당자가 승인하면 같은 아이디·비밀번호로 로그인할 수 있어요.<br>승인 전에 로그인하면 대기 화면이 보여요.</p>
          <button class="btn" style="margin-top:16px" id="mx">확인</button></div>`, mm => { $('#mx', mm).onclick = closeModal; });
      } catch (err) { toast(err.message); }
    };
  });
}
function resetModal() {
  openModal(`<h2>비밀번호 찾기</h2><p class="sub" style="font-size:12.5px;margin:6px 0 14px">아이디와 가입할 때 쓴 연락처 끝 4자리를 넣으면, 시오레 담당자에게 초기화 요청이 가요. 담당자가 임시 비밀번호를 알려드려요.</p>
    <form id="rf2" class="grid" style="gap:10px"><label class="f">아이디<input id="r_id" autocapitalize="off"></label><label class="f">연락처 끝 4자리<input id="r_p4" inputmode="numeric" maxlength="4"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn sec" id="mx">닫기</button><button class="btn">요청 보내기</button></div></form>`, m => {
    $('#mx', m).onclick = closeModal;
    $('#rf2', m).onsubmit = async e => { e.preventDefault(); try { const j = await api('requestReset', { id: $('#r_id', m).value.trim(), phone4: $('#r_p4', m).value.trim() }); closeModal(); toast(j.message); } catch (err) { toast(err.message); } };
  });
}

/* ---------- header / nav ---------- */
const FABRIC = ['#B5342B', '#C0561F', '#C98F2A', '#6E7A3E', '#2E7D78', '#2C5A8A', '#5B3A6E', '#C24A6E', '#8C6A4F', '#3E4A5C', '#D7A9A0', '#A8B89A', '#E0C77A', '#7FA7B8'];
function headerView(withNav) {
  const me = S.me || {};
  const pages = withNav ? PAGES() : [];
  return `<header class="hero"><div class="rail"></div><div class="fabrics">${FABRIC.map(c => `<div class="fb" style="background-color:${c}"></div>`).join('')}</div>
    <div class="who"><span class="nm">${esc(me.name || '')}${me.orgName ? ' · ' + esc(me.orgName) : ''}</span><span class="role ${isAdmin() ? 'admin' : 'partner'}">${isAdmin() ? 'ADMIN' : 'PARTNER'}</span>${S.me ? '<button type="button" class="lo" id="lo">로그아웃</button>' : ''}</div>
    <div class="hero-in"><div class="lk"><span class="mc">Mood Collect</span><span class="x">×</span><span class="si">SIORÉ</span></div><div class="hub">B2B PARTNER MALL</div></div></header>
    ${withNav ? `<nav class="nav"><div class="nav-in">${pages.map((p, i) => `<a data-go="${p.id}" class="${S.page === p.id ? 'on' : ''}" style="--c:${['#B5342B', '#C0561F', '#9A7019', '#5F6B32', '#2E7D78', '#2C5A8A', '#5B3A6E', '#C24A6E'][i % 8]}">${p.label}${p.badge ? `<span class="badge">${p.badge}</span>` : ''}</a>`).join('')}</div></nav>` : ''}`;
}
function bindHeader() { $$('[data-go]').forEach(a => a.onclick = () => go(a.dataset.go)); }

function PAGES() {
  if (isAdmin()) {
    const nOrd = S.orders.filter(o => o.status === '접수대기').length;
    const nUsr = S.users.filter(u => u.status === 'pending' || u.resetRequested).length;
    const nPay = S.payments.filter(p => p.status === '확인대기').length;
    const nSal = S.sales.filter(s => s.status !== '확정').length;
    return [
      { id: 'home', label: '대시보드', view: adminHome, bind: bindCommon },
      { id: 'aorders', label: '발주 처리', badge: nOrd, view: adminOrders, bind: bindAdminOrders },
      { id: 'asettle', label: '월 정산', badge: nSal, view: adminSettle, bind: bindAdminSettle },
      { id: 'apay', label: '입금 확인', badge: nPay, view: adminPay, bind: bindAdminPay },
      { id: 'members', label: '회원 관리', badge: nUsr, view: membersView, bind: bindMembers },
      { id: 'setup', label: '거래 설정', view: setupView, bind: bindSetup },
      { id: 'me', label: '내 정보', view: meView, bind: bindMe }
    ];
  }
  return [
    { id: 'home', label: '대시보드', view: partnerHome, bind: bindPartnerHome },
    { id: 'order', label: '발주·재고', view: orderView, bind: bindOrder },
    { id: 'sales', label: '월 판매 입력', view: salesView, bind: bindSales },
    { id: 'settle', label: '정산·입금', view: settleView, bind: bindSettle },
    { id: 'me', label: '내 정보', view: meView, bind: bindMe }
  ];
}
function bindCommon() { $$('[data-goto]').forEach(b => b.onclick = () => go(b.dataset.goto)); }

/* ---------- gates ---------- */
function pendingView() {
  const me = S.me;
  const st = me.status;
  return `<div class="gate"><div class="card" style="text-align:center">
    <div style="font-size:38px">${st === 'pending' ? '⏳' : '🔒'}</div>
    <h2 style="margin:8px 0">${st === 'pending' ? '승인을 기다리고 있어요' : '이용할 수 없는 계정이에요'}</h2>
    <p class="sub" style="font-size:13px">${st === 'pending' ? `${esc(me.name)}님(${esc(me.orgName)})의 가입 신청이 시오레 담당자에게 전달됐어요.<br>승인되면 발주·정산 메뉴가 열려요.` : '시오레 담당자에게 문의해 주세요.'}</p>
    <div class="row" style="justify-content:center;margin-top:18px"><button class="btn" id="rf">승인됐는지 확인</button><button class="btn sec" id="lo">로그아웃</button></div>
  </div></div>`;
}
function pwGateView() {
  return `<div class="gate"><div class="card">
    <div class="eyebrow">SECURITY</div><h2 style="margin:4px 0 6px">새 비밀번호를 정해 주세요</h2>
    <p class="sub" style="font-size:12.5px;margin-bottom:14px">임시 비밀번호로 로그인했어요. 본인만 아는 비밀번호로 바꾸면 바로 이용할 수 있어요.</p>
    <form id="pg" class="grid" style="gap:10px">
      <label class="f">임시(현재) 비밀번호<input type="password" id="g_old" autocomplete="current-password"></label>
      <label class="f">새 비밀번호<input type="password" id="g_new" placeholder="영문+숫자 8자 이상" autocomplete="new-password"></label>
      <label class="f">새 비밀번호 확인<input type="password" id="g_new2" autocomplete="new-password"></label>
      <div class="row" style="justify-content:flex-end;margin-top:4px"><button type="button" class="btn sec" id="lo">로그아웃</button><button class="btn">비밀번호 변경</button></div>
    </form></div></div>`;
}
function bindPwGate() {
  $('#pg').onsubmit = async e => {
    e.preventDefault();
    if ($('#g_new').value !== $('#g_new2').value) return toast('새 비밀번호 확인이 일치하지 않아요');
    try { await api('changePassword', { oldPw: $('#g_old').value, newPw: $('#g_new').value }); toast('비밀번호를 바꿨어요'); await load(); }
    catch (err) { if (err.message !== '__auth') toast(err.message); }
  };
}
document.addEventListener('click', e => { if (e.target && e.target.id === 'lo') logout(); });

/* ---------- shared calcs ---------- */
function branchStats(bid) {
  const os = S.orders.filter(o => o.branchId === bid && o.status !== '취소' && o.status !== '반려');
  const shipped = os.filter(STOCKED);
  const ss = S.sales.filter(s => s.branchId === bid);
  const cm = ym();
  return {
    orderedThisMonth: os.filter(o => monthOf(o.createdAt) === cm && !String(o.orderId).startsWith('S')).reduce((a, o) => a + Number(o.qty || 0), 0),
    shippedTotal: shipped.reduce((a, o) => a + Number(o.qty || 0), 0),
    shippedThisMonth: shipped.filter(o => monthOf(o.shipDate || o.updatedAt) === cm).reduce((a, o) => a + Number(o.qty || 0), 0),
    soldTotal: ss.reduce((a, s) => a + Number(s.qty || 0), 0),
    lastSales: ss[0],
    open: os.filter(o => OPEN.includes(o.status)).length
  };
}
function welcome(sub) {
  return `<div class="welcome"><div class="wt"><div class="k">MOOD COLLECT × SIORÉ</div><h1>좋은 컬러는 <em>건강한 피부</em> 위에서 완성됩니다</h1><p>${sub}</p></div><div class="wi"></div></div>`;
}
function branchTable(list) {
  if (!list.length) return `<div class="empty">등록된 지점이 없어요${isAdmin() ? ' · 거래 설정에서 지점을 추가해 주세요' : ''}</div>`;
  return `<div class="tbl-wrap"><table class="resp"><thead><tr><th>지점</th><th class="n">이번 달 발주</th><th class="n">출고 누계</th><th class="n">판매 누계</th><th class="n">예상 재고</th><th>최근 판매 입력</th></tr></thead><tbody>
    ${list.map(b => { const s = branchStats(b.id); const stock = s.shippedTotal - s.soldTotal; return `<tr><td data-l="지점"><b>${esc(b.name)}</b></td><td class="n" data-l="이번 달 발주">${won(s.orderedThisMonth)}</td><td class="n" data-l="출고 누계">${won(s.shippedTotal)}</td><td class="n" data-l="판매 누계">${won(s.soldTotal)}</td><td class="n" data-l="예상 재고"><b style="color:${stock < 5 ? 'var(--bad)' : 'inherit'}">${won(stock)}</b></td><td data-l="최근 판매 입력">${s.lastSales ? `${esc(s.lastSales.month)} ${pill(s.lastSales.status)}` : '<span class="muted">없음</span>'}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
function stockOf(bid) {
  const st = {};
  S.orders.filter(o => o.branchId === bid && STOCKED(o)).forEach(o => Object.entries(o.items || {}).forEach(([k, q]) => st[k] = (st[k] || 0) + Number(q || 0)));
  S.sales.filter(x => x.branchId === bid).forEach(x => Object.entries(x.items || {}).forEach(([k, q]) => st[k] = (st[k] || 0) - Number(q || 0)));
  return st;
}
function stockTable(list) {
  const ps = products();
  if (!list.length || !ps.length) return '<div class="empty">표시할 재고가 없어요</div>';
  const short = n => esc(String(n).replace(/^NMN /, '').replace(/^데일리 릴리프 /, ''));
  const note = '<p class="muted" style="font-size:11.5px;margin-top:6px">출고(배송) 누계 − 판매 입력 누계 기준 예상 재고예요. 빨간 숫자는 판매가 입고보다 많다는 뜻이라 확인이 필요해요.</p>';
  if (list.length === 1) { const st = stockOf(list[0].id); return `<div class="tbl-wrap"><table><thead><tr><th>제품 (${esc(list[0].name)})</th><th class="n">예상 재고</th></tr></thead><tbody>${ps.map(p => { const v = st[p.sku] || 0; return `<tr><td><div class="sku"><span class="dot ${p.line === 'RELIEF' ? 'd-rel' : 'd-nmn'}"></span>${esc(p.name)}</div></td><td class="n" style="${v < 0 ? 'color:var(--bad);font-weight:700' : ''}">${won(v)}</td></tr>`; }).join('')}</tbody></table></div>${note}`; }
  return `<div class="tbl-wrap"><table><thead><tr><th>지점</th>${ps.map(p => `<th class="n" title="${esc(p.name)}"><span class="dot ${p.line === 'RELIEF' ? 'd-rel' : 'd-nmn'}" style="display:inline-block;margin-right:4px"></span>${short(p.name)}</th>`).join('')}<th class="n">합계</th></tr></thead><tbody>
    ${list.map(b => { const st = stockOf(b.id); const tot = ps.reduce((a, p) => a + (st[p.sku] || 0), 0); return `<tr><td style="white-space:nowrap"><b>${esc(b.name)}</b></td>${ps.map(p => { const v = st[p.sku] || 0; return `<td class="n" style="${v < 0 ? 'color:var(--bad);font-weight:700' : v === 0 ? 'color:var(--mute)' : ''}">${won(v)}</td>`; }).join('')}<td class="n"><b>${won(tot)}</b></td></tr>`; }).join('')}
  </tbody></table></div>${note}`;
}
function ordersTable(list, opt = {}) {
  if (!list.length) return `<div class="empty">${opt.empty || '발주 내역이 없어요'}</div>`;
  return `<div class="tbl-wrap"><table class="resp"><thead><tr><th>주문일</th><th>지점</th><th>품목</th><th class="n">수량</th><th class="n">금액</th><th>희망일</th><th>상태</th><th>송장</th>${opt.cancel ? '<th></th>' : ''}</tr></thead><tbody>
    ${list.map(o => `<tr><td data-l="주문일">${fmtDT(o.createdAt)}</td><td data-l="지점">${esc(o.branchName)}</td><td class="full" data-l="품목" style="max-width:320px">${itemsLine(o.items)}${o.memo ? `<div class="muted" style="font-size:12px">메모: ${esc(o.memo)}</div>` : ''}${o.adminNote ? `<div style="font-size:12px;color:var(--brown)">시오레: ${esc(o.adminNote)}</div>` : ''}</td>
      <td class="n" data-l="수량">${won(o.qty)}</td><td class="n" data-l="금액">${o.amount ? '₩' + won(o.amount) : '<span class="muted">-</span>'}</td><td data-l="희망일">${esc(fmtD(o.wantDate)) || '-'}</td><td data-l="상태">${pill(o.status)}</td>
      <td data-l="송장">${o.tracking ? esc(o.tracking) + (o.shipDate ? `<div class="muted" style="font-size:11.5px">${fmtD(o.shipDate)} 출고</div>` : '') : '<span class="muted">-</span>'}</td>
      ${opt.cancel ? `<td data-l="">${o.status === '접수대기' ? `<button class="btn sec sm" data-cancel="${esc(o.orderId)}">취소</button>` : ''}</td>` : ''}</tr>`).join('')}
  </tbody></table></div>`;
}

/* ---------- 12/14 화면 개편 (시안 A·B·C·D) ---------- */
const LCOL = { N: '#C98A6E', R: '#7FA3BD' };
const lineOf = p => (p.line === 'RELIEF' ? 'R' : 'N');
const BCOL = ['#8F4A35', '#C98A6E', '#2C5A78', '#7FA3BD', '#B9A79C', '#6E7A3E', '#5B3A6E'];
const myBranches = () => isAll() ? branches() : branches().filter(b => b.id === S.me.scope);
const settleMonth = () => new Date().getDate() <= 20 ? prevMonth() : ym();
const salesAmt = s => Number(s.status === '확정' ? (s.confirmedAmount || s.amount) : s.amount) || 0;
const shortName = n => String(n || '').replace(/^NMN /, '').replace(/^데일리 릴리프 /, '').replace(/^하이드로 /, '');
const mLabel = m => `${Number(String(m).slice(5, 7))}월`;
function lastMonths(n) { const out = [], d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setMonth(d.getMonth() - i); out.push(ym(x)); } return out; }
function loadImgs() {
  if (S.imgTried) return; S.imgTried = true;
  api('productImages', {}, { silent: true }).then(j => { S.img = j.images || {}; if (S.me) render(); }).catch(() => {});
}
function pimg(sku, cls) {
  const p = prod(sku), src = S.img && S.img[sku];
  return src ? `<img class="${cls}" src="${esc(src)}" alt="">` : `<div class="${cls} ph" style="--lc:${LCOL[lineOf(p)]}"><span>${esc(shortName(p.name).slice(0, 2))}</span></div>`;
}
function stockSum(list) { const t = {}; list.forEach(b => Object.entries(stockOf(b.id)).forEach(([k, v]) => t[k] = (t[k] || 0) + v)); return t; }
function inQty(m, list, sku) { return S.orders.filter(o => list.some(b => b.id === o.branchId) && STOCKED(o) && monthOf(o.stockDate || o.shipDate || o.updatedAt) === m).reduce((a, o) => a + (sku ? Number((o.items || {})[sku] || 0) : Number(o.qty || 0)), 0); }
function soldQty(m, list, sku) { return S.sales.filter(s => s.month === m && list.some(b => b.id === s.branchId)).reduce((a, s) => a + (sku ? Number((s.items || {})[sku] || 0) : Number(s.qty || 0)), 0); }
function cumIn(list, sku) { return S.orders.filter(o => list.some(b => b.id === o.branchId) && STOCKED(o)).reduce((a, o) => a + Number((o.items || {})[sku] || 0), 0); }
function cumSold(list, sku) { return S.sales.filter(s => list.some(b => b.id === s.branchId)).reduce((a, s) => a + Number((s.items || {})[sku] || 0), 0); }

function barChart(months, series, opt = {}) {
  // series: [{name,color,vals[]}] ; opt.stack
  const W = 600, H = 230, base = 196, top = 22;
  const tot = months.map((_, i) => opt.stack ? series.reduce((a, s) => a + s.vals[i], 0) : Math.max(...series.map(s => s.vals[i])));
  const mx = Math.max(4, ...tot) * 1.12, sc = v => v / mx * (base - top);
  const step = (W - 40) / months.length;
  let g = [0, .5, 1].map(f => `<line x1="30" x2="${W - 6}" y1="${base - f * (base - top) / 1.12}" y2="${base - f * (base - top) / 1.12}" stroke="#EEE6E0"/>`).join('');
  months.forEach((m, i) => {
    const cx = 34 + step * i + step / 2;
    if (opt.stack) {
      let y = base; const bw = Math.min(46, step * .5);
      series.forEach(s => { const h = sc(s.vals[i]); if (h > 0) { y -= h; g += `<rect x="${cx - bw / 2}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" fill="${s.color}"/>`; } });
      if (tot[i]) g += `<text x="${cx}" y="${(y - 6).toFixed(0)}" text-anchor="middle" font-size="12" font-weight="700" fill="#1F1B19">${won(tot[i])}</text>`;
    } else {
      const bw = Math.min(26, step * .26), n = series.length;
      series.forEach((s, k) => { const h = sc(s.vals[i]), x = cx - (n * bw + (n - 1) * 4) / 2 + k * (bw + 4); g += `<rect x="${x}" y="${(base - h).toFixed(1)}" width="${bw}" height="${Math.max(h, 0).toFixed(1)}" rx="4" fill="${s.color}"/>`; if (s.vals[i]) g += `<text x="${x + bw / 2}" y="${(base - h - 5).toFixed(0)}" text-anchor="middle" font-size="10.5" fill="#5E524D">${won(s.vals[i])}</text>`; });
    }
    g += `<text x="${cx}" y="${base + 20}" text-anchor="middle" font-size="12" fill="#8A7F79">${mLabel(m)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="chart">${g}</svg>`;
}
function legend(series) { return `<div class="lgd">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`; }
function donut(parts) {
  const tot = parts.reduce((a, p) => a + p.v, 0);
  if (!tot) return '<div class="empty">아직 판매 입력이 없어요</div>';
  let a0 = 0, segs = '';
  parts.filter(p => p.v > 0).forEach(p => {
    const a1 = a0 + p.v / tot * 2 * Math.PI;
    if (p.v === tot) segs += `<circle cx="90" cy="90" r="70" stroke="${p.color}" stroke-width="26" fill="none"/>`;
    else { const P = a => [90 + 70 * Math.sin(a), 90 - 70 * Math.cos(a)]; const [x0, y0] = P(a0), [x1, y1] = P(a1); segs += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A70 70 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${p.color}" stroke-width="26" fill="none"/>`; }
    a0 = a1;
  });
  return `<div class="donut"><svg viewBox="0 0 180 180" width="150">${segs}<text x="90" y="90" text-anchor="middle" font-size="24" font-weight="800">${won(tot)}</text><text x="90" y="108" text-anchor="middle" font-size="11" fill="#8A7F79">개 판매</text></svg>
    <div class="dl">${parts.map(p => `<div><i style="background:${p.color}"></i>${esc(p.name)}<span class="sp"></span><b>${won(p.v)}개</b><em>${tot ? Math.round(p.v / tot * 100) : 0}%</em></div>`).join('')}</div></div>`;
}

/* ===== 시안 A : 업체 대시보드 ===== */
function partnerHome() {
  loadImgs();
  const list = myBranches(), sm = settleMonth();
  const ss = S.sales.filter(s => s.month === sm && list.some(b => b.id === s.branchId));
  const amt = ss.reduce((a, s) => a + salesAmt(s), 0);
  const due = (ss.find(s => s.dueDate) || {}).dueDate;
  const st = stockSum(list), totStock = Object.values(st).reduce((a, v) => a + v, 0);
  const open = S.orders.filter(o => OPEN.includes(o.status));
  const notice = setting('notice');
  const kpi = [[`${mLabel(sm)} 판매`, won(soldQty(sm, list)), ss.length ? `개 · ${ss.length}/${list.length}개 지점 입력` : '개 · 아직 입력 전'],
    ['정산 예정 금액', '₩' + won(amt), `VAT 포함${due ? ' · ' + fmtD(due) + ' 입금' : ''}`],
    ['매장 재고', won(totStock), `개 · ${list.length > 1 ? list.length + '개 지점 합계' : esc(brName(list[0] && list[0].id))}`],
    ['진행 중 발주', open.length + '건', open.length ? open.slice(0, 2).map(o => esc(o.status)).join(' · ') : '없음']];
  const months = lastMonths(6);
  const fb = S.f.hb && list.some(b => b.id === S.f.hb) ? [list.find(b => b.id === S.f.hb)] : list;
  return `<div class="dhero"><div class="ia"></div><div class="ib"></div><div class="sh"></div>
    <div class="in"><div class="k">${esc(String(ym()).replace('-', '. '))} · MOOD COLLECT × SIORÉ</div><h1>좋은 컬러는 <em>건강한 피부</em> 위에서 완성됩니다</h1>
    <div class="gk">${kpi.map(([a, b, c]) => `<div><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('')}</div></div></div>
  ${notice ? `<div class="note" style="margin-bottom:14px">📢 ${esc(notice)}</div>` : ''}
  <div class="grid dash2" style="margin-bottom:16px">
    <div class="card"><div class="row"><h2>월별 입고 · 판매 흐름</h2><span class="sp"></span>${legend([{ name: '입고', color: '#E2C2B4' }, { name: '판매', color: '#8F4A35' }])}</div>
      ${barChart(months, [{ name: '입고', color: '#E2C2B4', vals: months.map(m => inQty(m, list)) }, { name: '판매', color: '#8F4A35', vals: months.map(m => soldQty(m, list)) }])}</div>
    ${list.length > 1 ? `<div class="card"><h2>지점별 판매 비중</h2><div class="sub" style="margin-bottom:6px">${mLabel(sm)} 판매 수량 기준</div>${donut(list.map((b, i) => ({ name: b.name, color: BCOL[i % BCOL.length], v: soldQty(sm, [b]) })))}</div>`
      : `<div class="card"><div class="row" style="margin-bottom:6px"><h2>진행 중 발주</h2><span class="sp"></span><button class="btn sec sm" data-goto="order">발주·재고</button></div>${open.length ? open.slice(0, 4).map(o => `<div class="mini"><div><b>${fmtD(o.createdAt)}</b> ${itemsLine(o.items)}</div>${pill(o.status)}</div>`).join('') : '<div class="empty">진행 중인 발주가 없어요</div>'}</div>`}
  </div>
  <div class="row" style="margin-bottom:10px;flex-wrap:wrap"><h2>제품별 매장 재고</h2><span class="sub">${fb.length > 1 ? '전 지점 합계' : esc(fb[0] ? fb[0].name : '')} · 5개 미만은 빨간색</span><span class="sp"></span>
    ${list.length > 1 ? `<div class="chips" id="hb"><span class="chip ${fb.length > 1 ? 'on' : ''}" data-v="">전체</span>${list.map(b => `<span class="chip ${fb.length === 1 && fb[0].id === b.id ? 'on' : ''}" data-v="${esc(b.id)}">${esc(b.name)}</span>`).join('')}</div>` : ''}</div>
  <div class="pcards">${products().map(p => { const left = Object.entries(stockSum(fb)).reduce((a, [k, v]) => k === p.sku ? v : a, 0), rec = cumIn(fb, p.sku), sold = cumSold(fb, p.sku), lc = LCOL[lineOf(p)], low = left < 5;
    return `<div class="pc">${pimg(p.sku, 'pi')}${low && rec ? '<span class="pill p-bad lowb">재고 부족</span>' : ''}<div class="pb"><div class="ln" style="color:${lc}">${lineOf(p) === 'R' ? 'DAILY RELIEF' : 'NMN'}</div><div class="nm">${esc(shortName(p.name))}</div>
      <div class="row st"><span>재고 <b style="color:${low ? 'var(--bad)' : 'var(--ok)'}">${won(left)}</b></span><span class="sp"></span><span>판매 ${won(sold)} / 입고 ${won(rec)}</span></div>
      <div class="bar"><i style="width:${rec ? Math.max(0, Math.min(100, left / rec * 100)) : 0}%;background:${lc}"></i></div></div></div>`; }).join('')}</div>`;
}
function bindPartnerHome() {
  bindCommon();
  $('#hb') && ($('#hb').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; S.f.hb = c.dataset.v; render(); });
}

/* ===== 시안 B : 관리자 대시보드 ===== */
function adminHome() {
  loadImgs();
  const list = branches(), sm = settleMonth(), pm = (() => { const d = new Date(sm + '-01'); d.setMonth(d.getMonth() - 1); return ym(d); })();
  const q = soldQty(sm, list), qp = soldQty(pm, list);
  const ss = S.sales.filter(s => s.month === sm), amt = ss.reduce((a, s) => a + salesAmt(s), 0);
  const due = (ss.find(s => s.dueDate) || {}).dueDate;
  const st = stockSum(list), tot = Object.values(st).reduce((a, v) => a + v, 0);
  const lowN = products().filter(p => list.some(b => (stockOf(b.id)[p.sku] || 0) <= 1)).length;
  const confAll = S.sales.filter(s => s.status === '확정').reduce((a, s) => a + salesAmt(s), 0);
  const paidAll = S.payments.filter(p => p.status === '확인').reduce((a, p) => a + Number(p.amount || 0), 0);
  const waitO = S.orders.filter(o => o.status === '접수대기').length, waitU = S.users.filter(u => u.status === 'pending').length, waitP = S.payments.filter(p => p.status === '확인대기').length;
  const todo = [[waitO, '처리할 발주', 'aorders'], [waitU, '가입 승인 대기', 'members'], [waitP, '입금 확인 대기', 'apay']].filter(x => x[0]);
  const months = lastMonths(6);
  const ser = list.map((b, i) => ({ name: b.name, color: BCOL[i % BCOL.length], vals: months.map(m => soldQty(m, [b])) }));
  const rank = list.map((b, i) => ({ b, c: BCOL[i % BCOL.length], q: soldQty(sm, [b]), a: S.sales.filter(s => s.month === sm && s.branchId === b.id).reduce((x, s) => x + salesAmt(s), 0) })).sort((x, y) => y.q - x.q);
  const mxq = Math.max(1, ...rank.map(r => r.q));
  const ps = products();
  const hcls = v => v <= 1 ? 'h-bad' : v <= 3 ? 'h-wa' : 'h-ok';
  return `${todo.length ? `<div class="todo">${todo.map(([n, l, g]) => `<span data-goto="${g}"><b>${n}</b>${l} →</span>`).join('')}</div>` : ''}
  <div class="grid g4" style="margin-bottom:16px">
    <div class="card kpi br"><div class="l">${mLabel(sm)} 판매</div><div class="v">${won(q)}개</div><div class="s">${qp ? `전월 대비 ${q >= qp ? '+' : ''}${Math.round((q - qp) / qp * 100)}%` : `${ss.length}/${list.length}개 지점 입력`}</div></div>
    <div class="card kpi bl"><div class="l">정산 예정</div><div class="v">₩${won(amt)}</div><div class="s">${due ? fmtD(due) + ' 입금 기한' : 'VAT 포함'}</div></div>
    <div class="card kpi ok"><div class="l">매장 재고</div><div class="v">${won(tot)}개</div><div class="s">${lowN ? `부족 SKU ${lowN}개` : '부족 없음'}</div></div>
    <div class="card kpi wa" data-goto="asettle" style="cursor:pointer"><div class="l">미수금</div><div class="v">₩${won(Math.max(0, confAll - paidAll))}</div><div class="s">확정 정산 − 확인 입금</div></div>
  </div>
  <div class="grid dash2" style="margin-bottom:16px">
    <div class="card"><div class="row" style="flex-wrap:wrap"><h2>월별 판매 수량 · 지점별</h2><span class="sp"></span>${legend(ser)}</div>${barChart(months, ser, { stack: true })}</div>
    <div class="card"><h2>지점 순위 <span class="sub">${mLabel(sm)} 판매</span></h2>${rank.map(r => `<div class="rk"><div class="row"><b>${esc(r.b.name)}</b><span class="sp"></span><span class="sub">${won(r.q)}개 ·</span><b>₩${won(r.a)}</b></div><div class="bar"><i style="width:${r.q / mxq * 100}%;background:${r.c}"></i></div></div>`).join('')}</div>
  </div>
  <div class="card"><div class="row" style="margin-bottom:8px;flex-wrap:wrap"><h2>지점 × 제품 재고</h2><span class="sp"></span><span class="pill p-bad">1개 이하</span><span class="pill p-wait">2~3개</span><span class="pill p-ok">4개 이상</span><button class="btn sec sm" data-goto="aorders">출고 등록</button></div>
    <div class="tbl-wrap"><table class="heat"><thead><tr><th>지점</th>${ps.map(p => `<th title="${esc(p.name)}">${pimg(p.sku, 'hi')}${esc(shortName(p.name).split(' ').slice(-2).join(''))}</th>`).join('')}<th class="n">합계</th></tr></thead><tbody>
    ${list.map(b => { const s = stockOf(b.id); return `<tr><td><b>${esc(b.name)}</b></td>${ps.map(p => { const v = s[p.sku] || 0; return `<td class="${hcls(v)}">${won(v)}</td>`; }).join('')}<td class="n"><b>${won(ps.reduce((a, p) => a + (s[p.sku] || 0), 0))}</b></td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}

/* ===== 시안 C : 발주·재고 ===== */
function branchCards(id, cur) {
  const list = myBranches(), sm = settleMonth();
  if (list.length <= 1) return `<div class="note bl">지점: <b>${esc(brName(cur))}</b></div>`;
  return `<div class="bcards" id="${id}">${list.map(b => { const t = Object.values(stockOf(b.id)).reduce((a, v) => a + v, 0), done = S.sales.some(s => s.month === sm && s.branchId === b.id);
    return `<div class="bc ${cur === b.id ? 'on' : ''}" data-v="${esc(b.id)}"><b>${esc(b.name)}</b><span>재고 ${won(t)}개 · ${mLabel(sm)} 판매 ${done ? '입력완료' : '미입력'}</span></div>`; }).join('')}</div>`;
}
function steps(labels, cur) {
  return `<div class="steps">${labels.map((t, i) => `<div class="${i <= cur ? 'on' : ''}"><i>${i + 1}</i><b>${t}</b></div>`).join('<span></span>')}</div>`;
}
function lineGroups(rowFn) {
  return ['N', 'R'].map(l => { const ps = products().filter(p => lineOf(p) === l); if (!ps.length) return '';
    return `<div class="lg"><div class="lh" style="--lc:${LCOL[l]}"><i></i><b>${l === 'R' ? 'DAILY RELIEF' : 'NMN'}</b><span>라인</span></div>${ps.map(rowFn).join('')}</div>`; }).join('');
}
function orderView() {
  loadImgs();
  const tab = S.f.otab || 'new';
  const tabs = `<div class="tabs"><span class="${tab === 'new' ? 'on' : ''}" data-tab="new">📦 발주하기</span><span class="${tab === 'list' ? 'on' : ''}" data-tab="list">📋 발주 내역${S.orders.filter(o => OPEN.includes(o.status)).length ? ` <em>${S.orders.filter(o => OPEN.includes(o.status)).length}</em>` : ''}</span></div>`;
  if (tab === 'list') return tabs + `<div class="card">${ordersTable(S.orders.slice(0, 40), { cancel: true })}<p class="muted" style="font-size:12px;margin-top:8px">접수대기 상태일 때만 직접 취소할 수 있어요.</p></div>`;
  const myBr = myBranches();
  if (!S.f.obr || !myBr.find(b => b.id === S.f.obr)) S.f.obr = (myBr[0] || {}).id;
  if (!myBr.length) return tabs + `<div class="note">아직 지점이 연결되지 않았어요. 시오레 담당자에게 문의해 주세요.</div>`;
  const stock = stockOf(S.f.obr), qty = qtyOf(S.cart);
  return `${tabs}<div class="card" style="margin-bottom:14px">${steps(['지점 선택', '수량 입력', '확인 후 발주'], qty ? 1 : 0)}
    <div class="lbl">① 받을 지점${myBr.length > 1 ? ' — 눌러서 바꿀 수 있어요' : ''}</div>${branchCards('obr', S.f.obr)}</div>
  <div class="grid ordg">
    <div class="card"><div class="lbl">② 수량 입력 — 넣은 제품은 테두리가 강조돼요</div>
      ${lineGroups(p => { const q = S.cart[p.sku] || 0, s = stock[p.sku] || 0;
        return `<div class="prow2 ${q ? 'on' : ''}" style="--lc:${LCOL[lineOf(p)]}" data-row="${esc(p.sku)}">${pimg(p.sku, 'ri')}<div class="pn"><b>${esc(shortName(p.name))}</b><span>${p.supply ? '공급가 ₩' + won(p.supply) + ' · ' : ''}현재 재고 <b style="color:${s < 3 ? 'var(--bad)' : 'inherit'}">${won(s)}개</b></span></div>
          <div class="qty"><button type="button" data-dec="${esc(p.sku)}">−</button><input inputmode="numeric" data-q="${esc(p.sku)}" value="${q || ''}" placeholder="0"><button type="button" data-inc="${esc(p.sku)}">＋</button></div>
          <div class="la" data-la="${esc(p.sku)}">${q && p.supply ? '₩' + won(q * p.supply) : '-'}</div></div>`; })}
    </div>
    <div class="osum"><div class="t">③ 발주 요약 · ${esc(brName(S.f.obr))}</div><div id="osl"></div>
      <div class="tot"><span>총 <b id="sq">0</b>개</span><span class="sp"></span><b id="sa" style="font-size:20px"></b></div><div class="vat">VAT 별도</div>
      <label>희망 입고일 (선택)<input type="date" id="o_wd" data-keep="o_wd" min="${ymd()}"></label>
      <label>요청 메모 (선택)<input type="text" id="o_memo" data-keep="o_memo" placeholder="예: 테스터 함께 부탁드려요"></label>
      <div class="row" style="margin-top:12px;gap:8px"><button class="btn sec" id="oclr">비우기</button><button class="btn go" id="osub">발주하기 →</button></div></div>
  </div>`;
}
function bindOrder() {
  $$('[data-tab]').forEach(t => t.onclick = () => { S.f.otab = t.dataset.tab; render(); });
  bindOrders();
  if (!$('#osl')) return;
  const upd = () => {
    const q = qtyOf(S.cart), a = amountOf(S.cart);
    $('#sq').textContent = won(q); $('#sa').textContent = a ? '₩' + won(a) : '';
    $('#osl').innerHTML = Object.keys(S.cart).length ? Object.entries(S.cart).map(([s, n]) => `<div class="row"><span>${esc(shortName(prod(s).name))}</span><span class="sp"></span>${n}개</div>`).join('') : '<div class="e">아직 넣은 제품이 없어요</div>';
    $$('[data-row]').forEach(r => r.classList.toggle('on', !!S.cart[r.dataset.row]));
    $$('.steps>div').forEach((d, i) => d.classList.toggle('on', i <= (q ? 1 : 0)));
    $$('[data-la]').forEach(e => { const n = S.cart[e.dataset.la] || 0, p = prod(e.dataset.la); e.textContent = n && p.supply ? '₩' + won(n * p.supply) : '-'; });
  };
  const setQ = (sku, v) => { v = Math.max(0, Math.min(9999, Math.round(Number(v) || 0))); if (v) S.cart[sku] = v; else delete S.cart[sku]; const i = $(`[data-q="${CSS.escape(sku)}"]`); if (i && document.activeElement !== i) i.value = v || ''; upd(); };
  $$('[data-q]').forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, ''); setQ(i.dataset.q, i.value); });
  $$('[data-inc]').forEach(b => b.onclick = () => setQ(b.dataset.inc, (S.cart[b.dataset.inc] || 0) + 1));
  $$('[data-dec]').forEach(b => b.onclick = () => setQ(b.dataset.dec, (S.cart[b.dataset.dec] || 0) - 1));
  $('#obr') && ($('#obr').onclick = e => { const c = e.target.closest('.bc'); if (!c) return; S.f.obr = c.dataset.v; render(); });
  $('#oclr').onclick = () => { S.cart = {}; render(); };
  upd();
  $('#osub').onclick = () => {
    const items = Object.fromEntries(Object.entries(S.cart).filter(([, q]) => q > 0));
    if (!Object.keys(items).length) return toast('수량을 1개 이상 넣어 주세요');
    const wd = $('#o_wd').value, memo = $('#o_memo').value.trim();
    openModal(`<h2>이대로 발주할까요?</h2><p class="sub" style="font-size:12.5px;margin:6px 0 12px">받을 지점: <b>${esc(brName(S.f.obr))}</b>${wd ? ` · 희망 입고 ${esc(wd)}` : ''}</p>
      <div class="tbl-wrap"><table>${Object.entries(items).map(([s, q]) => `<tr><td>${esc(prod(s).name)}</td><td class="n">${q}개</td></tr>`).join('')}<tr><td><b>합계</b></td><td class="n"><b>${won(qtyOf(items))}개${amountOf(items) ? ' · ₩' + won(amountOf(items)) : ''}</b></td></tr></table></div>
      ${memo ? `<p class="sub" style="font-size:12.5px;margin-top:8px">메모: ${esc(memo)}</p>` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">수정할게요</button><button class="btn" id="mo">발주하기</button></div>`, m => {
      $('#mx', m).onclick = closeModal;
      $('#mo', m).onclick = async () => {
        $('#mo', m).disabled = true;
        const r = await act('placeOrder', { branchId: S.f.obr, items, wantDate: wd, memo });
        if (r) { S.cart = {}; openModal(`<div style="text-align:center;padding:8px"><div style="font-size:40px">📦</div><h2 style="margin:8px 0">발주가 접수됐어요</h2><p class="sub" style="font-size:13px">시오레 담당자에게 알림이 갔어요.<br>진행 상황은 발주 내역에서 볼 수 있어요.</p><div class="row" style="justify-content:center;margin-top:16px"><button class="btn" id="mo2">발주 내역 보기</button></div></div>`, mm => { $('#mo2', mm).onclick = () => { closeModal(); $$('main [data-keep]').forEach(i => i.value = ''); S.f.otab = 'list'; render(); }; }); }
        else $('#mo', m) && ($('#mo', m).disabled = false);
      };
    });
  };
}
function bindOrders() {
  $$('[data-cancel]').forEach(b => b.onclick = () => openModal(`<h2>발주를 취소할까요?</h2><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">아니요</button><button class="btn br" id="mo">취소하기</button></div>`, m => {
    $('#mx', m).onclick = closeModal; $('#mo', m).onclick = async () => { closeModal(); await act('cancelOrder', { orderId: b.dataset.cancel }, '발주를 취소했어요'); };
  }));
}

/* 월 판매 입력 (C와 같은 모양) */
function salesView() {
  loadImgs();
  const myBr = myBranches();
  if (!S.f.sm) S.f.sm = settleMonth();
  if (!S.f.sbr || !myBr.find(b => b.id === S.f.sbr)) S.f.sbr = (myBr[0] || {}).id;
  const rec = S.sales.find(s => s.month === S.f.sm && s.branchId === S.f.sbr);
  const locked = rec && rec.status === '확정';
  const stock = stockOf(S.f.sbr);
  return `<div class="card" style="margin-bottom:14px">${steps(['정산 월·지점 선택', '판매 수량 입력', '저장'], rec ? 2 : 0)}
    <div class="row" style="align-items:flex-end;gap:14px;flex-wrap:wrap"><label class="f" style="width:170px">정산 월<input type="month" id="smon" value="${esc(S.f.sm)}" max="${ym()}"></label><span class="sp"></span>${rec ? pill(rec.status) : '<span class="pill p-gray">미입력</span>'}</div>
    <div class="lbl" style="margin-top:12px">지점</div>${branchCards('sbr', S.f.sbr)}
    <p class="muted" style="font-size:12px;margin-top:10px">${esc(setting('terms_settle'))} · 한 달 동안 매장에서 판매한 수량을 넣어 주세요.</p></div>
  ${locked ? `<div class="note" style="margin-bottom:12px">이 달은 정산이 확정됐어요 (확정 금액 ₩${won(rec.confirmedAmount || rec.amount)}). 수정이 필요하면 시오레 담당자에게 연락해 주세요.</div>` : ''}
  <div class="card" style="margin-bottom:14px"><div class="lbl">판매 수량 — ${esc(brName(S.f.sbr))} · ${esc(S.f.sm)}</div>
    ${lineGroups(p => { const v = rec && rec.items[p.sku] ? rec.items[p.sku] : '';
      return `<div class="prow2 ${v ? 'on' : ''}" style="--lc:${LCOL[lineOf(p)]}" data-srow="${esc(p.sku)}">${pimg(p.sku, 'ri')}<div class="pn"><b>${esc(shortName(p.name))}</b><span>${p.supply ? '공급가 ₩' + won(p.supply) + ' · ' : ''}현재 재고 ${won(stock[p.sku] || 0)}개</span></div>
        <input inputmode="numeric" data-sq="${esc(p.sku)}" value="${v}" placeholder="0" class="sin" ${locked ? 'disabled' : ''}><span class="u">개</span></div>`; })}
    <label class="f" style="margin-top:12px">메모 <span class="muted" style="font-weight:400">(선택)</span><input type="text" id="snote" value="${esc(rec ? rec.note : '')}" ${locked ? 'disabled' : ''} placeholder="예: 테스터 사용 2개 포함"></label>
    ${locked ? '' : `<div class="row" style="margin-top:14px"><div class="sub" id="ssum"></div><span class="sp"></span><button class="btn lg" id="ssave">${rec ? '수정 저장' : '판매 수량 저장'}</button></div>`}
  </div>
  <div class="card"><h2 style="margin-bottom:8px">입력 이력</h2>${salesTable(S.sales)}</div>`;
}
function bindSales() {
  const sum = () => { const it = {}; $$('[data-sq]').forEach(i => { const v = Math.round(Number(i.value.replace(/\D/g, '')) || 0); if (v) it[i.dataset.sq] = v; const r = i.closest('[data-srow]'); r && r.classList.toggle('on', !!v); }); const a = amountOf(it); $('#ssum') && ($('#ssum').innerHTML = `합계 <b>${won(qtyOf(it))}</b>개${a ? ` · 정산 예상 <b>₩${won(Math.round(a * 1.1))}</b> (VAT 포함)` : ''}`); return it; };
  $$('[data-sq]').forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, ''); sum(); });
  sum();
  $('#smon').onchange = e => { S.f.sm = e.target.value; render(); };
  $('#sbr') && ($('#sbr').onclick = e => { const c = e.target.closest('.bc'); if (!c) return; S.f.sbr = c.dataset.v; render(); });
  $('#ssave') && ($('#ssave').onclick = async () => {
    const items = sum();
    if (!Object.keys(items).length && !confirmZero()) return;
    await act('saveSales', { month: S.f.sm, branchId: S.f.sbr, items, note: $('#snote').value.trim() }, `${S.f.sm} 판매 수량을 저장했어요`);
  });
  function confirmZero() { if (S._zeroOk) { S._zeroOk = false; return true; } toast('판매가 없는 달이면 한 번 더 누르면 0개로 저장돼요'); S._zeroOk = true; setTimeout(() => S._zeroOk = false, 4000); return false; }
}

/* ===== 시안 D : 정산·입금 ===== */
function settleView() {
  const list = myBranches();
  if (!S.f.pm) S.f.pm = settleMonth();
  const m = S.f.pm;
  const rows = list.map(b => ({ b, s: S.sales.find(x => x.month === m && x.branchId === b.id) }));
  const total = rows.reduce((a, r) => a + (r.s ? salesAmt(r.s) : 0), 0);
  const pays = S.payments.filter(p => p.month === m);
  const paid = pays.filter(p => p.status === '확인').reduce((a, p) => a + Number(p.amount || 0), 0);
  const rest = Math.max(0, total - paid);
  const due = (rows.find(r => r.s && r.s.dueDate) || { s: {} }).s.dueDate;
  const allIn = rows.length && rows.every(r => r.s), allConf = allIn && rows.every(r => r.s.status === '확정'), allInv = allConf && rows.every(r => r.s.invoiceAt);
  const flow = [[`${mLabel(m)} 말일 마감`, '판매분 기준', m < ym()], ['익월 3일까지 판매 입력', '무드컬렉트', allIn], ['시오레 확정', '금액 확정', allConf], ['익월 10일 계산서', '말일자 월합계', allInv], [`${due ? fmtD(due) : '익월 10일'} 입금`, '지점 합계 일괄 가능', total > 0 && rest === 0]];
  const curI = flow.findIndex(f => !f[2]);
  const pay = (b) => pays.filter(p => p.status === '확인' && p.branchId === b.id).reduce((a, p) => a + Number(p.amount || 0), 0);
  const bank = setting('bank');
  const T = { q: 0, sup: 0, vat: 0, amt: 0 };
  const trs = rows.map(({ b, s }) => {
    if (!s) return `<tr><td data-l="지점"><b>${esc(b.name)}</b></td><td class="n" data-l="판매 수량">-</td><td class="n" data-l="공급가액">-</td><td class="n" data-l="세액">-</td><td class="n" data-l="합계">-</td><td class="n" data-l="입금 확인">-</td><td class="n" data-l="남은 금액">-</td><td data-l="상태"><span class="pill p-gray">판매 입력 대기</span></td></tr>`;
    const a = salesAmt(s), sup = Math.round(a / 1.1), v = a - sup, pb = rest === 0 && total ? a : pay(b), rb = Math.max(0, a - pb);
    T.q += Number(s.qty || 0); T.sup += sup; T.vat += v; T.amt += a;
    const st = rb === 0 && a ? '<span class="pill p-ok">입금 완료</span>' : s.status === '확정' ? '<span class="pill p-wait">확정 · 입금 대기</span>' : '<span class="pill p-br">확정 대기</span>';
    return `<tr><td data-l="지점"><b>${esc(b.name)}</b></td><td class="n" data-l="판매 수량">${won(s.qty)}</td><td class="n" data-l="공급가액">${won(sup)}</td><td class="n" data-l="세액">${won(v)}</td><td class="n" data-l="합계"><b>${won(a)}</b></td><td class="n" data-l="입금 확인">${won(pb)}</td><td class="n" data-l="남은 금액" style="font-weight:800;color:${rb ? 'var(--bad)' : 'var(--ok)'}">${won(rb)}</td><td data-l="상태">${st}</td></tr>`;
  }).join('');
  return `<div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:14px;flex-wrap:wrap"><h2>${mLabel(m)} 정산 진행</h2><span class="sp"></span><label class="f" style="width:160px"><input type="month" id="pmon" value="${esc(m)}" max="${ym()}"></label></div>
    <div class="flow">${flow.map((f, i) => `<div class="${f[2] ? 'done' : i === curI ? 'cur' : ''}"><i>${i + 1}</i><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('<em></em>')}</div></div>
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card kpi br"><div class="l">${mLabel(m)} 정산 합계 (VAT 포함)</div><div class="v">₩${won(total)}</div></div>
    <div class="card kpi ok"><div class="l">입금 확인</div><div class="v">₩${won(paid)}</div></div>
    <div class="card kpi" style="border-top:3px solid var(--bad)"><div class="l">남은 금액</div><div class="v" style="color:${rest ? 'var(--bad)' : 'var(--ok)'}">₩${won(rest)}</div></div>
    <div class="card kpi bl"><div class="l">입금 기한</div><div class="v">${due ? esc(fmtD(due)) : '익월 10일'}</div><div class="s">10일이 주말이면 다음 평일</div></div>
  </div>
  <div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:6px"><h2>지점별 정산 한눈에</h2></div>
    <div class="tbl-wrap"><table class="resp"><thead><tr><th>지점</th><th class="n">판매 수량</th><th class="n">공급가액</th><th class="n">세액</th><th class="n">합계 (VAT 포함)</th><th class="n">입금 확인</th><th class="n">남은 금액</th><th>상태</th></tr></thead><tbody>${trs}</tbody>
    ${list.length > 1 ? `<tfoot><tr><td>전체 합계</td><td class="n">${won(T.q)}</td><td class="n">${won(T.sup)}</td><td class="n">${won(T.vat)}</td><td class="n">${won(T.amt)}</td><td class="n">${won(paid)}</td><td class="n" style="color:var(--bad)">${won(rest)}</td><td></td></tr></tfoot>` : ''}</table></div></div>
  <div class="grid g2" style="margin-bottom:14px">
    <div class="card"><h2 style="margin-bottom:6px">💸 입금 완료 알리기</h2><p class="sub" style="font-size:12.5px;line-height:1.6;margin-bottom:12px">계좌로 보낸 뒤 한 번 눌러 주시면 시오레가 통장과 대조해 <b>입금 확인</b>으로 바꿔요. 누르지 않아도 입금은 정상 처리돼요.</p>
      <form id="pf" class="grid" style="gap:10px"><div class="grid g2" style="gap:10px"><label class="f">정산 월<input type="month" id="p_m" value="${esc(m)}"></label><label class="f">보낸 금액(원)<input id="p_a" inputmode="numeric" value="${rest ? won(rest) : ''}" placeholder="0"></label></div>
        <div class="grid g2" style="gap:10px"><label class="f">보낸 날<input type="date" id="p_d" value="${ymd()}"></label><label class="f">입금자명<input id="p_p" placeholder="통장에 찍힌 이름"></label></div>
        <button class="btn">입금 완료 알리기</button></form></div>
    <div class="card"><h2 style="margin-bottom:8px">입금 계좌 · 거래 기준</h2>${bank ? `<div style="font-size:15px;font-weight:800">${esc(bank)}</div><div class="sub" style="margin-bottom:10px">지점 합계를 한 번에 보내셔도 돼요</div>` : ''}
      <div class="terms">${[['월 마감', setting('terms_close')], ['판매 입력', setting('terms_settle')], ['계산서', setting('terms_invoice')], ['입금', setting('terms_pay')], ['시오레 담당', setting('contact')]].filter(x => x[1]).map(([k, v]) => `<div><span>${k}</span>${esc(v)}</div>`).join('')}</div></div>
  </div>
  <div class="card"><h2 style="margin-bottom:8px">알린 입금 내역</h2>${payTable(S.payments, false)}</div>`;
}
function bindSettle() {
  $('#pmon').onchange = e => { S.f.pm = e.target.value; render(); };
  $('#p_a').oninput = e => { const v = e.target.value.replace(/\D/g, ''); e.target.value = v ? Number(v).toLocaleString('ko-KR') : ''; };
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    const amount = Number($('#p_a').value.replace(/\D/g, ''));
    if (!amount) return toast('보낸 금액을 넣어 주세요');
    await act('addPayment', { month: $('#p_m').value, amount, date: $('#p_d').value, payer: $('#p_p').value.trim(), branchId: isAll() ? '' : S.me.scope }, '입금 완료를 알렸어요. 시오레가 확인할게요');
  };
}

/* ---------- partner pages ---------- */
function salesTable(list) {
  if (!list.length) return '<div class="empty">아직 입력한 판매가 없어요</div>';
  return `<div class="tbl-wrap"><table class="resp"><thead><tr><th>월</th><th>지점</th><th>품목</th><th class="n">판매 수량</th><th class="n">정산 금액</th><th>상태</th><th>입력</th></tr></thead><tbody>
    ${list.map(s => `<tr><td data-l="월"><b>${esc(s.month)}</b></td><td data-l="지점">${esc(s.branchName)}</td><td class="full" data-l="품목">${itemsLine(s.items) || '<span class="muted">판매 없음</span>'}</td><td class="n" data-l="판매 수량">${won(s.qty)}</td><td class="n" data-l="정산 금액">₩${won(s.status === '확정' ? (s.confirmedAmount || s.amount) : s.amount)}</td><td data-l="상태">${pill(s.status)}</td><td data-l="입력">${fmtDT(s.updatedAt)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function payTable(list, admin) {
  if (!list.length) return '<div class="empty">입금 내역이 없어요</div>';
  return `<div class="tbl-wrap"><table class="resp"><thead><tr><th>등록일</th>${admin ? '<th>파트너</th>' : ''}<th>정산 월</th><th class="n">금액</th><th>입금일</th><th>입금자명</th><th>상태</th>${admin ? '<th></th>' : ''}</tr></thead><tbody>
    ${list.map(p => `<tr><td data-l="등록일">${fmtDT(p.createdAt)}</td>${admin ? `<td data-l="파트너">${esc(p.userName)}${p.branchId ? ' · ' + esc(brName(p.branchId)) : ''}</td>` : ''}<td data-l="정산 월">${esc(p.month)}</td><td class="n" data-l="금액"><b>₩${won(p.amount)}</b></td><td data-l="입금일">${esc(fmtD(p.date))}</td><td data-l="입금자명">${esc(p.payer)}</td><td data-l="상태">${pill(p.status)}${p.note ? `<div class="muted" style="font-size:11.5px">${esc(p.note)}</div>` : ''}</td>
      ${admin ? `<td data-l=""><div class="row" style="gap:6px;justify-content:flex-end">${p.status !== '확인' ? `<button class="btn sm" data-pok="${esc(p.payId)}">확인</button>` : ''}${p.status !== '불일치' ? `<button class="btn sec sm" data-pbad="${esc(p.payId)}">불일치</button>` : ''}</div></td>` : ''}</tr>`).join('')}
  </tbody></table></div>`;
}
function infoView() {
  const ps = products();
  return `<div class="head"><div><div class="eyebrow">TERMS</div><h1>거래 안내</h1></div></div>
  <div class="grid g2">
    <div class="card"><h2 style="margin-bottom:10px">정산 기준</h2>
      <div class="grid" style="gap:8px;font-size:13.5px">
        ${[['월 마감', setting('terms_close')], ['판매 입력', setting('terms_settle')], ['계산서', setting('terms_invoice')], ['입금', setting('terms_pay')], ['입금 계좌', setting('bank')], ['시오레 담당', setting('contact')]].filter(x => x[1]).map(([k, v]) => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div style="width:84px;flex:none;color:var(--sub);font-weight:700;font-size:12.5px">${k}</div><div>${esc(v)}</div></div>`).join('')}
      </div></div>
    <div class="card"><h2 style="margin-bottom:8px">공급 제품</h2><div class="tbl-wrap"><table><thead><tr><th>제품</th><th class="n">공급가</th><th class="n">권장 소비자가</th></tr></thead><tbody>
      ${ps.map(p => `<tr><td><div class="sku"><span class="dot ${p.line === 'RELIEF' ? 'd-rel' : 'd-nmn'}"></span>${esc(p.name)}</div></td><td class="n">${p.supply ? '₩' + won(p.supply) : '<span class="muted">협의 중</span>'}</td><td class="n">${p.rrp ? '₩' + won(p.rrp) : '-'}</td></tr>`).join('')}
    </tbody></table></div></div>
  </div>`;
}

function meView() {
  const me = S.me;
  return `<div class="head"><div><div class="eyebrow">MY ACCOUNT</div><h1>내 정보</h1><p>아이디 <b>${esc(me.id)}</b> · ${esc(me.orgName)} · ${isAll() ? '전 지점' : esc(brName(me.scope))}</p></div><button class="btn sec" id="lo">로그아웃</button></div>
  <div class="grid g2">
    <div class="card"><h2 style="margin-bottom:10px">연락처</h2><form id="mf" class="grid" style="gap:10px">
      <label class="f">이름<input id="m_n" value="${esc(me.name)}"></label><label class="f">연락처<input id="m_p" type="tel" value="${esc(me.phone)}"></label><label class="f">이메일<input id="m_e" type="email" value="${esc(me.email)}"></label>
      <label class="f">세금계산서 받을 이메일<input id="m_iv" type="email" value="${esc(me.invoiceEmail || '')}"></label>
      ${isAdmin() ? '' : fileField('m_bz', `사업자등록증 ${me.hasBiz ? '<span class="pill p-ok">첨부됨</span>' : '<span class="pill p-gray">미첨부</span>'}`, me.hasBiz ? '새 파일을 고르면 교체돼요' : '사진 또는 PDF (5MB 이하)')}
      <div><button class="btn">저장</button></div></form></div>
    <div class="card"><h2 style="margin-bottom:10px">비밀번호 변경</h2><form id="cf" class="grid" style="gap:10px">
      <label class="f">현재 비밀번호<input type="password" id="c_o" autocomplete="current-password"></label>
      <label class="f">새 비밀번호<input type="password" id="c_n" placeholder="영문+숫자 8자 이상" autocomplete="new-password"></label>
      <label class="f">새 비밀번호 확인<input type="password" id="c_n2" autocomplete="new-password"></label>
      <div><button class="btn">비밀번호 변경</button></div></form></div>
  </div>`;
}
function bindMe() {
  $('#m_bz') && bindFileField(document, 'm_bz');
  $('#mf').onsubmit = async e => {
    e.preventDefault();
    let bizFile = null;
    try { busy(true); bizFile = $('#m_bz') ? await readBizFile($('#m_bz').files[0]) : null; } catch (err) { busy(false); return toast(err.message); } finally { busy(false); }
    await act('updateProfile', { name: $('#m_n').value.trim(), phone: $('#m_p').value.trim(), email: $('#m_e').value.trim(), invoiceEmail: $('#m_iv').value.trim(), bizFile }, '저장했어요');
  };
  $('#cf').onsubmit = async e => {
    e.preventDefault();
    if ($('#c_n').value !== $('#c_n2').value) return toast('새 비밀번호 확인이 일치하지 않아요');
    const r = await act('changePassword', { oldPw: $('#c_o').value, newPw: $('#c_n').value }, '비밀번호를 바꿨어요');
    if (r) $$('#cf input').forEach(i => i.value = '');
  };
}

/* ---------- admin pages ---------- */
function adminOrders() {
  const f = S.f.aof || 'wait';
  const list = S.orders.filter(o => f === 'all' || (f === 'wait' ? o.status === '접수대기' : f === 'prog' ? ['접수완료', '승인', '출고완료'].includes(o.status) : f === 'done' ? o.status === '배송완료' : ['취소', '반려'].includes(o.status)));
  const cnt = k => S.orders.filter(o => k === 'wait' ? o.status === '접수대기' : ['접수완료', '승인', '출고완료'].includes(o.status)).length;
  return `<div class="head"><div><div class="eyebrow">ORDER DESK</div><h1>발주 처리</h1><p>[접수완료]를 누르면 다음 영업일에 지점 재고로 잡혀요 → 수기발주 등록 → (필요 시) 출고 처리(송장) → 배송완료 순서예요.</p></div>
    <button class="btn br" id="shipNew">＋ 출고 등록 (초도·직접)</button></div><div class="row" style="justify-content:flex-end;margin:-4px 0 12px">
    <div class="chips" id="aof">${[['wait', `접수대기 ${cnt('wait')}`], ['prog', `진행 중 ${cnt('prog')}`], ['done', '배송완료'], ['x', '취소·반려'], ['all', '전체']].map(([k, l]) => `<span class="chip ${f === k ? 'on' : ''}" data-v="${k}">${l}</span>`).join('')}</div></div>
  ${!list.length ? '<div class="card"><div class="empty">해당하는 발주가 없어요</div></div>' : `<div class="grid" style="gap:12px">${list.map(o => `
    <div class="card"><div class="row" style="margin-bottom:8px"><b style="font-size:15px">${esc(o.branchName)}</b>${pill(o.status)}${o.manualDone ? '<span class="pill p-ok">수기발주 등록됨</span>' : (['접수완료', '승인'].includes(o.status) ? '<span class="pill p-wait">수기발주 미등록</span>' : '')}${o.stockDate && ['접수완료', '승인'].includes(o.status) ? `<span class="pill p-gray">재고 반영 ${esc(String(o.stockDate).slice(0, 10))}</span>` : ''}<span class="sp"></span><span class="muted" style="font-size:12px">${fmtDT(o.createdAt)} · ${esc(o.userName)} · ${esc(o.orderId)}</span></div>
      <div style="font-size:13.5px">${itemsLine(o.items)}</div>
      <div class="sub" style="font-size:12.5px;margin-top:4px">총 <b>${won(o.qty)}</b>개${o.amount ? ' · ₩' + won(o.amount) : ''}${o.wantDate ? ' · 희망 입고 <b>' + esc(o.wantDate) + '</b>' : ''}${o.memo ? ' · 메모: ' + esc(o.memo) : ''}</div>
      ${o.tracking || o.adminNote ? `<div class="sub" style="font-size:12.5px;margin-top:4px">${o.tracking ? '송장 ' + esc(o.tracking) + (o.shipDate ? ' (' + esc(o.shipDate) + ' 출고)' : '') : ''}${o.adminNote ? ' · 메모 ' + esc(o.adminNote) : ''}</div>` : ''}
      <div class="row" style="margin-top:12px;gap:6px">
        ${o.status === '접수대기' ? `<button class="btn sm" data-oa="접수완료" data-id="${esc(o.orderId)}">접수완료</button><button class="btn sec sm" data-oa="반려" data-id="${esc(o.orderId)}">반려</button>` : ''}
        ${['접수대기', '접수완료', '승인'].includes(o.status) ? `<button class="btn br sm" data-man="${esc(o.orderId)}">수기발주 복사</button>` : ''}
        ${['접수완료', '승인'].includes(o.status) ? `<button class="btn bl sm" data-oa="출고완료" data-id="${esc(o.orderId)}">출고 처리</button>` : ''}
        ${o.status === '출고완료' ? `<button class="btn sm" data-oa="배송완료" data-id="${esc(o.orderId)}">배송완료</button><button class="btn sec sm" data-oa="출고수정" data-id="${esc(o.orderId)}">송장 수정</button>` : ''}
        ${['반려', '취소', '배송완료'].includes(o.status) ? `<button class="btn sec sm" data-oa="되돌리기" data-id="${esc(o.orderId)}">상태 되돌리기</button>` : ''}
      </div></div>`).join('')}</div>`}`;
}
function shipModal() {
  const ps = products(), bs = branches();
  if (!bs.length) return toast('거래 설정에서 지점을 먼저 등록해 주세요');
  openModal(`<div class="eyebrow">SHIPMENT</div><h2 style="margin:4px 0 6px">출고 등록</h2>
    <p class="sub" style="font-size:12.5px;margin-bottom:12px">발주 없이 시오레가 직접 보낸 수량(초도 입고 등)을 지점 재고에 넣어요. 바로 <b>배송완료</b>로 기록돼요.</p>
    <div class="grid g2" style="gap:10px"><label class="f">지점<select id="sh_b">${bs.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select></label><label class="f">입고일<input type="date" id="sh_d" value="${ymd()}"></label></div>
    <div class="plist" style="margin-top:12px">${ps.map(p => `<div class="prow" style="padding:8px 12px"><span class="dot ${p.line === 'RELIEF' ? 'd-rel' : 'd-nmn'}"></span><div class="pn"><b style="font-size:13px">${esc(p.name)}</b><span>${esc(p.vol || '')}</span></div><input inputmode="numeric" data-sh="${esc(p.sku)}" placeholder="0" style="width:80px;text-align:right"></div>`).join('')}</div>
    <label class="f" style="margin-top:10px">메모<input id="sh_m" value="초도 입고"></label>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">닫기</button><button class="btn br" id="mo">출고 등록</button></div>`, m => {
    $$('[data-sh]', m).forEach(i => i.oninput = () => i.value = i.value.replace(/\D/g, ''));
    $('#mx', m).onclick = closeModal;
    $('#mo', m).onclick = async () => {
      const items = {}; $$('[data-sh]', m).forEach(i => { const v = Number(i.value) || 0; if (v) items[i.dataset.sh] = v; });
      if (!Object.keys(items).length) return toast('수량을 1개 이상 넣어 주세요');
      const v = { branchId: $('#sh_b', m).value, shipDate: $('#sh_d', m).value, memo: $('#sh_m', m).value.trim(), items };
      closeModal(); await act('adminShip', v, `${brName(v.branchId)} 출고를 등록했어요`);
    };
  });
}
function bindAdminOrders() {
  $('#shipNew').onclick = shipModal;
  $('#aof').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; S.f.aof = c.dataset.v; render(); };
  $$('[data-oa]').forEach(b => b.onclick = () => {
    const id = b.dataset.id, a = b.dataset.oa, o = S.orders.find(x => x.orderId === id);
    if (a === '접수완료' || a === '승인' || a === '배송완료') return act('adminOrder', { orderId: id, status: a }, a === '접수완료' ? '접수완료 — 다음 영업일에 지점 재고로 잡혀요' : a + ' 처리했어요');
    if (a === '반려') return openModal(`<h2>발주 반려</h2><label class="f" style="margin-top:12px">반려 사유 <span class="muted" style="font-weight:400">(파트너에게 보여요)</span><input id="nt"></label>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">닫기</button><button class="btn br" id="mo">반려</button></div>`, m => { $('#mx', m).onclick = closeModal; $('#mo', m).onclick = async () => { const nt = $('#nt', m).value; closeModal(); await act('adminOrder', { orderId: id, status: '반려', adminNote: nt }, '반려했어요'); }; });
    if (a === '출고완료' || a === '출고수정') return openModal(`<h2>출고 처리</h2><p class="sub" style="font-size:12.5px;margin:6px 0 12px">입력하면 파트너 발주 내역에 바로 보여요.</p>
      <div class="grid g2" style="gap:10px"><label class="f">출고일<input type="date" id="sd" value="${esc(o.shipDate || ymd())}"></label><label class="f">택배사·송장번호<input id="tk" value="${esc(o.tracking || '')}" placeholder="CJ대한통운 0000-0000-0000"></label></div>
      <label class="f" style="margin-top:10px">메모 <span class="muted" style="font-weight:400">(파트너에게 보여요)</span><input id="nt" value="${esc(o.adminNote || '')}" placeholder="예: 테스터 2개 동봉"></label>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">닫기</button><button class="btn bl" id="mo">${a === '출고완료' ? '출고 완료' : '저장'}</button></div>`, m => { $('#mx', m).onclick = closeModal; $('#mo', m).onclick = async () => { const v = { shipDate: $('#sd', m).value, tracking: $('#tk', m).value, adminNote: $('#nt', m).value }; closeModal(); await act('adminOrder', Object.assign({ orderId: id, status: '출고완료' }, v), '출고 처리했어요'); }; });
    if (a === '되돌리기') return openModal(`<h2>상태 되돌리기</h2><div class="chips" style="margin-top:12px">${['접수대기', '접수완료', '출고완료'].map(s => `<span class="chip" data-s="${s}">${s}</span>`).join('')}</div>`, m => { m.onclick = async e => { const c = e.target.closest('[data-s]'); if (!c) return; closeModal(); await act('adminOrder', { orderId: id, status: c.dataset.s }, c.dataset.s + '(으)로 바꿨어요'); }; });
  });
  $$('[data-man]').forEach(b => b.onclick = () => manualModal(S.orders.find(x => x.orderId === b.dataset.man)));
}
function manualModal(o) {
  if (!o) return;
  const br = (S.config.branches || []).find(x => x.id === o.branchId) || {};
  const fields = [
    ['요청자명', S.me.name || '로건'],
    ['요청 발송일', o.wantDate || ymd()],
    ['수령인 정보', `무드컬렉트 ${br.name || ''}\n${br.contact || '(수령인)'} / ${br.phone || '(연락처)'}\n${br.address || '(주소 — 거래 설정에서 입력)'}`],
    ['상품명 · 수량', Object.entries(o.items || {}).filter(([, q]) => q > 0).map(([s, q]) => `${prod(s).name}${prod(s).vol ? ' ' + prod(s).vol : ''} × ${q}`).join('\n')],
    ['구분', '수기-국내 B2B'],
    ['사용내역', `무드컬렉트 위탁 발주요청건 > ${br.name || ''} 공급`],
    ['특이사항 · 추가요청', [o.memo, o.wantDate ? '희망 입고 ' + o.wantDate : ''].filter(Boolean).join(' / ') || '-']
  ];
  openModal(`<h2>슬랙 수기발주 복사</h2><p class="sub" style="font-size:12.5px;margin:6px 0 14px">수기발주 워크플로 칸 순서대로예요. 칸별로 복사해 붙여넣고, 제출 후 <b>등록 완료</b>를 눌러 주세요.</p>
    <div class="grid" style="gap:9px">${fields.map(([l, v], i) => `<div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:8px"><div style="width:96px;flex:none;font-size:12px;font-weight:700;color:var(--sub);padding-top:6px">${esc(l)}</div>
      <pre style="flex:1;min-width:0;white-space:pre-wrap;word-break:break-all;font:inherit;font-size:13px;background:#F7F2EE;border-radius:8px;padding:7px 10px;margin:0">${esc(v)}</pre><button class="btn sec sm" data-cp="${i}">복사</button></div>`).join('')}</div>
    ${!br.address ? `<div class="note" style="margin-top:12px">이 지점의 배송 정보가 비어 있어요. 거래 설정에서 수령인·연락처·주소를 넣으면 다음부터 자동으로 채워져요.</div>` : ''}
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="cpall">전체 복사</button><button class="btn sec" id="mx">닫기</button><button class="btn br" id="mo">${o.manualDone ? '등록 완료 취소' : '수기발주 등록 완료'}</button></div>`, m => {
    $$('[data-cp]', m).forEach(x => x.onclick = () => copyText(fields[+x.dataset.cp][1]));
    $('#cpall', m).onclick = () => copyText(fields.map(([l, v]) => `[${l}]\n${v}`).join('\n\n'));
    $('#mx', m).onclick = closeModal;
    $('#mo', m).onclick = async () => { closeModal(); await act('adminOrder', { orderId: o.orderId, manualDone: !o.manualDone, status: o.status === '접수대기' && !o.manualDone ? '접수완료' : undefined }, o.manualDone ? '등록 완료를 취소했어요' : '수기발주 등록 완료로 표시했어요'); };
  });
}

function adminSettle() {
  if (!S.f.asm) S.f.asm = new Date().getDate() <= 20 ? prevMonth() : ym();
  const m = S.f.asm;
  const rows = branches().map(b => ({ b, s: S.sales.find(x => x.month === m && x.branchId === b.id) }));
  S.sales.filter(x => x.month === m && !branches().some(b => b.id === x.branchId)).forEach(s => rows.push({ b: { id: s.branchId, name: s.branchName }, s }));
  const total = rows.reduce((a, r) => a + (r.s ? Number(r.s.status === '확정' ? (r.s.confirmedAmount || r.s.amount) : r.s.amount) : 0), 0);
  const paid = S.payments.filter(p => p.month === m && p.status === '확인').reduce((a, p) => a + Number(p.amount || 0), 0);
  return `<div class="head"><div><div class="eyebrow">MONTHLY CLOSE</div><h1>월 정산</h1><p>${esc(setting('terms_close'))} → ${esc(setting('terms_settle'))} → 확정 → ${esc(setting('terms_invoice'))} → ${esc(setting('terms_pay'))}</p></div>
    <div class="row" style="align-items:flex-end"><label class="f" style="width:170px">정산 월<input type="month" id="asm" value="${esc(m)}"></label><button class="btn bl" id="csv">정산표 엑셀 받기</button></div></div>
  <div class="grid g3" style="margin-bottom:14px">
    <div class="card kpi br"><div class="l">${m} 정산 합계</div><div class="v">₩${won(total)}</div></div>
    <div class="card kpi ok"><div class="l">확인된 입금</div><div class="v">₩${won(paid)}</div></div>
    <div class="card kpi wa"><div class="l">미수</div><div class="v">₩${won(Math.max(0, total - paid))}</div></div>
  </div>
  <div class="card"><div class="tbl-wrap"><table class="resp"><thead><tr><th>지점</th><th>품목</th><th class="n">판매 수량</th><th class="n">자동 계산 (VAT 포함)</th><th class="n">확정 금액 (VAT 포함)</th><th>상태</th><th>계산서 발행일</th><th></th></tr></thead><tbody>
    ${rows.map(({ b, s }) => !s ? `<tr><td data-l="지점"><b>${esc(b.name)}</b></td><td class="full" data-l="품목"><span class="muted">아직 입력 안 함</span></td><td class="n" data-l="판매 수량">-</td><td class="n" data-l="자동 계산">-</td><td class="n" data-l="확정 금액">-</td><td data-l="상태"><span class="pill p-gray">미입력</span></td><td></td><td></td></tr>`
      : `<tr><td data-l="지점"><b>${esc(b.name)}</b></td><td class="full" data-l="품목">${itemsLine(s.items) || '<span class="muted">판매 없음</span>'}${s.note ? `<div class="muted" style="font-size:12px">메모: ${esc(s.note)}</div>` : ''}</td><td class="n" data-l="판매 수량">${won(s.qty)}</td><td class="n" data-l="자동 계산">₩${won(s.amount)}</td>
        <td class="n" data-l="확정 금액">${s.status === '확정' ? `<b>₩${won(s.confirmedAmount || s.amount)}</b>` : `<input inputmode="numeric" data-camt="${esc(s.key)}" value="${s.amount || ''}" style="width:120px;text-align:right">`}</td><td data-l="상태">${pill(s.status)}</td>
        <td data-l="계산서 발행일">${s.status === '확정' ? `<div class="row" style="gap:6px;flex-wrap:nowrap"><input type="date" data-inv="${esc(s.key)}" value="${esc(String(s.invoiceAt || '').slice(0, 10))}" style="width:150px"><button class="btn sec sm" data-invs="${esc(s.key)}">저장</button></div>` : '<span class="muted">확정 후</span>'}</td>
        <td data-l=""><button class="btn ${s.status === '확정' ? 'sec' : ''} sm" data-conf="${esc(s.key)}" data-op="${s.status === '확정' ? 'reopen' : 'confirm'}">${s.status === '확정' ? '확정 취소' : '확정'}</button></td></tr>`).join('') || '<tr><td colspan="8"><div class="empty">지점이 없어요</div></td></tr>'}
  </tbody></table></div></div>`;
}
function settleCsv(m) {
  const incl = setting('price_vat') === 'incl';
  const split = amt => { amt = Math.round(Number(amt) || 0); if (incl) { const sup = Math.round(amt / 1.1); return [sup, amt - sup, amt]; } const vat = Math.round(amt * 0.1); return [amt, vat, amt + vat]; };
  const rows = [['정산월', '지점', '제품', '용량', '판매수량', `공급가(${incl ? '부가세 포함' : '부가세 별도'})`, '공급가액', '세액', '합계금액', '상태', '계산서 발행일']];
  let G = [0, 0, 0, 0];
  S.sales.filter(x => x.month === m).sort((a, b) => String(a.branchName).localeCompare(String(b.branchName))).forEach(s => {
    Object.entries(s.items || {}).filter(([, q]) => q > 0).forEach(([k, q]) => { const p = prod(k); const [a, v, t] = split(q * (Number(p.supply) || 0)); rows.push([m, s.branchName, p.name, p.vol || '', q, p.supply || '', a, v, t, s.status, s.invoiceAt || '']); });
    const base = s.status === '확정' ? (s.confirmedAmount || s.amount) : s.amount; const [a, v, t] = s.supplyAmt !== undefined && s.supplyAmt !== '' ? (x => { x = Math.round(Number(x) || 0); const sup = Math.round(x / 1.1); return [sup, x - sup, x]; })(base) : split(base);
    rows.push([m, s.branchName + ' 합계', '', '', s.qty, '', a, v, t, s.status, s.invoiceAt || '']);
    G = [G[0] + Number(s.qty || 0), G[1] + a, G[2] + v, G[3] + t];
  });
  rows.push([m, '전체 합계', '', '', G[0], '', G[1], G[2], G[3], '', '']);
  const csv = '\ufeff' + rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `무드컬렉트_정산표_${m}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('정산표를 받았어요. 엑셀로 열 수 있어요');
}
function bindAdminSettle() {
  $('#asm').onchange = e => { S.f.asm = e.target.value; render(); };
  $('#csv').onclick = () => { if (!S.sales.some(x => x.month === S.f.asm)) return toast('이 달에 입력된 판매가 없어요'); settleCsv(S.f.asm); };
  $$('[data-invs]').forEach(b => b.onclick = () => { const k = b.dataset.invs; const v = $(`[data-inv="${CSS.escape(k)}"]`).value; act('adminSales', { key: k, op: 'invoice', invoiceAt: v }, v ? '계산서 발행일을 저장했어요' : '발행일을 지웠어요'); });
  $$('[data-camt]').forEach(i => i.oninput = () => i.value = i.value.replace(/\D/g, ''));
  $$('[data-conf]').forEach(b => b.onclick = () => { const k = b.dataset.conf, op = b.dataset.op; const i = $(`[data-camt="${CSS.escape(k)}"]`); act('adminSales', { key: k, op, amount: i ? Number(i.value) : undefined }, op === 'confirm' ? '정산을 확정했어요' : '확정을 취소했어요'); });
}

function adminPay() {
  const f = S.f.apf || 'wait';
  const list = S.payments.filter(p => f === 'all' || (f === 'wait' ? p.status === '확인대기' : p.status !== '확인대기'));
  return `<div class="head"><div><div class="eyebrow">PAYMENTS</div><h1>입금 확인</h1><p>통장 입금 내역과 맞으면 [확인], 다르면 [불일치]를 눌러 주세요.</p></div>
    <div class="chips" id="apf">${[['wait', '확인 대기'], ['done', '처리 완료'], ['all', '전체']].map(([k, l]) => `<span class="chip ${f === k ? 'on' : ''}" data-v="${k}">${l}</span>`).join('')}</div></div>
  <div class="card">${payTable(list, true)}</div>`;
}
function bindAdminPay() {
  $('#apf').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; S.f.apf = c.dataset.v; render(); };
  $$('[data-pok]').forEach(b => b.onclick = () => act('adminPayment', { payId: b.dataset.pok, status: '확인' }, '입금을 확인했어요'));
  $$('[data-pbad]').forEach(b => b.onclick = () => openModal(`<h2>입금 불일치</h2><label class="f" style="margin-top:12px">사유 <span class="muted" style="font-weight:400">(파트너에게 보여요)</span><input id="nt" placeholder="예: 입금액 차이 10,000원"></label>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">닫기</button><button class="btn br" id="mo">불일치 표시</button></div>`, m => { $('#mx', m).onclick = closeModal; $('#mo', m).onclick = async () => { const nt = $('#nt', m).value; closeModal(); await act('adminPayment', { payId: b.dataset.pbad, status: '불일치', note: nt }, '불일치로 표시했어요'); }; }));
}

function scopeSelect(u, attr) {
  const cur = u.status === 'pending' ? (u.orgType === 'HQ' ? 'ALL' : (u.branchId || '')) : u.scope;
  return `<select ${attr} style="width:auto;min-width:130px"><option value="">범위 선택</option><option value="ALL" ${cur === 'ALL' ? 'selected' : ''}>전 지점 (본사)</option>${branches().map(b => `<option value="${esc(b.id)}" ${cur === b.id ? 'selected' : ''}>${esc(b.name)}만</option>`).join('')}</select>`;
}
function membersView() {
  const pend = S.users.filter(u => u.status === 'pending');
  const rest = S.users.filter(u => u.status !== 'pending' && u.role !== 'admin');
  return `<div class="head"><div><div class="eyebrow">MEMBERS</div><h1>회원 관리</h1><p>가입 신청을 승인할 때 볼 수 있는 범위(지점)를 정해요. 퇴사자는 [정지]만 누르면 돼요.</p></div></div>
  <div class="card" style="margin-bottom:14px"><h2 style="margin-bottom:10px">가입 승인 대기 ${pend.length ? `<span class="pill p-wait">${pend.length}</span>` : ''}</h2>
    ${!pend.length ? '<div class="empty">새 가입 신청이 없어요</div>' : `<div class="grid" style="gap:10px">${pend.map(u => `<div class="prow" style="flex-wrap:wrap">
      <div class="pn" style="min-width:200px"><b>${esc(u.name)} <span class="muted" style="font-weight:500">(${esc(u.id)})</span></b><span>${u.orgType === 'HQ' ? '무드컬렉트 본사' : esc(u.orgName)} · ${esc(u.phone)}${u.email ? ' · ' + esc(u.email) : ''} · ${fmtDT(u.createdAt)} 신청</span>
      <span style="display:block">계산서 이메일: ${u.invoiceEmail ? `<strong style="color:var(--ink)">${esc(u.invoiceEmail)}</strong>` : '<span class="muted">없음</span>'} · 사업자등록증: ${u.hasBiz ? `<a style="color:var(--blue);font-weight:700;cursor:pointer;text-decoration:underline" data-biz="${esc(u.id)}">보기</a>` : '<span class="muted">미첨부</span>'}</span>
      ${u.orgType !== 'HQ' && !u.branchId ? `<span style="color:var(--bad);display:block">'${esc(u.orgName)}'은(는) 지점 목록에 없어요. 거래 설정에서 지점을 먼저 추가해 주세요.</span>` : ''}</div>
      <div class="row" style="gap:6px">${scopeSelect(u, `data-scope="${esc(u.id)}"`)}<button class="btn sm" data-ua="approve" data-id="${esc(u.id)}">승인</button><button class="btn sec sm" data-ua="reject" data-id="${esc(u.id)}">거절</button></div></div>`).join('')}</div>`}
  </div>
  <div class="card"><h2 style="margin-bottom:8px">파트너 계정</h2>
    ${!rest.length ? '<div class="empty">아직 승인된 파트너가 없어요</div>' : `<div class="tbl-wrap"><table class="resp"><thead><tr><th>이름</th><th>아이디</th><th>소속</th><th>계산서 이메일 · 등록증</th><th>볼 수 있는 범위</th><th>상태</th><th>최근 로그인</th><th></th></tr></thead><tbody>
    ${rest.map(u => `<tr><td data-l="이름"><b>${esc(u.name)}</b>${u.resetRequested ? '<div><span class="pill p-wait">비번 초기화 요청</span></div>' : ''}</td><td data-l="아이디">${esc(u.id)}</td><td data-l="소속">${esc(u.orgName)}</td>
      <td data-l="계산서 이메일">${u.invoiceEmail ? esc(u.invoiceEmail) : '<span class="muted">-</span>'}${u.hasBiz ? ` · <button class="btn sec sm" data-biz="${esc(u.id)}">등록증</button>` : ''}</td>
      <td data-l="범위">${scopeSelect(u, `data-chscope="${esc(u.id)}"`)}</td><td data-l="상태">${pill(u.status)}</td><td data-l="최근 로그인">${fmtDT(u.lastLogin) || '<span class="muted">-</span>'}</td>
      <td data-l=""><div class="row" style="gap:6px;justify-content:flex-end">${u.status === 'approved' ? `<button class="btn sec sm" data-ua="suspend" data-id="${esc(u.id)}">정지</button>` : `<button class="btn sec sm" data-ua="resume" data-id="${esc(u.id)}">${u.status === 'rejected' ? '승인으로 변경' : '재개'}</button>`}<button class="btn ${u.resetRequested ? 'br' : 'sec'} sm" data-ua="reset" data-id="${esc(u.id)}">비번 초기화</button></div></td></tr>`).join('')}
    </tbody></table></div>`}
  </div>`;
}
function bindMembers() {
  $$('[data-biz]').forEach(b => b.onclick = () => viewBizFile(b.dataset.biz));
  $$('[data-ua]').forEach(b => b.onclick = async () => {
    const id = b.dataset.id, op = b.dataset.ua;
    if (op === 'approve') {
      const sc = $(`[data-scope="${CSS.escape(id)}"]`).value;
      if (!sc) return toast('볼 수 있는 범위(지점)를 먼저 선택해 주세요');
      return act('adminUser', { id, op, scope: sc }, '승인했어요');
    }
    if (op === 'resume') { const u = S.users.find(x => x.id === id); if (u.status === 'rejected') { const sc = $(`[data-chscope="${CSS.escape(id)}"]`).value; if (!sc) return toast('볼 수 있는 범위를 먼저 선택해 주세요'); return act('adminUser', { id, op: 'approve', scope: sc }, '승인으로 바꿨어요'); } }
    if (op === 'reset') {
      return openModal(`<h2>비밀번호 초기화</h2><p class="sub" style="font-size:13px;margin:8px 0 0">${esc(id)} 계정의 임시 비밀번호를 만들어요. 기존 로그인은 모두 끊기고, 상대방은 임시 비밀번호로 로그인한 뒤 새 비밀번호를 정해야 해요.</p>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="mx">닫기</button><button class="btn br" id="mo">초기화</button></div>`, m => {
        $('#mx', m).onclick = closeModal;
        $('#mo', m).onclick = async () => { const r = await act('adminUser', { id, op: 'reset' }); if (r && r.tempPw) openModal(`<div data-lock><h2>임시 비밀번호</h2><p class="sub" style="font-size:12.5px;margin:6px 0 12px">이 창을 닫으면 다시 볼 수 없어요. 카톡·문자로 전달해 주세요.</p>
            <div style="font-size:24px;font-weight:800;letter-spacing:2px;text-align:center;background:#F7F2EE;border-radius:12px;padding:16px">${esc(r.tempPw)}</div>
            <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn sec" id="cp">복사</button><button class="btn" id="mx">닫기</button></div></div>`, mm => { $('#cp', mm).onclick = () => copyText(`[무드컬렉트 파트너몰] 아이디 ${id} / 임시 비밀번호 ${r.tempPw}\n로그인 후 새 비밀번호로 바꿔 주세요.`); $('#mx', mm).onclick = closeModal; }); };
      });
    }
    const label = { reject: '거절했어요', suspend: '정지했어요', resume: '다시 사용하도록 했어요' }[op];
    act('adminUser', { id, op }, label);
  });
  $$('[data-chscope]').forEach(s => s.onchange = () => s.value && S.users.find(u => u.id === s.dataset.chscope).status !== 'rejected' && act('adminUser', { id: s.dataset.chscope, op: 'scope', scope: s.value }, '범위를 바꿨어요'));
}

function setupView() {
  const c = S.config; const st = c.settings || {};
  if (!S.f.draft) S.f.draft = { branches: JSON.parse(JSON.stringify(c.branches || [])), products: JSON.parse(JSON.stringify(c.products || [])) };
  const d = S.f.draft;
  const on = k => (st[k] || 'on') !== 'off';
  return `<div class="head"><div><div class="eyebrow">SETTINGS</div><h1>거래 설정</h1><p>지점·제품·정산 조건·알림을 바꾸고 아래 [전체 저장]을 눌러 주세요.</p></div></div>
  <div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:8px"><h2>지점 · 배송 정보</h2><span class="sp"></span><button class="btn sec sm" id="addb">＋ 지점 추가</button></div>
    <div class="tbl-wrap"><table class="resp" id="bt"><thead><tr><th>지점명</th><th>수령인</th><th>연락처</th><th>주소</th><th>사용</th></tr></thead><tbody>
    ${d.branches.map((b, i) => `<tr data-i="${i}"><td data-l="지점명"><input data-k="name" value="${esc(b.name)}" placeholder="예: 가로수길점"></td><td data-l="수령인"><input data-k="contact" value="${esc(b.contact || '')}"></td><td data-l="연락처"><input data-k="phone" value="${esc(b.phone || '')}"></td><td data-l="주소" style="min-width:220px"><input data-k="address" value="${esc(b.address || '')}"></td><td data-l="사용"><input type="checkbox" data-k="active" ${b.active !== false ? 'checked' : ''}></td></tr>`).join('') || '<tr><td colspan="5"><div class="empty">지점을 추가해 주세요</div></td></tr>'}
    </tbody></table></div></div>
  <div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:8px"><h2>공급 제품</h2><span class="sp"></span><button class="btn sec sm" id="addp">＋ 제품 추가</button></div>
    <div class="tbl-wrap"><table class="resp" id="pt"><thead><tr><th>제품명</th><th>라인</th><th>용량</th><th class="n">공급가</th><th class="n">권장 소비자가</th><th>판매</th></tr></thead><tbody>
    ${d.products.map((p, i) => `<tr data-i="${i}"><td data-l="제품명" style="min-width:180px"><input data-k="name" value="${esc(p.name)}"></td><td data-l="라인"><select data-k="line"><option value="NMN" ${p.line !== 'RELIEF' ? 'selected' : ''}>NMN</option><option value="RELIEF" ${p.line === 'RELIEF' ? 'selected' : ''}>DAILY RELIEF</option></select></td>
      <td data-l="용량"><input data-k="vol" value="${esc(p.vol || '')}" style="width:90px"></td><td class="n" data-l="공급가"><input data-k="supply" inputmode="numeric" value="${p.supply === '' || p.supply == null ? '' : p.supply}" style="width:110px;text-align:right"></td><td class="n" data-l="권장 소비자가"><input data-k="rrp" inputmode="numeric" value="${p.rrp === '' || p.rrp == null ? '' : p.rrp}" style="width:110px;text-align:right"></td><td data-l="판매"><input type="checkbox" data-k="active" ${p.active !== false ? 'checked' : ''}></td></tr>`).join('')}
    </tbody></table></div></div>
  <div class="grid g2" style="margin-bottom:14px">
    <div class="card"><h2 style="margin-bottom:10px">정산 조건 · 공지</h2><div class="grid" style="gap:10px">
      <label class="f">파트너 공지 <span class="muted" style="font-weight:400">(대시보드 상단)</span><input data-st="notice" value="${esc(st.notice || '')}"></label>
      <label class="f">월 마감<input data-st="terms_close" value="${esc(st.terms_close || '')}"></label>
      <label class="f">판매 입력 기한<input data-st="terms_settle" value="${esc(st.terms_settle || '')}"></label>
      <label class="f">계산서 발행<input data-st="terms_invoice" value="${esc(st.terms_invoice || '')}"></label>
      <label class="f">입금 기한<input data-st="terms_pay" value="${esc(st.terms_pay || '')}"></label>
      <label class="f">공급가 부가세<select data-st="price_vat"><option value="excl" ${st.price_vat !== 'incl' ? 'selected' : ''}>부가세 별도 (공급가에 10% 추가)</option><option value="incl" ${st.price_vat === 'incl' ? 'selected' : ''}>부가세 포함</option></select></label>
      <label class="f">입금 계좌<input data-st="bank" value="${esc(st.bank || '')}"></label>
      <label class="f">시오레 담당 연락처<input data-st="contact" value="${esc(st.contact || '')}"></label></div></div>
    <div class="card"><h2 style="margin-bottom:10px">알림 받기</h2><div class="grid" style="gap:10px;font-size:13.5px">
      ${[['notify_order', '새 발주 · 취소'], ['notify_approve', '발주 승인 시 수기주문 요약 (슬랙)'], ['notify_signup', '가입 신청'], ['notify_sales', '월 판매 입력'], ['notify_payment', '입금 등록'], ['notify_reset', '비밀번호 초기화 요청'], ['notify_mail', '메일로도 받기 (끄면 슬랙만)']].map(([k, l]) => `<label style="display:flex;gap:10px;align-items:center"><input type="checkbox" data-nt="${k}" ${on(k) ? 'checked' : ''}> ${l}</label>`).join('')}
      <p class="muted" style="font-size:12px">슬랙 알림은 앱스 스크립트의 스크립트 속성 SLACK_WEBHOOK 이 연결돼 있을 때 가요.</p></div></div>
  </div>
  <div class="sumbar"><div>변경 후 꼭 저장해 주세요</div><span class="sp"></span><button class="btn sec" id="rs" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.4)">되돌리기</button><button class="btn" id="sv" style="background:#fff;color:var(--ink);border-color:#fff">전체 저장</button></div>`;
}
function bindSetup() {
  const d = S.f.draft;
  const collect = () => {
    $$('#bt tr[data-i]').forEach(tr => { const b = d.branches[+tr.dataset.i]; $$('[data-k]', tr).forEach(i => b[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value.trim()); });
    $$('#pt tr[data-i]').forEach(tr => { const p = d.products[+tr.dataset.i]; $$('[data-k]', tr).forEach(i => p[i.dataset.k] = i.type === 'checkbox' ? i.checked : (['supply', 'rrp'].includes(i.dataset.k) ? (i.value.replace(/\D/g, '') === '' ? '' : Number(i.value.replace(/\D/g, ''))) : i.value.trim())); });
  };
  $('#addb').onclick = () => { collect(); d.branches.push({ id: '', name: '', contact: '', phone: '', address: '', active: true }); render(); };
  $('#addp').onclick = () => { collect(); d.products.push({ sku: '', line: 'NMN', name: '', vol: '', supply: '', rrp: '', active: true }); render(); };
  $('#rs').onclick = () => { S.f.draft = null; render(); toast('저장된 상태로 되돌렸어요'); };
  $('#sv').onclick = async () => {
    collect();
    const settings = {};
    $$('[data-st]').forEach(i => settings[i.dataset.st] = i.value.trim());
    $$('[data-nt]').forEach(i => settings[i.dataset.nt] = i.checked ? 'on' : 'off');
    const r = await act('adminConfig', { branches: d.branches.filter(b => b.name), products: d.products.filter(p => p.name), settings }, '저장했어요');
    if (r) { S.f.draft = null; render(); }
  };
}

/* ---------- start ---------- */
if (!API) {
  $('#app').innerHTML = landingView();
  bindLanding();
  S.loginMsg = '';
} else render();
window.addEventListener('pageshow', e => { if (e.persisted && S.token) load(true).catch(() => {}); });
})();
