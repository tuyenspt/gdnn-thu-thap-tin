/** Lấy và đọc RSS/Atom. Dùng biểu thức chính quy vì nhiều RSS báo Việt không đúng chuẩn XML. */

var FETCH_OPTS = {
  muteHttpExceptions: true,
  followRedirects: true,
  validateHttpsCertificates: true,
  headers: { 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8' }
};

function tag_(block, name) {
  var re = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i');
  var m = block.match(re);
  return m ? stripHtml_(m[1]) : '';
}

function attr_(block, tagName, attrName) {
  var re = new RegExp('<' + tagName + '\\b[^>]*\\b' + attrName + '\\s*=\\s*["\']([^"\']+)["\']', 'i');
  var m = block.match(re);
  return m ? decodeEntities_(m[1]) : '';
}

/**
 * Đọc nội dung RSS/Atom, trả về mảng {title, link, date, summary, sourceName, sourceUrl}.
 * sourceName/sourceUrl có ở RSS của Google News (thẻ <source>).
 */
function parseFeed_(xml) {
  var out = [];
  if (!xml) return out;
  var blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi);
  var atom = false;
  if (!blocks) { blocks = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || []; atom = true; }
  blocks.forEach(function (b) {
    var link = atom ? (attr_(b, 'link', 'href') || tag_(b, 'link')) : (tag_(b, 'link') || tag_(b, 'guid'));
    var dateStr = tag_(b, 'pubDate') || tag_(b, 'published') || tag_(b, 'updated') || tag_(b, 'dc:date');
    var d = dateStr ? new Date(dateStr) : null;
    var item = {
      title: tag_(b, 'title'),
      link: (link || '').trim(),
      date: d && !isNaN(d.getTime()) ? d : null,
      summary: (tag_(b, 'description') || tag_(b, 'summary') || tag_(b, 'content')).slice(0, 600),
      sourceName: tag_(b, 'source'),
      sourceUrl: attr_(b, 'source', 'url')
    };
    if (item.title && /^https?:\/\//i.test(item.link)) out.push(item);
  });
  return out;
}

function gnewsUrl_(query) {
  return 'https://news.google.com/rss/search?q=' + encodeURIComponent(query + ' ' + CFG.GNEWS_WINDOW) +
    '&hl=vi&gl=VN&ceid=VN:vi';
}

/** Tải nhiều URL song song, trả về mảng {ok, code, text, error}. */
function fetchMany_(urls) {
  if (!urls.length) return [];
  var reqs = urls.map(function (u) {
    var o = JSON.parse(JSON.stringify(FETCH_OPTS)); o.url = u; return o;
  });
  var res;
  try {
    res = UrlFetchApp.fetchAll(reqs);
  } catch (e) {
    // Một URL lỗi DNS làm hỏng cả lô: thử từng URL, nhưng tối đa FETCH_FALLBACK_MAX_MS
    // (tải lần lượt 8-10 trang chậm, mỗi trang tới 60 giây, từng làm cả lần chạy bị dừng ở 6 phút)
    var t0 = Date.now();
    progress_('tải lần lượt ' + urls.length + ' địa chỉ (cả lô lỗi: ' + String(e.message || e).slice(0, 80) + ')');
    res = urls.map(function (u) {
      if (Date.now() - t0 > CFG.FETCH_FALLBACK_MAX_MS) return { error: 'bỏ qua vì hết thời gian tải lần lượt' };
      try { return UrlFetchApp.fetch(u, FETCH_OPTS); } catch (err) { return { error: String(err) }; }
    });
  }
  return res.map(function (r) {
    if (!r || r.error) return { ok: false, code: 0, text: '', error: r ? r.error : 'không có phản hồi' };
    var code = r.getResponseCode();
    var text = '';
    try { text = r.getContentText('UTF-8'); } catch (e) { text = r.getContentText(); }
    return { ok: code >= 200 && code < 300, code: code, text: text, error: code >= 300 ? 'HTTP ' + code : '' };
  });
}

/**
 * Tìm RSS cho một trang: thử gợi ý có sẵn, thẻ <link rel="alternate"> trên trang chủ, rồi các đường dẫn thường gặp.
 * Trả về URL RSS hợp lệ đầu tiên (đọc được ít nhất 1 tin), hoặc ''.
 */
function discoverFeed_(homeUrl) {
  var d = domainOf_(homeUrl);
  if (!d) return '';
  var base = 'https://' + String(homeUrl).replace(/^https?:\/\//i, '').split('/')[0];
  var cands = (CFG.RSS_HINTS[d] || []).slice();

  var home = fetchMany_([base])[0];
  if (home.ok) {
    var links = home.text.match(/<link\b[^>]*type=["']application\/(rss|atom)\+xml["'][^>]*>/gi) || [];
    links.forEach(function (l) {
      var m = l.match(/href=["']([^"']+)["']/i);
      if (m) cands.push(m[1].indexOf('http') === 0 ? m[1] : base + (m[1].charAt(0) === '/' ? '' : '/') + m[1]);
    });
  }
  CFG.RSS_COMMON_PATHS.forEach(function (p) { cands.push(base + p); });
  cands = cands.filter(function (u, i) { return cands.indexOf(u) === i; }).slice(0, 5);

  var res = fetchMany_(cands);
  for (var i = 0; i < res.length; i++) {
    if (res[i].ok && parseFeed_(res[i].text).length > 0) return cands[i];
  }
  return '';
}
