import { getUiLang } from '/i18n.js';

let sharedAudio = null;
let activeBtn = null;
const previewUrlCache = new Map();

function getSharedAudio() {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.addEventListener('ended', () => resetActiveButton());
    sharedAudio.addEventListener('error', () => resetActiveButton());
  }
  return sharedAudio;
}

function setBtnIdle(btn) {
  if (!btn) return;
  const en = getUiLang() === 'en';
  const idleText = btn.dataset.idleLabel || '▶';
  const idleTitle = btn.dataset.idleTitle || (en ? 'Preview this voice' : 'Nghe thử giọng này');
  btn.textContent = idleText;
  btn.title = idleTitle;
  btn.setAttribute('aria-label', idleTitle);
  btn.classList.remove('is-playing', 'is-loading');
  btn.disabled = false;
}

function resetActiveButton() {
  if (activeBtn) {
    setBtnIdle(activeBtn);
    activeBtn = null;
  }
}

export function stopVoicePreview() {
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  }
  resetActiveButton();
}

export function attachVoicePlayButton(btn, getPayload, opts = {}) {
  const en = getUiLang() === 'en';
  if (opts.label) btn.dataset.idleLabel = opts.label;
  if (opts.title) btn.dataset.idleTitle = opts.title;
  setBtnIdle(btn);

  btn.addEventListener('click', async () => {
    const audio = getSharedAudio();
    if (activeBtn === btn && !audio.paused) {
      stopVoicePreview();
      return;
    }

    const raw = typeof getPayload === 'function' ? getPayload() : getPayload;
    if (!raw?.voice) return;

    const payload = {
      language: String(raw.language || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi',
      ttsEngine: raw.ttsEngine || (String(raw.language || 'vi').toLowerCase().startsWith('en') ? 'edge' : 'vieneu'),
      voice: raw.voice,
      ...(raw.voiceStyle ? { voiceStyle: raw.voiceStyle } : {}),
      ...(raw.voiceStylePrompt ? { voiceStylePrompt: raw.voiceStylePrompt } : {}),
      ...(raw.voiceFx ? { voiceFx: raw.voiceFx } : {}),
      ...(typeof raw.voiceFormant === 'number' ? { voiceFormant: raw.voiceFormant } : {}),
      ...(typeof raw.voicePitch === 'number' ? { voicePitch: raw.voicePitch } : {}),
      ...(raw.rate ? { rate: raw.rate } : {}),
      ...(raw.text ? { text: raw.text } : {}),
    };

    const cacheKey = JSON.stringify(payload);
    stopVoicePreview();
    activeBtn = btn;
    btn.classList.add('is-loading');
    btn.disabled = true;
    btn.textContent = '⏳';
    btn.title = en ? 'Generating voice sample…' : 'Đang tạo đoạn nghe thử…';

    try {
      let audioUrl = previewUrlCache.get(cacheKey);
      if (!audioUrl) {
        const res = await fetch('/api/tts/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const out = await res.json();
        if (!res.ok || !out?.ok || !out?.audioUrl) {
          throw new Error(out?.error || (en ? 'Failed to preview voice' : 'Không tạo được đoạn nghe thử giọng.'));
        }
        audioUrl = out.audioUrl;
        previewUrlCache.set(cacheKey, audioUrl);
      }

      if (activeBtn !== btn) return;
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.classList.add('is-playing');
      btn.textContent = '⏹';
      btn.title = en ? 'Stop preview' : 'Dừng nghe thử';
      btn.setAttribute('aria-label', btn.title);

      audio.src = audioUrl;
      await audio.play();
    } catch (err) {
      if (activeBtn === btn) resetActiveButton();
      if (typeof opts.onError === 'function') {
        opts.onError(err);
      } else {
        console.warn('[voice_preview]', err);
      }
    }
  });

  return btn;
}

export function createVoicePlayButton(getPayload, opts = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `btn btn-sm voice-play-btn${opts.className ? ` ${opts.className}` : ''}`;
  return attachVoicePlayButton(btn, getPayload, opts);
}

export function wrapVoiceSelectWithPlay(selectEl, getPayload, opts = {}) {
  const row = document.createElement('div');
  row.className = 'voice-select-row';
  row.append(selectEl, createVoicePlayButton(getPayload, opts));
  return row;
}
