const STORAGE_KEY = 'studio_ui_lang';

const urlParam = new URLSearchParams(location.search).get('ui');
let currentLang =
  urlParam === 'en' || urlParam === 'vi'
    ? urlParam
    : localStorage.getItem(STORAGE_KEY) === 'en'
      ? 'en'
      : 'vi';

const listeners = new Set();

export function getUiLang() {
  return currentLang;
}

export function setUiLang(lang) {
  const next = lang === 'en' ? 'en' : 'vi';
  if (next === currentLang) return;
  currentLang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage blocked
  }
  document.documentElement.lang = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // ignore listener error
    }
  });
}

export function onUiLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const STRINGS = {
  vi: {
    pageTitle: 'TrendingStudio',
    monitorPageTitle: 'Theo dõi Agent & Token · TrendingStudio',
    topbarTitle: 'TrendingStudio',
    topbarSub: 'Săn Trend · Giải mã DNA · Sản xuất Video AI',
    topbarPopout: 'Cửa sổ gọn ↗',
    topbarPopoutTitle: 'Mở cửa sổ theo dõi gọn để đặt cạnh Antigravity',
    badgeLoading: 'Đang tải telemetry…',
    badgeTitle: 'Mở tab theo dõi Agent & Token Live',
    bridgeChecking: 'Đang kiểm tra kết nối Antigravity…',
    bridgeOnline: 'Antigravity: kết nối trực tiếp, sẵn sàng',
    bridgeOffline: 'Antigravity: chế độ sao chép lệnh dán vào chat',
    tabTrends: 'Săn Trend & Phân tích',
    tabCreate: 'Tạo tập mới & Kiểu video',
    tabManage: 'Quản lý & Render',
    tabMonitor: 'Agent & Token Live',
    // Tab 1 Trends
    trendUrlPlaceholder: 'Dán link video bất kỳ (YouTube, TikTok, Bilibili, Douyin, Reels, Reddit, X)…',
    btnInspectUrl: 'Kiểm tra link (0 Token)',
    btnScanTrends: 'Quét Trend (0 Token)',
    btnHeaderSettings: '⚙️ Cài đặt',
    btnHeaderSettingsTitle: 'Cài đặt chế độ AI, Gemini Web & Nguồn Trend',
    lblPriorityPlatforms: 'Video ưu tiên:',
    lblExtendedPlatforms: 'Tin / Text (tuỳ chọn):',
    trendSearchPlaceholder: 'Tìm ngách / từ khoá (Enter để quét trực tiếp)…',
    optAllRegions: 'Mọi khu vực',
    optTimeAll: 'Mọi thời gian',
    optTime24h: '24 giờ qua',
    optTime7d: '7 ngày qua',
    optTime30d: '30 ngày qua',
    optDurAll: 'Mọi thời lượng',
    optDurShort: 'Ngắn (≤ 65s)',
    optDurMed: 'Trung (1–3 phút)',
    optDurLong: 'Dài (> 3 phút)',
    optStudioAll: 'Mọi dạng AI',
    optStudioReady: 'Studio đã có dạng này',
    optStudioNew: '✨ Dạng mới tiềm năng',
    optMoneyAll: 'Mọi mức YPP',
    optMoneySafe: '🟢 An toàn bật kiếm tiền',
    optMoneyCaution: '🟡 Cần biến tấu sâu',
    optOutlierAll: 'Outlier: Tất cả',
    sortHot: 'Sắp xếp: Hot Score',
    sortOutlier: 'Sắp xếp: Outlier x',
    sortVph: 'Sắp xếp: Views/giờ',
    sortViews: 'Sắp xếp: Tổng Views',
    sortAi: 'Sắp xếp: Khả năng AI',
    trendTableCaption: 'Danh sách video hot trend đa nền tảng',
    thVideo: 'Video & Nguồn',
    thViews: 'Views',
    thAiStudio: 'AI & Studio',
    thMoney: 'Kiếm tiền',
    inspectorEmptyTitle: 'Chọn 1 video tiềm năng ở bảng bên trái',
    inspectorEmptyDesc: 'Bấm Quét Trend (0 Token) để tải video hot từ YouTube Shorts, TikTok, Bilibili, Douyin, Reddit, Google Trends… rồi chọn video nổi bật để bóc tách và giải mã DNA.',
    dlgSettingsTitle: 'Cài đặt Studio & Nguồn Trend',
    btnSaveSettings: 'Lưu cài đặt',
    dlgSaveFormatTitle: 'Lưu thành Dạng Video Mới vào Studio',
    btnConfirmSaveFormat: 'Lưu vào Thư viện Studio',
    // Tab 2 Create & Formats
    hEngine: '1. Chọn kiểu video & Thư viện dạng đã lưu',
    btnExportFormats: 'Export Backup',
    btnImportFormats: 'Import Backup',
    hTemplate: 'Mẫu cảnh Motion Graphics',
    hTheme: 'Bảng màu',
    lblTransition: 'Hiệu ứng vào cảnh',
    hSamples: 'Tập mẫu Hoạt hình 2D trong cảnh 3D',
    samplesHint: 'Bấm một tập để xem lại video ngay ở màn hình bên phải.',
    hP3Provider: 'Nguồn tạo clip Video AI điện ảnh',
    lblP3Model: 'Model / Mức chất lượng',
    lblP3Plan: 'Gói Google Flow của bạn',
    planProOpt: 'Google AI Pro / Free (20 credit / clip Fast)',
    planUltraOpt: 'Google AI Ultra (10 credit / clip Fast)',
    planFreeOpt: 'Tài khoản Free (50 credit / ngày)',
    hP3Style: 'Phong cách hình ảnh',
    play: 'Phát',
    pause: 'Tạm dừng',
    monitorCaptionDefault: 'Đang xem trước mẫu cảnh',
    hBrief: '2. Thông số & Nội dung tập mới',
    modeAutoTitle: 'Tự động A–Z',
    modeAutoDesc: 'Chọn kiểu video và chủ đề — Antigravity tự lo thời lượng, bảng màu/bối cảnh, mẫu cảnh, giọng đọc và tải nhạc nền phù hợp.',
    modeManualTitle: 'Tự chọn chi tiết',
    modeManualDesc: 'Chủ động chọn thời lượng, bảng màu, mẫu cảnh, giọng đọc và nhạc nền.',
    lblEpId: 'Mã tập',
    lblEngine: 'Kiểu video',
    optEngine2: 'Đồ họa chuyển động & Số liệu',
    optEngine1: 'Hoạt hình 2D trong cảnh 3D',
    optEngine3: 'Video AI điện ảnh (Flow / Veo / Kling)',
    lblFormLang: 'Ngôn ngữ (Âm thanh & Phụ đề)',
    optLangVi: 'Tiếng Việt (VI · VieNeu / Edge)',
    optLangEn: 'English (EN · Edge Neural)',
    lblTopic: 'Chủ đề hoặc ý tưởng',
    topicPlaceholder: 'Ví dụ: Vì sao lạm phát làm tiền gửi tiết kiệm mất giá',
    topicPlaceholderEn: 'Example: Why inflation quietly erodes cash savings',
    lblAutoDur: 'Thời lượng (Tự động A–Z)',
    autoDur0: 'Tự động (AI chọn)',
    dur15: '15 giây',
    dur30: '30 giây',
    dur60: '60 giây',
    dur90: '90 giây',
    lblAutoProv: 'Nguồn tạo Video AI',
    autoProvFlow: 'Google Flow Credit (0 USD API — khuyến nghị)',
    autoProvVeo: 'Google Veo 3.1 API (Gemini Key)',
    autoProvKling: 'Kling AI API (AK/SK)',
    autoProvMock: 'Mock Test 0đ (chỉ dựng thử)',
    chkAutoBgm: 'Cho phép Antigravity tự tìm và tải thêm nhạc nền CC0 mới hợp với nội dung',
    autoNote: 'Antigravity sẽ giữ đúng kiểu video bạn chọn, tự quyết định thời lượng tối ưu, bảng màu/bối cảnh, mẫu cảnh, giọng đọc và chạy trọn quy trình tới final.mp4.',
    lblDurTarget: 'Thời lượng mục tiêu (giây)',
    durHint: 'Từ 8 đến 300 giây (tối đa 5 phút). Clip AI ngắn 8–20 giây (2–3 cảnh Veo), Shorts chuẩn ≤ 60 giây.',
    durError: 'Nhập thời lượng từ 8 đến 300 giây.',
    legPhase2: 'Tuỳ chọn Đồ họa chuyển động',
    lblTheme: 'Bảng màu',
    lblKicker: 'Nhãn góc trên',
    legPhase3: 'Tuỳ chọn Video AI điện ảnh',
    lblAiProv: 'Nguồn tạo clip',
    lblAiModel: 'Model / Flow Tier',
    lblAiPlan: 'Gói Google Flow',
    lblAiStyle: 'Phong cách hình ảnh',
    lblAiSub: 'Kiểu phụ đề ASS',
    subKaraoke: 'Karaoke chữ vàng nổi bật',
    subPill: 'Hộp nền tối sắc nét',
    subNone: 'Không chèn phụ đề',
    lblAiBible: 'Mô tả phong cách nhất quán (Style Bible — tuỳ chọn)',
    aiBiblePlaceholder: 'Ví dụ: Golden hour lighting, warm amber palette, 35mm lens',
    lblVoice: 'Giọng đọc chính',
    lblBgm: 'Nhạc nền',
    bgmFinderSummary: 'Tìm và tải thêm nhạc nền CC0 miễn phí bản quyền',
    bgmSearchPlaceholder: 'Nhập mood tiếng Anh: lofi chill, corporate piano, upbeat marimba',
    bgmSearchBtn: 'Tìm nhạc',
    lblNotes: 'Ghi chú thêm',
    hSend: 'Gửi cho Antigravity',
    btnSaveBrief: 'Lưu brief',
    btnSendAg: 'Gửi thẳng sang Antigravity',
    btnSendAgAuto: 'Để Antigravity tự sáng tạo A–Z',
    btnCopyPrompt: 'Sao chép lệnh dán vào chat',
    hPromptPreview: 'Lệnh sẽ gửi',
    sendOnlineHint: 'Bấm gửi để mở một cuộc trò chuyện mới trong Antigravity với brief này.',
    sendOfflineHint: 'Studio đang chạy ngoài Antigravity nên không gửi thẳng được. Brief vẫn được lưu và lệnh được sao chép để dán vào chat.',
    topicHintAuto: 'Có thể để trống để Antigravity tự nghĩ chủ đề mới, không trùng các tập cũ.',
    topicHintManual: 'Chọn từ gợi ý hoặc gõ ý tưởng bất kỳ.',
    // Tab 3 Manage & Stepper
    hEpisodes: 'Các tập',
    hStageDefault: 'Chọn một tập',
    btnRevealFolder: '📂 Mở thư mục',
    btnDeleteEp: '🗑 Xóa tập',
    dlgDeleteEpTitle: 'Xác nhận xóa tập video',
    dlgDeleteEpConfirm: '🗑 Xác nhận xóa vĩnh viễn',
    hStepperTitle: 'Quy trình thực hiện từng bước',
    advancedSummary: 'Tùy chọn nâng cao (Sửa audio nhanh / Báo giá / Nháp)',
    hAiWb: 'Bàn làm việc Video AI & Google Flow',
    btnFlowAuto: '🤖 Tự chạy Flow (Playwright)',
    btnOpenFlow: 'Mở Google Flow ↗',
    btnExtractChains: 'Trích khung cuối (Chain)',
    btnRefreshDownloads: 'Quét ~/Downloads',
    btnMockDraft: 'Dựng nháp Mock',
    lblWbProv: 'Provider',
    lblWbModel: 'Model / Tier',
    lblWbPlan: 'Gói Flow',
    lblWbSub: 'Phụ đề',
    lblClipsProgress: 'Tiến độ clip',
    hAnchors: 'Ảnh neo đồng nhất (Ingredients & Chain Frames)',
    hLog: 'Nhật ký chạy lệnh',
    logEmpty: 'Chưa chạy lệnh nào.',
    epSearchPh: 'Tìm mã tập, tiêu đề, ngôn ngữ…',
    epKindAll: 'Mọi loại',
    epKindOriginal: 'Tự dựng gốc',
    epKindDub: 'Dịch & Lồng tiếng',
    epKindRecap: 'Review & Tóm tắt phim',
    epYppAll: 'Mọi mức kiếm tiền',
    epYppSafe: '🟢 An toàn bật YPP',
    epYppAi: '🟡 Cần gắn nhãn AI',
    epYppCaution: '🟡 YPP Trung bình (Fair Use)',
    epYppNo: '🔴 Không bật YPP / Rủi ro cao',
    dlgMediaTitle: 'Xem ảnh',
    dlgClose: 'Đóng',
    dlgCostTitle: 'Xác nhận chi phí gọi API trả phí',
    dlgCancel: 'Huỷ',
    dlgConfirm: 'Xác nhận và Render',
    // Tab 4 Monitor
    lblSessionPick: 'Phiên Antigravity',
    sessionAutoOpt: 'Tự động theo phiên mới nhất (LIVE)',
    pillWaiting: 'Chờ dữ liệu',
    pillLive: 'LIVE · Đang chạy',
    pillIdle: 'Lịch sử / Nghỉ',
    btnReplay: 'Phát lại luồng',
    btnStopReplay: 'Dừng phát lại',
    btnPauseAnim: 'Tạm dừng hiệu ứng',
    btnResumeAnim: 'Bật hiệu ứng',
    btnRefresh: 'Làm mới',
    btnPopout: 'Mở cửa sổ gọn ↗',
    hAgGraph: 'Luồng phân phối công việc giữa các Agent',
    agGraphHint: 'Bấm vào từng nút để lọc thao tác & token của Agent đó',
    lgIdle: 'Chờ việc',
    lgWorking: 'Đang chạy',
    lgReturning: 'Trả kết quả',
    lgDone: 'Hoàn tất',
    lgWarn: 'Vỡ cache / Lỗi',
    lgTool: 'Code / Shell / Web',
    lgCli: 'CLI 0-Token',
    liveIdleStrip: 'Phiên đang nghỉ — bấm "Phát lại luồng" để xem animation toàn bộ quá trình chạy.',
    cacheBreakTitle: 'Phân loại vỡ cache:',
    cacheSplitBrain: 'chạy song song 2 luồng (server restart)',
    cacheModelSwitch: 'đổi model',
    cacheTtlExpired: 'hết TTL ≥3p',
    cacheServerMiss: 'miss KV-cache server',
    cacheCheckpointRewind: 'lệch checkpoint cũ',
    cachePrefixInvalidated: 'vỡ prefix lượt mới',
    btnInspectSpikes: 'Xem chi tiết vỡ cache',
    btnInspectTokens: 'Phân tích Token & Model',
    clickToInspect: 'Bấm để xem chi tiết ↗',
    feedFilterAll: 'Tất cả',
    feedFilterSpikes: '⚠ Vỡ cache',
    feedFilterErrors: 'Lỗi',
    feedFilterCli: 'CLI 0-Tok',
    dlgInspectorTitle: 'Chi tiết Token & Vỡ Cache',
    tabSpikes: 'Vỡ Cache',
    tabTokens: 'Phân tích Token & Model',
    splitBrainBanner: 'Phát hiện lỗi Split-Brain (server restart giữa chừng tạo ra 2 luồng model chạy song song trong cùng 1 phiên, tự ghi đè ngữ cảnh của nhau gây lệch checkpoint liên tục). Khuyến nghị: khi thấy thông báo server restart, bấm Dừng ngay và mở chat mới.',
    tokenFormulaNote: 'Tổng token = Uncached In (tính 100% giá) + Cache Read (rẻ hơn ~10 lần) + Output. Nếu tổng 30M nhưng Cache Hit 85–90%, phần lớn là đọc lại ngữ cảnh cũ qua cache.',
    thModelBreakdown: 'Phân bổ theo từng Model',
    thTopSteps: 'Top bước tốn Uncached Input nhất',
    noSpikesInSession: 'Phiên này chưa có bước nào vỡ cache (>50K uncached input).',
    ctxHeavyWarn: '⚠ Context đang ~{k}K (>200K) — nên mở chat mới hoặc chạy /compact để tránh mỗi cú miss tốn 200K–400K.',
    agTableCaption: 'Phân bổ token theo từng Agent',
    thAgent: 'Agent',
    thModel: 'Model',
    thUncached: 'Uncached',
    thCache: 'Cache',
    thOutput: 'Output',
    thUsd: 'Ước tính',
    hRecentOps: 'Thao tác gần nhất',
    kpiTotalTokens: 'Tổng token phiên',
    kpiCacheOk: 'Cache ổn định',
    kpiSpike: 'bước vỡ cache (>50K)',
    kpiSubSteps: 'Subagents / Steps',
    tableEmpty: 'Chưa có thao tác nào trong phiên này.',
    feedEmpty: 'Chưa có thao tác phù hợp bộ lọc.',
    filteringLabel: 'Đang lọc:',
    showAll: 'Hiện tất cả',
    qaClean: 'QA sạch',
    qaErrors: 'lỗi QA',
    hasFinal: 'Có final.mp4',
    notRendered: 'Chưa render',
    shotsUnit: 'cảnh',
    secUnit: 'giây',
    runsUnit: 'lần chạy',
    waitingAction: 'Chờ tới lượt',
    subagentWord: 'subagent',
    previewLabel: 'Xem trước',
    previewSamplePrefix: 'Mẫu:',
    previewSubPlaceholder: 'Phụ đề mẫu hiển thị ở đây',
  },
  en: {
    pageTitle: 'TrendingStudio',
    monitorPageTitle: 'Agent & Token Monitor · TrendingStudio',
    topbarTitle: 'TrendingStudio',
    topbarSub: 'Trend Radar · DNA Remix · Agentic Video Studio',
    topbarPopout: 'Pop-out ↗',
    topbarPopoutTitle: 'Open compact monitor window next to Antigravity',
    badgeLoading: 'Loading telemetry…',
    badgeTitle: 'Open Agent & Token Live tab',
    bridgeChecking: 'Checking Antigravity connection…',
    bridgeOnline: 'Antigravity: connected directly, ready',
    bridgeOffline: 'Antigravity: copy-prompt mode',
    tabTrends: 'Trend Radar & DNA',
    tabCreate: 'Create & Formats',
    tabManage: 'Manage & Render',
    tabMonitor: 'Agent & Token Live',
    trendUrlPlaceholder: 'Paste any video URL (YouTube, TikTok, Bilibili, Douyin, Reels, Reddit, X)…',
    btnInspectUrl: 'Inspect URL (0 Token)',
    btnScanTrends: 'Scan Trends (0 Token)',
    btnHeaderSettings: '⚙️ Settings',
    btnHeaderSettingsTitle: 'AI Mode, Gemini Web & Trend Source Settings',
    lblPriorityPlatforms: 'Video Sources:',
    lblExtendedPlatforms: 'Text / News (optional):',
    trendSearchPlaceholder: 'Search niche / keyword (Enter to fetch live)…',
    optAllRegions: 'All Regions',
    optTimeAll: 'Any Time',
    optTime24h: 'Past 24h',
    optTime7d: 'Past 7 days',
    optTime30d: 'Past 30 days',
    optDurAll: 'Any Duration',
    optDurShort: 'Short (≤ 65s)',
    optDurMed: 'Medium (1–3m)',
    optDurLong: 'Long (> 3m)',
    optStudioAll: 'All AI Formats',
    optStudioReady: 'Ready in Studio',
    optStudioNew: '✨ New Format Candidate',
    optMoneyAll: 'All YPP Tiers',
    optMoneySafe: '🟢 YPP Safe',
    optMoneyCaution: '🟡 Remix Deeply',
    optOutlierAll: 'Outlier: Any',
    sortHot: 'Sort: Hot Score',
    sortOutlier: 'Sort: Outlier x',
    sortVph: 'Sort: Views/Hour',
    sortViews: 'Sort: Total Views',
    sortAi: 'Sort: AI Score',
    trendTableCaption: 'Multi-platform viral video leaderboard',
    thVideo: 'Video & Source',
    thViews: 'Views',
    thAiStudio: 'AI & Studio',
    thMoney: 'Monetization',
    inspectorEmptyTitle: 'Pick a high-potential video on the left',
    inspectorEmptyDesc: 'Click Scan Trends (0 Token) to fetch trending videos from YouTube Shorts, TikTok, Bilibili, Douyin, Reddit, Google Trends… then inspect and decode DNA.',
    dlgSettingsTitle: 'Studio & Trend Source Settings',
    btnSaveSettings: 'Save Settings',
    dlgSaveFormatTitle: 'Save as New Studio Video Format',
    btnConfirmSaveFormat: 'Save to Studio Library',
    hEngine: '1. Choose Video Format & Saved Library',
    btnExportFormats: 'Export Backup',
    btnImportFormats: 'Import Backup',
    hTemplate: 'Motion Graphics Scene Template',
    hTheme: 'Color Theme',
    lblTransition: 'Scene Transition',
    hSamples: '2D-in-3D Sample Episodes',
    samplesHint: 'Click an episode to preview its rendered video on the right.',
    hP3Provider: 'AI Cinema Clip Provider',
    lblP3Model: 'Model / Quality Tier',
    lblP3Plan: 'Google Flow Plan',
    planProOpt: 'Google AI Pro / Free (20 credits / Fast clip)',
    planUltraOpt: 'Google AI Ultra (10 credits / Fast clip)',
    planFreeOpt: 'Free Account (50 credits / day)',
    hP3Style: 'Visual Style',
    play: 'Play',
    pause: 'Pause',
    monitorCaptionDefault: 'Previewing scene template',
    hBrief: '2. Episode Config & Topic Brief',
    modeAutoTitle: 'Auto A–Z',
    modeAutoDesc: 'Pick format, language, and topic — Antigravity selects duration, palette, scenes, voices, and CC0 BGM end-to-end.',
    modeManualTitle: 'Manual Config',
    modeManualDesc: 'Fine-tune exact duration, theme, templates, voice, and BGM.',
    lblEpId: 'Episode ID',
    lblEngine: 'Video Format',
    optEngine2: 'Motion Graphics & Data',
    optEngine1: '2D-in-3D Animation',
    optEngine3: 'AI Cinema Video (Flow / Veo / Kling)',
    lblFormLang: 'Language (Audio & Subtitles)',
    optLangVi: 'Vietnamese (VI · VieNeu / Edge)',
    optLangEn: 'English (EN · Edge Neural)',
    lblTopic: 'Topic or Idea',
    topicPlaceholder: 'Example: Why inflation quietly erodes cash savings',
    topicPlaceholderEn: 'Example: Why inflation quietly erodes cash savings',
    lblAutoDur: 'Duration (Auto A–Z)',
    autoDur0: 'Auto (AI chooses)',
    dur15: '15 sec',
    dur30: '30 sec',
    dur60: '60 sec',
    dur90: '90 sec',
    lblAutoProv: 'AI Video Provider',
    autoProvFlow: 'Google Flow Credit ($0 API — recommended)',
    autoProvVeo: 'Google Veo 3.1 API (Gemini Key)',
    autoProvKling: 'Kling AI API (AK/SK)',
    autoProvMock: 'Mock Test ($0 preview)',
    chkAutoBgm: 'Allow Antigravity to search & download matching CC0 BGM from Openverse',
    autoNote: 'Antigravity keeps your chosen format & language, orchestrates subagents from script to Audio Gate, Stills QA, and -14 LUFS final.mp4.',
    lblDurTarget: 'Target Duration (seconds)',
    durHint: '8 to 300 seconds (up to 5 min). Short AI clips 8–20s (2–3 Veo shots), standard Shorts ≤ 60s.',
    durError: 'Enter a duration between 8 and 300 seconds.',
    legPhase2: 'Motion Graphics Options',
    lblTheme: 'Color Theme',
    lblKicker: 'Top Kicker Label',
    legPhase3: 'AI Cinema Video Options',
    lblAiProv: 'Clip Provider',
    lblAiModel: 'Model / Flow Tier',
    lblAiPlan: 'Google Flow Plan',
    lblAiStyle: 'Visual Style',
    lblAiSub: 'ASS Subtitle Style',
    subKaraoke: 'Karaoke Gold Highlight',
    subPill: 'Dark Pill Box',
    subNone: 'No Subtitles',
    lblAiBible: 'Style Bible (optional consistency prompt)',
    aiBiblePlaceholder: 'Example: Golden hour lighting, warm amber palette, 35mm lens',
    lblVoice: 'Primary Voice',
    lblBgm: 'Background Music',
    bgmFinderSummary: 'Search & download royalty-free CC0 background music',
    bgmSearchPlaceholder: 'English mood keywords: lofi chill, corporate piano, upbeat marimba',
    bgmSearchBtn: 'Search BGM',
    lblNotes: 'Extra Notes',
    hSend: 'Send to Antigravity',
    btnSaveBrief: 'Save Brief',
    btnSendAg: 'Send to Antigravity',
    btnSendAgAuto: 'Let Antigravity Auto-Create A–Z',
    btnCopyPrompt: 'Copy Prompt for Chat',
    hPromptPreview: 'Prompt Preview',
    sendOnlineHint: 'Click Send to open a new Antigravity conversation with this brief and jump to live tracking.',
    sendOfflineHint: 'Studio is running outside Antigravity. Brief is saved and prompt is copied to clipboard.',
    topicHintAuto: 'Leave blank to let Antigravity invent a fresh topic that avoids repeating past episodes.',
    topicHintManual: 'Pick a starter idea or type any topic.',
    hEpisodes: 'Episodes',
    hStageDefault: 'Select an episode',
    btnRevealFolder: '📂 Open Folder',
    btnDeleteEp: '🗑 Delete Episode',
    dlgDeleteEpTitle: 'Confirm Delete Episode',
    dlgDeleteEpConfirm: '🗑 Permanently Delete',
    hStepperTitle: 'Step-by-Step Production Workflow',
    advancedSummary: 'Advanced Options (Audio Remux / Cost Check / Mock Draft)',
    hAiWb: 'AI Video & Google Flow Workbench',
    btnFlowAuto: '🤖 Auto-run Flow (Playwright)',
    btnOpenFlow: 'Open Google Flow ↗',
    btnExtractChains: 'Extract End Frames (Chain)',
    btnRefreshDownloads: 'Scan ~/Downloads',
    btnMockDraft: 'Render Mock Draft',
    lblWbProv: 'Provider',
    lblWbModel: 'Model / Tier',
    lblWbPlan: 'Flow Plan',
    lblWbSub: 'Subtitles',
    lblClipsProgress: 'Clips Progress',
    hAnchors: 'Master Visual Anchors (Ingredients & Chain Frames)',
    hLog: 'Command Output Log',
    logEmpty: 'No commands run yet.',
    epSearchPh: 'Search id, title, language…',
    epKindAll: 'All kinds',
    epKindOriginal: 'Original build',
    epKindDub: 'Translated & Dubbed',
    epKindRecap: 'Movie Review & Recap',
    epYppAll: 'All monetization',
    epYppSafe: '🟢 YPP safe',
    epYppAi: '🟡 Needs AI label',
    epYppCaution: '🟡 YPP Caution (Fair Use)',
    epYppNo: '🔴 No YPP / High Risk',
    dlgMediaTitle: 'Media Preview',
    dlgClose: 'Close',
    dlgCostTitle: 'Confirm Paid API Render Cost',
    dlgCancel: 'Cancel',
    dlgConfirm: 'Confirm & Render',
    lblSessionPick: 'Antigravity Session',
    sessionAutoOpt: 'Auto-follow latest session (LIVE)',
    pillWaiting: 'Waiting for data',
    pillLive: 'LIVE · Running',
    pillIdle: 'History / Idle',
    btnReplay: 'Replay Flow',
    btnStopReplay: 'Stop Replay',
    btnPauseAnim: 'Pause Motion',
    btnResumeAnim: 'Resume Motion',
    btnRefresh: 'Refresh',
    btnPopout: 'Pop-out ↗',
    hAgGraph: 'Live Agent Delegation Flow',
    agGraphHint: 'Click any node to filter that agent’s operations & token usage',
    lgIdle: 'Idle',
    lgWorking: 'Working',
    lgReturning: 'Returning',
    lgDone: 'Done',
    lgWarn: 'Cache Spike / Error',
    lgTool: 'Code / Shell / Web',
    lgCli: 'CLI 0-Token',
    liveIdleStrip: 'Session idle — click "Replay Flow" to animate the full execution timeline.',
    cacheBreakTitle: 'Spike causes:',
    cacheSplitBrain: 'parallel split-brain runners (server restart)',
    cacheModelSwitch: 'model switch',
    cacheTtlExpired: 'TTL expired ≥3m',
    cacheServerMiss: 'server KV-cache miss',
    cacheCheckpointRewind: 'older checkpoint hit',
    cachePrefixInvalidated: 'turn prefix invalidated',
    btnInspectSpikes: 'Inspect Cache Spikes',
    btnInspectTokens: 'Token & Model Breakdown',
    clickToInspect: 'Click for details ↗',
    feedFilterAll: 'All',
    feedFilterSpikes: '⚠ Spikes',
    feedFilterErrors: 'Errors',
    feedFilterCli: '0-Tok CLI',
    dlgInspectorTitle: 'Token & Cache-Break Inspector',
    tabSpikes: 'Cache Spikes',
    tabTokens: 'Token & Model Breakdown',
    splitBrainBanner: 'Split-Brain detected (a mid-turn server restart spawned 2 parallel model runners in the same session, overwriting each other’s tail context and causing repeated checkpoint misses). Fix: stop immediately on server restart and start a fresh chat.',
    tokenFormulaNote: 'Total Tokens = Uncached In (100% cost) + Cache Read (~10× cheaper) + Output. High totals with 85–90% Cache Hit are mostly cheap cached context re-reads.',
    thModelBreakdown: 'Breakdown by Model',
    thTopSteps: 'Top Steps by Uncached Input',
    noSpikesInSession: 'No cache-miss spikes (>50K uncached input) recorded in this session.',
    ctxHeavyWarn: '⚠ Context is ~{k}K (>200K) — start a new chat or run /compact to avoid 200K–400K miss spikes.',
    agTableCaption: 'Token Breakdown by Agent',
    thAgent: 'Agent',
    thModel: 'Model',
    thUncached: 'Uncached',
    thCache: 'Cache',
    thOutput: 'Output',
    thUsd: 'Est. USD',
    hRecentOps: 'Recent Operations',
    kpiTotalTokens: 'Session Total Tokens',
    kpiCacheOk: 'Cache Healthy',
    kpiSpike: 'cache-miss spikes (>50K)',
    kpiSubSteps: 'Subagents / Steps',
    tableEmpty: 'No recorded steps in this session yet.',
    feedEmpty: 'No operations match this filter.',
    filteringLabel: 'Filtered by:',
    showAll: 'Show all',
    qaClean: 'QA Clean',
    qaErrors: 'QA issues',
    hasFinal: 'final.mp4 ready',
    notRendered: 'Not rendered',
    shotsUnit: 'shots',
    secUnit: 's',
    runsUnit: 'runs',
    waitingAction: 'Queued',
    subagentWord: 'subagents',
    previewLabel: 'Preview',
    previewSamplePrefix: 'Template:',
    previewSubPlaceholder: 'Sample word-synced captions here',
  },
};

export function t(key) {
  return STRINGS[currentLang]?.[key] ?? STRINGS.vi[key] ?? key;
}

export function applyStaticI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });
  root.querySelectorAll('#ui-lang-switch button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.uiLang === currentLang));
  });
  const isPopout = location.pathname === '/monitor' || location.pathname === '/monitor.html';
  document.title = isPopout ? t('monitorPageTitle') : t('pageTitle');
}

export function getTemplateInfo() {
  if (currentLang === 'en') {
    return {
      hook_stat: ['Hero Stat Counter', 'Animated radial counter + sparkline'],
      bar_chart: ['Bar Comparison', 'Animated bars with benchmark line'],
      line_chart: ['Growth Curve', 'Progressive curve with pinned milestones'],
      comparison_split: ['VS Split Cards', 'Side-by-side cards with delta badge'],
      timeline_steps: ['Step Timeline', 'Sequential milestone progression'],
      news_card: ['News Highlight', 'Editorial quote & highlighted stat'],
      pie_donut: ['Donut Breakdown', 'Sweeping arc segments & legend'],
      takeaway_cta: ['Takeaway & CTA', 'Key formula, checklist & call-to-action'],
    };
  }
  return {
    hook_stat: ['Số nổi bật mở đầu', 'Con số lớn đếm lên trong vòng tròn'],
    bar_chart: ['Biểu đồ cột so sánh', 'Cột mọc lên, có đường mốc'],
    line_chart: ['Đường tăng trưởng', 'Đường vẽ dần, ghim các mốc'],
    comparison_split: ['Đối chiếu hai bên', 'Hai thẻ và nhãn VS'],
    timeline_steps: ['Lộ trình từng bước', 'Các bước sáng lên lần lượt'],
    news_card: ['Thẻ bản tin', 'Đoạn chính được gạch nổi bật'],
    pie_donut: ['Biểu đồ tròn tỷ trọng', 'Cung tròn quét ra, có chú giải'],
    takeaway_cta: ['Công thức chốt', 'Công thức và các ý cần nhớ'],
  };
}

export function getThemeInfo() {
  if (currentLang === 'en') {
    return {
      editorial_dark: ['Editorial Dark', ['#080d18', '#f59e0b', '#10b981']],
      clean_finance: ['Clean Finance', ['#f7f5ef', '#1d4ed8', '#059669']],
      cyber_terminal: ['Cyber Terminal', ['#040c14', '#06b6d4', '#22c55e']],
      newsroom_crimson: ['Newsroom Crimson', ['#0f1117', '#ef4444', '#f59e0b']],
      emerald_wealth: ['Emerald Wealth', ['#051611', '#eab308', '#34d399']],
    };
  }
  return {
    editorial_dark: ['Tối biên tập', ['#080d18', '#f59e0b', '#10b981']],
    clean_finance: ['Sáng tài chính', ['#f7f5ef', '#1d4ed8', '#059669']],
    cyber_terminal: ['Terminal xanh', ['#040c14', '#06b6d4', '#22c55e']],
    newsroom_crimson: ['Bản tin đỏ', ['#0f1117', '#ef4444', '#f59e0b']],
    emerald_wealth: ['Ngọc lục bảo', ['#051611', '#eab308', '#34d399']],
  };
}

export function getTransitionLabels() {
  if (currentLang === 'en') {
    return { slide_up: 'Slide Up', zoom_in: 'Zoom In', fade: 'Crossfade', wipe: 'Wipe', none: 'None' };
  }
  return { slide_up: 'Trượt lên', zoom_in: 'Phóng vào', fade: 'Mờ dần', wipe: 'Quét ngang', none: 'Không có' };
}

export function getProviderInfo() {
  if (currentLang === 'en') {
    return {
      'google-flow': ['Google Flow Credit', 'Generate clips at labs.google/fx/tools/flow with credits, import 1-click for mastering', '$0 API · Recommended'],
      'veo-api': ['Google Veo 3.1 API', 'Direct Gemini API (predictLongRunning) via GEMINI_API_KEY', 'Billed per second'],
      'kling-api': ['Kling AI API', 'Kling REST API via KLING_ACCESS_KEY / SECRET_KEY', 'Billed per second'],
      mock: ['Mock Test ($0)', 'Generate local FFmpeg placeholder clips to test pacing & captions', '$0 · Fast test'],
    };
  }
  return {
    'google-flow': ['Google Flow Credit', 'Tạo clip trên labs.google/fx/tools/flow bằng credit có sẵn, import 1-click về ghép audio', '0 USD API · Khuyên dùng'],
    'veo-api': ['Google Veo 3.1 API', 'Gọi trực tiếp Gemini API (predictLongRunning) bằng GEMINI_API_KEY', 'Tính phí theo giây'],
    'kling-api': ['Kling AI API', 'Gọi Kling REST API qua KLING_ACCESS_KEY / SECRET_KEY', 'Tính phí theo giây'],
    mock: ['Mock Test (0đ)', 'Sinh clip thử nghiệm nội bộ bằng FFmpeg để test timeline & phụ đề', '0 đồng · test nhanh'],
  };
}

export function getDurationPresets() {
  if (currentLang === 'en') {
    return [
      [15, '15s', 'Flash Hook / Loop (Shorts / Reels / TikTok): 1 punchy idea for max rewatch loop.'],
      [30, '30s', 'Fast Viral (Shorts / TikTok / Reels): 20–45s sweet spot for highest completion rate.'],
      [60, '60s', 'Standard Shorts / Reels (≤1m): Full beginning-middle-end safely within 60s Shorts ceiling.'],
      [90, '90s', 'TikTok Creator Rewards (>1m): Qualifies for >60s TikTok monetization; room for 5 story beats.'],
      [180, '3m', 'Deep TikTok · Max Shorts · FB In-Stream: Reaches ≥3m threshold for Facebook In-Stream Ads.'],
      [300, '5m', 'YouTube Explainer / Full Story: Balanced 5-minute pacing for psychology, history or finance.'],
      [480, '8m', 'YouTube Gold Milestone (Mid-Roll Ads): Unlocks mid-roll YouTube ads for higher RPM!'],
      [600, '10m', 'YouTube Long-Form Deep-Dive: 8–12 min watch-time sweet spot for faceless channels.'],
    ];
  }
  return [
    [15, '15s', 'Hook chớp nhoáng / Loop (Shorts · Reels · TikTok): 1 ý duy nhất cực gọn, tỷ lệ xem lặp (rewatch) rất cao.'],
    [30, '30s', 'Viral nhanh (Shorts · TikTok · Reels): Điểm ngọt 20–45s đạt tỷ lệ xem hết & xem lại cao nhất.'],
    [60, '60s', 'YouTube Shorts / Reels chuẩn (≤1p): Đủ kể chuyện mở-thân-kết gọn trong giới hạn 60s an toàn kho nhạc Shorts.'],
    [90, '90s', 'TikTok Creator Rewards (>1p): Đạt chuẩn >60s bật quỹ kiếm tiền TikTok; đủ không gian cho 5 nhịp cao trào.'],
    [180, '3 phút', 'TikTok sâu · Shorts dài · Facebook In-Stream: Chạm mốc tối đa 3p Shorts & đạt ngưỡng ≥3p bật quảng cáo Facebook Video.'],
    [300, '5 phút', 'YouTube Explainer / Kể chuyện 1 tập trọn vẹn: Nhịp vừa phải cho phân tích tâm lý, lịch sử, tài chính, truyện 2D.'],
    [480, '8 phút', 'Mốc Vàng YouTube Long-Form (Mid-Roll Ads): Đạt ngưỡng ≥8 phút bật quảng cáo giữa video YouTube, tăng mạnh RPM!'],
    [600, '10 phút', 'YouTube Deep-Dive / Series gộp tập: Điểm ngọt Watch Time 8–12 phút cho kênh faceless giải thích & kể chuyện sâu.'],
  ];
}

export function getEngineLabel(e) {
  if (currentLang === 'en') {
    if (e === 'hyperframes-remotion') return 'Motion Data';
    if (e === 'ai-video') return 'AI Cinema';
    if (e === 'localized-dub') return 'Translated Dub';
    if (e === 'movie-recap') return 'Movie Recap';
    return '2D-in-3D';
  }
  if (e === 'hyperframes-remotion') return 'Đồ họa số liệu';
  if (e === 'ai-video') return 'Video AI';
  if (e === 'localized-dub') return 'Dịch & Lồng tiếng';
  if (e === 'movie-recap') return 'Review & Tóm tắt';
  return 'Hoạt hình 2D-3D';
}

export function getStatusText() {
  if (currentLang === 'en') {
    return { idle: 'Idle', working: 'Working', returning: 'Returning', done: 'Done', warning: 'Warning' };
  }
  return { idle: 'Chờ việc', working: 'Đang chạy', returning: 'Trả kết quả', done: 'Hoàn tất', warning: 'Cảnh báo' };
}

export function getSamples() {
  if (currentLang === 'en') {
    return {
      hook_stat: { template: 'hook_stat', kicker: 'HOT STAT', headline: 'Inflation erodes purchasing power faster than you think', metric: { from: 0, to: 42, suffix: '%', label: 'Purchasing power lost in 10 yrs' }, badge: '+4.2% per year', series: [100, 94, 88, 81, 75, 67, 58], footerNote: 'Idle cash loses real value every day.' },
      bar_chart: { template: 'bar_chart', kicker: 'ASSET COMPARISON', headline: 'What does $10,000 become in 10 years?', unit: 'k', bars: [{ label: 'Cash', value: 6.5 }, { label: 'Savings', value: 16.2 }, { label: 'Bonds', value: 21.5 }, { label: 'Equities', value: 31.0, highlight: true }], benchmark: { value: 10, label: 'Initial $10k' }, footerNote: 'Nearly 5x gap over one decade.' },
      line_chart: { template: 'line_chart', kicker: 'COMPOUNDING', headline: 'Exponential growth curve over time', unit: 'k', badge: '12% annual return', points: [{ label: 'Yr 0', value: 10, milestone: true, note: '$10k' }, { label: 'Yr 6', value: 20 }, { label: 'Yr 12', value: 40, milestone: true, note: '$40k' }, { label: 'Yr 18', value: 80, milestone: true, note: '$80k' }], footerNote: 'Later years create most of the wealth.' },
      comparison_split: { template: 'comparison_split', kicker: 'TWO PATHS', headline: 'Start at age 25 or wait until 35?', left: { tag: 'Start Early', title: 'Invest from age 25', value: '$320k', subtext: '$300/mo for 10 years', tone: 'positive' }, right: { tag: 'Start Late', title: 'Invest from age 35', value: '$190k', subtext: '$300/mo for 25 years', tone: 'negative' }, delta: '10-year head start wins by $130k' },
      timeline_steps: { template: 'timeline_steps', kicker: '3-STEP SYSTEM', headline: '3 steps to lock your cashflow', steps: [{ stepLabel: 'S1', title: '6-month emergency fund', detail: 'High-liquidity safety buffer' }, { stepLabel: 'S2', title: 'Auto-invest 20% income', detail: 'Automated on payday', highlight: true }, { stepLabel: 'S3', title: 'Reinvest dividends', detail: 'Hold untouched for 5+ years' }], footerNote: 'Automated rules beat emotion.' },
      news_card: { template: 'news_card', kicker: 'MACRO DATA', headline: 'Why capital is rotating back to real assets?', source: 'MARKET BRIEF', date: 'Q4 / 2026', highlightText: 'Over 68% of institutional funds raised real-asset allocation.', quote: 'Nobody builds wealth holding depreciating cash.', badge: 'Latest Capital Flow Report' },
      pie_donut: { template: 'pie_donut', kicker: 'ALLOCATION', headline: 'The balanced 50/30/20 rule', centerValue: '100%', centerLabel: 'Monthly Income', slices: [{ label: 'Needs', value: 50, highlight: true }, { label: 'Wants', value: 30 }, { label: 'Invest', value: 20 }], footerNote: 'Clear buckets prevent impulse drift.' },
      takeaway_cta: { template: 'takeaway_cta', kicker: 'TAKEAWAY', headline: 'The Rule of 72 Shortcut', formula: '72 ÷ Annual Rate (%) = Years to 2x', bullets: ['6% return takes 12 years', '12% return takes just 6 years', 'Save this for your next investment'], cta: 'Follow for Part 2' },
    };
  }
  return {
    hook_stat: { template: 'hook_stat', kicker: 'CON SỐ NÓNG', headline: 'Lạm phát ăn mòn sức mua nhanh hơn bạn nghĩ', metric: { from: 0, to: 42, suffix: '%', label: 'Sức mua mất sau 10 năm' }, badge: '+4,2% mỗi năm', series: [100, 94, 88, 81, 75, 67, 58], footerNote: 'Giữ tiền mặt đứng yên là mất giá mỗi ngày.' },
    bar_chart: { template: 'bar_chart', kicker: 'SO SÁNH KÊNH ĐẦU TƯ', headline: '100 triệu sau 10 năm thành bao nhiêu?', unit: 'tr', bars: [{ label: 'Tiền mặt', value: 65 }, { label: 'Tiết kiệm', value: 162 }, { label: 'Trái phiếu', value: 215 }, { label: 'Cổ phiếu', value: 310, highlight: true }], benchmark: { value: 100, label: 'Vốn gốc 100tr' }, footerNote: 'Chênh lệch gần 5 lần.' },
    line_chart: { template: 'line_chart', kicker: 'LÃI KÉP', headline: 'Đường cong tăng trưởng theo thời gian', unit: 'tr', badge: 'Lãi 12% mỗi năm', points: [{ label: 'Năm 0', value: 100, milestone: true, note: '100tr' }, { label: 'Năm 6', value: 200 }, { label: 'Năm 12', value: 400, milestone: true, note: '400tr' }, { label: 'Năm 18', value: 800, milestone: true, note: '800tr' }], footerNote: 'Những năm cuối tạo ra phần lớn lợi nhuận.' },
    comparison_split: { template: 'comparison_split', kicker: 'HAI LỰA CHỌN', headline: 'Bắt đầu tuổi 25 hay đợi tới 35?', left: { tag: 'Bắt đầu sớm', title: 'Đầu tư từ tuổi 25', value: '3,2 tỷ', subtext: 'Góp 3 triệu mỗi tháng trong 10 năm', tone: 'positive' }, right: { tag: 'Bắt đầu muộn', title: 'Đầu tư từ tuổi 35', value: '1,9 tỷ', subtext: 'Góp 3 triệu mỗi tháng suốt 25 năm', tone: 'negative' }, delta: 'Đi trước 10 năm lời hơn 1,3 tỷ' },
    timeline_steps: { template: 'timeline_steps', kicker: 'QUY TRÌNH 3 BƯỚC', headline: '3 bước khóa chặt dòng tiền', steps: [{ stepLabel: 'B1', title: 'Quỹ khẩn cấp 6 tháng', detail: 'Tách riêng tài khoản thanh khoản cao' }, { stepLabel: 'B2', title: 'Tự động trích 20% thu nhập', detail: 'Chuyển ngay đầu tháng', highlight: true }, { stepLabel: 'B3', title: 'Tái đầu tư cổ tức', detail: 'Không rút lãi non trong 5 năm' }], footerNote: 'Kỷ luật tự động thắng cảm xúc.' },
    news_card: { template: 'news_card', kicker: 'DỮ LIỆU VĨ MÔ', headline: 'Vì sao dòng tiền quay lại tài sản thực?', source: 'BẢN TIN THỊ TRƯỜNG', date: 'Q4 / 2026', highlightText: 'Hơn 68% quỹ tổ chức tăng tỷ trọng tài sản tạo dòng tiền.', quote: 'Không ai giàu lên nhờ giữ tiền mất giá.', badge: 'Báo cáo dòng vốn mới nhất' },
    pie_donut: { template: 'pie_donut', kicker: 'PHÂN BỔ DANH MỤC', headline: 'Quy tắc cân bằng 50/30/20', centerValue: '100%', centerLabel: 'Thu nhập tháng', slices: [{ label: 'Thiết yếu', value: 50, highlight: true }, { label: 'Tự do cá nhân', value: 30 }, { label: 'Đầu tư dài hạn', value: 20 }], footerNote: 'Chia rõ từng giỏ để không vung tay quá trán.' },
    takeaway_cta: { template: 'takeaway_cta', kicker: 'TỔNG KẾT', headline: 'Công thức nhân đôi tài sản', formula: '72 ÷ Lãi suất (%) = Số năm nhân đôi', bullets: ['Lãi 6% mất 12 năm', 'Lãi 12% chỉ mất 6 năm', 'Lưu lại để kiểm tra mọi kèo'], cta: 'Theo dõi để xem phần tiếp' },
  };
}

export function getTrendMetricGuides() {
  if (currentLang === 'en') {
    return {
      views: {
        title: 'Views (Total Reach)',
        summary: 'Current total views of the video (or interest score for Reddit / Google Trends). Moderate views paired with high VPH and Outlier often marks an early breakout gem.',
        ariaLabel: 'More about Views',
      },
      vph: {
        title: 'VPH (Views Per Hour)',
        summary: 'Total Views ÷ Hours since publish. Measures live momentum right now: ≥ 1K/h is gaining traction fast, ≥ 5K/h is exploding 🔥.',
        ariaLabel: 'More about VPH',
      },
      outlier: {
        title: 'Outlier (Breakout Multiplier)',
        summary: 'Views ÷ Channel Median (or platform baseline: YouTube 25K, TikTok 40K, Bilibili 45K, Douyin 50K, Reddit 5K). < 1x is below baseline; ≥ 3x is a breakout hit; ≥ 4x is a super outlier ⭐.',
        ariaLabel: 'More about Outlier',
      },
      engage: {
        title: 'Engage (Weighted Engagement)',
        summary: '(Likes + Comments×2 + Shares×3 + Coins×3) ÷ Views × 100%. 5%–10% is strong; > 10% signals high retention or active discussion.',
        ariaLabel: 'More about Engage',
      },
      hot: {
        title: 'Hot Score (0–100)',
        summary: 'Composite score: VPH velocity (max 40) + Outlier (30) + Engagement (20) + Freshness (10 if ≤ 24h). ≥ 60 is rising 📈; ≥ 82 is exploding 🔥.',
        ariaLabel: 'More about Hot Score',
      },
      aiFit: {
        title: 'AI Fit (AI Feasibility %)',
        summary: 'How well TrendingStudio can recreate this format (10%–97%). High (≥ 70%) for explainers, paradoxes, stories, charts, animation ≤ 90s; low for live vlogs, dance, sports clips, mukbang.',
        ariaLabel: 'More about AI Fit',
      },
      studio: {
        title: 'Studio Readiness',
        summary: 'Auto-matches keywords, hashtags, duration, and platform against built-in engines (green) or your custom saved formats (blue). "✨ New Format" means high AI fit with no matching template yet.',
        ariaLabel: 'More about Studio Readiness',
      },
      monetization: {
        title: 'Monetization Safety (YPP & TikTok)',
        summary: '🟢 Safe when you write a 100% original story + render fresh visuals + use your own voiceover & CC0 music. 🟡 Remix Deeply for news/drama. 🔴 Risky for copyrighted reuploads or YMYL.',
        ariaLabel: 'More about Monetization',
      },
    };
  }
  return {
    views: {
      title: 'Views (Tổng lượt xem)',
      summary: 'Tổng lượt xem hiện tại của video (hoặc điểm quan tâm với Reddit / Google Trends). Video view chưa quá cao nhưng VPH và Outlier mạnh thường là kèo "chớm nổ" rất đáng bám.',
      ariaLabel: 'Giải thích chỉ số Views',
    },
    vph: {
      title: 'VPH (Lượt xem mỗi giờ)',
      summary: 'Tổng Views ÷ Số giờ kể từ lúc đăng. Đo tốc độ tăng trưởng thực tế ngay lúc này: ≥ 1K/h là đang lên nhanh, ≥ 5K/h là đang bùng nổ 🔥.',
      ariaLabel: 'Giải thích chỉ số VPH',
    },
    outlier: {
      title: 'Outlier (Hệ số đột biến)',
      summary: 'Views ÷ Trung vị kênh (hoặc mốc mặc định theo nền tảng: YouTube 25K, TikTok 40K, Bilibili 45K, Douyin 50K, Reddit 5K). < 1x: dưới chuẩn; ≥ 3x: vượt trội đáng học; ≥ 4x: siêu outlier ⭐.',
      ariaLabel: 'Giải thích chỉ số Outlier',
    },
    engage: {
      title: 'Engage (Tỷ lệ tương tác)',
      summary: '(Like + Comment×2 + Share×3 + Coin×3) ÷ Views × 100%. Mức 5%–10% là tương tác rất tốt; > 10% cho thấy nội dung giữ chân hoặc gây tranh luận mạnh.',
      ariaLabel: 'Giải thích chỉ số Engage',
    },
    hot: {
      title: 'Hot (Điểm độ nóng 0–100)',
      summary: 'Điểm tổng hợp gồm: tốc độ VPH (tối đa 40đ) + Outlier (30đ) + Tương tác Engage (20đ) + Độ mới đăng (10đ nếu ≤ 24h). ≥ 60: đang lên 📈; ≥ 82: bùng nổ 🔥.',
      ariaLabel: 'Giải thích chỉ số Hot',
    },
    aiFit: {
      title: 'AI Fit (Độ khả thi làm lại bằng AI)',
      summary: 'Chấm 10%–97% mức độ hợp để AI dựng lại. Điểm cao (≥ 70%) với chủ đề giải thích, nghịch lý, kể chuyện, số liệu, hoạt hình ≤ 90s; thấp với vlog người thật, nhảy, bóng đá, mukbang.',
      ariaLabel: 'Giải thích chỉ số AI Fit',
    },
    studio: {
      title: 'Đánh giá Studio',
      summary: 'Tự đối chiếu tiêu đề, hashtag, thời lượng và nền tảng với các kiểu video sẵn có (xanh lá) hoặc dạng bạn tự lưu (xanh dương). Hiện "✨ Dạng mới" nghĩa là AI làm tốt nhưng Studio chưa có mẫu — có thể nhờ Antigravity code thêm.',
      ariaLabel: 'Giải thích Đánh giá Studio',
    },
    monetization: {
      title: 'Bật kiếm tiền (YouTube YPP & TikTok)',
      summary: '🟢 An toàn bật kiếm tiền khi viết câu chuyện mới 100% + dựng hình ảnh mới + giọng đọc riêng + nhạc CC0. 🟡 Cần biến tấu sâu với tin nóng/drama. 🔴 Rủi ro cao với bản quyền hoặc YMYL.',
      ariaLabel: 'Giải thích mức độ Bật kiếm tiền',
    },
  };
}
