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
    pageTitle: 'Studio làm video',
    monitorPageTitle: 'Theo dõi Agent & Token · Studio',
    topbarTitle: 'Studio làm video',
    topbarPopout: 'Cửa sổ gọn ↗',
    topbarPopoutTitle: 'Mở cửa sổ theo dõi gọn để đặt cạnh Antigravity',
    badgeLoading: 'Đang tải telemetry…',
    badgeTitle: 'Mở tab theo dõi Agent & Token Live',
    bridgeChecking: 'Đang kiểm tra kết nối Antigravity…',
    bridgeOnline: 'Antigravity: kết nối trực tiếp, sẵn sàng',
    bridgeOffline: 'Antigravity: chế độ sao chép lệnh dán vào chat',
    tabStyle: 'Chọn phong cách',
    tabNew: 'Tạo tập mới',
    tabManage: 'Quản lý và render',
    tabMonitor: 'Agent & Token Live',
    hEngine: 'Chọn kiểu video',
    e2Title: 'Motion graphics và số liệu',
    e2Desc: 'Biểu đồ, con số, bản tin, công thức. Hợp với tài chính, kinh tế, tin tức, giải thích.',
    e2Cost: 'Phase 2 · chi phí 0 đồng',
    e1Title: 'Hoạt hình 2D trong cảnh 3D',
    e1Desc: 'Nhân vật nói chuyện, kể tình huống, nhiều giọng, bối cảnh 3D có camera chuyển động.',
    e1Cost: 'Phase 1 · chi phí 0 đồng',
    e3Title: 'Video AI điện ảnh (Veo / Flow)',
    e3Desc: 'Tạo cảnh AI qua Google Flow Credit, Veo 3.1 API hoặc Kling rồi ghép VieNeu + phụ đề.',
    e3Cost: 'Phase 3 · Google Flow Credit',
    hTemplate: 'Mẫu cảnh',
    hTheme: 'Bảng màu',
    lblTransition: 'Hiệu ứng vào cảnh',
    hSamples: 'Tập mẫu đã làm',
    samplesHint: 'Bấm một tập để xem lại video ngay ở khung bên phải.',
    hP3Provider: 'Nguồn tạo clip AI (Phase 3)',
    lblP3Model: 'Model / Mức chất lượng',
    lblP3Plan: 'Gói Google Flow của bạn',
    planProOpt: 'Google AI Pro / Free (20 credit / clip Fast)',
    planUltraOpt: 'Google AI Ultra (10 credit / clip Fast)',
    planFreeOpt: 'Tài khoản Free (50 credit / ngày)',
    hP3Style: 'Phong cách hình ảnh',
    hLang: 'Ngôn ngữ (Âm thanh & Phụ đề)',
    langViBtn: 'Tiếng Việt (VI)',
    langEnBtn: 'English (EN)',
    hDur: 'Thời lượng video',
    btnUseConfig: 'Dùng cấu hình này tạo tập mới',
    btnGoAuto: 'Để Antigravity tự sáng tạo A–Z',
    play: 'Phát',
    pause: 'Tạm dừng',
    monitorCaptionDefault: 'Đang xem trước mẫu cảnh',
    hBrief: 'Brief cho tập mới',
    modeAutoTitle: 'Tự động A–Z',
    modeAutoDesc: 'Chọn kiểu video và chủ đề — Antigravity tự lo thời lượng, bảng màu/bối cảnh, mẫu cảnh, giọng đọc và tải nhạc nền phù hợp.',
    modeManualTitle: 'Tự chọn chi tiết',
    modeManualDesc: 'Chủ động chọn Phase 1/2/3, thời lượng, bảng màu, mẫu cảnh, giọng đọc và nhạc nền.',
    lblEpId: 'Mã tập',
    lblEngine: 'Kiểu video',
    optEngine2: 'Motion graphics và số liệu (Phase 2)',
    optEngine1: 'Hoạt hình 2D trong cảnh 3D (Phase 1)',
    optEngine3: 'Video AI điện ảnh — Google Flow / Veo / Kling (Phase 3)',
    lblFormLang: 'Ngôn ngữ (Âm thanh & Phụ đề)',
    optLangVi: 'Tiếng Việt (VI · VieNeu / Edge)',
    optLangEn: 'English (EN · Edge Neural)',
    lblTopic: 'Chủ đề hoặc ý tưởng',
    topicPlaceholder: 'Ví dụ: Vì sao lạm phát làm tiền gửi tiết kiệm mất giá',
    topicPlaceholderEn: 'Example: Why inflation quietly erodes cash savings',
    lblAutoDur: 'Thời lượng (Tự động A–Z)',
    autoDur0: 'Tự động (AI chọn)',
    dur30: '30 giây',
    dur60: '60 giây',
    dur90: '90 giây',
    lblAutoProv: 'Nguồn tạo video AI (Phase 3)',
    autoProvFlow: 'Google Flow Credit (0 USD API — khuyến nghị)',
    autoProvVeo: 'Google Veo 3.1 API (Gemini Key)',
    autoProvKling: 'Kling AI API (AK/SK)',
    autoProvMock: 'Mock Test 0đ (chỉ dựng thử)',
    chkAutoBgm: 'Cho phép Antigravity tự tìm và tải thêm nhạc nền CC0 mới hợp với nội dung',
    autoNote: 'Antigravity sẽ giữ đúng kiểu video bạn chọn, tự quyết định thời lượng tối ưu, bảng màu/bối cảnh, mẫu cảnh, giọng đọc và chạy trọn quy trình tới final.mp4.',
    lblDurTarget: 'Thời lượng mục tiêu (giây)',
    durHint: 'Từ 15 đến 300 giây (tối đa 5 phút). Shorts chuẩn ≤ 60 giây, Shorts dài ≤ 180 giây.',
    durError: 'Nhập thời lượng từ 15 đến 300 giây.',
    legPhase2: 'Tuỳ chọn Motion graphics',
    lblTheme: 'Bảng màu',
    lblKicker: 'Nhãn góc trên',
    legPhase3: 'Tuỳ chọn Video AI (Phase 3)',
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
    hEpisodes: 'Các tập',
    hStageDefault: 'Chọn một tập',
    hAiWb: 'Bàn làm việc Video AI & Google Flow',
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
    cacheModelSwitch: 'đổi model Plan↔Exec',
    cacheTtlExpired: 'hết TTL >5p',
    cachePrefixInvalidated: 'vỡ prefix/ảnh',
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
    pageTitle: 'AI Video Studio',
    monitorPageTitle: 'Agent & Token Monitor · Studio',
    topbarTitle: 'AI Video Studio',
    topbarPopout: 'Pop-out ↗',
    topbarPopoutTitle: 'Open compact monitor window next to Antigravity',
    badgeLoading: 'Loading telemetry…',
    badgeTitle: 'Open Agent & Token Live tab',
    bridgeChecking: 'Checking Antigravity connection…',
    bridgeOnline: 'Antigravity: connected directly, ready',
    bridgeOffline: 'Antigravity: copy-prompt mode',
    tabStyle: 'Choose Style',
    tabNew: 'New Episode',
    tabManage: 'Manage & Render',
    tabMonitor: 'Agent & Token Live',
    hEngine: 'Choose Video Engine',
    e2Title: 'Motion Graphics & Data',
    e2Desc: 'Charts, stat hooks, news cards, formulas. Great for finance, economics, news, and explainers.',
    e2Cost: 'Phase 2 · $0 API cost',
    e1Title: '2D Characters in 3D World',
    e1Desc: 'Conversational storytelling, multi-voice dialogue, procedural 3D scenes with drifting camera.',
    e1Cost: 'Phase 1 · $0 API cost',
    e3Title: 'AI Cinema Video (Veo / Flow)',
    e3Desc: 'Generate cinematic clips via Google Flow Credit, Veo 3.1 API, or Kling with word-sync subtitles.',
    e3Cost: 'Phase 3 · Google Flow Credit',
    hTemplate: 'Scene Template',
    hTheme: 'Color Theme',
    lblTransition: 'Scene Transition',
    hSamples: 'Shipped Episodes',
    samplesHint: 'Click an episode to preview its rendered video on the right.',
    hP3Provider: 'AI Clip Provider (Phase 3)',
    lblP3Model: 'Model / Quality Tier',
    lblP3Plan: 'Google Flow Plan',
    planProOpt: 'Google AI Pro / Free (20 credits / Fast clip)',
    planUltraOpt: 'Google AI Ultra (10 credits / Fast clip)',
    planFreeOpt: 'Free Account (50 credits / day)',
    hP3Style: 'Visual Style',
    hLang: 'Language (Audio & Subtitles)',
    langViBtn: 'Vietnamese (VI)',
    langEnBtn: 'English (EN)',
    hDur: 'Video Duration',
    btnUseConfig: 'Use Config for New Episode',
    btnGoAuto: 'Let Antigravity Auto-Create A–Z',
    play: 'Play',
    pause: 'Pause',
    monitorCaptionDefault: 'Previewing scene template',
    hBrief: 'New Episode Brief',
    modeAutoTitle: 'Auto A–Z',
    modeAutoDesc: 'Pick engine, language, and topic — Antigravity selects duration, palette, scenes, voices, and CC0 BGM end-to-end.',
    modeManualTitle: 'Manual Config',
    modeManualDesc: 'Fine-tune Phase 1/2/3 options, exact duration, theme, templates, voice, and BGM.',
    lblEpId: 'Episode ID',
    lblEngine: 'Video Engine',
    optEngine2: 'Motion Graphics & Data (Phase 2)',
    optEngine1: '2D Characters in 3D World (Phase 1)',
    optEngine3: 'AI Cinema Video — Google Flow / Veo / Kling (Phase 3)',
    lblFormLang: 'Language (Audio & Subtitles)',
    optLangVi: 'Vietnamese (VI · VieNeu / Edge)',
    optLangEn: 'English (EN · Edge Neural)',
    lblTopic: 'Topic or Idea',
    topicPlaceholder: 'Example: Why inflation quietly erodes cash savings',
    topicPlaceholderEn: 'Example: Why inflation quietly erodes cash savings',
    lblAutoDur: 'Duration (Auto A–Z)',
    autoDur0: 'Auto (AI chooses)',
    dur30: '30 sec',
    dur60: '60 sec',
    dur90: '90 sec',
    lblAutoProv: 'AI Video Provider (Phase 3)',
    autoProvFlow: 'Google Flow Credit ($0 API — recommended)',
    autoProvVeo: 'Google Veo 3.1 API (Gemini Key)',
    autoProvKling: 'Kling AI API (AK/SK)',
    autoProvMock: 'Mock Test ($0 preview)',
    chkAutoBgm: 'Allow Antigravity to search & download matching CC0 BGM from Openverse',
    autoNote: 'Antigravity keeps your chosen engine & language, orchestrates subagents from script to Audio Gate, Stills QA, and -14 LUFS final.mp4.',
    lblDurTarget: 'Target Duration (seconds)',
    durHint: '15 to 300 seconds (up to 5 min). Standard Shorts ≤ 60s, long Shorts ≤ 180s.',
    durError: 'Enter a duration between 15 and 300 seconds.',
    legPhase2: 'Motion Graphics Options',
    lblTheme: 'Color Theme',
    lblKicker: 'Top Kicker Label',
    legPhase3: 'AI Video Options (Phase 3)',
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
    hAiWb: 'AI Video & Google Flow Workbench',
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
    dlgMediaTitle: 'Media Preview',
    dlgClose: 'Close',
    dlgCostTitle: 'Confirm Paid API Render Cost',
    dlgCancel: 'Cancel',
    dlgConfirm: 'Confirm & Render',
    // Tab 4 Monitor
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
    cacheModelSwitch: 'Plan↔Exec model switch',
    cacheTtlExpired: 'TTL expired >5m',
    cachePrefixInvalidated: 'prefix/media invalidated',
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
      [30, '30s'],
      [60, '60s (Shorts)'],
      [90, '90s'],
      [120, '2 min'],
      [180, '3 min (Long)'],
    ];
  }
  return [
    [30, '30 giây'],
    [60, '60 giây (Shorts)'],
    [90, '90 giây'],
    [120, '2 phút'],
    [180, '3 phút (Shorts dài)'],
  ];
}

export function getActionButtons() {
  if (currentLang === 'en') {
    return [
      ['validate', 'Validate Script'],
      ['audio:preview', 'Audio Gate Preview'],
      ['sheet', 'Character Sheet'],
      ['dry-run', 'Cost / Flow Pack'],
      ['stills', 'Render Stills QA'],
      ['render', 'Render MP4'],
      ['master', 'Master Audio (-14 LUFS)'],
      ['remux:check', 'Check Audio Drift'],
      ['remux', 'Fast Remux'],
    ];
  }
  return [
    ['validate', 'Kiểm tra kịch bản'],
    ['audio:preview', 'Tạo và nghe thử audio'],
    ['sheet', 'Bảng nhân vật'],
    ['dry-run', 'Báo giá / Flow Pack'],
    ['stills', 'Xuất ảnh QA'],
    ['render', 'Render MP4'],
    ['master', 'Master âm thanh'],
    ['remux:check', 'Kiểm tra độ lệch'],
    ['remux', 'Ghép lại audio'],
  ];
}

export function getEngineLabel(e) {
  if (currentLang === 'en') {
    if (e === 'hyperframes-remotion') return 'Motion';
    if (e === 'ai-video') return 'AI Video';
    return '2D-in-3D';
  }
  if (e === 'hyperframes-remotion') return 'Motion';
  if (e === 'ai-video') return 'AI Video';
  return 'Hoạt hình 3D';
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
