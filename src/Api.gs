/**
 * API cho app di động / dashboard (triển khai dạng Ứng dụng web).
 *
 * Đọc (GET):
 *   ?loai=tin&so=50&chu_de=...&muc_do=...&tu_khoa=...&token=...   danh sách tin mới nhất
 *   ?loai=nguon&token=...                                        danh sách nguồn
 *   ?loai=tong_quan&token=...                                    số liệu cho màn hình Theo dõi
 *   ?loai=kiem_tra                                               kiểm tra kết nối (không cần token)
 *
 * Ghi (POST, thân là JSON, gửi dạng text/plain để trình duyệt không chặn):
 *   {"token":"...","hanh_dong":"gui_link","url":"...","ghi_chu":"..."}   người dùng gửi link FB/TikTok/báo
 *   {"token":"...","hanh_dong":"duyet","ma_tin":"T0012","trang_thai":"Đã duyệt"}
 *
 * Đọc tin: công khai (app mở là có tin, không cần cài đặt). Muốn bắt buộc token khi đọc thì đặt
 *   Script Property READ_NEEDS_TOKEN = Có.
 * Gửi link: không cần token, trần LINK_PER_DAY lượt/ngày (mặc định 50), tin ghi "Chưa kiểm chứng".
 *   Muốn chỉ người có token mới gửi được thì đặt LINK_NEEDS_TOKEN = Có.
 * Duyệt / loại bỏ tin: luôn cần API_TOKEN.
 */
var REVIEW_CHOICES = ['Đã duyệt', 'Loại bỏ', 'Chờ duyệt', 'Chưa kiểm chứng'];
var USER_LINK_CHANNEL = 'Người dùng gửi qua app';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.loai === 'kiem_tra') return json_({ ok: true, can_token: !!getProp_('API_TOKEN', ''), thoi_gian: fmtDate_(new Date()) });
  var need = getProp_('API_TOKEN', '');
  if (need && getProp_('READ_NEEDS_TOKEN', '') === 'Có' && p.token !== need) return json_({ loi: 'Sai hoặc thiếu token' });

  try {
    if (p.loai === 'nguon') return json_(apiSources_());
    if (p.loai === 'tong_quan') return json_(apiOverview_());
    return json_(apiNews_(p));
  } catch (err) {
    return json_({ loi: err.message });
  }
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ loi: 'Dữ liệu gửi lên không phải JSON' }); }
  var need = getProp_('API_TOKEN', '');
  var hasToken = !!need && body.token === need;
  if (body.hanh_dong === 'gui_link' && !hasToken) {
    if (getProp_('LINK_NEEDS_TOKEN', '') === 'Có') return json_({ loi: 'Cần mã quản trị để gửi link' });
    if (dailyCounter_('guilink') >= Number(getProp_('LINK_PER_DAY', '50'))) return json_({ loi: 'Hôm nay đã nhận đủ số link cho phép, mai gửi tiếp nhé.' });
  } else if (!hasToken) {
    return json_({ loi: need ? 'Sai hoặc thiếu mã quản trị' : 'Chưa đặt API_TOKEN trong Script Properties nên chưa duyệt được tin.' });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return json_({ loi: 'Hệ thống đang chạy thu thập, thử lại sau ít phút.' });
  try {
    if (body.hanh_dong === 'gui_link') {
      var res = apiSubmitLink_(body);
      if (res.ok && !res.trung && !hasToken) dailyCounter_('guilink', 1);
      return json_(res);
    }
    if (body.hanh_dong === 'duyet') return json_(apiReview_(body));
    return json_({ loi: 'Không rõ hành động' });
  } catch (err) {
    return json_({ loi: err.message });
  } finally {
    lock.releaseLock();
  }
}

var API_NEWS_COLS = ['Mã tin', 'Ngày đăng', 'Ngày thu thập', 'Tiêu đề', 'Nguồn', 'Link bài gốc', 'Chủ đề', 'Loại tin',
  'Địa phương', 'Cơ sở được nêu tên', 'Số hiệu văn bản', 'Ngày hiệu lực', 'Tóm tắt', 'Mức độ', 'Trạng thái kiểm duyệt',
  'Kênh thu thập', 'Điểm liên quan'];

function apiNews_(p) {
  var t = openTable_(CFG.TAB_TIN);
  var limit = Math.min(500, Number(p.so) || 50);
  var topic = p.chu_de || '', q = normalize_(p.tu_khoa || ''), level = p.muc_do || '', type = p.loai_tin || '';
  var out = [];
  for (var i = t.rows.length - 1; i >= 0 && out.length < limit; i--) {
    var r = t.rows[i];
    var review = String(t.get(r, 'Trạng thái kiểm duyệt'));
    if (!t.get(r, 'Tiêu đề') || review === 'Loại bỏ' || review === 'Ví dụ mẫu') continue;
    if (topic && t.get(r, 'Chủ đề') !== topic) continue;
    if (level && t.get(r, 'Mức độ') !== level) continue;
    if (type && t.get(r, 'Loại tin') !== type) continue;
    if (q && normalize_(t.get(r, 'Tiêu đề') + ' ' + t.get(r, 'Tóm tắt')).indexOf(q) === -1) continue;
    out.push(pick_(t, r, API_NEWS_COLS));
  }
  return { cap_nhat: fmtDate_(new Date()), so_tin: out.length, tin: out };
}

function apiSources_() {
  var s = openTable_(CFG.TAB_NGUON);
  var keep = ['STT', 'Tên nguồn', 'Nhóm nguồn', 'Loại nguồn', 'Địa chỉ (URL)', 'Trạng thái nguồn', 'Điểm tổng', 'Tin 30 ngày',
    'Nguồn phát hiện', 'Ngày thêm', 'Lần lấy cuối', 'Lý do trạng thái'];
  return { nguon: s.rows.filter(function (r) { return s.get(r, 'Tên nguồn'); }).map(function (r) { return pick_(s, r, keep); }) };
}

/** Số liệu tổng hợp cho màn hình Theo dõi. */
function apiOverview_() {
  var now = new Date();
  var t = openTable_(CFG.TAB_TIN);
  var news = { tong: 0, h24: 0, d7: 0, cho_duyet: 0, theo_loai: {}, theo_chu_de: {}, theo_muc_do: {}, theo_kenh: {}, theo_ngay: {} };
  t.rows.forEach(function (r) {
    var review = String(t.get(r, 'Trạng thái kiểm duyệt'));
    if (!t.get(r, 'Tiêu đề') || review === 'Ví dụ mẫu') return;
    news.tong++;
    if (review === CFG.REVIEW_NEWS || review === CFG.REVIEW_SOCIAL) news.cho_duyet++;
    var d = parseDate_(t.get(r, 'Ngày thu thập'));
    if (!d) return;
    var age = daysBetween_(d, now);
    if (age <= 1) news.h24++;
    if (age > 7) return;
    news.d7++;
    inc_(news.theo_loai, t.get(r, 'Loại tin') || 'Chưa phân loại');
    inc_(news.theo_chu_de, t.get(r, 'Chủ đề') || 'Chưa phân loại');
    inc_(news.theo_muc_do, t.get(r, 'Mức độ') || 'Chưa rõ');
    inc_(news.theo_kenh, /Serper|Gemini|Facebook|TikTok/.test(String(t.get(r, 'Kênh thu thập'))) ? 'Mạng xã hội'
      : (String(t.get(r, 'Kênh thu thập')) === USER_LINK_CHANNEL ? 'Người dùng gửi' : 'Báo chí, cổng TTĐT'));
    inc_(news.theo_ngay, Utilities.formatDate(d, CFG.TZ, 'yyyy-MM-dd'));
  });

  var s = openTable_(CFG.TAB_NGUON);
  var src = { tong: 0, theo_trang_thai: {}, moi_7_ngay: 0, top: [] };
  s.rows.forEach(function (r) {
    if (!s.get(r, 'Tên nguồn')) return;
    src.tong++;
    inc_(src.theo_trang_thai, s.get(r, 'Trạng thái nguồn') || 'Chưa rõ');
    var added = parseDate_(s.get(r, 'Ngày thêm'));
    if (added && daysBetween_(added, now) <= 7 && s.get(r, 'Nguồn phát hiện') !== 'Danh sách gốc') src.moi_7_ngay++;
    var score = Number(s.get(r, 'Điểm tổng'));
    if (score) src.top.push({ ten: s.get(r, 'Tên nguồn'), diem: score, trang_thai: s.get(r, 'Trạng thái nguồn'), tin_30: s.get(r, 'Tin 30 ngày') });
  });
  src.top.sort(function (a, b) { return b.diem - a.diem; });
  src.top = src.top.slice(0, 10);

  var runs = [];
  var sh = ss_().getSheetByName(CFG.TAB_NK_CHAY);
  if (sh && sh.getLastRow() > 1) {
    var n = Math.min(20, sh.getLastRow() - 1);
    var vals = sh.getRange(sh.getLastRow() - n + 1, 1, n, LOG_RUN_COLS.length).getValues();
    runs = vals.reverse().map(function (v) {
      return { thoi_gian: v[0] instanceof Date ? fmtDate_(v[0]) : v[0], tac_vu: v[1], tin_moi: v[4], nguon_moi: v[5], loi: v[6], giay: v[7], ghi_chu: v[8] };
    });
  }
  return { cap_nhat: fmtDate_(now), tin: news, nguon: src, lan_chay: runs };
}

function inc_(o, k) { o[k] = (o[k] || 0) + 1; }

/** Người dùng gửi một link (Facebook, TikTok, báo). Ghi vào tab Tin tức trạng thái "Chưa kiểm chứng". */
function apiSubmitLink_(body) {
  var url = String(body.url || '').trim();
  var m = url.match(/https?:\/\/\S+/);
  if (!m) return { loi: 'Link không hợp lệ' };
  url = m[0];
  var note = String(body.ghi_chu || '').trim().slice(0, 500);

  var ctx = loadContext_();
  if (ctx.links[linkKey_(url)]) {
    var t = ctx.news;
    for (var i = t.rows.length - 1; i >= 0; i--) {
      if (linkKey_(t.get(t.rows[i], 'Link bài gốc')) === linkKey_(url)) {
        return { ok: true, trung: true, ma_tin: t.get(t.rows[i], 'Mã tin'), thong_bao: 'Link này đã có trong hệ thống.' };
      }
    }
  }

  var meta = pageMeta_(url);
  var key = sourceKeyOf_(url);
  var title = meta.title || note.slice(0, 120) || url;
  var it = { title: title, summary: [meta.desc, note].filter(String).join(' | '), link: url, date: null,
    sourceKey: key, sourceName: meta.site || key, channel: USER_LINK_CHANNEL };
  var idx = ctx.byKey[key];
  if (idx !== undefined) it.sourceName = ctx.src.get(ctx.src.rows[idx], 'Tên nguồn') || it.sourceName;

  var c = null;
  if (getProp_('GEMINI_API_KEY', '')) {
    try { c = geminiClassify_([it])[0]; } catch (err) { console.error(err); }
  }
  if (!c) { it.kw = keywordScore_(it.title + ' ' + it.summary); c = fallbackClassify_(it); }
  if (!c.tom_tat) c.tom_tat = it.summary.slice(0, 300);
  it.ai = c;

  var row = newsRow_(ctx, it, CFG.REVIEW_SOCIAL, 'Người dùng gửi' + (note ? ': ' + note : ''));
  appendObjects_(ctx.news, [row]);
  if (idx === undefined && isSocialKey_(key) && key.indexOf('/') > 0) {
    var kind = key.indexOf('tiktok') === 0 ? 'TikTok' : (key.indexOf('youtube') === 0 ? 'YouTube' : 'Facebook');
    addProposedSource_(ctx, key, it.sourceName, 'Người dùng gửi', kind, 'https://' + key, 'Người dùng gửi link qua app');
  }
  saveContext_(ctx);
  return { ok: true, ma_tin: row['Mã tin'], tieu_de: row['Tiêu đề'], loai_tin: row['Loại tin'], muc_do: row['Mức độ'] };
}

/** Lấy tiêu đề / mô tả của trang (og:title). Facebook, TikTok thường chặn nên có thể trả về rỗng. */
function pageMeta_(url) {
  var out = { title: '', desc: '', site: '' };
  try {
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GDNN-bot/1.0)', 'Accept-Language': 'vi' } });
    if (r.getResponseCode() >= 400) return out;
    var html = r.getContentText().slice(0, 300000);
    var metaOf = function (prop) {
      var re = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
      var re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + prop + '["\']', 'i');
      var mm = html.match(re) || html.match(re2);
      return mm ? decodeEntities_(mm[1]).trim() : '';
    };
    out.title = metaOf('og:title') || stripHtml_((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    out.desc = metaOf('og:description') || metaOf('description');
    out.site = metaOf('og:site_name');
    if (/^(facebook|tiktok|log in|đăng nhập)/i.test(out.title)) out.title = '';
  } catch (err) { /* bỏ qua: trang chặn hoặc hết thời gian */ }
  out.title = out.title.slice(0, 250); out.desc = out.desc.slice(0, 400);
  return out;
}

/** Đổi trạng thái kiểm duyệt của một tin (Đã duyệt / Loại bỏ ...). Kết quả dùng để chấm điểm "Được duyệt" của nguồn. */
function apiReview_(body) {
  var id = String(body.ma_tin || '').trim(), st = String(body.trang_thai || '').trim();
  if (!id) return { loi: 'Thiếu mã tin' };
  if (REVIEW_CHOICES.indexOf(st) === -1) return { loi: 'Trạng thái không hợp lệ' };
  var t = openTable_(CFG.TAB_TIN);
  var c = t.col('Trạng thái kiểm duyệt'), idc = t.col('Mã tin');
  for (var i = t.rows.length - 1; i >= 0; i--) {
    if (String(t.rows[i][idc]) === id) {
      t.sheet.getRange(t.headerRow + 1 + i, c + 1).setValue(st);
      return { ok: true, ma_tin: id, trang_thai: st };
    }
  }
  return { loi: 'Không tìm thấy tin ' + id };
}

function pick_(t, r, names) {
  var o = {};
  names.forEach(function (n) {
    var v = t.get(r, n);
    o[n] = v instanceof Date ? fmtDate_(v) : v;
  });
  return o;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
