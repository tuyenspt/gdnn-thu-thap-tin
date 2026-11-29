/** Gọi Serper.dev (Google Search API): trả về kết quả tìm kiếm Google thật, có link, đoạn trích và ngày. */

function serperKey_() {
  var k = getProp_('SERPER_API_KEY', '');
  if (!k) throw new Error('Chưa có SERPER_API_KEY trong Script Properties (Cài đặt dự án > Thuộc tính tập lệnh).');
  return k;
}

/** Tạo tham số một truy vấn Serper (dùng cho fetchAll). */
function serperRequest_(q, key, endpoint) {
  return {
    url: 'https://google.serper.dev/' + (endpoint || 'search'),
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-API-KEY': key },
    payload: JSON.stringify({ q: q, gl: 'vn', hl: 'vi', num: CFG.SERPER_NUM, tbs: CFG.SERPER_TIME_FILTER })
  };
}

/**
 * Chạy nhiều truy vấn song song. queries: chuỗi, hoặc {q, endpoint} (endpoint 'search' | 'videos').
 * Trả về mảng cùng thứ tự: {ok, items:[{title, link, snippet, date, channel}], error}.
 * Tự dừng khi chạm trần SERPER_MAX_PER_DAY.
 */
function serperSearchMany_(queries) {
  queries = queries.map(function (q) { return typeof q === 'string' ? { q: q, endpoint: 'search' } : q; });
  var key = serperKey_();
  var left = CFG.SERPER_MAX_PER_DAY - dailyCounter_('serper');
  var run = queries.slice(0, Math.max(0, left));
  var out = queries.map(function (q, i) {
    return i < run.length ? null : { ok: false, items: [], error: 'Vượt trần ' + CFG.SERPER_MAX_PER_DAY + ' lượt Serper/ngày' };
  });
  if (!run.length) return out;
  dailyCounter_('serper', run.length);
  var resps = UrlFetchApp.fetchAll(run.map(function (j) { return serperRequest_(j.q, key, j.endpoint); }));
  resps.forEach(function (r, i) {
    var code = r.getResponseCode();
    if (code !== 200) {
      out[i] = { ok: false, items: [], error: 'Serper lỗi HTTP ' + code + ': ' + r.getContentText().slice(0, 200) };
      return;
    }
    var data = {};
    try { data = JSON.parse(r.getContentText()); } catch (e) { /* để trống */ }
    out[i] = { ok: true, items: (data.organic || data.videos || []).map(function (o) {
      return { title: o.title || '', link: o.link || '', snippet: o.snippet || '', date: o.date || '', channel: o.channel || '' };
    }) };
  });
  return out;
}

/** Đổi ngày Serper trả về ("3 ngày trước", "2 days ago", "25 thg 11, 2026", "Nov 25, 2026") sang Date. */
function parseSerperDate_(s, now) {
  if (!s) return null;
  now = now || new Date();
  var t = normalize_(s);
  var m = t.match(/(\d+)\s*(phut|minute|min|gio|hour|ngay|day|tuan|week|thang|month)/);
  if (m) {
    var n = +m[1], u = m[2];
    var ms = /phut|min/.test(u) ? 60000 : /gio|hour/.test(u) ? 3600000 : /ngay|day/.test(u) ? 86400000
      : /tuan|week/.test(u) ? 7 * 86400000 : 30 * 86400000;
    return new Date(now.getTime() - n * ms);
  }
  m = t.match(/(\d{1,2})\s*thg\s*(\d{1,2}),?\s*(\d{4})/); // 25 thg 11, 2026
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  var d = parseDate_(s);
  return d && d.getFullYear() > 2000 ? d : null;
}

/** Bỏ đuôi " | Facebook", " - TikTok"... khỏi tiêu đề kết quả. */
function cleanSocialTitle_(title) {
  return String(title || '').replace(/\s*[|\-–]\s*(Facebook|TikTok|YouTube)\s*$/i, '').trim();
}

/** Google đôi khi trả link chuyển hướng google.com/goto?url=... (không giải mã được từ máy chủ, người bấm vẫn mở được). */
function isGoogleGoto_(url) {
  return /^https?:\/\/(www\.)?google\.[a-z.]+\/(goto|url)\?/i.test(String(url || ''));
}
