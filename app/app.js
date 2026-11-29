/* Tin GDNN: app đọc tin từ API Apps Script (doGet/doPost). Không có khóa bí mật nào nằm trong mã này:
   địa chỉ API và mã truy cập do người dùng nhập, lưu trên máy (localStorage). */
'use strict';

const VERSION = '1.0.0';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bộ nhớ đầy hoặc bị chặn */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* bỏ qua */ } }
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const idNum = (id) => { const m = String(id || '').match(/(\d+)/); return m ? +m[1] : 0; };

const state = {
  cfg: LS.get('cfg', { apiUrl: '', token: '', ntfy: '' }),
  items: [],
  updatedAt: null,
  demo: false,
  seenBefore: LS.get('seen_id', 0),
  filter: { level: '', type: '', topic: '', channel: '', review: '', q: '' },
  dashAt: 0,
  installEvt: null
};

const TITLES = { tin: 'Bảng tin', gui: 'Gửi link', theodoi: 'Theo dõi', caidat: 'Cài đặt' };
const TYPES = ['VBQPPL mới ban hành', 'Dự thảo lấy ý kiến', 'Sửa đổi, bãi bỏ, hết hiệu lực', 'Hướng dẫn, công văn chỉ đạo',
  'Vi phạm được phản ánh', 'Xử lý, kết luận thanh tra', 'Tin chung, sự kiện'];
const TOPICS = ['Giáo dục nghề nghiệp', 'Giáo dục thường xuyên', 'Trung cấp', 'Hệ 9+ / trung học nghề', 'Liên kết đào tạo với doanh nghiệp'];

/* ---------- Khởi động ---------- */
document.addEventListener('DOMContentLoaded', () => {
  detectPlatform();
  readIncomingLinks();
  fillSelect($('#fType'), TYPES);
  fillSelect($('#fTopic'), TOPICS);
  bindUI();
  $('#ver').textContent = VERSION;

  const cache = LS.get('tin_cache', null);
  if (cache && cache.items) { state.items = cache.items; state.updatedAt = cache.at; }
  route();
  renderList();
  if (isConfigured()) refresh();
  else showBanner('Chưa kết nối hệ thống. Vào <a href="#caidat">Cài đặt</a> để nhập địa chỉ Ứng dụng web và mã truy cập, hoặc <a href="#" id="demoLink">xem thử dữ liệu mẫu</a>.');

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isConfigured() && Date.now() - (state.fetchedAt || 0) > 10 * 60 * 1000) refresh();
  });
});

window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installEvt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { state.installEvt = null; toast('Đã cài app Tin GDNN'); renderInstall(); });

function detectPlatform() {
  const ua = navigator.userAgent;
  state.ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  state.android = /Android/.test(ua);
  state.standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  document.body.classList.toggle('is-ios', state.ios);
  document.body.classList.toggle('is-android', state.android);
}

/** Link cài đặt (#ketnoi=...) và nội dung được chia sẻ vào app (Android). */
function readIncomingLinks() {
  const h = location.hash;
  if (h.startsWith('#ketnoi=')) {
    try {
      const obj = JSON.parse(decodeURIComponent(escape(atob(h.slice(8).replace(/-/g, '+').replace(/_/g, '/')))));
      state.cfg = { apiUrl: obj.u || '', token: obj.t || '', ntfy: obj.n || state.cfg.ntfy || '' };
      LS.set('cfg', state.cfg);
      setTimeout(() => toast('Đã nhận cấu hình kết nối'), 300);
    } catch (e) { setTimeout(() => toast('Link cài đặt không hợp lệ'), 300); }
    history.replaceState(null, '', location.pathname + '#tin');
  }
  const p = new URLSearchParams(location.search);
  const shared = [p.get('share_url'), p.get('share_text'), p.get('share_title')].filter(Boolean).join(' ');
  if (shared) {
    const m = shared.match(/https?:\/\/\S+/);
    $('#linkUrl').value = m ? m[0] : '';
    $('#linkNote').value = (p.get('share_title') || '').slice(0, 300);
    history.replaceState(null, '', location.pathname + '#gui');
  }
}

function isConfigured() { return !!(state.cfg.apiUrl && /^https:\/\//.test(state.cfg.apiUrl)); }

/* ---------- Điều hướng ---------- */
function route() {
  const v = (location.hash.replace('#', '') || 'tin').split('?')[0];
  const view = TITLES[v] ? v : 'tin';
  $$('.view').forEach((s) => { s.hidden = s.id !== 'view-' + view; });
  $$('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
  $('#screenTitle').textContent = TITLES[view];
  if (view === 'theodoi') loadDash();
  if (view === 'caidat') renderSettings();
  window.scrollTo(0, 0);
}

/* ---------- Gọi API ---------- */
async function apiGet(params) {
  const url = new URL(state.cfg.apiUrl);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  if (state.cfg.token) url.searchParams.set('token', state.cfg.token);
  const res = await fetch(url.toString(), { redirect: 'follow' });
  if (!res.ok) throw new Error('Máy chủ trả lỗi ' + res.status);
  const j = await res.json().catch(() => { throw new Error('Máy chủ không trả JSON. Kiểm tra quyền truy cập của Ứng dụng web.'); });
  if (j.loi) throw new Error(j.loi);
  return j;
}

async function apiPost(body) {
  // text/plain để trình duyệt không gửi yêu cầu kiểm tra trước (Apps Script không hỗ trợ)
  const res = await fetch(state.cfg.apiUrl, {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ token: state.cfg.token }, body))
  });
  const j = await res.json().catch(() => { throw new Error('Máy chủ không trả JSON'); });
  if (j.loi) throw new Error(j.loi);
  return j;
}

async function refresh() {
  if (state.demo) { loadDemo(); return; }
  if (!isConfigured()) { toast('Chưa kết nối. Vào Cài đặt.'); return; }
  const btn = $('#refreshBtn');
  btn.classList.add('spin');
  try {
    const j = await apiGet({ loai: 'tin', so: 300 });
    state.items = j.tin || [];
    state.updatedAt = j.cap_nhat;
    state.fetchedAt = Date.now();
    LS.set('tin_cache', { at: j.cap_nhat, items: state.items });
    const maxId = state.items.reduce((m, it) => Math.max(m, idNum(it['Mã tin'])), 0);
    if (maxId) LS.set('seen_id', maxId);
    hideBanner();
    renderList();
    if (!$('#view-theodoi').hidden) loadDash(true);
  } catch (e) {
    showBanner('Không tải được tin mới: ' + esc(e.message) + (state.items.length ? '. Đang hiện bản lưu lúc ' + esc(state.updatedAt || '') + '.' : ''));
  } finally {
    btn.classList.remove('spin');
  }
}

/* ---------- Bảng tin ---------- */
function fillSelect(sel, arr) { arr.forEach((v) => sel.insertAdjacentHTML('beforeend', '<option>' + esc(v) + '</option>')); }

function channelOf(it) {
  const k = String(it['Kênh thu thập'] || '');
  if (/Người dùng gửi/.test(k)) return 'gui';
  if (/Serper|Gemini|Facebook|TikTok/i.test(k)) return 'mxh';
  return 'bao';
}

function matches(it) {
  const f = state.filter;
  if (f.level && it['Mức độ'] !== f.level) return false;
  if (f.type && it['Loại tin'] !== f.type) return false;
  if (f.topic && it['Chủ đề'] !== f.topic) return false;
  if (f.channel && channelOf(it) !== f.channel) return false;
  if (f.review === 'cho' && !/Chờ duyệt|Chưa kiểm chứng/.test(it['Trạng thái kiểm duyệt'])) return false;
  if (f.review && f.review !== 'cho' && it['Trạng thái kiểm duyệt'] !== f.review) return false;
  if (f.q) {
    const hay = norm([it['Tiêu đề'], it['Tóm tắt'], it['Nguồn'], it['Địa phương'], it['Cơ sở được nêu tên'], it['Số hiệu văn bản']].join(' '));
    if (!f.q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }

function levelClass(l) { return l === 'Cao' ? 'cao' : (l === 'Trung bình' ? 'tb' : 'thap'); }

function renderList() {
  const list = $('#list');
  const shown = state.items.filter(matches);
  $('#count').textContent = state.items.length
    ? shown.length + ' / ' + state.items.length + ' tin' + (state.updatedAt ? ' · cập nhật ' + state.updatedAt : '') + (state.demo ? ' · DỮ LIỆU MẪU' : '')
    : '';
  $('#empty').hidden = shown.length > 0 || !state.items.length;
  list.innerHTML = shown.map((it) => {
    const lv = it['Mức độ'] || '';
    const isNew = state.seenBefore && idNum(it['Mã tin']) > state.seenBefore;
    const review = it['Trạng thái kiểm duyệt'] || '';
    const facts = [
      it['Địa phương'] && '📍 ' + it['Địa phương'],
      it['Cơ sở được nêu tên'] && '🏫 ' + it['Cơ sở được nêu tên'],
      it['Số hiệu văn bản'] && '📄 ' + it['Số hiệu văn bản'],
      it['Ngày hiệu lực'] && 'Hiệu lực ' + it['Ngày hiệu lực']
    ].filter(Boolean).join(' · ');
    return '<li class="item lv-' + levelClass(lv) + '" data-id="' + esc(it['Mã tin']) + '">' +
      '<div class="meta">' +
        (lv ? '<span class="badge ' + levelClass(lv) + '">' + esc(lv) + '</span>' : '') +
        (it['Loại tin'] ? '<span class="badge type">' + esc(it['Loại tin']) + '</span>' : '') +
        (isNew ? '<span class="badge new">Mới</span>' : '') +
        (review === 'Đã duyệt' ? '<span class="badge ok">Đã duyệt</span>' : '') +
      '</div>' +
      '<h3>' + esc(it['Tiêu đề']) + '</h3>' +
      '<div class="src">' + esc(it['Nguồn'] || '') + ' · ' + esc(it['Ngày đăng'] || it['Ngày thu thập'] || '') +
        (channelOf(it) === 'mxh' ? ' · MXH' : '') + (review && review !== 'Đã duyệt' ? ' · ' + esc(review) : '') + '</div>' +
      (it['Tóm tắt'] ? '<p class="sum">' + esc(it['Tóm tắt']) + '</p>' : '') +
      (facts ? '<p class="facts">' + esc(facts) + '</p>' : '') +
      '<div class="actions">' +
        (it['Link bài gốc'] ? '<a class="btn primary" href="' + esc(it['Link bài gốc']) + '" target="_blank" rel="noopener">Mở bài gốc</a>' : '') +
        '<button class="btn ghost" data-act="share">Chia sẻ</button>' +
        (state.cfg.token && review !== 'Đã duyệt' ? '<button class="btn good" data-act="Đã duyệt">Duyệt</button>' : '') +
        (state.cfg.token ? '<button class="btn danger" data-act="Loại bỏ">Loại bỏ</button>' : '') +
      '</div></li>';
  }).join('');
}

async function onItemClick(e) {
  const li = e.target.closest('.item');
  if (!li) return;
  const act = e.target.closest('[data-act]');
  if (e.target.closest('a')) return;
  if (!act) { li.classList.toggle('open'); return; }
  const it = state.items.find((x) => String(x['Mã tin']) === li.dataset.id);
  if (!it) return;
  if (act.dataset.act === 'share') {
    const data = { title: it['Tiêu đề'], text: it['Tiêu đề'] + (it['Tóm tắt'] ? '\n' + it['Tóm tắt'] : ''), url: it['Link bài gốc'] || undefined };
    if (navigator.share) navigator.share(data).catch(() => {});
    else { copyText((data.title || '') + '\n' + (data.url || '')); toast('Đã chép tiêu đề và link'); }
    return;
  }
  if (state.demo) { toast('Đang xem dữ liệu mẫu, không ghi được'); return; }
  act.disabled = true;
  try {
    await apiPost({ hanh_dong: 'duyet', ma_tin: it['Mã tin'], trang_thai: act.dataset.act });
    it['Trạng thái kiểm duyệt'] = act.dataset.act;
    if (act.dataset.act === 'Loại bỏ') state.items = state.items.filter((x) => x !== it);
    LS.set('tin_cache', { at: state.updatedAt, items: state.items });
    renderList();
    toast(act.dataset.act === 'Loại bỏ' ? 'Đã loại bỏ tin' : 'Đã duyệt tin');
  } catch (err) { toast('Lỗi: ' + err.message); act.disabled = false; }
}

/* ---------- Gửi link ---------- */
async function sendLink() {
  const url = $('#linkUrl').value.trim();
  const out = $('#sendResult');
  if (!/^https?:\/\/\S+$/.test(url)) { out.textContent = 'Hãy dán một link bắt đầu bằng https://'; return; }
  if (!isConfigured() || !state.cfg.token) { out.innerHTML = 'Cần nhập địa chỉ hệ thống và mã truy cập trong <a href="#caidat">Cài đặt</a> trước.'; return; }
  const btn = $('#sendLink');
  btn.disabled = true; btn.textContent = 'Đang gửi… (có thể mất 10–20 giây)';
  out.textContent = '';
  try {
    const j = await apiPost({ hanh_dong: 'gui_link', url, ghi_chu: $('#linkNote').value.trim() });
    out.innerHTML = j.trung
      ? 'Link này đã có trong hệ thống (mã ' + esc(j.ma_tin) + ').'
      : '✅ Đã ghi tin <b>' + esc(j.ma_tin) + '</b>: ' + esc(j.tieu_de) + (j.loai_tin ? ' (' + esc(j.loai_tin) + ', mức ' + esc(j.muc_do) + ')' : '');
    $('#linkUrl').value = ''; $('#linkNote').value = '';
    refresh();
  } catch (e) {
    out.textContent = 'Không gửi được: ' + e.message;
  } finally {
    btn.disabled = false; btn.textContent = 'Gửi';
  }
}

/* ---------- Theo dõi ---------- */
async function loadDash(force) {
  const box = $('#dash');
  if (state.demo) { renderDash(demoOverview()); return; }
  if (!isConfigured()) { box.innerHTML = '<p class="muted">Chưa kết nối hệ thống. Vào <a href="#caidat">Cài đặt</a>.</p>'; return; }
  if (!force && state.dash && Date.now() - state.dashAt < 5 * 60 * 1000) { renderDash(state.dash); return; }
  if (!state.dash) box.innerHTML = '<p class="muted">Đang tải…</p>';
  try {
    state.dash = await apiGet({ loai: 'tong_quan' });
    state.dashAt = Date.now();
    renderDash(state.dash);
  } catch (e) {
    box.innerHTML = '<p class="muted">Không tải được số liệu: ' + esc(e.message) + '</p>';
  }
}

function bars(obj, order) {
  const entries = Object.entries(obj || {});
  if (order) entries.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  else entries.sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map((e) => e[1]));
  return '<div class="bars">' + entries.map(([k, v]) =>
    '<div class="bar"><span>' + esc(k) + '</span><span class="track"><span class="fill" style="width:' + (v / max * 100).toFixed(1) + '%"></span></span><span class="n">' + v + '</span></div>'
  ).join('') + '</div>';
}

function renderDash(d) {
  const t = d.tin || {}, s = d.nguon || {};
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const key = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    days.push([key, (t.theo_ngay || {})[key] || 0]);
  }
  const maxDay = Math.max(1, ...days.map((x) => x[1]));
  const runs = (d.lan_chay || []).slice(0, 10);
  const lastErr = runs.find((r) => Number(r.loi) > 0);
  $('#dash').innerHTML =
    '<div class="kpis">' +
      '<div class="kpi"><b>' + (t.h24 || 0) + '</b><span>tin mới 24 giờ</span></div>' +
      '<div class="kpi"><b>' + (t.d7 || 0) + '</b><span>tin trong 7 ngày</span></div>' +
      '<div class="kpi"><b>' + (t.cho_duyet || 0) + '</b><span>tin chờ duyệt / kiểm chứng</span></div>' +
      '<div class="kpi"><b>' + (s.tong || 0) + '</b><span>nguồn (' + (s.moi_7_ngay || 0) + ' mới trong 7 ngày)</span></div>' +
    '</div>' +
    '<div class="card pad"><h2>Tin thu thập 7 ngày qua</h2><div class="cols">' +
      days.map(([k, v]) => '<div class="c"><em>' + v + '</em><i style="height:' + (v / maxDay * 80).toFixed(0) + '%"></i>' + k.slice(8) + '/' + k.slice(5, 7) + '</div>').join('') +
    '</div></div>' +
    '<div class="card pad"><h2>Theo loại tin (7 ngày)</h2>' + bars(t.theo_loai) + '</div>' +
    '<div class="card pad"><h2>Theo mức độ (7 ngày)</h2>' + bars(t.theo_muc_do, ['Cao', 'Trung bình', 'Thấp', 'Chưa rõ']) + '</div>' +
    '<div class="card pad"><h2>Theo kênh (7 ngày)</h2>' + bars(t.theo_kenh) + '</div>' +
    '<div class="card pad"><h2>Nguồn theo trạng thái</h2>' +
      bars(s.theo_trang_thai, ['Đang theo dõi', 'Thử nghiệm', 'Nguồn đề xuất', 'Hạ cấp', 'Tạm dừng', 'Cần xác minh', 'Chặn', 'Chưa rõ']) + '</div>' +
    (s.top && s.top.length ? '<div class="card pad"><h2>Nguồn điểm cao nhất</h2><table class="runs">' +
      s.top.map((x) => '<tr><td>' + esc(x.ten) + '<br><span class="muted">' + esc(x.trang_thai) + ' · ' + esc(x.tin_30 || 0) + ' tin/30 ngày</span></td><td style="text-align:right"><b>' + esc(x.diem) + '</b></td></tr>').join('') +
      '</table></div>' : '') +
    '<div class="card pad"><h2>Các lần chạy gần nhất</h2>' +
      (lastErr ? '<p class="small err" style="color:var(--high)">Có lỗi lúc ' + esc(lastErr.thoi_gian) + ': ' + esc(lastErr.ghi_chu || '') + '</p>' : '') +
      '<table class="runs">' + runs.map((r) =>
        '<tr><td>' + esc(String(r.thoi_gian).slice(5)) + '</td><td>' + esc(r.tac_vu) + '</td><td>+' + esc(r.tin_moi) + ' tin' +
        (Number(r.nguon_moi) ? ', +' + esc(r.nguon_moi) + ' nguồn' : '') + '</td><td class="' + (Number(r.loi) ? 'err' : '') + '">' +
        (Number(r.loi) ? esc(r.loi) + ' lỗi' : 'OK') + '</td></tr>').join('') + '</table></div>' +
    '<p class="muted small">Cập nhật ' + esc(d.cap_nhat || '') + (state.demo ? ' · DỮ LIỆU MẪU' : '') + '</p>';
}

/* ---------- Cài đặt ---------- */
function renderSettings() {
  $('#apiUrl').value = state.cfg.apiUrl || '';
  $('#apiToken').value = state.cfg.token || '';
  $('#ntfyTopic').value = state.cfg.ntfy || '';
  updateNtfyLink();
  renderInstall();
  const cache = LS.get('tin_cache', null);
  $('#cacheInfo').textContent = cache ? 'Đang lưu ' + (cache.items || []).length + ' tin để xem khi mất mạng (bản lúc ' + (cache.at || '?') + ').' : 'Chưa lưu tin nào.';
}

function renderInstall() {
  const body = $('#installBody');
  if (!body) return;
  if (state.standalone) { body.innerHTML = '<p>✅ Bạn đang dùng app đã cài trên màn hình chính.</p>'; return; }
  if (state.ios) {
    const safari = !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    body.innerHTML = (safari ? '' : '<p class="small">Bạn đang mở bằng trình duyệt khác Safari. Nên mở link này bằng <b>Safari</b> để cài.</p>') +
      '<ol class="install-steps">' +
        '<li>Bấm nút <b>Chia sẻ</b> <span aria-hidden="true">(ô vuông có mũi tên lên)</span> ở thanh dưới của Safari.</li>' +
        '<li>Kéo xuống, chọn <b>Thêm vào MH chính</b> (Add to Home Screen).</li>' +
        '<li>Bật <b>Mở dưới dạng ứng dụng web</b> nếu có, rồi bấm <b>Thêm</b>.</li>' +
        '<li>Mở app <b>Tin GDNN</b> từ màn hình chính.</li></ol>';
    return;
  }
  if (state.installEvt) {
    body.innerHTML = '<p>Cài app để mở nhanh từ màn hình chính, chạy toàn màn hình và xem được tin khi mất mạng.</p>' +
      '<button id="installBtn" class="btn primary block">Cài app Tin GDNN</button>';
    $('#installBtn').onclick = async () => {
      state.installEvt.prompt();
      const r = await state.installEvt.userChoice.catch(() => null);
      if (r && r.outcome === 'accepted') toast('Đang cài…');
      state.installEvt = null; renderInstall();
    };
    return;
  }
  body.innerHTML = state.android
    ? '<ol class="install-steps"><li>Mở link này bằng <b>Chrome</b>.</li><li>Bấm nút <b>⋮</b> góc trên bên phải.</li><li>Chọn <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>), rồi <b>Cài đặt</b>.</li></ol>'
    : '<p class="small">Mở trang này trên điện thoại: Android dùng Chrome, iPhone dùng Safari. Trên máy tính, Chrome/Edge có nút cài ở thanh địa chỉ.</p>';
}

function updateNtfyLink() {
  const topic = $('#ntfyTopic').value.trim();
  const a = $('#ntfyOpen');
  a.hidden = !topic;
  a.href = topic ? 'https://ntfy.sh/' + encodeURIComponent(topic) : '#';
}

async function saveCfg() {
  const out = $('#cfgResult');
  const apiUrl = $('#apiUrl').value.trim();
  if (apiUrl && !/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec/.test(apiUrl)) {
    out.textContent = 'Địa chỉ phải có dạng https://script.google.com/macros/s/…/exec';
    return;
  }
  state.cfg = { apiUrl, token: $('#apiToken').value.trim(), ntfy: $('#ntfyTopic').value.trim() };
  LS.set('cfg', state.cfg);
  state.demo = false;
  if (!apiUrl) { out.textContent = 'Đã lưu.'; return; }
  out.textContent = 'Đang kiểm tra…';
  try {
    const j = await apiGet({ loai: 'tin', so: 1 });
    out.innerHTML = '✅ Kết nối được. Hệ thống trả về ' + esc(j.so_tin) + ' tin thử.' + (state.cfg.token ? '' : ' Chưa có mã truy cập nên chỉ xem được, không gửi link hay duyệt tin.');
    refresh();
  } catch (e) {
    out.textContent = 'Chưa kết nối được: ' + e.message;
  }
}

function shareCfg() {
  if (!isConfigured()) { toast('Nhập và lưu địa chỉ trước'); return; }
  const raw = JSON.stringify({ u: state.cfg.apiUrl, t: state.cfg.token, n: state.cfg.ntfy });
  const enc = btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const link = location.origin + location.pathname + '#ketnoi=' + enc;
  copyText(link);
  $('#cfgResult').innerHTML = 'Đã chép link cài đặt. Mở link này trên điện thoại khác là app tự kết nối. <b>Link chứa mã truy cập, chỉ gửi cho người được phép.</b>';
}

function copyText(s) {
  if (navigator.clipboard) navigator.clipboard.writeText(s).catch(() => fallbackCopy(s));
  else fallbackCopy(s);
}
function fallbackCopy(s) {
  const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* bỏ qua */ }
  ta.remove();
}

/* ---------- Giao diện chung ---------- */
function bindUI() {
  $('#refreshBtn').onclick = () => { refresh(); };
  $('#list').addEventListener('click', onItemClick);
  $('#q').addEventListener('input', debounce((e) => { state.filter.q = norm(e.target.value.trim()); renderList(); }, 200));
  $('#levelChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    $$('#levelChips .chip').forEach((c) => c.classList.toggle('on', c === b));
    state.filter.level = b.dataset.level; renderList();
  });
  [['#fType', 'type'], ['#fTopic', 'topic'], ['#fChannel', 'channel'], ['#fReview', 'review']].forEach(([sel, key]) => {
    $(sel).addEventListener('change', (e) => { state.filter[key] = e.target.value; renderList(); });
  });
  $('#sendLink').onclick = sendLink;
  $('#pasteBtn').onclick = async () => {
    try { const s = await navigator.clipboard.readText(); const m = s.match(/https?:\/\/\S+/); $('#linkUrl').value = m ? m[0] : s; }
    catch (e) { toast('Hãy nhấn giữ ô Link rồi chọn Dán'); }
  };
  $('#saveCfg').onclick = saveCfg;
  $('#shareCfg').onclick = shareCfg;
  $('#ntfyTopic').addEventListener('input', updateNtfyLink);
  $('#ntfyTopic').addEventListener('change', () => { state.cfg.ntfy = $('#ntfyTopic').value.trim(); LS.set('cfg', state.cfg); });
  $('#clearCache').onclick = () => { LS.del('tin_cache'); LS.del('seen_id'); state.items = []; renderList(); renderSettings(); toast('Đã xóa dữ liệu đã lưu'); };
  $('#banner').addEventListener('click', (e) => { if (e.target.id === 'demoLink') { e.preventDefault(); loadDemo(); } });
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function showBanner(html) { const b = $('#banner'); b.innerHTML = html; b.hidden = false; }
function hideBanner() { $('#banner').hidden = true; }
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

/* ---------- Dữ liệu mẫu (chỉ để xem thử giao diện khi chưa kết nối) ---------- */
function loadDemo() {
  state.demo = true;
  const today = new Date();
  const d = (h) => { const x = new Date(today - h * 3600000); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') + ' ' + String(x.getHours()).padStart(2, '0') + ':00'; };
  state.items = [
    { 'Mã tin': 'MAU3', 'Ngày đăng': d(2), 'Tiêu đề': '[Mẫu] Lấy ý kiến dự thảo Thông tư hướng dẫn đào tạo trình độ trung cấp theo hình thức tích lũy mô-đun', 'Nguồn': 'Cổng TTĐT (mẫu)', 'Link bài gốc': '', 'Chủ đề': 'Trung cấp', 'Loại tin': 'Dự thảo lấy ý kiến', 'Địa phương': 'Toàn quốc', 'Tóm tắt': 'Dữ liệu minh họa giao diện, không phải tin thật.', 'Mức độ': 'Trung bình', 'Trạng thái kiểm duyệt': 'Chờ duyệt', 'Kênh thu thập': 'RSS' },
    { 'Mã tin': 'MAU2', 'Ngày đăng': d(5), 'Tiêu đề': '[Mẫu] Phụ huynh phản ánh trung tâm tuyển sinh hệ 9+ thu phí ngoài quy định', 'Nguồn': 'Facebook (mẫu)', 'Link bài gốc': '', 'Chủ đề': 'Hệ 9+ / trung học nghề', 'Loại tin': 'Vi phạm được phản ánh', 'Địa phương': 'Tỉnh A', 'Cơ sở được nêu tên': 'Trung tâm B', 'Tóm tắt': 'Dữ liệu minh họa giao diện, không phải tin thật.', 'Mức độ': 'Cao', 'Trạng thái kiểm duyệt': 'Chưa kiểm chứng', 'Kênh thu thập': 'Serper (Facebook)' },
    { 'Mã tin': 'MAU1', 'Ngày đăng': d(26), 'Tiêu đề': '[Mẫu] Hội nghị gắn kết nhà trường và doanh nghiệp trong đào tạo nghề', 'Nguồn': 'Báo điện tử (mẫu)', 'Link bài gốc': '', 'Chủ đề': 'Liên kết đào tạo với doanh nghiệp', 'Loại tin': 'Tin chung, sự kiện', 'Địa phương': 'Tỉnh C', 'Tóm tắt': 'Dữ liệu minh họa giao diện, không phải tin thật.', 'Mức độ': 'Thấp', 'Trạng thái kiểm duyệt': 'Đã duyệt', 'Kênh thu thập': 'Google News' }
  ];
  state.updatedAt = d(0);
  showBanner('Đang xem <b>dữ liệu mẫu</b>. Vào <a href="#caidat">Cài đặt</a> để kết nối hệ thống thật.');
  renderList();
  if (!$('#view-theodoi').hidden) loadDash();
}

function demoOverview() {
  const theoNgay = {};
  for (let i = 0; i < 7; i++) {
    const x = new Date(Date.now() - i * 86400000);
    theoNgay[x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0')] = [12, 30, 25, 41, 18, 22, 35][i];
  }
  return {
    cap_nhat: state.updatedAt,
    tin: { tong: 183, h24: 12, d7: 183, cho_duyet: 64, theo_ngay: theoNgay,
      theo_loai: { 'Tin chung, sự kiện': 120, 'Vi phạm được phản ánh': 22, 'Dự thảo lấy ý kiến': 14, 'VBQPPL mới ban hành': 9, 'Hướng dẫn, công văn chỉ đạo': 18 },
      theo_muc_do: { 'Cao': 15, 'Trung bình': 48, 'Thấp': 120 },
      theo_kenh: { 'Báo chí, cổng TTĐT': 150, 'Mạng xã hội': 30, 'Người dùng gửi': 3 } },
    nguon: { tong: 52, moi_7_ngay: 20, theo_trang_thai: { 'Đang theo dõi': 30, 'Nguồn đề xuất': 18, 'Thử nghiệm': 3, 'Tạm dừng': 1 },
      top: [{ ten: 'Nguồn mẫu 1', diem: 82, trang_thai: 'Đang theo dõi', tin_30: 25 }, { ten: 'Nguồn mẫu 2', diem: 74, trang_thai: 'Đang theo dõi', tin_30: 12 }] },
    lan_chay: [{ thoi_gian: state.updatedAt, tac_vu: 'Thu thập tin', tin_moi: 8, nguon_moi: 1, loi: 0 }, { thoi_gian: state.updatedAt, tac_vu: 'Tìm Facebook/TikTok (Serper)', tin_moi: 2, nguon_moi: 0, loi: 0 }]
  };
}
