/* Trang chủ dạng dashboard: tổng hợp tin từ danh sách tin đã tải (state.items) và số liệu hệ thống (state.dash). */
'use strict';

const LEVELS = ['Cao', 'Trung bình', 'Thấp'];
const TYPE_META = {
  'VBQPPL mới ban hành': { short: 'VBQPPL mới', icon: '📜' },
  'Dự thảo lấy ý kiến': { short: 'Dự thảo', icon: '📝' },
  'Sửa đổi, bãi bỏ, hết hiệu lực': { short: 'Sửa đổi, bãi bỏ', icon: '✏️' },
  'Hướng dẫn, công văn chỉ đạo': { short: 'Hướng dẫn, công văn', icon: '📨' },
  'Vi phạm được phản ánh': { short: 'Vi phạm phản ánh', icon: '⚠️' },
  'Xử lý, kết luận thanh tra': { short: 'Xử lý, thanh tra', icon: '⚖️' },
  'Tin chung, sự kiện': { short: 'Tin chung', icon: '📰' }
};
const PLATFORMS = [
  { key: 'bao', name: 'Báo chí, cổng TTĐT', color: 'var(--brand)' },
  { key: 'fb', name: 'Facebook', color: '#4267b2' },
  { key: 'tt', name: 'TikTok', color: '#e4405f' },
  { key: 'gui', name: 'Người dùng gửi', color: 'var(--mid)' }
];

function platformOf(it) {
  const k = String(it['Kênh thu thập'] || '') + ' ' + String(it['Link bài gốc'] || '');
  if (/Người dùng gửi/.test(k)) return 'gui';
  if (/tiktok/i.test(k)) return 'tt';
  if (/Serper|Gemini|facebook|fb\.com/i.test(k)) return 'fb';
  return 'bao';
}

/** Ngày giờ ghi nhận tin (ưu tiên ngày thu thập để thống kê ổn định). */
function itemDate(it) {
  const s = String(it['Ngày thu thập'] || it['Ngày đăng'] || '');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function ago(d) {
  if (!d) return '';
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return min + ' phút trước';
  const h = Math.round(min / 60);
  if (h < 24) return h + ' giờ trước';
  return Math.round(h / 24) + ' ngày trước';
}

/** Tính toàn bộ số liệu cho trang chủ. */
function homeStats(items) {
  const now = Date.now(), DAY = 86400000;
  const s = { h24: 0, prev24: 0, d7: 0, cao7: 0, cao24: 0, pending: 0, newSince: 0,
    byDay: {}, byType: {}, typeLatest: {}, byPlatform: {}, byTopic: {}, byPlace: {}, bySource: {}, attention: [] };
  for (let i = 13; i >= 0; i--) s.byDay[dayKey(new Date(now - i * DAY))] = { Cao: 0, 'Trung bình': 0, 'Thấp': 0, total: 0 };
  items.forEach((it) => {
    const d = itemDate(it);
    const age = d ? (now - d) / DAY : 99;
    const lv = LEVELS.includes(it['Mức độ']) ? it['Mức độ'] : 'Thấp';
    if (/Chờ duyệt|Chưa kiểm chứng/.test(it['Trạng thái kiểm duyệt'])) s.pending++;
    if (state.seenBefore && idNum(it['Mã tin']) > state.seenBefore) s.newSince++;
    if (age <= 1) { s.h24++; if (lv === 'Cao') s.cao24++; } else if (age <= 2) s.prev24++;
    if (d && s.byDay[dayKey(d)]) { s.byDay[dayKey(d)][lv]++; s.byDay[dayKey(d)].total++; }
    if (age > 7) return;
    s.d7++;
    if (lv === 'Cao') s.cao7++;
    const type = it['Loại tin'] || 'Tin chung, sự kiện';
    s.byType[type] = (s.byType[type] || 0) + 1;
    if (!s.typeLatest[type]) s.typeLatest[type] = it; // danh sách đã xếp mới nhất trước
    const p = platformOf(it);
    s.byPlatform[p] = (s.byPlatform[p] || 0) + 1;
    if (it['Chủ đề']) s.byTopic[it['Chủ đề']] = (s.byTopic[it['Chủ đề']] || 0) + 1;
    const place = String(it['Địa phương'] || '').trim();
    if (place && !/toàn quốc/i.test(place)) s.byPlace[place] = (s.byPlace[place] || 0) + 1;
    if (it['Nguồn']) s.bySource[it['Nguồn']] = (s.bySource[it['Nguồn']] || 0) + 1;
    if (lv === 'Cao' || (lv === 'Trung bình' && /Vi phạm|Xử lý|Dự thảo|VBQPPL|Sửa đổi/.test(type))) s.attention.push(it);
  });
  s.attention.sort((a, b) => (a['Mức độ'] === 'Cao' ? 0 : 1) - (b['Mức độ'] === 'Cao' ? 0 : 1) || (itemDate(b) || 0) - (itemDate(a) || 0));
  return s;
}

function topEntries(obj, n) { return Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n); }

/** Biểu đồ cột chồng 14 ngày theo mức độ (SVG). */
function trendSvg(byDay) {
  const days = Object.entries(byDay);
  const max = Math.max(1, ...days.map(([, v]) => v.total));
  const W = 340, H = 130, padB = 18, padT = 14, gap = 4;
  const bw = (W - gap * (days.length - 1)) / days.length;
  let out = '';
  days.forEach(([k, v], i) => {
    const x = i * (bw + gap);
    let y = H - padB;
    [['Thấp', 'var(--low)'], ['Trung bình', 'var(--mid)'], ['Cao', 'var(--high)']].forEach(([lv, col]) => {
      const h = v[lv] / max * (H - padB - padT);
      if (h > 0) { y -= h; out += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="' + col + '" opacity="' + (lv === 'Thấp' ? .45 : .9) + '"><title>' + k.slice(8) + '/' + k.slice(5, 7) + ': ' + v[lv] + ' tin ' + lv + '</title></rect>'; }
    });
    if (v.total) out += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" text-anchor="middle" class="t-num">' + v.total + '</text>';
    if (i % 2 === (days.length - 1) % 2) out += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" class="t-lbl">' + k.slice(8) + '/' + k.slice(5, 7) + '</text>';
  });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="trend" role="img" aria-label="Số tin 14 ngày qua theo mức độ">' + out + '</svg>';
}

/** Thanh tỉ lệ nhiều màu cho nền tảng. */
function shareBar(byPlatform) {
  const total = PLATFORMS.reduce((a, p) => a + (byPlatform[p.key] || 0), 0) || 1;
  return '<div class="share">' + PLATFORMS.map((p) => {
    const v = byPlatform[p.key] || 0;
    return v ? '<span style="flex:' + v + ';background:' + p.color + '" title="' + esc(p.name) + ': ' + v + '"></span>' : '';
  }).join('') + '</div><ul class="legend">' + PLATFORMS.map((p) =>
    '<li><button class="link-btn" data-go=\'' + JSON.stringify({ channel: p.key }) + '\'>' +
    '<i style="background:' + p.color + '"></i>' + esc(p.name) + '</button><b>' + (byPlatform[p.key] || 0) + '</b><span class="muted">' + Math.round((byPlatform[p.key] || 0) / total * 100) + '%</span></li>').join('') + '</ul>';
}

function statusPill(d) {
  const runs = (d && d.lan_chay) || [];
  if (!runs.length) return '';
  const last = runs[0];
  const lastAt = itemDate({ 'Ngày thu thập': last.thoi_gian });
  const recentErr = runs.slice(0, 4).some((r) => Number(r.loi) > 0);
  const stale = lastAt && Date.now() - lastAt > 3 * 3600000;
  const cls = recentErr || stale ? 'warn' : 'ok';
  const txt = recentErr ? 'Có lỗi gần đây' : (stale ? 'Lâu chưa chạy' : 'Hệ thống chạy tốt');
  return '<a href="#theodoi" class="pill ' + cls + '"><i></i>' + txt + ' · lần chạy cuối ' + esc(ago(lastAt)) + '</a>';
}

function miniItem(it) {
  const lv = it['Mức độ'] || '';
  return '<li class="mini lv-' + levelClass(lv) + '"><a href="' + esc(it['Link bài gốc'] || '#tin') + '" target="_blank" rel="noopener">' +
    '<span class="meta">' + (lv ? '<span class="badge ' + levelClass(lv) + '">' + esc(lv) + '</span>' : '') +
    '<span class="badge type">' + esc((TYPE_META[it['Loại tin']] || {}).short || it['Loại tin'] || '') + '</span>' +
    (it['Địa phương'] ? '<span>📍 ' + esc(it['Địa phương']) + '</span>' : '') + '</span>' +
    '<strong>' + esc(it['Tiêu đề']) + '</strong>' +
    '<span class="src">' + esc(it['Nguồn'] || '') + ' · ' + esc(ago(itemDate(it))) + '</span></a></li>';
}

function renderHome() {
  const box = $('#home');
  if (!box) return;
  const items = state.items || [];
  if (!items.length) {
    box.innerHTML = '<div class="card pad"><h2>Chưa có dữ liệu</h2><p class="muted">' +
      (isConfigured() ? 'Đang tải tin…' : 'Vào <a href="#caidat">Cài đặt</a> để kết nối hệ thống, hoặc <a href="#" id="demoLink2">xem thử dữ liệu mẫu</a>.') + '</p></div>';
    const dl = $('#demoLink2'); if (dl) dl.onclick = (e) => { e.preventDefault(); loadDemo(); };
    return;
  }
  const s = homeStats(items);
  const d = state.dash || {};
  const src = d.nguon || {};
  const today = new Date();
  const delta = s.h24 - s.prev24;
  const following = (src.theo_trang_thai || {})['Đang theo dõi'];
  const typeOrder = Object.keys(TYPE_META);

  box.innerHTML =
    '<div class="hero">' +
      '<div><p class="muted small">' + WEEKDAYS[today.getDay()] + ', ' + today.getDate() + '/' + (today.getMonth() + 1) + '/' + today.getFullYear() +
        (state.demo ? ' · <b>DỮ LIỆU MẪU</b>' : '') + '</p>' +
      '<h2 class="hero-title">' + (s.cao24 ? s.cao24 + ' tin mức Cao trong 24 giờ qua' : (s.h24 ? s.h24 + ' tin mới trong 24 giờ qua' : 'Chưa có tin mới trong 24 giờ qua')) + '</h2>' +
      (s.newSince ? '<p class="small"><a href="#tin">' + s.newSince + ' tin mới kể từ lần mở trước →</a></p>' : '') + '</div>' +
      statusPill(d) +
    '</div>' +

    '<div class="kpis k4">' +
      kpi(s.h24, 'Tin mới 24 giờ', delta === 0 ? 'bằng 24 giờ trước đó' : (delta > 0 ? '▲ ' : '▼ ') + Math.abs(delta) + ' so với 24 giờ trước đó', delta > 0 ? 'up' : '', { }) +
      kpi(s.cao7, 'Mức Cao (7 ngày)', s.d7 + ' tin trong 7 ngày', 'hot', { level: 'Cao' }) +
      kpi(s.pending, 'Chờ duyệt, kiểm chứng', 'bấm để duyệt', '', { review: 'cho' }) +
      kpi(following === undefined ? (src.tong || '–') : following, following === undefined ? 'Nguồn' : 'Nguồn đang theo dõi',
        src.moi_7_ngay ? '+' + src.moi_7_ngay + ' nguồn mới / 7 ngày' : '', '', null, '#theodoi') +
    '</div>' +

    '<div class="grid2">' +
      '<section class="card pad span2-md">' +
        '<div class="sec-h"><h2>Cần chú ý</h2><button class="link-btn" data-go=\'{"level":"Cao"}\'>Xem tất cả →</button></div>' +
        (s.attention.length ? '<ul class="minis">' + s.attention.slice(0, 5).map(miniItem).join('') + '</ul>'
          : '<p class="muted small">Không có tin mức Cao hoặc vi phạm, văn bản mới trong 7 ngày.</p>') +
      '</section>' +

      '<section class="card pad">' +
        '<div class="sec-h"><h2>Xu hướng 14 ngày</h2><span class="legend-inline"><i class="dot cao"></i>Cao <i class="dot tb"></i>TB <i class="dot thap"></i>Thấp</span></div>' +
        trendSvg(s.byDay) +
      '</section>' +

      '<section class="card pad">' +
        '<div class="sec-h"><h2>Theo nền tảng (7 ngày)</h2></div>' + shareBar(s.byPlatform) +
      '</section>' +
    '</div>' +

    '<section class="sec"><div class="sec-h"><h2>Theo nhóm tin (7 ngày)</h2><button class="link-btn" data-go=\'{}\'>Bảng tin →</button></div>' +
      '<div class="tiles">' + typeOrder.map((t) => {
        const n = s.byType[t] || 0, latest = s.typeLatest[t];
        return '<button class="tile' + (n ? '' : ' empty') + (/Vi phạm|Xử lý/.test(t) ? ' t-warn' : (/VBQPPL|Sửa đổi|Dự thảo/.test(t) ? ' t-law' : '')) + '" data-go=\'' + JSON.stringify({ type: t }) + '\'>' +
          '<span class="tile-h"><span>' + TYPE_META[t].icon + ' ' + esc(TYPE_META[t].short) + '</span><b>' + n + '</b></span>' +
          '<span class="tile-t">' + (latest ? esc(latest['Tiêu đề']) : 'Chưa có tin') + '</span></button>';
      }).join('') + '</div></section>' +

    '<div class="grid3">' +
      '<section class="card pad"><h2>Chủ đề</h2>' + bars(s.byTopic) + '</section>' +
      '<section class="card pad"><h2>Địa phương được nhắc nhiều</h2>' +
        (Object.keys(s.byPlace).length ? '<div class="chips wrap">' + topEntries(s.byPlace, 10).map(([k, v]) =>
          '<button class="chip" data-go=\'' + JSON.stringify({ q: k }) + '\'>' + esc(k) + ' <b>' + v + '</b></button>').join('') + '</div>'
          : '<p class="muted small">Chưa có tin nêu địa phương cụ thể.</p>') + '</section>' +
      '<section class="card pad"><h2>Nguồn đưa tin nhiều nhất</h2><ol class="rank">' +
        topEntries(s.bySource, 6).map(([k, v]) => '<li><button class="link-btn" data-go=\'' + JSON.stringify({ q: k }) + '\'>' + esc(k) + '</button><b>' + v + '</b></li>').join('') +
      '</ol></section>' +
    '</div>' +
    '<p class="muted small center">Số liệu từ ' + items.length + ' tin mới nhất · cập nhật ' + esc(state.updatedAt || '') + '</p>';
}

function kpi(value, label, sub, cls, go, href) {
  const attrs = href ? 'href="' + href + '"' : 'href="#tin" data-go=\'' + JSON.stringify(go || {}) + '\'';
  return '<a class="kpi ' + (cls || '') + '" ' + attrs + '><b>' + esc(value) + '</b><span>' + esc(label) + '</span>' +
    (sub ? '<small>' + esc(sub) + '</small>' : '') + '</a>';
}

/** Chuyển sang Bảng tin với bộ lọc định sẵn. */
function goFeed(f) {
  state.filter = { level: f.level || '', type: f.type || '', topic: f.topic || '', channel: f.channel || '', review: f.review || '', q: norm(f.q || '') };
  $('#q').value = f.q || '';
  $('#fType').value = state.filter.type; $('#fTopic').value = state.filter.topic;
  $('#fChannel').value = state.filter.channel; $('#fReview').value = state.filter.review;
  $$('#levelChips .chip').forEach((c) => c.classList.toggle('on', c.dataset.level === state.filter.level));
  renderList();
  location.hash = '#tin';
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-go]');
  if (!el || !el.closest('#home')) return;
  e.preventDefault();
  try { goFeed(JSON.parse(el.dataset.go)); } catch (err) { location.hash = '#tin'; }
});

/** Dữ liệu mẫu đủ nhiều để xem thử dashboard (không phải tin thật). */
function demoItems() {
  const types = Object.keys(TYPE_META);
  const topics = ['Giáo dục nghề nghiệp', 'Giáo dục thường xuyên', 'Trung cấp', 'Hệ 9+ / trung học nghề', 'Liên kết đào tạo với doanh nghiệp'];
  const places = ['Toàn quốc', 'Hà Nội', 'TP Hồ Chí Minh', 'Nghệ An', 'Thanh Hóa', 'Đà Nẵng', 'Cần Thơ', 'Bắc Ninh', ''];
  const sources = ['Báo mẫu A', 'Báo mẫu B', 'Cổng TTĐT mẫu', 'Báo mẫu C', 'Trang tin mẫu D'];
  const chans = ['RSS', 'Google News', 'RSS', 'Serper (Facebook)', 'Serper (TikTok)', 'Google News', 'Người dùng gửi qua app'];
  const out = [];
  let seed = 7;
  const rnd = (n) => { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); };
  for (let i = 0; i < 90; i++) {
    const t = types[rnd(10) < 4 ? 6 : rnd(6)];
    const lv = /VBQPPL|Sửa đổi|Xử lý/.test(t) ? 'Cao' : (/Vi phạm|Dự thảo/.test(t) ? 'Trung bình' : (rnd(3) ? 'Thấp' : 'Trung bình'));
    const h = i * 3.6 + rnd(3);
    const d = new Date(Date.now() - h * 3600000);
    const ds = dayKey(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    out.push({ 'Mã tin': 'MAU' + (200 - i), 'Ngày đăng': ds, 'Ngày thu thập': ds, 'Tiêu đề': '[Mẫu] ' + TYPE_META[t].short + ' về ' + topics[rnd(5)].toLowerCase() + ' số ' + (i + 1),
      'Nguồn': chans[i % 7].includes('Facebook') ? 'Facebook (mẫu)' : (chans[i % 7].includes('TikTok') ? 'TikTok (mẫu)' : sources[rnd(5)]),
      'Link bài gốc': '', 'Chủ đề': topics[rnd(5)], 'Loại tin': t, 'Địa phương': places[rnd(9)], 'Tóm tắt': 'Dữ liệu minh họa giao diện, không phải tin thật.',
      'Mức độ': lv, 'Trạng thái kiểm duyệt': rnd(3) ? 'Chờ duyệt' : 'Đã duyệt', 'Kênh thu thập': chans[i % 7] });
  }
  return out;
}
