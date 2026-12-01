import { getUiLang } from '/i18n.js';
import { pollServerProgress, withButtonLoading } from '/progress.js';
import { wrapVoiceSelectWithPlay } from '/voice_preview.js';

const T = {
  vi: {
    title: '🌐 Dịch Sub & Lồng tiếng Pro (ASR + OCR + 2-Pass QA)',
    warn: '⚠️ Dịch / lồng tiếng lại clip của người khác mà không sửa nội dung & hình ảnh KHÔNG nên bật kiếm tiền YouTube YPP / TikTok (rủi ro Reused Content). Video sẽ được gắn nhãn 🔴 "Không bật YPP" ở Tab 3.',
    src: 'Ngôn ngữ nguồn',
    dst: 'Dịch sang',
    asrModel: 'Độ chuẩn bóc tách (Whisper)',
    auto: 'Tự nhận diện',
    sep: 'Tách nhạc nền gốc trước khi nhận diện (Demucs MLX)',
    ocr: 'Đọc phụ đề gốc trên video (Apple Vision OCR · 0 token)',
    extract: '1. Bóc tách chuẩn cao + OCR (0 token)',
    reextract: 'Bóc tách lại',
    needExtract: 'Chưa bóc tách. Bấm nút để tách giọng sạch, nhận diện lời thoại (large-v3-turbo), đọc phụ đề gốc trên khung hình (OCR) và chia vai theo cao độ giọng.',
    speakers: 'Nhân vật & giọng lồng tiếng',
    segs: 'Lời thoại (so sánh Nghĩa sát gốc & sửa bản dịch)',
    translate: '2. Nhờ Antigravity dịch 2-pass + QA',
    qaBtn: '🔍 Kiểm định & tự sửa QA',
    reload: 'Tải lại bản dịch',
    save: 'Lưu',
    audio: 'Âm thanh',
    aKeep: 'Giữ nguyên âm gốc — chỉ đè phụ đề mới',
    aBgm: 'Giữ nhạc nền gốc + lồng tiếng mới (Demucs MLX)',
    aCc0: 'Bỏ âm gốc, dùng nhạc nền CC0 + lồng tiếng mới',
    sub: 'Che phụ đề cũ',
    sPill: 'Hộp nền tối đè lên (clean_pill)',
    sBlur: 'Làm mờ dải phụ đề cũ (blur_band)',
    sLogo: 'Xoá nội suy vùng chữ tĩnh (delogo)',
    sNone: 'Không chèn phụ đề',
    bil: 'Phụ đề song ngữ (thêm dòng gốc nhỏ)',
    band: 'Vị trí dải sub cũ (% chiều cao)',
    render: '3. Render lồng tiếng & phụ đề (0 token)',
    ready: 'Sẵn sàng render.',
    budget: 'quá dài so với khung giờ',
    result: 'Xong! Xem video ở Tab 3 (Quản lý & Render) với nhãn “Không bật YPP”.',
    copied: 'Studio chạy ngoài Antigravity — đã sao chép lệnh dịch, hãy dán vào chat Antigravity.',
    sent: 'Đã giao Antigravity dịch — xong bấm “Tải lại bản dịch”.',
    filterAll: 'Tất cả',
    filterRisk: '⚠️ Cần kiểm tra',
    literalLabel: 'Nghĩa sát gốc:',
  },
  en: {
    title: '🌐 Pro Subtitle & Dub Localizer (ASR + OCR + 2-Pass QA)',
    warn: '⚠️ Re-dubbing someone else’s clip without transforming content & visuals is NOT recommended for YouTube YPP / TikTok monetization (Reused Content risk). Labeled 🔴 “No YPP” in Tab 3.',
    src: 'Source language',
    dst: 'Translate to',
    asrModel: 'ASR Accuracy (Whisper)',
    auto: 'Auto-detect',
    sep: 'Separate vocals/BGM first (Demucs MLX)',
    ocr: 'Read burned-in subtitles (Apple Vision OCR · 0 tokens)',
    extract: '1. High-accuracy Extract + OCR (0 tokens)',
    reextract: 'Re-extract',
    needExtract: 'Not extracted yet. Click to isolate clean vocals, transcribe with Whisper large-v3-turbo, cross-verify burned-in subtitles via OCR, and split speakers.',
    speakers: 'Speakers & dub voices',
    segs: 'Dialogue (compare literal meaning & edit inline)',
    translate: '2. Ask Antigravity to translate (2-Pass + QA)',
    qaBtn: '🔍 Run QA Audit & Auto-Fix',
    reload: 'Reload translation',
    save: 'Save',
    audio: 'Audio',
    aKeep: 'Keep original audio — only overlay new subtitles',
    aBgm: 'Keep original BGM + new dub (Demucs MLX)',
    aCc0: 'Drop original audio, use CC0 BGM + new dub',
    sub: 'Cover old subtitles',
    sPill: 'Dark pill box on top (clean_pill)',
    sBlur: 'Blur the old subtitle band (blur_band)',
    sLogo: 'Interpolate-erase static text (delogo)',
    sNone: 'No subtitles',
    bil: 'Bilingual subtitles (small original line)',
    band: 'Old-sub band position (% of height)',
    render: '3. Render dub & subtitles (0 tokens)',
    ready: 'Ready to render.',
    budget: 'too long for its time slot',
    result: 'Done! Watch it in Tab 3 (Manage & Render) labeled “No YPP”.',
    copied: 'Studio runs outside Antigravity — translate prompt copied, paste it into the Antigravity chat.',
    sent: 'Sent to Antigravity — click “Reload translation” when finished.',
    filterAll: 'All',
    filterRisk: '⚠️ Needs review',
    literalLabel: 'Literal meaning:',
  },
};

const LANGS = [
  ['auto', 'auto'],
  ['zh', '中文 (Chinese)'],
  ['en', 'English'],
  ['ja', '日本語 (Japanese)'],
  ['ko', '한국어 (Korean)'],
  ['vi', 'Tiếng Việt'],
];

const ASR_MODELS = {
  vi: [
    ['large-v3-turbo', 'Chuẩn cao — large-v3-turbo (Khuyên dùng)'],
    ['medium', 'Khá — medium'],
    ['small', 'Nhanh — small (dễ sai tiếng Trung)'],
  ],
  en: [
    ['large-v3-turbo', 'High accuracy — large-v3-turbo (Recommended)'],
    ['medium', 'Balanced — medium'],
    ['small', 'Fast — small (lower CJK accuracy)'],
  ],
};

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) e.setAttribute(k, v);
  }
  e.append(...kids.filter(Boolean));
  return e;
}

function select(options, value, onChange) {
  const s = el('select');
  for (const [v, label] of options) s.append(el('option', { value: v, text: label }));
  s.value = value;
  if (onChange) s.addEventListener('change', () => onChange(s.value));
  return s;
}

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  return r.json();
}

export function mountDubPanel(host, item, { toast, onSwitchTab, onPinnedSession }) {
  const en = getUiLang() === 'en';
  const t = T[en ? 'en' : 'vi'];
  const state = {
    data: null,
    srcLang: 'auto',
    dstLang: 'vi',
    asrModel: 'large-v3-turbo',
    separate: true,
    ocr: true,
    onlyRisky: false,
  };

  host.replaceChildren(
    el('strong', { text: t.title }),
    el('p', { class: 'dub-warn', text: t.warn }),
  );
  const body = el('div', { class: 'dub-body' });
  host.append(body);

  const voiceOptions = (lang) => {
    const list = state.data?.voices?.[lang.startsWith('en') ? 'en' : 'vi'] ?? [];
    return list.map((v) => [`${v.engine}|${v.id}`, v.label]);
  };

  function collectProject() {
    const p = structuredClone(state.data.project);
    p.targetLang = state.dstLang;
    p.audioMode = body.querySelector('[data-f="audio"]').value;
    p.subMode = body.querySelector('[data-f="sub"]').value;
    p.bilingual = body.querySelector('[data-f="bil"]').checked;
    p.band = {
      yPct: Number(body.querySelector('[data-f="bandY"]').value) / 100,
      hPct: Number(body.querySelector('[data-f="bandH"]').value) / 100,
    };
    body.querySelectorAll('[data-voice]').forEach((s) => {
      const [engine, ...rest] = s.value.split('|');
      p.cast[s.dataset.voice] = { engine, voiceId: rest.join('|') };
    });
    body.querySelectorAll('[data-seg]').forEach((row) => {
      const seg = p.segments.find((x) => x.id === Number(row.dataset.seg));
      if (!seg) return;
      seg.translated = row.querySelector('textarea').value;
      seg.speaker = row.querySelector('select').value;
    });
    return p;
  }

  async function save(silent = false) {
    const out = await api('/api/dub/project', { itemId: item.id, project: collectProject() });
    if (!out.ok) {
      toast(out.error || 'Không lưu được', 'error');
      return null;
    }
    state.data.project = out.project;
    state.data.staticAudit = out.staticAudit;
    state.data.errors = out.errors;
    state.data.translatePrompt = out.translatePrompt;
    if (!silent) toast(en ? 'Saved.' : 'Đã lưu.');
    return out;
  }

  async function runExtract(btn) {
    const opId = `dubx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const stop = pollServerProgress(opId, (p) => {
      btn.textContent = `${p.message} (${p.pct}%)`;
    });
    try {
      const out = await api('/api/dub/extract', {
        itemId: item.id,
        url: item.url,
        opId,
        sourceLang: state.srcLang,
        targetLang: state.dstLang,
        asrModel: state.asrModel,
        separate: state.separate,
        ocr: state.ocr,
      });
      if (!out.ok) {
        toast(out.error || 'Bóc tách thất bại', 'error');
        return;
      }
      state.data = { ...out, hasFinal: false, errors: ['Còn câu chưa dịch.'] };
      state.dstLang = out.project.targetLang;
      await refresh(false);
    } finally {
      stop();
    }
  }

  function isRiskySegment(seg, audit, qaFlagSet, rate) {
    if (qaFlagSet.has(seg.id)) return true;
    if (seg.confidence === 'low' || seg.confidence === 'medium') return true;
    if (audit?.suspectTruncationIds?.includes(seg.id)) return true;
    if (audit?.asrOcrMismatchIds?.includes(seg.id)) return true;
    const words = (seg.translated || '').trim().split(/\s+/).filter(Boolean).length;
    const slot = Math.max(0.25, seg.end - seg.start);
    if (words > Math.max(3, Math.round(slot * rate * 1.3))) return true;
    return false;
  }

  function render() {
    body.replaceChildren();
    const d = state.data;
    const langRow = el('div', { class: 'dub-row' },
      el('label', {}, t.src, select(LANGS.map(([v, l]) => [v, v === 'auto' ? t.auto : l]), state.srcLang, (v) => (state.srcLang = v))),
      el('label', {}, t.dst, select([['vi', 'Tiếng Việt'], ['en', 'English']], state.dstLang, async (v) => {
        state.dstLang = v;
        if (d?.project) { d.project.targetLang = v; await save(true); await refresh(true); }
      })),
      el('label', {}, t.asrModel, select(ASR_MODELS[en ? 'en' : 'vi'], state.asrModel, (v) => (state.asrModel = v))),
    );
    const extractChecks = el('div', { class: 'dub-checks' },
      el('label', { class: 'check-row' }, el('input', { type: 'checkbox', ...(state.separate ? { checked: '' } : {}), onchange: (e) => (state.separate = e.target.checked) }), t.sep),
      el('label', { class: 'check-row' }, el('input', { type: 'checkbox', ...(state.ocr ? { checked: '' } : {}), onchange: (e) => (state.ocr = e.target.checked) }), t.ocr),
    );
    const exBtn = el('button', { type: 'button', class: `btn btn-sm${d?.project ? '' : ' primary'}`, text: d?.project ? t.reextract : t.extract });
    exBtn.addEventListener('click', () => withButtonLoading(exBtn, '', () => runExtract(exBtn)));
    body.append(langRow, extractChecks, el('div', { class: 'insp-btn-row' }, exBtn));

    if (!d?.project) {
      body.append(el('p', { class: 'hint', text: t.needExtract }));
      return;
    }
    const p = d.project;
    const tr = d.transcript;
    const audit = d.staticAudit;
    const ocrStat = tr?.ocr?.available
      ? ` · OCR ✓ (${tr.ocr.matched ?? 0}${tr.ocr.rescuedCount ? ` +${tr.ocr.rescuedCount} cứu` : ''})`
      : '';
    const modelLabel = p.asrModel || tr?.asrModel || 'small';
    body.append(
      el('p', {
        class: 'hint',
        text: `${en ? 'Detected' : 'Nhận diện'}: ${p.sourceLang.toUpperCase()} · Whisper ${modelLabel} · ${tr?.segments?.length ?? p.segments.length} ${en ? 'lines' : 'câu'} · ${tr?.speakers?.length ?? 1} ${en ? 'speaker(s)' : 'nhân vật'}${tr?.separation?.available ? ' · BGM ✓' : ''}${ocrStat}`,
      }),
    );

    // Static Diagnostics & AI QA Summary Card
    if (audit?.summaryWarnings?.length || p.qaReport || p.translationSummary || p.glossary?.length) {
      const qaBox = el('div', { class: 'dub-qa-card' });

      if (p.qaReport) {
        const sc = p.qaReport.score;
        const cls = sc >= 85 ? 'good' : sc >= 70 ? 'mid' : 'bad';
        qaBox.append(
          el('div', { class: 'dub-qa-head' },
            el('span', { class: `dub-score ${cls}`, text: `QA ${sc}/100` }),
            el('strong', { text: en ? 'Translation Quality Audit' : 'Báo cáo kiểm định bản dịch' }),
          ),
          el('p', { class: 'dub-qa-summary', text: p.qaReport.summary }),
        );
      }

      if (p.translationSummary) {
        qaBox.append(
          el('p', { class: 'dub-story-summary' },
            el('strong', { text: en ? 'Plot & Tone: ' : 'Tóm tắt ngữ cảnh & tông giọng: ' }),
            document.createTextNode(p.translationSummary),
          ),
        );
      }

      if (p.glossary?.length) {
        const det = el('details', { class: 'dub-glossary', open: '' },
          el('summary', { text: `${en ? 'Glossary & Character Names' : 'Bảng thuật ngữ & tên nhân vật'} (${p.glossary.length})` }),
        );
        const grid = el('div', { class: 'dub-glossary-list' });
        for (const g of p.glossary) {
          grid.append(
            el('div', { class: 'dub-gloss-item' },
              el('strong', { text: g.term }),
              el('span', { class: 'dub-gloss-arrow', text: ' → ' }),
              el('span', { class: 'dub-gloss-tr', text: g.translation }),
              g.meaning ? el('small', { class: 'dub-gloss-mean', text: ` (${g.meaning})` }) : null,
            ),
          );
        }
        det.append(grid);
        qaBox.append(det);
      }

      if (audit?.summaryWarnings?.length) {
        const ul = el('ul', { class: 'dub-audit-warns' });
        for (const w of audit.summaryWarnings) ul.append(el('li', { text: `⚠ ${w}` }));
        qaBox.append(ul);
      }

      body.append(qaBox);
    }

    // cast
    body.append(el('strong', { class: 'dub-h', text: t.speakers }));
    const castBox = el('div', { class: 'dub-cast' });
    for (const sp of tr?.speakers ?? Object.keys(p.cast).map((id) => ({ id }))) {
      const g = sp.gender ? (sp.gender === 'male' ? '♂' : '♀') : '';
      const s = select(voiceOptions(p.targetLang), `${p.cast[sp.id]?.engine}|${p.cast[sp.id]?.voiceId}`);
      s.dataset.voice = sp.id;
      const voiceRow = wrapVoiceSelectWithPlay(s, () => {
        const [engine, ...rest] = s.value.split('|');
        return { language: p.targetLang, ttsEngine: engine, voice: rest.join('|') };
      });
      castBox.append(el('label', {}, `${sp.id} ${g}${sp.segmentCount ? ` (${sp.segmentCount})` : ''}`, voiceRow));
    }
    body.append(castBox);

    // segments header + risk filter
    const rate = p.targetLang.startsWith('en') ? 2.8 : 3.6;
    const qaFlagSet = new Set(p.qaReport?.flaggedIds ?? []);
    const qaIssueMap = new Map((p.qaReport?.issues ?? []).map((x) => [x.id, x]));
    const riskyCount = p.segments.filter((seg) => isRiskySegment(seg, audit, qaFlagSet, rate)).length;

    const segHead = el('div', { class: 'dub-segs-head' },
      el('strong', { class: 'dub-h', text: t.segs }),
      el('div', { class: 'dub-filter-pills' },
        el('button', {
          type: 'button',
          class: `btn btn-xs${!state.onlyRisky ? ' primary' : ''}`,
          text: `${t.filterAll} (${p.segments.length})`,
          onclick: () => { state.onlyRisky = false; render(); },
        }),
        el('button', {
          type: 'button',
          class: `btn btn-xs${state.onlyRisky ? ' primary' : ''}`,
          text: `${t.filterRisk} (${riskyCount})`,
          onclick: () => { state.onlyRisky = true; render(); },
        }),
      ),
    );
    body.append(segHead);

    const list = el('div', { class: 'dub-segs' });
    const spOpts = Object.keys(p.cast).map((id) => [id, id.replace('SPEAKER_', 'S')]);
    for (const seg of p.segments) {
      const risky = isRiskySegment(seg, audit, qaFlagSet, rate);
      if (state.onlyRisky && !risky) continue;

      const row = el('div', { class: `dub-seg${seg.confidence === 'low' ? ' dub-seg-low' : ''}`, 'data-seg': String(seg.id) });
      const ta = el('textarea', { rows: '2', maxlength: '600' });
      ta.value = seg.translated;
      const warn = el('small', { class: 'dub-budget' });
      const check = () => {
        const words = ta.value.trim().split(/\s+/).filter(Boolean).length;
        const slot = seg.end - seg.start;
        const over = words > Math.max(3, Math.round(slot * rate * 1.3));
        warn.textContent = over ? `⚠ ${words} ${en ? 'words' : 'từ'} / ${slot.toFixed(1)}s — ${t.budget}` : '';
      };
      ta.addEventListener('input', check);
      check();

      // Badges: OCR verified / rescued / ASR repaired / confidence
      const badges = el('span', { class: 'dub-badges' });
      if (seg.source === 'ocr_verified') badges.append(el('span', { class: 'dub-badge ocr', text: 'OCR ✓' }));
      else if (seg.source === 'ocr_rescued') badges.append(el('span', { class: 'dub-badge rescued', text: 'OCR cứu' }));
      if (seg.repairedSource) badges.append(el('span', { class: 'dub-badge repaired', text: 'ASR đã sửa' }));
      if (seg.confidence === 'low') badges.append(el('span', { class: 'dub-badge low', text: 'Tin cậy thấp' }));
      else if (seg.confidence === 'medium') badges.append(el('span', { class: 'dub-badge mid', text: 'Cần xem' }));

      const srcLine = seg.repairedSource
        ? `${seg.repairedSource}  (ASR: ${seg.text})`
        : seg.ocrText && seg.ocrText !== seg.text
          ? `${seg.text}  [OCR: ${seg.ocrText}]`
          : seg.text;

      const qaIss = qaIssueMap.get(seg.id);
      const noteText = seg.qaNote || (qaIss ? `[${qaIss.severity.toUpperCase()}] ${qaIss.reason}` : '');

      row.append(
        el('div', { class: 'dub-seg-meta' },
          el('span', {}, `#${seg.id} · ${seg.start.toFixed(1)}–${seg.end.toFixed(1)}s `, badges),
          select(spOpts, seg.speaker),
        ),
        el('p', { class: 'dub-src', text: srcLine }),
        seg.literalMeaning
          ? el('p', { class: 'dub-literal' }, el('strong', { text: `${t.literalLabel} ` }), document.createTextNode(seg.literalMeaning))
          : null,
        ta,
        noteText ? el('small', { class: 'dub-qa-note', text: `💡 ${noteText}` }) : null,
        warn,
      );
      list.append(row);
    }
    body.append(list);

    // options
    const defaultBandY = Math.round((p.band?.yPct ?? ((tr?.videoHeight ?? 1920) > (tr?.videoWidth ?? 1080) ? 0.7 : 0.84)) * 100);
    const defaultBandH = Math.round((p.band?.hPct ?? 0.13) * 100);
    const opt = el('div', { class: 'dub-opts' },
      el('label', {}, t.audio, select([['keep_original', t.aKeep], ['keep_bgm', t.aBgm], ['cc0_bgm', t.aCc0]], p.audioMode)),
      el('label', {}, t.sub, select([['clean_pill', t.sPill], ['blur_band', t.sBlur], ['delogo', t.sLogo], ['none', t.sNone]], p.subMode)),
      el('label', { class: 'check-row' }, el('input', { type: 'checkbox', ...(p.bilingual ? { checked: '' } : {}) }), t.bil),
      el('label', {}, t.band,
        el('span', { class: 'dub-band' },
          el('input', { type: 'number', min: '2', max: '95', step: '1', value: String(defaultBandY) }),
          el('input', { type: 'number', min: '4', max: '40', step: '1', value: String(defaultBandH) }),
        )),
    );
    const sels = opt.querySelectorAll('select');
    sels[0].dataset.f = 'audio';
    sels[1].dataset.f = 'sub';
    opt.querySelector('input[type=checkbox]').dataset.f = 'bil';
    const nums = opt.querySelectorAll('input[type=number]');
    nums[0].dataset.f = 'bandY';
    nums[1].dataset.f = 'bandH';
    body.append(opt);

    // actions
    const curAiMode = window.__studioAiMode || 'antigravity';
    const useGwDub = curAiMode === 'gemini_web' || curAiMode === 'hybrid';
    const trLabel = useGwDub
      ? (en ? '2. Translate via Gemini Web (Visual + Glossary · 0 AGY tokens)' : '2. Dịch chuẩn bằng Gemini Web (Ngữ cảnh ảnh + Glossary · 0 token)')
      : t.translate;
    const trBtn = el('button', { type: 'button', class: 'btn btn-sm primary', 'data-dub-translate-btn': '1', text: trLabel });
    trBtn.addEventListener('click', () => withButtonLoading(trBtn, '…', async () => {
      const saved = await save(true);
      if (!saved) return;
      const opId = `dubt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = await api('/api/dub/translate', { itemId: item.id, opId, autoQa: false });
      if (out.ok && out.async && out.engine === 'gemini_web') {
        await new Promise((resolve) => {
          const stop = pollServerProgress(opId, (pr) => {
            status.textContent = `${pr.message} (${pr.pct}%)`;
            if (pr.status !== 'running') {
              stop();
              resolve();
              toast(pr.message, pr.status === 'done' ? 'info' : 'error');
            }
          });
        });
        await refresh(true);
      } else if (out.ok && out.engine === 'gemini_web') {
        const qaTag = out.qaScore !== undefined ? ` · QA ${out.qaScore}/100` : '';
        toast(
          en
            ? `Translated ${out.translatedCount}/${out.totalCount} lines${qaTag} via Gemini Web!`
            : `Đã dịch ${out.translatedCount}/${out.totalCount} câu${qaTag} bằng Gemini Web (0 token AGY)!`,
        );
        await refresh(true);
      } else if (out.ok) {
        if (out.conversationId) onPinnedSession?.(out.conversationId);
        toast(t.sent);
        onSwitchTab?.('#tab-monitor');
      } else {
        if (out.promptText || saved.translatePrompt) {
          try { await navigator.clipboard.writeText(out.promptText || saved.translatePrompt); } catch { /* clipboard blocked */ }
        }
        toast(out.error || out.reason || t.copied, 'error');
      }
    }));

    const qaBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.qaBtn });
    qaBtn.addEventListener('click', () => withButtonLoading(qaBtn, '…', async () => {
      const saved = await save(true);
      if (!saved) return;
      const opId = `dubq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = await api('/api/dub/qa', { itemId: item.id, opId, autoFix: true });
      if (out.ok && out.async) {
        await new Promise((resolve) => {
          const stop = pollServerProgress(opId, (pr) => {
            status.textContent = `${pr.message} (${pr.pct}%)`;
            if (pr.status !== 'running') {
              stop();
              resolve();
              toast(pr.message, pr.status === 'done' ? 'info' : 'error');
            }
          });
        });
        await refresh(true);
      } else if (out.ok) {
        toast(
          en
            ? `QA ${out.report?.score ?? '--'}/100 · auto-fixed ${out.fixedCount} line(s)!`
            : `QA xong: ${out.report?.score ?? '--'}/100 · đã tự sửa ${out.fixedCount} câu!`,
        );
        await refresh(true);
      } else {
        toast(out.error || 'Kiểm định QA thất bại', 'error');
      }
    }));

    const reBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.reload });
    reBtn.addEventListener('click', () => refresh(true));
    const saveBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.save });
    saveBtn.addEventListener('click', () => withButtonLoading(saveBtn, '…', async () => { await save(); await refresh(true); }));
    const status = el('p', { class: 'hint dub-status' });
    const rnBtn = el('button', { type: 'button', class: 'btn btn-sm primary', text: t.render });
    rnBtn.addEventListener('click', () => withButtonLoading(rnBtn, '', async () => {
      const saved = await save(true);
      if (!saved) return;
      if (saved.errors.length) { status.textContent = saved.errors.join(' '); toast(saved.errors[0], 'error'); return; }
      const opId = `dubr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = await api('/api/dub/render', { itemId: item.id, opId });
      if (!out.ok) { toast(out.error || 'Không render được', 'error'); status.textContent = out.error || ''; return; }
      await new Promise((resolve) => {
        const stop = pollServerProgress(opId, (pr) => {
          status.textContent = `${pr.message} (${pr.pct}%)`;
          rnBtn.textContent = `${pr.pct}%`;
          if (pr.status !== 'running') { stop(); resolve(); if (pr.status === 'done') { toast(t.result); } else { toast(pr.message, 'error'); } }
        });
      });
      await refresh(true);
      window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
    }));
    const errs = d.errors ?? [];
    status.textContent = errs.length ? errs.join(' ') : t.ready;
    body.append(el('div', { class: 'insp-btn-row' }, trBtn, qaBtn, reBtn, saveBtn, rnBtn), status);
    if (d.hasFinal) {
      const v = el('video', { controls: '', preload: 'metadata', class: 'dub-video', src: `/media/output/${d.dubId}/final.mp4?t=${Date.now()}` });
      body.append(v);
    }
  }

  async function refresh(keepSelections) {
    const out = await api(`/api/dub/project?itemId=${encodeURIComponent(item.id)}`);
    if (out.ok) {
      state.data = out;
      if (out.project && !keepSelections) {
        state.dstLang = out.project.targetLang;
        if (out.project.asrModel && ['large-v3-turbo', 'medium', 'small'].includes(out.project.asrModel)) {
          state.asrModel = out.project.asrModel;
        }
      }
    }
    render();
  }

  void refresh(false);
}
