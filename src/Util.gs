/** Tiện ích dùng chung. */

/** Bỏ dấu tiếng Việt, chữ thường, chỉ giữ chữ, số và dấu +. */
function normalize_(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

/** Số từ khóa khớp nguyên cụm (có ranh giới từ). Trả về danh sách từ khóa khớp. */
function matchKeywords_(normText, keywords) {
  var padded = ' ' + normText + ' ';
  var hits = [];
  for (var i = 0; i < keywords.length; i++) {
    var k = normalize_(keywords[i]);
    if (k && padded.indexOf(' ' + k + ' ') !== -1) hits.push(keywords[i]);
  }
  return hits;
}

/** Chấm sơ bộ theo từ khóa: trả về {score, topics[], types[]}. score = 0 nghĩa là không liên quan. */
function keywordScore_(text) {
  var n = normalize_(text);
  var topics = [], types = [], score = 0;
  Object.keys(CFG.TOPIC_KEYWORDS).forEach(function (t) {
    var h = matchKeywords_(n, CFG.TOPIC_KEYWORDS[t]);
    if (h.length) { topics.push(t); score += 2 * h.length; }
  });
  if (!topics.length) return { score: 0, topics: [], types: [] };
  Object.keys(CFG.TYPE_KEYWORDS).forEach(function (t) {
    var h = matchKeywords_(n, CFG.TYPE_KEYWORDS[t]);
    if (h.length) { types.push(t); score += h.length; }
  });
  return { score: score, topics: topics, types: types };
}

/** Lấy tên miền (bỏ www., m.) từ URL. */
function domainOf_(url) {
  if (!url) return '';
  var m = String(url).trim().match(/^[a-z]+:\/\/([^\/?#:]+)/i);
  if (!m) return '';
  return m[1].toLowerCase().replace(/^(www|m|amp)\./, '');
}

/** Khóa định danh nguồn: tên miền với web; với mạng xã hội là nền tảng + tên tài khoản. */
function sourceKeyOf_(url) {
  var d = domainOf_(url);
  if (!d) return '';
  var path = String(url).replace(/^[a-z]+:\/\/[^\/]+/i, '').split(/[?#]/)[0];
  if (/(^|\.)facebook\.com$/.test(d)) {
    var seg = path.split('/').filter(String);
    var generic = ['share', 'watch', 'reel', 'reels', 'permalink.php', 'story.php', 'photo', 'photo.php', 'video.php',
      'events', 'hashtag', 'search', 'login', 'sharer', 'sharer.php', 'l.php'];
    if (!seg.length || generic.indexOf(seg[0].toLowerCase()) !== -1) return 'facebook.com';
    if (seg[0] === 'profile.php') {
      var id = String(url).match(/[?&]id=(\d+)/);
      return 'facebook.com/' + (id ? id[1] : 'profile');
    }
    if (seg[0] === 'groups' || seg[0] === 'pages') return 'facebook.com/' + seg.slice(0, 2).join('/').toLowerCase();
    return 'facebook.com/' + seg[0].toLowerCase();
  }
  if (/(^|\.)tiktok\.com$/.test(d)) {
    var h = path.match(/\/(@[^\/]+)/);
    return h ? 'tiktok.com/' + h[1].toLowerCase() : 'tiktok.com';
  }
  if (/(^|\.)youtube\.com$/.test(d)) {
    var y = path.match(/\/(@[^\/]+|channel\/[^\/]+)/);
    return y ? 'youtube.com/' + y[1].toLowerCase() : 'youtube.com';
  }
  return d;
}

function isSocialKey_(key) {
  return /^(facebook\.com|tiktok\.com|youtube\.com)/.test(key || '');
}

/** Kiểm tra nguồn rác theo tên miền và tên. */
function isSpam_(domain, name) {
  var d = (domain || '').toLowerCase();
  for (var i = 0; i < CFG.SPAM_TLDS.length; i++) {
    if (d.slice(-CFG.SPAM_TLDS[i].length) === CFG.SPAM_TLDS[i]) return true;
  }
  var txt = normalize_(d.replace(/[.\-]/g, ' ') + ' ' + (name || ''));
  return matchKeywords_(txt, CFG.SPAM_PATTERNS).length > 0;
}

function isAggregator_(domain) {
  return CFG.AGGREGATOR_DOMAINS.some(function (a) {
    return domain === a || domain.slice(-(a.length + 1)) === '.' + a;
  });
}

/** Khóa so trùng tiêu đề. */
function titleKey_(title) {
  // Google News thêm " - Tên báo" ở cuối tiêu đề
  return normalize_(String(title || '').replace(/\s+-\s+[^-]{2,60}$/, '')).slice(0, 120);
}

/** Chuẩn hóa link để so trùng. */
function linkKey_(url) {
  if (!url) return '';
  return String(url).trim().replace(/^https?:\/\//i, '').replace(/^(www|m)\./i, '')
    .replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
}

function fmtDate_(d) {
  if (!d || isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, CFG.TZ, 'yyyy-MM-dd HH:mm');
}

function parseDate_(v) {
  if (v instanceof Date) return v;
  if (!v) return null;
  var s = String(v).trim();
  // yyyy-MM-dd HH:mm (định dạng ta tự ghi)
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  // dd/MM/yyyy
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function daysBetween_(a, b) {
  return (b.getTime() - a.getTime()) / 86400000;
}

function props_() { return PropertiesService.getScriptProperties(); }

function getProp_(k, def) {
  var v = props_().getProperty(k);
  return v === null || v === '' ? def : v;
}

/** Đếm theo ngày (dùng cho trần nguồn mới/ngày). */
function dailyCounter_(name, add) {
  var key = 'CNT_' + name + '_' + Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMdd');
  var cur = Number(props_().getProperty(key) || 0);
  if (add) { cur += add; props_().setProperty(key, String(cur)); }
  return cur;
}

/** Bỏ thẻ HTML và giải mã thực thể cơ bản. */
function stripHtml_(s) {
  return decodeEntities_(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ').trim();
}

function decodeEntities_(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

function timeLeft_(start) {
  return CFG.TIME_BUDGET_MS - (Date.now() - start);
}
