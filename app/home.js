/* Trang chủ kiểu trang báo: tin chính, tin nổi bật, các chuyên mục, tin mới cập nhật.
   Mỗi tiêu đề là đường dẫn tới bài gốc, ghi rõ nguồn. */
'use strict';

const TYPE_SHORT = {
  'VBQPPL mới ban hành': 'VBQPPL mới',
  'Dự thảo lấy ý kiến': 'Dự thảo',
  'Sửa đổi, bãi bỏ, hết hiệu lực': 'Sửa đổi, bãi bỏ',
  'Hướng dẫn, công văn chỉ đạo': 'Hướng dẫn, công văn',
  'Vi phạm được phản ánh': 'Vi phạm phản ánh',
  'Xử lý, kết luận thanh tra': 'Xử lý, thanh tra',
  'Tin chung, sự kiện': 'Tin chung'
};
const SECTIONS = [
  { name: 'Văn bản, chính sách', test: (it) => /VBQPPL|Dự thảo|Sửa đổi|Hướng dẫn/.test(it['Loại tin']), go: { q: '' } },
  { name: 'Vi phạm, thanh tra', test: (it) => /Vi phạm|Xử lý/.test(it['Loại tin']), go: { type: 'Vi phạm được phản ánh' } },
  { name: 'Trên mạng xã hội', test: (it) => platformOf(it) === 'fb' || platformOf(it) === 'tt', go: { channel: 'mxh' } },
  { name: 'Tin chung', test: (it) => !it['Loại tin'] || /Tin chung/.test(it['Loại tin']), go: { type: 'Tin chung, sự kiện' } }
];
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function platformOf(it) {
  const k = String(it['Kênh thu thập'] || '') + ' ' + String(it['Link bài gốc'] || '');
  if (/Người dùng gửi/.test(k)) return 'gui';
  if (/tiktok/i.test(k)) return 'tt';
  if (/Serper|Gemini|facebook|fb\.com/i.test(k)) return 'fb';
  return 'bao';
}

function domainOf(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.|m\.)?([^/?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

/** Tên nguồn để hiển thị: tên báo/fanpage; nếu không có thì tên miền. */
function sourceName(it) {
  let n = String(it['Nguồn'] || '').trim();
  const p = platformOf(it);
  if (/^(facebook|tiktok)\.com\/?/i.test(n)) n = n.replace(/^(facebook|tiktok)\.com\/?@?/i, '');
  if (!n) n = domainOf(it['Link bài gốc']);
  if (p === 'fb' && !/facebook/i.test(n)) n = 'Facebook · ' + n;
  if (p === 'tt' && !/tiktok/i.test(n)) n = 'TikTok · ' + n;
  return n || 'Không rõ nguồn';
}

function itemDate(it) {
  const s = String(it['Ngày đăng'] || it['Ngày thu thập'] || '');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

function ago(d) {
  if (!d) return '';
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return min + ' phút trước';
  const h = Math.round(min / 60);
  if (h < 24) return h + ' giờ trước';
  const days = Math.round(h / 24);
  return days < 7 ? days + ' ngày trước' : d.getDate() + '/' + (d.getMonth() + 1);
}

function score(it) {
  const lv = it['Mức độ'] === 'Cao' ? 3 : (it['Mức độ'] === 'Trung bình' ? 2 : 1);
  const t = /VBQPPL|Sửa đổi|Xử lý/.test(it['Loại tin']) ? 1 : (/Vi phạm|Dự thảo/.test(it['Loại tin']) ? .6 : 0);
  const d = itemDate(it);
  const ageDays = d ? Math.max(0, (Date.now() - d) / 86400000) : 30;
  return lv + t - ageDays * 0.35; // tin quan trọng nhưng cũ dần nhường chỗ
}

function link(it, inner) {
  const href = it['Link bài gốc'];
  return href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + inner + '</a>' : '<span>' + inner + '</span>';
}

function kicker(it) {
  return '<span class="kicker' + (it['Mức độ'] === 'Cao' ? ' hot' : '') + '">' + esc(TYPE_SHORT[it['Loại tin']] || it['Loại tin'] || 'Tin') +
    (it['Địa phương'] && !/toàn quốc/i.test(it['Địa phương']) ? ' · ' + esc(it['Địa phương']) : '') + '</span>';
}

function byline(it) {
  return '<span class="byline"><b>' + esc(sourceName(it)) + '</b> · ' + esc(ago(itemDate(it))) +
    (/Chưa kiểm chứng/.test(it['Trạng thái kiểm duyệt']) ? ' · <i>chưa kiểm chứng</i>' : '') + '</span>';
}

function story(it, size) {
  const sum = size !== 'small' && it['Tóm tắt'] ? '<p class="dek">' + esc(it['Tóm tắt']) + '</p>' : '';
  return '<article class="story ' + size + '">' + kicker(it) + '<h3>' + link(it, esc(it['Tiêu đề'])) + '</h3>' + sum + byline(it) + '</article>';
}

function renderHome() {
  const box = $('#home');
  if (!box) return;
  const items = (state.items || []).filter((it) => it['Tiêu đề']);
  const today = new Date();
  const head = '<header class="masthead">' +
    '<p class="mast-date">' + WEEKDAYS[today.getDay()] + ', ' + today.getDate() + '/' + (today.getMonth() + 1) + '/' + today.getFullYear() +
      (state.updatedAt ? ' · cập nhật ' + esc(String(state.updatedAt).slice(11, 16) || state.updatedAt) : '') + (state.demo ? ' · <b>DỮ LIỆU MẪU</b>' : '') + '</p>' +
    '<h2 class="mast-title">Tin GDNN</h2>' +
    '<p class="mast-sub">Giáo dục nghề nghiệp · GDTX · Trung cấp · Hệ 9+ · Liên kết đào tạo</p></header>';

  if (!items.length) {
    box.innerHTML = head + '<p class="muted center" style="padding:30px 0">' +
      (state.loadError ? 'Không tải được tin: ' + esc(state.loadError) + '. Bấm nút tải lại ở góc trên.' : 'Đang tải tin…') + '</p>';
    return;
  }

  const now = Date.now();
  const recent = (it, days) => { const d = itemDate(it); return d && now - d < days * 86400000; };
  const h24 = items.filter((it) => recent(it, 1)).length;
  const cao = items.filter((it) => it['Mức độ'] === 'Cao' && recent(it, 7)).length;

  const ranked = items.slice().sort((a, b) => score(b) - score(a));
  const latest = items.slice().sort((a, b) => (itemDate(b) || 0) - (itemDate(a) || 0));
  const used = new Set();
  const take = (arr, n) => { const out = []; for (const it of arr) { if (out.length >= n) break; if (!used.has(it)) { used.add(it); out.push(it); } } return out; };
  const lead = take(ranked, 1)[0];
  const tops = take(ranked, 4);

  const sections = SECTIONS.map((sec) => {
    const list = take(latest.filter(sec.test), 5);
    if (!list.length) return '';
    return '<section class="desk"><div class="desk-h"><h2>' + esc(sec.name) + '</h2>' +
      '<button class="link-btn" data-go=\'' + JSON.stringify(sec.go) + '\'>Xem thêm →</button></div>' +
      story(list[0], 'medium') +
      (list.length > 1 ? '<ul class="heads">' + list.slice(1).map((it) => '<li>' + story(it, 'small') + '</li>').join('') + '</ul>' : '') +
      '</section>';
  }).join('');

  box.innerHTML = head +
    '<div class="ticker"><span><b>' + h24 + '</b> tin mới trong 24 giờ</span><span><b>' + cao + '</b> tin mức Cao trong 7 ngày</span></div>' +
    '<div class="front"><div class="lead">' + story(lead, 'large') + '</div>' +
      '<div class="tops">' + tops.map((it) => story(it, 'medium')).join('') + '</div></div>' +
    '<div class="desks">' + sections + '</div>' +
    '<section class="desk wire"><div class="desk-h"><h2>Mới cập nhật</h2><button class="link-btn" data-go=\'{}\'>Tất cả tin →</button></div>' +
      '<ul class="wire-list">' + latest.slice(0, 12).map((it) => '<li><time>' + esc(ago(itemDate(it))) + '</time>' +
        link(it, esc(it['Tiêu đề'])) + '<span class="wire-src">' + esc(sourceName(it)) + '</span></li>').join('') + '</ul></section>' +
    '<p class="muted small center">Bấm vào tiêu đề để đọc bài gốc tại nguồn. Tin ghi "chưa kiểm chứng" là tin mạng xã hội hệ thống tự tìm, chưa có người xác minh.</p>';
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

/** Dữ liệu mẫu (chỉ để xem thử giao diện, không phải tin thật). */
function demoItems() {
  const types = Object.keys(TYPE_SHORT);
  const topics = ['giáo dục nghề nghiệp', 'giáo dục thường xuyên', 'trung cấp', 'hệ 9+', 'liên kết đào tạo'];
  const places = ['Toàn quốc', 'Hà Nội', 'TP Hồ Chí Minh', 'Nghệ An', 'Thanh Hóa', 'Đà Nẵng', 'Cần Thơ', ''];
  const sources = ['Báo mẫu A', 'Báo mẫu B', 'Cổng TTĐT mẫu', 'Báo mẫu C'];
  const chans = ['RSS', 'Google News', 'RSS', 'Serper (Facebook)', 'Serper (TikTok)', 'Google News'];
  const out = []; let seed = 7;
  const rnd = (n) => { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); };
  for (let i = 0; i < 60; i++) {
    const t = types[rnd(10) < 4 ? 6 : rnd(6)];
    const lv = /VBQPPL|Sửa đổi|Xử lý/.test(t) ? 'Cao' : (/Vi phạm|Dự thảo/.test(t) ? 'Trung bình' : 'Thấp');
    const d = new Date(Date.now() - (i * 3 + rnd(3)) * 3600000);
    const ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':00';
    const ch = chans[i % 6];
    out.push({ 'Mã tin': 'MAU' + (100 - i), 'Ngày đăng': ds, 'Ngày thu thập': ds,
      'Tiêu đề': '[Mẫu] ' + TYPE_SHORT[t] + ' liên quan ' + topics[rnd(5)] + ', tin minh họa số ' + (i + 1),
      'Nguồn': /Facebook/.test(ch) ? 'Fanpage mẫu' : (/TikTok/.test(ch) ? 'Kênh mẫu' : sources[rnd(4)]),
      'Link bài gốc': '', 'Loại tin': t, 'Địa phương': places[rnd(8)], 'Tóm tắt': 'Dữ liệu minh họa giao diện, không phải tin thật.',
      'Mức độ': lv, 'Trạng thái kiểm duyệt': /Serper/.test(ch) ? 'Chưa kiểm chứng' : 'Chờ duyệt', 'Kênh thu thập': ch });
  }
  return out;
}
