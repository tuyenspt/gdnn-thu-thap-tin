
// ===== Config.gs =====
/**
 * Cấu hình chung. Sửa ở đây khi cần đổi từ khóa, ngưỡng, lịch chạy.
 * KHÔNG ghi API key vào file này. API key nằm trong Script Properties (GEMINI_API_KEY, SERPER_API_KEY).
 */
var CFG = {
  TZ: 'Asia/Ho_Chi_Minh',

  // Tên các tab trong Google Sheet
  TAB_TIN: 'Tin tức',
  TAB_NGUON: 'Nguồn tin',
  TAB_DANHMUC: 'Danh mục',
  TAB_NK_NGUON: 'Nhật ký nguồn',
  TAB_NK_CHAY: 'Nhật ký chạy',

  // Giới hạn thời gian một lần chạy (Apps Script dừng ở 6 phút)
  TIME_BUDGET_MS: 4.5 * 60 * 1000,
  GEMINI_MIN_LEFT_MS: 75000,        // còn ít hơn mức này thì không gọi thêm lô Gemini (một lần gọi có thể mất ~60 giây)
  FETCH_FALLBACK_MAX_MS: 45000,     // khi cả lô tải lỗi, tải lần lượt từng địa chỉ nhưng không quá 45 giây
  FEED_DISCOVERY_PER_RUN: 1,        // số nguồn được dò RSS mỗi lần chạy
  FEED_DISCOVERY_MIN_LEFT_MS: 160000, // dò RSS chỉ khi còn đủ thời gian (một trang treo tốn tới ~2 phút)

  // Chỉ lấy tin đăng trong N ngày gần đây
  MAX_AGE_DAYS: 3,

  // Gemini
  GEMINI_MODEL_DEFAULT: 'gemini-3.8-flash',
  GEMINI_BATCH: 15,              // số tin mỗi lần gọi phân loại
  GEMINI_MAX_ITEMS_PER_RUN: 60,  // trần số tin gửi Gemini mỗi lần chạy
  MIN_AI_RELEVANCE: 0.5,         // dưới ngưỡng này thì bỏ tin

  // Tự thêm nguồn
  MAX_NEW_SOURCES_PER_DAY: 20,

  // Ngưỡng tự duyệt nguồn (theo báo cáo thiết kế)
  THRESHOLD: {
    TRIAL: 50,         // Nguồn đề xuất -> Thử nghiệm (sau TRIAL_DAYS ngày)
    TRIAL_DAYS: 7,
    OFFICIAL: 60,      // Thử nghiệm -> Đang theo dõi (sau OFFICIAL_DAYS ngày kể từ khi thêm)
    OFFICIAL_DAYS: 14,
    DOWNGRADE: 40,     // < 40 -> Hạ cấp
    PAUSE: 25,         // < 25 -> Tạm dừng
    RECOVER: 55,       // Hạ cấp quay lại Đang theo dõi khi >= 55
    PROPOSAL_EXPIRE_DAYS: 30 // Nguồn đề xuất quá 30 ngày chưa đạt -> Tạm dừng
  },
  DOWNGRADED_FETCH_HOURS: 6, // nguồn Hạ cấp chỉ lấy 6 giờ/lần

  STATUS: {
    PROPOSED: 'Nguồn đề xuất',
    TRIAL: 'Thử nghiệm',
    ACTIVE: 'Đang theo dõi',
    DOWNGRADED: 'Hạ cấp',
    PAUSED: 'Tạm dừng',
    VERIFY: 'Cần xác minh',
    BLOCKED: 'Chặn'
  },

  // Từ khóa chủ đề (đã bỏ dấu khi so khớp, xem Util.normalize_)
  TOPIC_KEYWORDS: {
    'Giáo dục nghề nghiệp': ['giao duc nghe nghiep', 'gdnn', 'dao tao nghe', 'hoc nghe', 'day nghe',
      'truong nghe', 'cao dang nghe', 'ky nang nghe', 'trung tam gdnn', 'co so giao duc nghe nghiep'],
    'Giáo dục thường xuyên': ['giao duc thuong xuyen', 'gdtx', 'trung tam gdnn-gdtx', 'bo tuc van hoa',
      'trung tam giao duc thuong xuyen'],
    'Trung cấp': ['trung cap', 'truong trung cap'],
    'Hệ 9+ / trung học nghề': ['he 9+', '9+', 'trung hoc nghe', 'tot nghiep thcs hoc nghe', 'phan luong'],
    'Liên kết đào tạo với doanh nghiệp': ['lien ket dao tao', 'dao tao gan voi doanh nghiep', 'dat hang dao tao',
      'doanh nghiep tham gia dao tao', 'dao tao theo don dat hang']
  },

  TYPE_KEYWORDS: {
    'Dự thảo lấy ý kiến': ['du thao', 'lay y kien'],
    'Sửa đổi, bãi bỏ, hết hiệu lực': ['sua doi', 'bai bo', 'het hieu luc', 'thay the'],
    'VBQPPL mới ban hành': ['nghi dinh', 'thong tu', 'luat ', 'nghi quyet', 'ban hanh', 'co hieu luc'],
    'Hướng dẫn, công văn chỉ đạo': ['cong van', 'huong dan', 'chi dao', 'chi thi'],
    'Xử lý, kết luận thanh tra': ['ket luan thanh tra', 'xu phat', 'dinh chi', 'thu hoi giay phep', 'khoi to', 'xu ly ky luat'],
    'Vi phạm được phản ánh': ['vi pham', 'sai pham', 'lua dao', 'bang gia', 'khong phep', 'tu y', 'phan anh',
      'buc xuc', 'tuyen sinh trai phep', 'hoc chui', 'truong ao', 'bang ao']
  },

  // Truy vấn Google News để bắt tin và phát hiện nguồn mới
  GNEWS_QUERIES: [
    '"giáo dục nghề nghiệp"',
    '"giáo dục thường xuyên"',
    '"trung học nghề" OR "hệ 9+"',
    '"trường trung cấp" OR "trường cao đẳng" học nghề',
    '"liên kết đào tạo" doanh nghiệp nghề',
    '"giáo dục nghề nghiệp" (nghị định OR thông tư OR dự thảo)',
    '(trường nghề OR trung cấp OR "trung tâm GDNN") (vi phạm OR sai phạm OR xử phạt OR lừa đảo)',
    '"trung tâm giáo dục nghề nghiệp"'
  ],
  GNEWS_WINDOW: 'when:2d',

  // Tìm Facebook/TikTok công khai qua Serper.dev (kết quả Google Search thật, không qua Gemini).
  // Mỗi cụm từ được chạy riêng cho từng nền tảng (site:facebook.com, site:tiktok.com).
  // Lưu ý gói miễn phí của Serper: KHÔNG dùng dấu ngoặc kép cùng site: (bị lỗi "Query pattern not allowed").
  SOCIAL_QUERIES: [
    'giáo dục nghề nghiệp',
    'trường nghề tuyển sinh',
    'trung tâm GDNN-GDTX',
    'trường trung cấp',
    'học nghề sau THCS hệ 9+',
    'liên kết đào tạo doanh nghiệp trường nghề',
    'trung cấp lừa đảo bằng cấp'
  ],
  SOCIAL_PLATFORMS: ['facebook.com', 'tiktok.com'],
  // Facebook dùng tìm kiếm web thường; TikTok dùng tab Video của Google (có tên kênh, ngày đăng)
  SERPER_ENDPOINT: { 'facebook.com': 'search', 'tiktok.com': 'videos' },
  SOCIAL_TRACKED_MAX: 10,       // số fanpage/tài khoản đã theo dõi đưa vào vòng xoay (ưu tiên trang lâu chưa xem)
  SOCIAL_QUERIES_PER_RUN: 8,    // chạy mỗi giờ: mỗi lần lấy 8 truy vấn kế tiếp trong vòng xoay
  SOCIAL_MAX_AGE_DAYS: 3,
  // Bài MXH chỉ được ghi khi thuộc nhóm trọng tâm, hoặc điểm liên quan >= SOCIAL_MIN_RELEVANCE
  SOCIAL_FOCUS_TYPES: ['VBQPPL mới ban hành', 'Dự thảo lấy ý kiến', 'Sửa đổi, bãi bỏ, hết hiệu lực',
    'Vi phạm được phản ánh', 'Xử lý, kết luận thanh tra'],
  SOCIAL_MIN_RELEVANCE: 0.8,
  SERPER_TIME_FILTER: 'qdr:d',  // chỉ lấy kết quả Google lập chỉ mục trong 24 giờ qua
  SERPER_NUM: 10,               // gói miễn phí trả tối đa 10 kết quả mỗi truy vấn
  SERPER_MAX_PER_DAY: 200,      // trần số lượt gọi Serper mỗi ngày (8 lượt x 24 giờ = 192)

  // Chống nguồn rác
  SPAM_PATTERNS: ['casino', 'ca cuoc', 'nha cai', 'bet', 'slot', 'xo so', 'lo de', 'sex', 'cho vay', 'vay nhanh',
    'tai xiu', 'game bai', 'no hu', 'lam bang', 'ban bang'],
  SPAM_TLDS: ['.xyz', '.top', '.click', '.icu', '.bet', '.casino', '.loan', '.win'],
  // Các trang tổng hợp lại tin, không thêm làm nguồn mới
  AGGREGATOR_DOMAINS: ['news.google.com', 'baomoi.com', 'msn.com', 'yahoo.com', 'zalo.me', 'bing.com'],

  // Gợi ý đường dẫn RSS cho các báo lớn (được kiểm tra trước khi dùng)
  RSS_HINTS: {
    'vnexpress.net': ['https://vnexpress.net/rss/giao-duc.rss'],
    'dantri.com.vn': ['https://dantri.com.vn/rss/giao-duc.rss'],
    'tuoitre.vn': ['https://tuoitre.vn/rss/giao-duc.rss'],
    'thanhnien.vn': ['https://thanhnien.vn/rss/giao-duc.rss'],
    'vietnamnet.vn': ['https://vietnamnet.vn/rss/giao-duc.rss'],
    'laodong.vn': ['https://laodong.vn/rss/giao-duc.rss'],
    'nld.com.vn': ['https://nld.com.vn/rss/giao-duc-khoa-hoc.rss'],
    'tienphong.vn': ['https://tienphong.vn/rss/giao-duc-71.rss'],
    'giaoducthoidai.vn': ['https://giaoducthoidai.vn/rss/home.rss'],
    'baochinhphu.vn': ['https://baochinhphu.vn/rss/home.rss'],
    'vtv.vn': ['https://vtv.vn/giao-duc.rss'],
    'nhandan.vn': ['https://nhandan.vn/rss/giaoduc.rss']
  },
  RSS_COMMON_PATHS: ['/rss', '/rss.xml', '/feed', '/rss/giao-duc.rss', '/rss/home.rss'],

  // Trạng thái kiểm duyệt gán cho tin tự động
  REVIEW_NEWS: 'Chờ duyệt',
  REVIEW_SOCIAL: 'Chưa kiểm chứng'
};

/** Cột cần có ở tab Nguồn tin (thêm vào cuối nếu chưa có). */
var SOURCE_EXTRA_COLS = [
  'Khóa nguồn', 'Nguồn phát hiện', 'Ngày thêm', 'Điểm tổng', 'Tin cậy (30)', 'Liên quan (25)',
  'Được duyệt (20)', 'Độ sớm (15)', 'Hoạt động (10)', 'Số tin quét', 'Số tin liên quan', 'Tin 30 ngày',
  'Lần lấy cuối', 'Lỗi liên tiếp', 'RSS đã xác minh', 'Ngày đổi trạng thái', 'Lý do trạng thái', 'Khóa trạng thái'
];

/** Cột cần có ở tab Tin tức (thêm vào cuối nếu chưa có). */
var NEWS_EXTRA_COLS = ['Khóa nguồn', 'Kênh thu thập', 'Điểm liên quan'];

var LOG_SOURCE_COLS = ['Thời gian', 'Khóa nguồn', 'Tên nguồn', 'Sự kiện', 'Trạng thái cũ', 'Trạng thái mới', 'Điểm', 'Lý do'];
var LOG_RUN_COLS = ['Thời gian', 'Tác vụ', 'Số nguồn đã quét', 'Tin quét', 'Tin mới ghi', 'Nguồn mới', 'Lỗi', 'Thời lượng (giây)', 'Ghi chú'];

// ===== Util.gs =====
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

// ===== SheetStore.gs =====
/** Đọc/ghi các tab theo tên cột, không phụ thuộc vị trí cột. */

function ss_() {
  var id = getProp_('SPREADSHEET_ID', '');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();
}

/** Tìm dòng tiêu đề: dòng đầu tiên (trong 5 dòng đầu) chứa một trong các tên cột mốc. */
function findHeaderRow_(sheet, markers) {
  var n = Math.min(5, Math.max(1, sheet.getLastRow()));
  var w = Math.max(1, sheet.getLastColumn());
  var vals = sheet.getRange(1, 1, n, w).getValues();
  for (var r = 0; r < vals.length; r++) {
    for (var c = 0; c < vals[r].length; c++) {
      if (markers.indexOf(String(vals[r][c]).trim()) !== -1) return r + 1;
    }
  }
  return 1;
}

var HEADER_MARKERS = {
  'Tin tức': ['Mã tin', 'Tiêu đề'],
  'Nguồn tin': ['Tên nguồn', 'STT'],
  'Nhật ký nguồn': ['Khóa nguồn'],
  'Nhật ký chạy': ['Tác vụ']
};

/** Mở một bảng: trả về đối tượng có headers, rows (mảng giá trị), và hàm tiện ích. */
function openTable_(tabName) {
  var sheet = ss_().getSheetByName(tabName);
  if (!sheet) throw new Error('Không thấy tab "' + tabName + '". Hãy chạy caiDat() trước.');
  var hr = findHeaderRow_(sheet, HEADER_MARKERS[tabName] || []);
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(hr, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var lastRow = sheet.getLastRow();
  var rows = lastRow > hr ? sheet.getRange(hr + 1, 1, lastRow - hr, lastCol).getValues() : [];
  var t = {
    sheet: sheet, headerRow: hr, headers: headers, rows: rows,
    col: function (name) { return headers.indexOf(name); }, // 0-based, -1 nếu không có
    get: function (row, name) { var i = headers.indexOf(name); return i < 0 ? '' : row[i]; },
    set: function (row, name, v) { var i = headers.indexOf(name); if (i >= 0) row[i] = v; },
    blank: function () { return headers.map(function () { return ''; }); }
  };
  return t;
}

/** Thêm các cột còn thiếu vào cuối dòng tiêu đề. Trả về số cột đã thêm. */
function ensureColumns_(tabName, names) {
  var sheet = ss_().getSheetByName(tabName);
  var hr = findHeaderRow_(sheet, HEADER_MARKERS[tabName] || []);
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(hr, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var missing = names.filter(function (n) { return headers.indexOf(n) === -1; });
  if (!missing.length) return 0;
  // Bỏ qua các cột trống ở cuối
  var used = headers.length;
  while (used > 0 && headers[used - 1] === '') used--;
  if (sheet.getMaxColumns() < used + missing.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), used + missing.length - sheet.getMaxColumns());
  }
  sheet.getRange(hr, used + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  return missing.length;
}

/** Ghi thêm các dòng (mảng object {tên cột: giá trị}) vào cuối bảng. */
function appendObjects_(t, objs) {
  if (!objs.length) return;
  var data = objs.map(function (o) {
    var row = t.blank();
    Object.keys(o).forEach(function (k) { t.set(row, k, o[k]); });
    return row;
  });
  var start = Math.max(t.sheet.getLastRow(), t.headerRow) + 1;
  t.sheet.getRange(start, 1, data.length, t.headers.length).setValues(data);
  Array.prototype.push.apply(t.rows, data);
}

/** Ghi lại một số cột của toàn bộ bảng (chỉ các cột được nêu, để không đè lên cột người dùng đang sửa). */
function writeColumns_(t, names) {
  if (!t.rows.length) return;
  names.forEach(function (name) {
    var c = t.col(name);
    if (c < 0) return;
    var vals = t.rows.map(function (r) { return [r[c]]; });
    t.sheet.getRange(t.headerRow + 1, c + 1, vals.length, 1).setValues(vals);
  });
}

/** Ghi nhật ký. */
function logRows_(tabName, rows) {
  if (!rows.length) return;
  var sheet = ss_().getSheetByName(tabName);
  if (!sheet) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/**
 * Ghi một dòng "Đang chạy" ngay khi tác vụ bắt đầu, trả về số dòng để logRun_ cập nhật khi xong.
 * Nếu Google dừng tác vụ vì quá 6 phút, dòng này vẫn còn nên nhìn Nhật ký chạy là thấy.
 */
function logRunStart_(task) {
  var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
  if (!sheet) return 0;
  var row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, LOG_RUN_COLS.length).setValues([[
    fmtDate_(new Date()), task, '', '', '', '', '', '', RUN_PENDING_NOTE
  ]]);
  return row;
}
/**
 * Ghi bước đang làm vào dòng "Đang chạy" của Nhật ký chạy (và console). Nếu lần chạy bị dừng ở 6 phút,
 * ô Ghi chú cho biết nó kẹt ở bước nào.
 */
var RUN_PROGRESS_ = { row: 0, start: 0 };
function progress_(msg) {
  var sec = RUN_PROGRESS_.start ? Math.round((Date.now() - RUN_PROGRESS_.start) / 1000) : 0;
  console.log('[' + sec + 's] ' + msg);
  if (!RUN_PROGRESS_.row) return;
  try {
    var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
    sheet.getRange(RUN_PROGRESS_.row, LOG_RUN_COLS.length).setValue('Đang chạy (' + sec + 's): ' + msg + ' — nếu không đổi nữa là đã bị Google dừng ở 6 phút');
    SpreadsheetApp.flush();
  } catch (e) { console.error(e); }
}

var RUN_PENDING_NOTE = 'Đang chạy... (nếu dòng này không đổi nữa thì lần chạy đã bị Google dừng vì quá 6 phút)';

function logRun_(task, stats, start, note, row) {
  var vals = [[
    fmtDate_(new Date(start)), task, stats.sources || 0, stats.scanned || 0, stats.written || 0,
    stats.newSources || 0, stats.errors || 0, Math.round((Date.now() - start) / 1000), note || ''
  ]];
  var sheet = ss_().getSheetByName(CFG.TAB_NK_CHAY);
  if (row && sheet && String(sheet.getRange(row, 2).getValue()) === task) {
    sheet.getRange(row, 1, 1, LOG_RUN_COLS.length).setValues(vals);
  } else {
    logRows_(CFG.TAB_NK_CHAY, vals);
  }
}

/** Ghi lại lần bị bỏ qua (đang có tác vụ khác giữ khóa), để không còn lần chạy "mất tích". */
function logSkip_(task) {
  try {
    logRows_(CFG.TAB_NK_CHAY, [[fmtDate_(new Date()), task, 0, 0, 0, 0, 0, 0, 'Bỏ qua: đang có tác vụ khác chạy, lần sau chạy tiếp']]);
  } catch (e) { console.error(e); }
}

function logSource_(buf, key, name, event, oldS, newS, score, reason) {
  buf.push([fmtDate_(new Date()), key, name, event, oldS || '', newS || '', score === undefined ? '' : score, reason || '']);
}

// ===== Feeds.gs =====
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

// ===== Gemini.gs =====
/** Gọi Gemini API: phân loại và tóm tắt tin (không dùng Google Search grounding). */

function geminiKey_() {
  var k = getProp_('GEMINI_API_KEY', '');
  if (!k) throw new Error('Chưa có GEMINI_API_KEY trong Script Properties (Cài đặt dự án > Thuộc tính tập lệnh).');
  return k;
}

function geminiCall_(body) {
  var model = getProp_('GEMINI_MODEL', CFG.GEMINI_MODEL_DEFAULT);
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var opts = {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': geminiKey_() },
    payload: JSON.stringify(body)
  };
  for (var attempt = 0; attempt < 3; attempt++) {
    var r = UrlFetchApp.fetch(url, opts);
    var code = r.getResponseCode();
    if (code === 200) return JSON.parse(r.getContentText());
    if (code === 429 || code >= 500) { Utilities.sleep(4000 * (attempt + 1)); continue; }
    throw new Error('Gemini lỗi HTTP ' + code + ': ' + r.getContentText().slice(0, 300));
  }
  throw new Error('Gemini quá tải (429/5xx) sau 3 lần thử');
}

function geminiText_(resp) {
  try {
    return resp.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
  } catch (e) { return ''; }
}

/** Lấy JSON trong câu trả lời (bỏ ```json ... ``` nếu có). */
function extractJson_(text) {
  if (!text) return null;
  var t = text.replace(/```json|```/gi, '').trim();
  try { return JSON.parse(t); } catch (e) { /* thử cắt */ }
  var s = Math.min.apply(null, [t.indexOf('{'), t.indexOf('[')].filter(function (x) { return x >= 0; }).concat([Infinity]));
  var e2 = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (s === Infinity || e2 <= s) return null;
  try { return JSON.parse(t.slice(s, e2 + 1)); } catch (e) { return null; }
}

function listTopics_() { return Object.keys(CFG.TOPIC_KEYWORDS); } // hàm, để không phụ thuộc thứ tự nạp file
var LIST_TYPES = ['VBQPPL mới ban hành', 'Dự thảo lấy ý kiến', 'Sửa đổi, bãi bỏ, hết hiệu lực',
  'Hướng dẫn, công văn chỉ đạo', 'Vi phạm được phản ánh', 'Xử lý, kết luận thanh tra', 'Tin chung, sự kiện'];
var LIST_LEVELS = ['Cao', 'Trung bình', 'Thấp'];

/**
 * Phân loại và tóm tắt một lô tin. items: [{title, summary, sourceName}].
 * Trả về mảng cùng độ dài: {lien_quan, chu_de, loai_tin, muc_do, dia_phuong, co_so, so_hieu, ngay_hieu_luc, tom_tat} hoặc null.
 */
function geminiClassify_(items) {
  var lines = items.map(function (it, i) {
    return i + '. [' + (it.sourceName || '') + '] ' + it.title + ' | ' + (it.summary || '').slice(0, 400);
  }).join('\n');
  var prompt =
    'Bạn là chuyên viên theo dõi tin về giáo dục nghề nghiệp (GDNN), giáo dục thường xuyên (GDTX), trường trung cấp, ' +
    'hệ 9+ / trung học nghề và liên kết đào tạo với doanh nghiệp tại Việt Nam. Trọng tâm: thay đổi văn bản quy phạm pháp luật ' +
    'và vi phạm được phản ánh.\n' +
    'Với mỗi tin dưới đây, đánh giá và trả về JSON theo lược đồ. Quy tắc:\n' +
    '- lien_quan: 0 đến 1, mức liên quan tới các chủ đề trên (tin đại học, phổ thông thuần túy thì thấp).\n' +
    '- chu_de: một trong ' + JSON.stringify(listTopics_()) + '.\n' +
    '- loai_tin: một trong ' + JSON.stringify(LIST_TYPES) + '.\n' +
    '- muc_do: Cao nếu là VBQPPL mới/sửa đổi hoặc vi phạm nghiêm trọng; Trung bình; Thấp.\n' +
    '- dia_phuong: tỉnh/thành được nêu, hoặc "Toàn quốc".\n' +
    '- co_so: tên trường/trung tâm/doanh nghiệp được nêu tên, nếu có.\n' +
    '- so_hieu: số hiệu văn bản (ví dụ 124/2025/QH15), nếu có. ngay_hieu_luc: dd/MM/yyyy nếu có.\n' +
    '- tom_tat: 1 đến 2 câu tiếng Việt, chỉ dựa trên nội dung đã cho, không suy đoán.\n\nDanh sách tin:\n' + lines;

  var schema = {
    type: 'ARRAY',
    items: {
      type: 'OBJECT',
      properties: {
        i: { type: 'INTEGER' }, lien_quan: { type: 'NUMBER' }, chu_de: { type: 'STRING' }, loai_tin: { type: 'STRING' },
        muc_do: { type: 'STRING' }, dia_phuong: { type: 'STRING' }, co_so: { type: 'STRING' }, so_hieu: { type: 'STRING' },
        ngay_hieu_luc: { type: 'STRING' }, tom_tat: { type: 'STRING' }
      },
      required: ['i', 'lien_quan', 'chu_de', 'loai_tin', 'muc_do', 'tom_tat']
    }
  };
  var resp = geminiCall_({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: schema }
  });
  var arr = extractJson_(geminiText_(resp)) || [];
  var out = items.map(function () { return null; });
  arr.forEach(function (o) { if (o && o.i >= 0 && o.i < out.length) out[o.i] = o; });
  return out;
}

// ===== Serper.gs =====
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

// ===== Collector.gs =====
/**
 * Tác vụ chạy mỗi giờ: lấy tin từ các nguồn đang theo dõi, quét Google News, lọc, phân loại bằng Gemini,
 * ghi vào tab Tin tức và tự thêm nguồn mới vào tab Nguồn tin.
 */
function chayThuThap() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { console.log('Đang có lần chạy khác, bỏ qua.'); logSkip_('Thu thập tin'); return; }
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var notes = [];
  var logRow = 0;
  try { logRow = logRunStart_('Thu thập tin'); } catch (e) { console.error(e); }
  RUN_PROGRESS_ = { row: logRow, start: start };
  try {
    progress_('nạp Sheet');
    var ctx = loadContext_();
    var cands = [];

    // 1. Nguồn trực tiếp (RSS hoặc Google News site:)
    var due = dueSources_(ctx);
    stats.sources = due.length;
    collectFromSources_(ctx, due, cands, stats, start, notes);

    // 2. Google News theo từ khóa (bắt báo ngoài danh sách)
    if (timeLeft_(start) > 90000) { progress_('Google News theo từ khóa'); collectFromGNews_(ctx, cands, stats); }

    // 3. Lọc, phân loại, ghi
    progress_('lọc và phân loại ' + cands.length + ' tin');
    processCandidates_(ctx, cands, stats, start, notes);
    progress_('lưu Sheet');
    saveContext_(ctx);

    // 4. Dò RSS cho nguồn chưa có (làm sau cùng, mỗi lần ít nguồn, vì trang cơ quan nhà nước
    //    có thể treo tới 60 giây mỗi lần tải và từng làm cả lần chạy bị dừng ở 6 phút)
    if (discoverFeeds_(ctx, start, notes)) saveContext_(ctx);
    progress_('gửi thông báo');
    try { thongBaoTinMoi_(); } catch (e) { notes.push('Thông báo: ' + e.message.slice(0, 100)); }
  } catch (e) {
    stats.errors++; notes.push('LỖI: ' + e.message);
    console.error(e.stack || e);
  } finally {
    try { logRun_('Thu thập tin', stats, start, notes.join('; ').slice(0, 500), logRow); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

/** Nạp dữ liệu hai tab vào bộ nhớ. */
function loadContext_() {
  var src = openTable_(CFG.TAB_NGUON);
  var news = openTable_(CFG.TAB_TIN);
  var ctx = { src: src, news: news, byKey: {}, links: {}, titles: {}, nextId: 1, srcLog: [], maxStt: 0 };

  src.rows.forEach(function (r, i) {
    var key = String(src.get(r, 'Khóa nguồn') || '').trim();
    if (!key) {
      key = sourceKeyOf_(src.get(r, 'Địa chỉ (URL)'));
      if (key) src.set(r, 'Khóa nguồn', key);
    }
    if (key && !(key in ctx.byKey)) ctx.byKey[key] = i;
    var stt = Number(src.get(r, 'STT')) || 0;
    if (stt > ctx.maxStt) ctx.maxStt = stt;
  });

  news.rows.forEach(function (r) {
    var l = linkKey_(news.get(r, 'Link bài gốc'));
    if (l) ctx.links[l] = 1;
    var t = titleKey_(news.get(r, 'Tiêu đề'));
    if (t) ctx.titles[t] = 1;
    var m = String(news.get(r, 'Mã tin')).match(/(\d+)/);
    if (m && +m[1] >= ctx.nextId) ctx.nextId = +m[1] + 1;
  });
  return ctx;
}

/** Ghi lại các cột thống kê của tab Nguồn tin và nhật ký nguồn. */
function saveContext_(ctx) {
  var cols = SOURCE_EXTRA_COLS.filter(function (c) { return c !== 'Khóa trạng thái'; }).concat(['Trạng thái nguồn']);
  writeColumns_(ctx.src, cols);
  logRows_(CFG.TAB_NK_NGUON, ctx.srcLog);
  ctx.srcLog = [];
}

var NO_DIRECT_TYPES = ['Facebook', 'TikTok', 'YouTube', 'Nhà cung cấp dữ liệu', 'Người dùng gửi', 'Công cụ tìm kiếm'];

/** Chọn các nguồn web cần lấy trong lần chạy này. */
function dueSources_(ctx) {
  var s = ctx.src, now = new Date(), out = [];
  s.rows.forEach(function (r, i) {
    var key = s.get(r, 'Khóa nguồn');
    if (!key || isSocialKey_(key)) return;
    if (NO_DIRECT_TYPES.indexOf(String(s.get(r, 'Loại nguồn'))) !== -1) return;
    var st = String(s.get(r, 'Trạng thái nguồn'));
    if (st === CFG.STATUS.ACTIVE || st === CFG.STATUS.TRIAL) { out.push(i); return; }
    if (st === CFG.STATUS.DOWNGRADED) {
      var last = parseDate_(s.get(r, 'Lần lấy cuối'));
      if (!last || daysBetween_(last, now) * 24 >= CFG.DOWNGRADED_FETCH_HOURS) out.push(i);
    }
  });
  return out;
}

/** Nguồn chỉ được dùng qua hợp đồng (không cào trực tiếp). */
function noScrape_(s, r) {
  var txt = normalize_(s.get(r, 'Ghi chú') + ' ' + s.get(r, 'Phương pháp thu thập'));
  return txt.indexOf('khong cao') !== -1 || txt.indexOf('hop dong') !== -1;
}

function collectFromSources_(ctx, due, cands, stats, start, notes) {
  var s = ctx.src, now = new Date();
  var jobs = []; // {i, url, mode}

  // Nguồn chưa có RSS thì dùng ngay Google News site:, việc dò RSS để cuối lần chạy (discoverFeeds_)
  due.forEach(function (i) {
    var r = s.rows[i];
    var key = s.get(r, 'Khóa nguồn');
    var feed = feedOf_(s, r);
    if (/^https?:\/\//i.test(feed)) jobs.push({ i: i, url: feed, mode: 'RSS' });
    else jobs.push({ i: i, url: gnewsUrl_('site:' + key + ' (nghề OR "thường xuyên" OR "trung cấp" OR "9+")'), mode: 'Google News site:' });
  });

  for (var b = 0; b < jobs.length && timeLeft_(start) > 120000; b += 10) {
    var batch = jobs.slice(b, b + 10);
    progress_('tải nguồn ' + (b + 1) + '-' + (b + batch.length) + '/' + jobs.length + ': ' + batch.map(function (j) { return domainOf_(j.url) === 'news.google.com' ? 'gn:' + ctx.src.get(ctx.src.rows[j.i], 'Khóa nguồn') : domainOf_(j.url); }).join(', '));
    var res = fetchMany_(batch.map(function (j) { return j.url; }));
    batch.forEach(function (j, k) {
      var r = s.rows[j.i];
      s.set(r, 'Lần lấy cuối', fmtDate_(now));
      if (!res[k].ok) {
        stats.errors++;
        s.set(r, 'Lỗi liên tiếp', (Number(s.get(r, 'Lỗi liên tiếp')) || 0) + 1);
        if (j.mode === 'RSS' && Number(s.get(r, 'Lỗi liên tiếp')) >= 5) s.set(r, 'RSS đã xác minh', ''); // RSS hỏng: dò lại
        return;
      }
      s.set(r, 'Lỗi liên tiếp', 0);
      var key = s.get(r, 'Khóa nguồn');
      parseFeed_(res[k].text).forEach(function (it) {
        it.sourceKey = key;
        it.sourceName = s.get(r, 'Tên nguồn');
        it.channel = j.mode;
        cands.push(it);
      });
    });
  }
  if (jobs.length && timeLeft_(start) <= 120000) notes.push('Hết giờ, còn nguồn chưa quét');
}

/** RSS đã xác minh của nguồn, hoặc RSS khai báo sẵn, hoặc '' / 'KHÔNG|ngày'. */
function feedOf_(s, r) {
  var feed = String(s.get(r, 'RSS đã xác minh') || '').trim();
  var declared = String(s.get(r, 'RSS / API') || '').trim();
  if (!feed && /^https?:\/\//i.test(declared)) feed = declared;
  return feed;
}

/**
 * Dò RSS cho tối đa CFG.FEED_DISCOVERY_PER_RUN nguồn chưa có RSS (hoặc dò thất bại từ 7 ngày trước).
 * Ghi dấu "KHÔNG|ngày" vào Sheet TRƯỚC khi dò, để nếu trang treo làm lần chạy bị dừng thì lần sau không dò lại trang đó.
 * Trả về true nếu có thay đổi cần lưu.
 */
function discoverFeeds_(ctx, start, notes) {
  var s = ctx.src, now = new Date(), today = Utilities.formatDate(now, CFG.TZ, 'yyyy-MM-dd');
  var col = s.col('RSS đã xác minh');
  if (col < 0) return false;
  var done = 0;
  var due = dueSources_(ctx);
  for (var n = 0; n < due.length; n++) {
    if (done >= CFG.FEED_DISCOVERY_PER_RUN) break;
    if (timeLeft_(start) < CFG.FEED_DISCOVERY_MIN_LEFT_MS) { notes.push('Để dò RSS lần sau'); break; }
    var i = due[n], r = s.rows[i];
    if (noScrape_(s, r)) continue;
    var feed = feedOf_(s, r);
    if (/^https?:\/\//i.test(feed)) continue;
    if (/^KHÔNG\|/.test(feed)) {
      var d = parseDate_(feed.split('|')[1]);
      if (!d || daysBetween_(d, now) < 7) continue;
    }
    var key = s.get(r, 'Khóa nguồn');
    var mark = 'KHÔNG|' + today;
    s.set(r, 'RSS đã xác minh', mark);
    s.sheet.getRange(s.headerRow + 1 + i, col + 1).setValue(mark);
    SpreadsheetApp.flush();
    done++;
    var t0 = Date.now();
    progress_('dò RSS ' + key);
    var found = discoverFeed_(s.get(r, 'Địa chỉ (URL)') || ('https://' + key));
    if (found) s.set(r, 'RSS đã xác minh', found);
    logSource_(ctx.srcLog, key, s.get(r, 'Tên nguồn'), found ? 'Tìm thấy RSS' : 'Không có RSS, dùng Google News site:', '', '', '', found || '');
    notes.push('Dò RSS ' + key + ' (' + Math.round((Date.now() - t0) / 1000) + 's): ' + (found ? 'có' : 'không'));
  }
  return done > 0;
}

function collectFromGNews_(ctx, cands, stats) {
  var urls = CFG.GNEWS_QUERIES.map(gnewsUrl_);
  var res = fetchMany_(urls);
  res.forEach(function (r) {
    if (!r.ok) { stats.errors++; return; }
    parseFeed_(r.text).forEach(function (it) {
      var key = sourceKeyOf_(it.sourceUrl);
      if (!key) return;
      it.sourceKey = key;
      it.channel = 'Google News';
      var idx = ctx.byKey[key];
      if (idx !== undefined) it.sourceName = ctx.src.get(ctx.src.rows[idx], 'Tên nguồn') || it.sourceName;
      cands.push(it);
    });
  });
}

/** Lọc trùng, lọc từ khóa, phân loại bằng Gemini, ghi tin và tự thêm nguồn. */
function processCandidates_(ctx, cands, stats, start, notes) {
  var now = new Date();
  var seenL = {}, seenT = {};
  var pool = [];
  var scanCount = {}, relCount = {};

  cands.forEach(function (it) {
    if (it.date && daysBetween_(it.date, now) > CFG.MAX_AGE_DAYS) return;
    var lk = linkKey_(it.link), tk = titleKey_(it.title);
    if (ctx.links[lk] || ctx.titles[tk] || seenL[lk] || seenT[tk]) return;
    seenL[lk] = 1; seenT[tk] = 1;
    var src = ctx.byKey[it.sourceKey];
    if (src !== undefined && String(ctx.src.get(ctx.src.rows[src], 'Trạng thái nguồn')) === CFG.STATUS.BLOCKED) return;
    if (src === undefined && (isSpam_(it.sourceKey, it.sourceName) || isAggregator_(it.sourceKey))) return;
    // Google News thêm " - Tên báo" vào tiêu đề
    if (it.channel === 'Google News' || /Google News/.test(it.channel)) it.title = it.title.replace(/\s+-\s+[^-]{2,60}$/, '');
    it.kw = keywordScore_(it.title + ' ' + it.summary);
    if (it.kw.score === 0) { scanCount[it.sourceKey] = (scanCount[it.sourceKey] || 0) + 1; return; }
    pool.push(it);
  });

  pool.sort(function (a, b) { return b.kw.score - a.kw.score; });
  var hasKey = !!getProp_('GEMINI_API_KEY', '');
  var limit = hasKey ? CFG.GEMINI_MAX_ITEMS_PER_RUN : pool.length;
  pool = pool.slice(0, limit);
  stats.scanned = cands.length;

  var accepted = [];
  for (var b = 0; b < pool.length; b += CFG.GEMINI_BATCH) {
    if (timeLeft_(start) < CFG.GEMINI_MIN_LEFT_MS) { notes.push('Hết giờ khi phân loại, phần còn lại để lần sau'); break; }
    var batch = pool.slice(b, b + CFG.GEMINI_BATCH);
    var ai = null;
    if (hasKey) {
      progress_('Gemini lô ' + (b / CFG.GEMINI_BATCH + 1) + ' (' + batch.length + ' tin)');
      try { ai = geminiClassify_(batch); } catch (e) { stats.errors++; notes.push(e.message.slice(0, 150)); }
    }
    batch.forEach(function (it, k) {
      var c = ai && ai[k] ? ai[k] : fallbackClassify_(it);
      if (ai && !ai[k]) return; // Gemini bỏ sót: để lần sau
      scanCount[it.sourceKey] = (scanCount[it.sourceKey] || 0) + 1;
      if (Number(c.lien_quan) < CFG.MIN_AI_RELEVANCE) return;
      relCount[it.sourceKey] = (relCount[it.sourceKey] || 0) + 1;
      it.ai = c;
      accepted.push(it);
    });
  }

  // Tự thêm nguồn mới từ những tin đã đạt
  accepted.forEach(function (it) {
    if (ctx.byKey[it.sourceKey] === undefined) {
      if (addProposedSource_(ctx, it.sourceKey, it.sourceName, 'Google News', 'web', '')) stats.newSources++;
    }
  });

  // Ghi tin
  var rows = accepted.map(function (it) { return newsRow_(ctx, it, CFG.REVIEW_NEWS, ''); });
  appendObjects_(ctx.news, rows);
  stats.written = rows.length;

  // Cộng dồn thống kê nguồn
  Object.keys(scanCount).forEach(function (k) {
    var i = ctx.byKey[k]; if (i === undefined) return;
    var r = ctx.src.rows[i];
    ctx.src.set(r, 'Số tin quét', round1_((Number(ctx.src.get(r, 'Số tin quét')) || 0) + scanCount[k]));
    ctx.src.set(r, 'Số tin liên quan', round1_((Number(ctx.src.get(r, 'Số tin liên quan')) || 0) + (relCount[k] || 0)));
  });
}

function round1_(x) { return Math.round(x * 10) / 10; }

/** Phân loại bằng từ khóa khi không có/không gọi được Gemini. */
function fallbackClassify_(it) {
  var kw = it.kw || keywordScore_(it.title + ' ' + it.summary);
  var type = kw.types[0] || 'Tin chung, sự kiện';
  return {
    lien_quan: Math.min(1, kw.score / 4),
    chu_de: kw.topics[0] || '', loai_tin: type,
    muc_do: /VBQPPL|Sửa đổi|Xử lý/.test(type) ? 'Cao' : (/Vi phạm|Dự thảo/.test(type) ? 'Trung bình' : 'Thấp'),
    dia_phuong: '', co_so: '', so_hieu: '', ngay_hieu_luc: '',
    tom_tat: (it.summary || '').slice(0, 300), _fallback: true
  };
}

/** Tạo object dòng Tin tức. */
function newsRow_(ctx, it, review, note) {
  var c = it.ai || {};
  var id = 'T' + ('0000' + ctx.nextId++).slice(-Math.max(4, String(ctx.nextId - 1).length));
  ctx.links[linkKey_(it.link)] = 1;
  ctx.titles[titleKey_(it.title)] = 1;
  return {
    'Mã tin': id,
    'Ngày đăng': it.date ? fmtDate_(it.date) : '',
    'Ngày thu thập': fmtDate_(new Date()),
    'Tiêu đề': it.title,
    'Nguồn': it.sourceName || it.sourceKey,
    'Link bài gốc': it.link,
    'Chủ đề': c.chu_de || '',
    'Loại tin': c.loai_tin || '',
    'Địa phương': c.dia_phuong || '',
    'Cơ sở được nêu tên': c.co_so || '',
    'Số hiệu văn bản': c.so_hieu || '',
    'Ngày hiệu lực': c.ngay_hieu_luc || '',
    'Tóm tắt': c.tom_tat || '',
    'Mức độ': c.muc_do || '',
    'Trạng thái kiểm duyệt': review,
    'Ghi chú': [c._fallback ? 'Phân loại theo từ khóa' : '', note].filter(String).join('; '),
    'Khóa nguồn': it.sourceKey,
    'Kênh thu thập': it.channel,
    'Điểm liên quan': c.lien_quan === undefined ? '' : round1_(Number(c.lien_quan) * 100) / 100
  };
}

/**
 * Thêm một nguồn trạng thái "Nguồn đề xuất". kind: 'web' | 'Facebook' | 'TikTok'.
 * Trả về true nếu đã thêm. Tuân thủ trần nguồn mới/ngày và bộ lọc rác.
 */
function addProposedSource_(ctx, key, name, origin, kind, url, reason) {
  if (!key || ctx.byKey[key] !== undefined) return false;
  var domain = key.split('/')[0];
  if (isAggregator_(domain) && !isSocialKey_(key)) return false;
  if (isSpam_(key, name)) {
    logSource_(ctx.srcLog, key, name, 'Từ chối nguồn rác', '', '', '', 'Khớp mẫu rác');
    return false;
  }
  if (dailyCounter_('newsrc') >= CFG.MAX_NEW_SOURCES_PER_DAY) return false;
  dailyCounter_('newsrc', 1);

  var gov = /\.gov\.vn$/.test(domain);
  var social = kind === 'Facebook' || kind === 'TikTok';
  var o = {
    'STT': ++ctx.maxStt,
    'Tên nguồn': name || key,
    'Nhóm nguồn': social ? 'C. Mạng xã hội' : (gov ? 'A. Cơ quan nhà nước' : 'B. Báo điện tử'),
    'Loại nguồn': social ? kind : (gov ? 'Cổng thông tin' : 'Báo điện tử'),
    'Địa chỉ (URL)': url || ('https://' + key),
    'RSS / API': social ? 'Không' : 'Chưa xác minh',
    'Phương pháp thu thập': social ? 'Serper (Google Search)' : 'RSS tự dò, hoặc Google News site:',
    'Tần suất': social ? 'Hằng ngày' : 'Mỗi giờ',
    'Nội dung cần lấy': 'Tin GDNN, GDTX, trung cấp, hệ 9+, liên kết đào tạo',
    'Trạng thái nguồn': CFG.STATUS.PROPOSED,
    'Ghi chú': 'Tự phát hiện',
    'Khóa nguồn': key,
    'Nguồn phát hiện': origin,
    'Ngày thêm': fmtDate_(new Date()),
    'Ngày đổi trạng thái': fmtDate_(new Date()),
    'Lý do trạng thái': reason || 'Có tin liên quan qua ' + origin,
    'Số tin quét': 0, 'Số tin liên quan': 0, 'Lỗi liên tiếp': 0
  };
  appendObjects_(ctx.src, [o]);
  ctx.byKey[key] = ctx.src.rows.length - 1;
  logSource_(ctx.srcLog, key, o['Tên nguồn'], 'Thêm nguồn đề xuất', '', CFG.STATUS.PROPOSED, '', o['Lý do trạng thái']);
  return true;
}

// ===== Social.gs =====
/**
 * Tác vụ mỗi giờ: tìm bài/video công khai trên Facebook, TikTok qua Serper.dev (kết quả Google Search thật),
 * xem bài mới của các fanpage/tài khoản đã theo dõi, và tự thêm fanpage/tài khoản mới làm "Nguồn đề xuất".
 * Mọi link đều lấy từ kết quả tìm kiếm, không có link do AI tạo ra.
 */
var SOCIAL_TASK = 'Tìm Facebook/TikTok (Serper)';

function timMangXaHoi() {
  var lock = LockService.getScriptLock();
  // Chạy cùng giờ với chayThuThap: chờ tối đa 3 phút để không bị bỏ lượt
  if (!lock.tryLock(180000)) { console.log('Đang có lần chạy khác quá lâu, bỏ qua.'); logSkip_(SOCIAL_TASK); return; }
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var notes = [];
  var logRow = 0;
  try { logRow = logRunStart_(SOCIAL_TASK); } catch (e) { console.error(e); }
  try {
    var ctx = loadContext_();
    var jobs = nextSocialJobs_(socialJobs_(ctx));
    stats.sources = jobs.length;

    var res = serperSearchMany_(jobs);
    var cands = [];
    jobs.forEach(function (j, k) {
      var r = res[k];
      if (!r.ok) { stats.errors++; notes.push(r.error.slice(0, 150)); return; }
      if (j.srcIdx >= 0) ctx.src.set(ctx.src.rows[j.srcIdx], 'Lần lấy cuối', fmtDate_(new Date()));
      r.items.forEach(function (o) {
        var it = socialItem_(ctx, o, j.platform);
        if (it) cands.push(it);
      });
    });
    stats.scanned = cands.length;
    processSocial_(ctx, cands, stats, start, notes);
    saveContext_(ctx);
    try { thongBaoTinMoi_(); } catch (e) { notes.push('Thông báo: ' + e.message.slice(0, 100)); }
  } catch (e) {
    stats.errors++; notes.push('LỖI: ' + e.message); console.error(e.stack || e);
  } finally {
    try { logRun_(SOCIAL_TASK, stats, start, notes.join('; ').slice(0, 500), logRow); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

/** Danh sách truy vấn: chủ đề x nền tảng, cộng các trang/tài khoản đã duyệt lâu chưa xem. */
function socialJobs_(ctx) {
  var jobs = [];
  CFG.SOCIAL_QUERIES.forEach(function (q) {
    CFG.SOCIAL_PLATFORMS.forEach(function (p) {
      jobs.push({ q: 'site:' + p + ' ' + q, endpoint: CFG.SERPER_ENDPOINT[p] || 'search', platform: p, srcIdx: -1 });
    });
  });
  var tracked = [];
  ctx.src.rows.forEach(function (r, i) {
    var key = String(ctx.src.get(r, 'Khóa nguồn'));
    var st = String(ctx.src.get(r, 'Trạng thái nguồn'));
    if (isSocialKey_(key) && key.indexOf('/') > 0 && !/^facebook\.com\/groups\//.test(key) &&
        (st === CFG.STATUS.ACTIVE || st === CFG.STATUS.TRIAL)) {
      tracked.push({ i: i, key: key, last: parseDate_(ctx.src.get(r, 'Lần lấy cuối')) || new Date(0) });
    }
  });
  tracked.sort(function (a, b) { return a.last - b.last; });
  tracked.slice(0, CFG.SOCIAL_TRACKED_MAX).forEach(function (t) {
    var p = t.key.split('/')[0];
    jobs.push({ q: 'site:' + t.key + ' trường nghề trung cấp tuyển sinh', endpoint: 'search', platform: p, srcIdx: t.i });
  });
  return jobs;
}

/** Lấy SOCIAL_QUERIES_PER_RUN truy vấn kế tiếp trong vòng xoay (vị trí lưu ở Script Properties). */
function nextSocialJobs_(all) {
  if (!all.length) return [];
  var n = Math.min(CFG.SOCIAL_QUERIES_PER_RUN, all.length);
  var cur = Number(getProp_('SOCIAL_CURSOR', 0)) % all.length;
  var out = [];
  for (var k = 0; k < n; k++) out.push(all[(cur + k) % all.length]);
  props_().setProperty('SOCIAL_CURSOR', String((cur + n) % all.length));
  return out;
}

/** Đổi một kết quả Serper thành tin ứng viên; bỏ kết quả không phải bài/video MXH. */
function socialItem_(ctx, o, platformDomain) {
  var url = String(o.link || '').trim();
  var gotoLink = isGoogleGoto_(url);
  // Link chuyển hướng của Google: không biết tài khoản, chỉ biết nền tảng (theo truy vấn) và tên kênh
  var key = gotoLink ? (platformDomain || '') : sourceKeyOf_(url);
  if (!/^https?:\/\//.test(url) || !isSocialKey_(key)) return null;
  var platform = key.indexOf('tiktok') === 0 ? 'TikTok' : (key.indexOf('youtube') === 0 ? 'YouTube' : 'Facebook');
  var title = cleanSocialTitle_(o.title);
  var snippet = String(o.snippet || '').trim();
  if (title.length < 15 && snippet) title = snippet.slice(0, 120);
  var known = ctx.byKey[key];
  var name = known !== undefined && key.indexOf('/') > 0 ? ctx.src.get(ctx.src.rows[known], 'Tên nguồn') : '';
  if (!name) name = o.channel || '';
  if (!name && key.indexOf('/') > 0) name = isSocialPostUrl_(url) ? key.split('/').slice(1).join('/') : title.slice(0, 80);
  return {
    title: title, summary: snippet, link: url, date: parseSerperDate_(o.date),
    sourceKey: key, sourceName: name || platform, platform: platform, viaGoogle: gotoLink,
    isPost: gotoLink || isSocialPostUrl_(url), channel: 'Serper (' + platform + ')'
  };
}

/** Link là bài/video cụ thể (không phải trang chủ của fanpage/tài khoản). */
function isSocialPostUrl_(url) {
  return /\/(posts|videos|reel|reels|watch|permalink|story\.php|photo|share\/[prv])\b|\/video\/\d+|[?&](story_fbid|v|fbid)=/i.test(url);
}

/** Lọc trùng, lọc từ khóa, phân loại (Gemini nếu có, không thì từ khóa), ghi tin, tự thêm fanpage/tài khoản. */
function processSocial_(ctx, cands, stats, start, notes) {
  var now = new Date(), seenL = {}, pool = [], accounts = {};
  cands.forEach(function (it) {
    var src = ctx.byKey[it.sourceKey];
    if (src !== undefined && String(ctx.src.get(ctx.src.rows[src], 'Trạng thái nguồn')) === CFG.STATUS.BLOCKED) return;
    if (isSpam_(it.sourceKey, it.sourceName + ' ' + it.title)) return;
    it.kw = keywordScore_(it.title + ' ' + it.summary);
    if (it.kw.score === 0) return;
    // Trang chủ fanpage/tài khoản liên quan: ứng viên nguồn mới
    if (it.sourceKey.indexOf('/') > 0) accounts[it.sourceKey] = accounts[it.sourceKey] || it;
    if (!it.isPost) return;
    if (it.date && daysBetween_(it.date, now) > CFG.SOCIAL_MAX_AGE_DAYS) return;
    // Link google.com/goto khác nhau ở tham số nên so trùng theo tiêu đề
    var lk = it.viaGoogle ? 'goto:' + titleKey_(it.title) : linkKey_(it.link);
    if ((!it.viaGoogle && ctx.links[lk]) || seenL[lk] || ctx.titles[titleKey_(it.title)]) return;
    seenL[lk] = 1;
    pool.push(it);
  });

  pool.sort(function (a, b) { return b.kw.score - a.kw.score; });
  var hasKey = !!getProp_('GEMINI_API_KEY', '');
  if (hasKey) pool = pool.slice(0, CFG.GEMINI_MAX_ITEMS_PER_RUN);

  var accepted = [], skipped = 0;
  for (var b = 0; b < pool.length; b += CFG.GEMINI_BATCH) {
    if (timeLeft_(start) < CFG.GEMINI_MIN_LEFT_MS) { notes.push('Hết giờ khi phân loại'); break; }
    var batch = pool.slice(b, b + CFG.GEMINI_BATCH);
    var ai = null;
    if (hasKey) {
      try { ai = geminiClassify_(batch); } catch (e) { stats.errors++; notes.push(e.message.slice(0, 150)); }
    }
    batch.forEach(function (it, k) {
      var c = ai && ai[k] ? ai[k] : fallbackClassify_(it);
      if (Number(c.lien_quan) < CFG.MIN_AI_RELEVANCE) return;
      // Lọc chặt: chỉ giữ VBQPPL, dự thảo, vi phạm, xử lý; hoặc bài rất liên quan
      var focus = CFG.SOCIAL_FOCUS_TYPES.indexOf(String(c.loai_tin)) !== -1;
      if (!focus && Number(c.lien_quan) < CFG.SOCIAL_MIN_RELEVANCE) { skipped++; return; }
      it.ai = c;
      accepted.push(it);
    });
  }

  // Fanpage/tài khoản mới: chỉ thêm khi đã có bài được nhận, hoặc từ khóa khớp mạnh (>= 2)
  var acceptedKeys = {};
  accepted.forEach(function (it) { acceptedKeys[it.sourceKey] = 1; });
  Object.keys(accounts).forEach(function (key) {
    if (ctx.byKey[key] !== undefined || /^facebook\.com\/groups\//.test(key)) return;
    var it = accounts[key];
    if (!acceptedKeys[key] && it.kw.score < 2) return;
    var url = 'https://www.' + key;
    if (addProposedSource_(ctx, key, it.sourceName, 'Serper', it.platform, url, 'Xuất hiện trong kết quả Google: ' + it.title.slice(0, 120))) {
      stats.newSources++;
    }
  });

  var rows = accepted.map(function (it) {
    return newsRow_(ctx, it, CFG.REVIEW_SOCIAL, 'Mạng xã hội, cần kiểm chứng' + (it.viaGoogle ? '; link qua Google, mở bằng trình duyệt' : ''));
  });
  appendObjects_(ctx.news, rows);
  stats.written = rows.length;
  if (skipped) notes.push('Bỏ ' + skipped + ' bài tin chung (không thuộc nhóm trọng tâm)');

  // Thống kê nguồn
  var scan = {}, rel = {};
  pool.forEach(function (it) { scan[it.sourceKey] = (scan[it.sourceKey] || 0) + 1; });
  accepted.forEach(function (it) { rel[it.sourceKey] = (rel[it.sourceKey] || 0) + 1; });
  Object.keys(scan).forEach(function (k) {
    var i = ctx.byKey[k]; if (i === undefined) return;
    var r = ctx.src.rows[i];
    ctx.src.set(r, 'Số tin quét', (Number(ctx.src.get(r, 'Số tin quét')) || 0) + scan[k]);
    ctx.src.set(r, 'Số tin liên quan', (Number(ctx.src.get(r, 'Số tin liên quan')) || 0) + (rel[k] || 0));
  });
}

// ===== Scoring.gs =====
/**
 * Tác vụ hằng ngày: chấm điểm nguồn 0–100 và tự đổi trạng thái.
 * Tin cậy 30 + Liên quan 25 + Được duyệt 20 + Độ sớm 15 + Hoạt động 10.
 */
function chamDiemNguon() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  var start = Date.now();
  var stats = { sources: 0, scanned: 0, written: 0, newSources: 0, errors: 0 };
  var changes = 0;
  try {
    var ctx = loadContext_();
    var agg = aggregateNews_(ctx.news);
    var now = new Date();
    var s = ctx.src;

    s.rows.forEach(function (r) {
      var key = s.get(r, 'Khóa nguồn');
      if (!key) return;
      stats.sources++;
      var name = s.get(r, 'Tên nguồn');
      var a = agg[key] || { n30: 0, relSum: 0, relN: 0, ok: 0, bad: 0, lagSum: 0, lagN: 0 };

      var trust = trustScore_(key, s.get(r, 'Nhóm nguồn'), s.get(r, 'Nguồn phát hiện'));
      var scanned = Number(s.get(r, 'Số tin quét')) || 0;
      var rel = Number(s.get(r, 'Số tin liên quan')) || 0;
      var ratio = (rel + 1) / (scanned + 2);                      // làm trơn: nguồn mới bắt đầu ở 0,5
      var relevance = 25 * Math.min(1, ratio / 0.3);              // 30% tin liên quan là đủ điểm
      var approved = (a.ok + a.bad) >= 3 ? 20 * a.ok / (a.ok + a.bad)
        : 20 * (a.relN ? a.relSum / a.relN : 0.5);                // chưa có người duyệt: dùng điểm liên quan của Gemini
      var lag = a.lagN ? a.lagSum / a.lagN : null;
      var early = lag === null ? 7 : lag <= 3 ? 15 : lag <= 12 ? 11 : lag <= 24 ? 8 : lag <= 48 ? 5 : 2;
      var activity = Math.min(10, a.n30 * 10 / 8);                // 8 tin liên quan/30 ngày là đủ điểm
      var total = Math.round(trust + relevance + approved + early + activity);

      s.set(r, 'Tin cậy (30)', Math.round(trust));
      s.set(r, 'Liên quan (25)', Math.round(relevance));
      s.set(r, 'Được duyệt (20)', Math.round(approved));
      s.set(r, 'Độ sớm (15)', Math.round(early));
      s.set(r, 'Hoạt động (10)', Math.round(activity));
      s.set(r, 'Điểm tổng', total);
      s.set(r, 'Tin 30 ngày', a.n30);
      // Suy giảm dần để điểm phản ánh hoạt động gần đây
      s.set(r, 'Số tin quét', round1_(scanned * 0.95));
      s.set(r, 'Số tin liên quan', round1_(rel * 0.95));

      var next = nextStatus_(s, r, key, name, total, a.n30, now);
      if (next) {
        var old = String(s.get(r, 'Trạng thái nguồn'));
        s.set(r, 'Trạng thái nguồn', next.status);
        s.set(r, 'Ngày đổi trạng thái', fmtDate_(now));
        s.set(r, 'Lý do trạng thái', next.reason);
        logSource_(ctx.srcLog, key, name, 'Đổi trạng thái', old, next.status, total, next.reason);
        changes++;
      }
    });
    saveContext_(ctx);
  } catch (e) {
    stats.errors++; console.error(e.stack || e);
  } finally {
    try { logRun_('Chấm điểm nguồn', stats, start, changes + ' nguồn đổi trạng thái'); } catch (e) { console.error(e); }
    lock.releaseLock();
  }
}

function trustScore_(key, group, origin) {
  var d = key.split('/')[0];
  if (/\.gov\.vn$/.test(d) || /(^|\.)(chinhphu\.vn|quochoi\.vn|vbpl\.vn)$/.test(d)) return 30;
  if (isSocialKey_(key)) return origin === 'Danh sách gốc' ? 18 : 10;
  if (origin === 'Danh sách gốc') return 24;              // báo trong danh sách ban đầu
  if (/\.edu\.vn$/.test(d)) return 20;
  if (/\.(org|com|net)\.vn$|\.vn$/.test(d)) return 15;
  return 8;
}

/** Gom số liệu từ tab Tin tức theo Khóa nguồn (30 ngày gần nhất). */
function aggregateNews_(news) {
  var now = new Date(), out = {};
  news.rows.forEach(function (r) {
    var key = news.get(r, 'Khóa nguồn');
    if (!key) return;
    var got = parseDate_(news.get(r, 'Ngày thu thập'));
    if (!got || daysBetween_(got, now) > 30) return;
    var a = out[key] || (out[key] = { n30: 0, relSum: 0, relN: 0, ok: 0, bad: 0, lagSum: 0, lagN: 0 });
    var review = String(news.get(r, 'Trạng thái kiểm duyệt'));
    if (review === 'Loại bỏ') { a.bad++; return; }
    if (review === 'Ví dụ mẫu') return;
    a.n30++;
    if (review === 'Đã duyệt' || review === 'Đã có kết luận') a.ok++;
    var rel = news.get(r, 'Điểm liên quan');
    if (rel !== '' && !isNaN(Number(rel))) { a.relSum += Number(rel); a.relN++; }
    var pub = parseDate_(news.get(r, 'Ngày đăng'));
    if (pub) { var h = Math.max(0, daysBetween_(pub, got) * 24); a.lagSum += Math.min(h, 96); a.lagN++; }
  });
  return out;
}

function isLocked_(v) {
  return v === true || /^(có|co|x|true|khóa|khoa)$/i.test(String(v).trim());
}

/** Quy tắc đổi trạng thái. Trả về {status, reason} hoặc null nếu giữ nguyên. */
function nextStatus_(s, r, key, name, score, n30, now) {
  if (isLocked_(s.get(r, 'Khóa trạng thái'))) return null;
  var T = CFG.THRESHOLD, S = CFG.STATUS;
  var st = String(s.get(r, 'Trạng thái nguồn'));
  if (st === S.BLOCKED) return null;
  if (isSpam_(key, name)) return { status: S.BLOCKED, reason: 'Khớp mẫu nguồn rác' };

  var added = parseDate_(s.get(r, 'Ngày thêm')) || now;
  var age = daysBetween_(added, now);
  var inState = daysBetween_(parseDate_(s.get(r, 'Ngày đổi trạng thái')) || added, now); // số ngày ở trạng thái hiện tại

  switch (st) {
    case S.PROPOSED:
      if (score >= T.TRIAL && age >= T.TRIAL_DAYS) return { status: S.TRIAL, reason: 'Đạt ' + score + ' điểm sau ' + Math.floor(age) + ' ngày' };
      if (age >= T.PROPOSAL_EXPIRE_DAYS) return { status: S.PAUSED, reason: 'Quá ' + T.PROPOSAL_EXPIRE_DAYS + ' ngày chưa đạt ' + T.TRIAL + ' điểm' };
      return null;
    case S.TRIAL:
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      if (age >= T.OFFICIAL_DAYS && inState >= T.TRIAL_DAYS && score >= T.OFFICIAL) return { status: S.ACTIVE, reason: 'Đạt ' + score + ' điểm sau ' + Math.floor(age) + ' ngày' };
      if (age >= T.OFFICIAL_DAYS && score < T.DOWNGRADE) return { status: S.DOWNGRADED, reason: 'Hết thử nghiệm, điểm ' + score + ' < ' + T.DOWNGRADE };
      return null;
    case S.ACTIVE:
      if (age < T.OFFICIAL_DAYS && s.get(r, 'Nguồn phát hiện') === 'Danh sách gốc') return null; // cho nguồn gốc thời gian khởi động
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      if (score < T.DOWNGRADE) return { status: S.DOWNGRADED, reason: 'Điểm ' + score + ' < ' + T.DOWNGRADE };
      return null;
    case S.DOWNGRADED:
      if (score >= T.RECOVER) return { status: S.ACTIVE, reason: 'Phục hồi, điểm ' + score + ' ≥ ' + T.RECOVER };
      if (score < T.PAUSE) return { status: S.PAUSED, reason: 'Điểm ' + score + ' < ' + T.PAUSE };
      return null;
    case S.PAUSED:
      if (n30 > 0 && score >= T.TRIAL) return { status: S.TRIAL, reason: 'Có tin mới, điểm ' + score + ' ≥ ' + T.TRIAL };
      return null;
    default:
      return null; // Cần xác minh và các trạng thái khác: để người dùng xử lý
  }
}

// ===== Setup.gs =====
/** Cài đặt lần đầu, menu và lịch chạy. */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Thu thập tin')
    .addItem('1. Cài đặt lần đầu', 'caiDat')
    .addItem('2. Bật lịch chạy tự động', 'batLichChay')
    .addSeparator()
    .addItem('Chạy thu thập tin ngay', 'chayThuThap')
    .addItem('Tìm Facebook/TikTok ngay (Serper)', 'timMangXaHoi')
    .addItem('Chấm điểm nguồn ngay', 'chamDiemNguon')
    .addItem('Kiểm tra kết nối Gemini', 'kiemTraGemini')
    .addItem('Kiểm tra kết nối Serper', 'kiemTraSerper')
    .addItem('Thử thông báo điện thoại (ntfy)', 'thuThongBao')
    .addSeparator()
    .addItem('Tắt lịch chạy', 'tatLichChay')
    .addToUi();
}

/** Thêm cột, tab nhật ký, danh mục trạng thái mới và điền khóa nguồn cho 32 nguồn ban đầu. Chạy lại nhiều lần vẫn an toàn. */
function caiDat() {
  var ss = ss_();
  ensureColumns_(CFG.TAB_NGUON, SOURCE_EXTRA_COLS);
  ensureColumns_(CFG.TAB_TIN, NEWS_EXTRA_COLS);

  [[CFG.TAB_NK_NGUON, LOG_SOURCE_COLS], [CFG.TAB_NK_CHAY, LOG_RUN_COLS]].forEach(function (p) {
    var sh = ss.getSheetByName(p[0]);
    if (!sh) {
      sh = ss.insertSheet(p[0]);
      sh.getRange(1, 1, 1, p[1].length).setValues([p[1]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  // Danh mục: bổ sung trạng thái nguồn
  var dm = ss.getSheetByName(CFG.TAB_DANHMUC);
  var dmHeaders = dm.getRange(1, 1, 1, dm.getLastColumn()).getValues()[0];
  var fc = dmHeaders.indexOf('Trạng thái nguồn') + 1;
  var allStatus = [CFG.STATUS.PROPOSED, CFG.STATUS.TRIAL, CFG.STATUS.ACTIVE, CFG.STATUS.DOWNGRADED,
    CFG.STATUS.PAUSED, CFG.STATUS.VERIFY, CFG.STATUS.BLOCKED];
  if (fc > 0) {
    dm.getRange(2, fc, 20, 1).clearContent();
    dm.getRange(2, fc, allStatus.length, 1).setValues(allStatus.map(function (x) { return [x]; }));
  }

  // Nguồn tin: điền khóa nguồn, nguồn phát hiện, ngày thêm; kiểm tra dữ liệu
  var t = openTable_(CFG.TAB_NGUON);
  var today = fmtDate_(new Date());
  t.rows.forEach(function (r) {
    if (!t.get(r, 'Tên nguồn')) return;
    if (!t.get(r, 'Khóa nguồn')) t.set(r, 'Khóa nguồn', sourceKeyOf_(t.get(r, 'Địa chỉ (URL)')));
    if (!t.get(r, 'Nguồn phát hiện')) t.set(r, 'Nguồn phát hiện', 'Danh sách gốc');
    if (!t.get(r, 'Ngày thêm')) t.set(r, 'Ngày thêm', today);
    if (t.get(r, 'Lỗi liên tiếp') === '') t.set(r, 'Lỗi liên tiếp', 0);
  });
  writeColumns_(t, ['Khóa nguồn', 'Nguồn phát hiện', 'Ngày thêm', 'Lỗi liên tiếp']);

  var n = Math.max(t.rows.length, 1) + 500;
  var stCol = t.col('Trạng thái nguồn') + 1;
  if (stCol > 0 && fc > 0) {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(dm.getRange(2, fc, 20, 1), true).setAllowInvalid(true).build();
    t.sheet.getRange(t.headerRow + 1, stCol, n, 1).setDataValidation(rule);
  }
  var lockCol = t.col('Khóa trạng thái') + 1;
  if (lockCol > 0) {
    // Dùng danh sách chọn "Có" thay cho ô đánh dấu: ô đánh dấu trống vẫn bị Sheets tính là có dữ liệu
    var lockRule = SpreadsheetApp.newDataValidation().requireValueInList(['Có'], true).setAllowInvalid(true).build();
    t.sheet.getRange(t.headerRow + 1, lockCol, n, 1).setDataValidation(lockRule);
    // Google News và các nguồn chỉ dùng qua hợp đồng/nhà cung cấp: khóa trạng thái để không bị chấm tự động
    t.rows.forEach(function (r, i) {
      var type = String(t.get(r, 'Loại nguồn'));
      if (['Công cụ tìm kiếm', 'Nhà cung cấp dữ liệu', 'Người dùng gửi', 'Trang tổng hợp thương mại'].indexOf(type) !== -1) {
        t.sheet.getRange(t.headerRow + 1 + i, lockCol).setValue('Có');
      }
    });
  }

  toast_('Đã cài đặt xong. Tiếp theo: dán GEMINI_API_KEY vào Script Properties rồi chọn "Bật lịch chạy tự động".');
}

/** Tạo lịch: thu thập báo chí mỗi giờ, MXH mỗi giờ, chấm điểm 23h. */
function batLichChay() {
  tatLichChay();
  ScriptApp.newTrigger('chayThuThap').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('timMangXaHoi').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('chamDiemNguon').timeBased().atHour(23).everyDays(1).inTimezone(CFG.TZ).create();
  toast_('Đã bật lịch: thu thập báo chí mỗi giờ, tìm Facebook/TikTok mỗi giờ, chấm điểm nguồn 23h.');
}

function tatLichChay() {
  var names = ['chayThuThap', 'timMangXaHoi', 'chamDiemNguon'];
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (names.indexOf(tr.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(tr);
  });
}

function kiemTraGemini() {
  var r = geminiCall_({ contents: [{ role: 'user', parts: [{ text: 'Trả lời đúng một từ: OK' }] }] });
  toast_('Gemini trả lời: ' + geminiText_(r).trim().slice(0, 50));
}

/** Gọi thử một truy vấn Serper (tốn 1 lượt) và báo số kết quả. */
function kiemTraSerper() {
  var r = serperSearchMany_(['site:facebook.com giáo dục nghề nghiệp'])[0];
  if (!r.ok) throw new Error(r.error);
  toast_('Serper OK: ' + r.items.length + ' kết quả. Ví dụ: ' + (r.items[0] ? r.items[0].link : '(không có)'));
}

function toast_(msg) {
  console.log(msg);
  try { SpreadsheetApp.getActive().toast(msg, 'Thu thập tin', 8); } catch (e) { /* chạy theo lịch: không có giao diện */ }
}

// ===== Notify.gs =====
/**
 * Thông báo đẩy lên điện thoại qua ntfy.sh (miễn phí, có app Android và iOS).
 * Cách bật: Script Properties thêm NTFY_TOPIC = một chuỗi khó đoán (ví dụ gdnn-7f3k9q2m).
 * Trên điện thoại cài app "ntfy" rồi đăng ký (Subscribe) đúng chuỗi đó.
 * Tùy chọn: NTFY_LEVELS = "Cao,Trung bình" (mặc định chỉ "Cao"); NTFY_SERVER (mặc định https://ntfy.sh);
 * APP_URL = địa chỉ app, để bấm thông báo thì mở app.
 */
var NTFY_MAX_PER_RUN = 5;

/** Gửi thông báo cho các tin mới (theo Mã tin) đạt mức độ cần báo. Gọi ở cuối mỗi lần thu thập. */
function thongBaoTinMoi_() {
  var topic = getProp_('NTFY_TOPIC', '');
  if (!topic) return 0;
  var levels = getProp_('NTFY_LEVELS', 'Cao').split(',').map(function (s) { return s.trim(); });
  var t = openTable_(CFG.TAB_TIN);
  var last = Number(getProp_('NTFY_LAST_ID', '0'));
  var maxId = last, picks = [];
  t.rows.forEach(function (r) {
    var m = String(t.get(r, 'Mã tin')).match(/(\d+)/);
    if (!m) return;
    var n = +m[1];
    if (n <= last) return;
    if (n > maxId) maxId = n;
    if (levels.indexOf(String(t.get(r, 'Mức độ'))) === -1) return;
    if (String(t.get(r, 'Trạng thái kiểm duyệt')) === 'Loại bỏ') return;
    picks.push(r);
  });
  // Lần đầu bật: không dồn thông báo cho toàn bộ tin cũ
  if (!last) { props_().setProperty('NTFY_LAST_ID', String(maxId)); return 0; }
  props_().setProperty('NTFY_LAST_ID', String(maxId));
  if (!picks.length) return 0;

  var sent = 0;
  if (picks.length > NTFY_MAX_PER_RUN) {
    ntfySend_(topic, picks.length + ' tin mới cần chú ý',
      picks.slice(0, 8).map(function (r) { return '• ' + t.get(r, 'Tiêu đề'); }).join('\n'), getProp_('APP_URL', ''), 'high');
    return 1;
  }
  picks.forEach(function (r) {
    var title = (t.get(r, 'Loại tin') || 'Tin mới') + (t.get(r, 'Địa phương') ? ' · ' + t.get(r, 'Địa phương') : '');
    var msg = t.get(r, 'Tiêu đề') + (t.get(r, 'Tóm tắt') ? '\n' + String(t.get(r, 'Tóm tắt')).slice(0, 200) : '');
    if (ntfySend_(topic, title, msg, t.get(r, 'Link bài gốc'), t.get(r, 'Mức độ') === 'Cao' ? 'high' : 'default')) sent++;
  });
  return sent;
}

function ntfySend_(topic, title, message, clickUrl, priority) {
  var server = getProp_('NTFY_SERVER', 'https://ntfy.sh').replace(/\/+$/, '');
  var payload = { topic: topic, title: String(title).slice(0, 200), message: String(message).slice(0, 1000),
    priority: priority === 'high' ? 4 : 3, tags: ['newspaper'] };
  if (clickUrl) payload.click = String(clickUrl);
  var appUrl = getProp_('APP_URL', '');
  if (appUrl) payload.actions = [{ action: 'view', label: 'Mở app', url: appUrl }];
  try {
    var r = UrlFetchApp.fetch(server, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) { console.error('ntfy ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200)); return false; }
    return true;
  } catch (e) { console.error('ntfy: ' + e.message); return false; }
}

/** Chạy tay từ trình soạn thảo để thử thông báo. */
function thuThongBao() {
  var topic = getProp_('NTFY_TOPIC', '');
  if (!topic) throw new Error('Chưa đặt NTFY_TOPIC trong Script Properties.');
  var ok = ntfySend_(topic, 'Thử thông báo GDNN', 'Nếu bạn thấy tin này trên điện thoại là thông báo đã hoạt động.', getProp_('APP_URL', ''), 'default');
  toast_(ok ? 'Đã gửi thông báo thử tới chủ đề ntfy.' : 'Gửi thất bại, xem nhật ký thực thi.');
}

// ===== Api.gs =====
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
