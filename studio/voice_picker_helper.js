import { wrapVoiceSelectWithPlay } from '/voice_preview.js';

/**
 * Shared rich voice selector with gender, region, tone description, best-for hint,
 * and a Play preview button using the character's actual dialogue line when available.
 */
export function buildRichVoiceSelect(opts = {}) {
  const {
    overview,
    lang = 'vi',
    value = '',
    sampleText = '',
    voiceFx = 'none',
    onChange,
    onError,
    compact = false,
  } = opts;

  const isEn = String(lang).toLowerCase().startsWith('en');
  const normLang = isEn ? 'en' : 'vi';
  const rawCatalog = overview?.voiceCatalog?.[normLang];
  const fallbackIds =
    overview?.voicesByLang?.[normLang] ||
    (isEn ? ['en-US-AndrewNeural', 'en-US-BrianNeural', 'en-US-EmmaNeural'] : ['Minh Đức', 'Hải Đăng', 'Thái Sơn', 'Ngọc Huyền', 'Trúc Ly', 'Adam bựa']);

  const catalog = Array.isArray(rawCatalog) && rawCatalog.length > 0
    ? rawCatalog
    : fallbackIds.map((id) => ({
        id,
        gender: 'male',
        region: '',
        toneVi: '',
        bestForVi: '',
        toneEn: '',
        bestForEn: '',
        recommendedRate: '+0%',
      }));

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;min-width:0;';

  const sel = document.createElement('select');
  sel.style.cssText = 'font-size:12px;width:100%;min-width:0;';

  const byId = new Map();
  catalog.forEach((v) => {
    byId.set(v.id, v);
    const o = document.createElement('option');
    o.value = v.id;
    const gLbl = isEn ? (v.gender === 'female' ? 'F' : 'M') : (v.gender === 'female' ? 'Nữ' : 'Nam');
    const reg = v.region ? `/${v.region}` : '';
    const tone = (isEn ? v.toneEn : v.toneVi) || '';
    const best = (isEn ? v.bestForEn : v.bestForVi) || '';
    o.textContent = tone ? `🎙 ${v.id} (${gLbl}${reg}) — ${tone}` : `🎙 ${v.id} (${gLbl}${reg})`;
    if (best) o.title = `${tone ? `${tone} · ` : ''}${isEn ? 'Best for' : 'Hợp vai'}: ${best}`;
    sel.append(o);
  });

  if (value && !byId.has(value)) {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = `🎙 ${value}`;
    sel.prepend(o);
  }
  if (value) sel.value = value;

  const hintEl = document.createElement('div');
  hintEl.className = 'hint';
  hintEl.style.cssText = `font-size:${compact ? '10.5px' : '11px'};line-height:1.3;color:#94a3b8;`;

  const syncHint = () => {
    const info = byId.get(sel.value);
    if (!info) {
      hintEl.textContent = '';
      return;
    }
    const gLbl = isEn ? (info.gender === 'female' ? 'Female' : 'Male') : (info.gender === 'female' ? 'Nữ' : 'Nam');
    const reg = info.region ? ` · ${info.region}` : '';
    const tone = (isEn ? info.toneEn : info.toneVi) || '';
    const best = (isEn ? info.bestForEn : info.bestForVi) || '';
    hintEl.textContent = [
      `${info.categoryIcon || '🎙'} ${gLbl}${reg}`,
      tone,
      best ? `${isEn ? 'Hợp' : 'Hợp vai'}: ${best}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };
  syncHint();

  sel.addEventListener('change', () => {
    syncHint();
    onChange?.(sel.value, byId.get(sel.value));
  });

  const playRow = wrapVoiceSelectWithPlay(
    sel,
    () => ({
      language: normLang,
      ttsEngine: isEn ? 'edge' : 'vieneu',
      voice: sel.value,
      ...(voiceFx && voiceFx !== 'none' ? { voiceFx } : {}),
      ...(sampleText ? { text: sampleText } : {}),
    }),
    {
      label: '▶',
      title: sampleText
        ? `Nghe thử câu thoại: "${sampleText.slice(0, 60)}${sampleText.length > 60 ? '…' : ''}"`
        : 'Nghe thử giọng đọc này',
      onError,
    },
  );
  playRow.style.cssText = 'display:flex;align-items:center;gap:4px;width:100%;';

  wrap.append(playRow, hintEl);
  return {
    root: wrap,
    select: sel,
    hint: hintEl,
    setValue(nextVal) {
      if (nextVal && !byId.has(nextVal) && ![...sel.options].some((o) => o.value === nextVal)) {
        const o = document.createElement('option');
        o.value = nextVal;
        o.textContent = `🎙 ${nextVal}`;
        sel.prepend(o);
      }
      if (nextVal) sel.value = nextVal;
      syncHint();
    },
  };
}
