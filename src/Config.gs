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
