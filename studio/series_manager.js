/**
 * Phase 2 — Shadiao Series Bible Manager, Compilation Builder & Comic/Manga OCR UI (`studio/series_manager.js`)
 * Shared mountable UI module used in BOTH:
 *  - Tab 2 Create (`mountShadiaoPhase2CreateTools`): Comic/Manga OCR Uploader + Series Picker / "+ Tạo Tập N+1"
 *  - Tab 3 Manage (`mountShadiaoSeriesPanel`): Full Series Bible Inspector, Cast Skin Evolution,
 *    Foreshadowing Threads, Rollback Snapshots, Commit Episode, & 0-Token FFmpeg Multi-Episode Compilation Builder!
 */

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function apiGet(url) {
  const r = await fetch(url);
  return await r.json();
}

async function apiPost(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  return await r.json();
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

/**
 * Mounts Phase 2 Create Tools inside Tab 2 (`#shadiao-fields`):
 *  1) Comic / Manga Page OCR Uploader (1–15 pages -> 0-token macOS Apple Vision or Gemini 3.x Vision fallback)
 *  2) Quick Series Selector & "+ Tạo Tập N+1" button (loads Selective Memory <250 tok straight into brief!)
 */
export function mountShadiaoPhase2CreateTools({ ocrSlot, seriesSlot, onApplyComicText, onStartNextEpisode }) {
  if (ocrSlot) {
    ocrSlot.innerHTML = `
      <div style="border:1px dashed rgba(56,189,248,0.45);border-radius:10px;padding:10px 12px;background:rgba(15,23,42,0.45);margin-top:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:13px;">📖 Đọc Chương Truyện Tranh (Manga/Manhua OCR · 0-Token Apple Vision)</strong>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
            <input type="checkbox" id="shadiao-ocr-rtl"> Manga Phải→Trái (RTL)
          </label>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
            <input type="checkbox" id="shadiao-ocr-vision"> Dùng Gemini 3.x Vision
          </label>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap;">
          <input type="file" id="shadiao-ocr-files" accept="image/png,image/jpeg,image/webp" multiple style="font-size:12px;max-width:260px;">
          <button type="button" class="btn btn-sm" id="shadiao-ocr-run-btn">📖 Quét chữ &amp; Đổ vào Nội dung</button>
          <span id="shadiao-ocr-status" style="font-size:12px;color:#94a3b8;">Chọn 1–15 trang ảnh truyện tranh</span>
        </div>
      </div>
    `;

    const runBtn = ocrSlot.querySelector('#shadiao-ocr-run-btn');
    const filesEl = ocrSlot.querySelector('#shadiao-ocr-files');
    const statusEl = ocrSlot.querySelector('#shadiao-ocr-status');
    runBtn?.addEventListener('click', async () => {
      const files = Array.from(filesEl?.files || []).slice(0, 15);
      if (files.length === 0) {
        statusEl.textContent = '⚠️ Hãy chọn ít nhất 1 trang ảnh truyện tranh trước!';
        return;
      }
      runBtn.disabled = true;
      statusEl.textContent = `⏳ Đang quét OCR ${files.length} trang...`;
      try {
        const pages = [];
        for (const f of files) {
          pages.push({ name: f.name, dataUrl: await fileToDataUrl(f) });
        }
        const genre = document.querySelector('#f-shadiao-genre')?.value || 'xianxia';
        const rtl = Boolean(ocrSlot.querySelector('#shadiao-ocr-rtl')?.checked);
        const preferVisionAi = Boolean(ocrSlot.querySelector('#shadiao-ocr-vision')?.checked);
        const out = await apiPost('/api/shadiao/comic-ocr', { pages, genre, rtl, preferVisionAi });
        if (!out.ok) {
          statusEl.textContent = `❌ ${out.error || 'OCR thất bại'}`;
        } else {
          const engLabel = out.engine === 'apple_vision_0_token' ? '0-Token Apple Vision' : `Gemini Vision (${out.modelUsed})`;
          statusEl.textContent = `✅ Quét xong ${files.length} trang (${engLabel}) — đã điền vào ô Ý tưởng / Nội dung!`;
          if (typeof onApplyComicText === 'function') {
            onApplyComicText(out.storyDigest || out.combinedText || '');
          }
        }
      } catch (err) {
        statusEl.textContent = `❌ Lỗi: ${err.message || err}`;
      } finally {
        runBtn.disabled = false;
      }
    });
  }

  if (seriesSlot) {
    const refreshSeriesBar = async () => {
      const res = await apiGet('/api/shadiao/series').catch(() => ({ ok: false, series: [] }));
      const list = res.series || [];
      seriesSlot.innerHTML = `
        <div style="border:1px solid rgba(234,179,8,0.35);border-radius:10px;padding:10px 12px;background:rgba(15,23,42,0.5);margin-top:6px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:13px;">📚 Series Nhiều Tập (SERIES_BIBLE · Selective Memory &lt;250 tok)</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <select id="shadiao-series-pick" style="font-size:12px;padding:4px 8px;border-radius:6px;background:#0f172a;color:#f8fafc;border:1px solid #334155;">
                <option value="">-- Chọn Series có sẵn (${list.length}) --</option>
                ${list.map((s) => `<option value="${esc(s.seriesId)}">${esc(s.title)} (${s.episodes?.length || 0} tập · ${esc(s.genre)})</option>`).join('')}
              </select>
              <button type="button" class="btn btn-sm" id="shadiao-next-ep-btn">➕ Tạo Tập N+1</button>
              <button type="button" class="btn btn-sm" id="shadiao-new-series-btn">✨ Lập Series Mới</button>
            </div>
          </div>
          <div id="shadiao-series-preview" style="font-size:12px;color:#cbd5e1;margin-top:6px;"></div>
        </div>
      `;

      const pickEl = seriesSlot.querySelector('#shadiao-series-pick');
      const prevEl = seriesSlot.querySelector('#shadiao-series-preview');
      const nextBtn = seriesSlot.querySelector('#shadiao-next-ep-btn');
      const newBtn = seriesSlot.querySelector('#shadiao-new-series-btn');

      pickEl?.addEventListener('change', async () => {
        const sid = pickEl.value;
        const seriesInput = document.querySelector('#f-shadiao-series');
        if (seriesInput) seriesInput.value = sid;
        if (!sid) {
          prevEl.innerHTML = '';
          return;
        }
        const detail = await apiGet(`/api/shadiao/series/${encodeURIComponent(sid)}`);
        if (!detail.ok) return;
        const b = detail.bible;
        const lastEp = b.episodes?.[b.episodes.length - 1];
        const openThreads = (b.openThreads || []).filter((t) => t.status === 'OPEN');
        const mapLabel = b.worldRules?.currentMap || b.genre;
        prevEl.innerHTML = `
          <div>🎬 <b>${esc(b.title)}</b> — <b>${b.episodes.length}</b> tập · ⏱ Mặc định <b>${b.defaultDurationSec || 120}s/tập</b> · 🌍 Map: <b>${esc(mapLabel)}</b> · <b>${Object.keys(b.castRegistry || {}).length}</b> nhân vật · <b>${openThreads.length}</b> phục bút mở.</div>
          ${b.macroArc ? `<div style="margin-top:2px;color:#93c5fd;">🧭 Tuyến lớn: ${esc(b.macroArc)}</div>` : ''}
          ${lastEp ? `<div style="margin-top:3px;color:#fde047;">🪝 Tập ${lastEp.ep} dừng ở: "${esc(lastEp.endingHook)}"</div>` : ''}
        `;
      });

      nextBtn?.addEventListener('click', async () => {
        const sid = pickEl?.value || document.querySelector('#f-shadiao-series')?.value?.trim();
        if (!sid) {
          prevEl.innerHTML = '<span style="color:#f87171;">⚠️ Hãy chọn 1 Series hoặc nhập Mã Series trước!</span>';
          return;
        }
        const detail = await apiGet(`/api/shadiao/series/${encodeURIComponent(sid)}`);
        if (!detail.ok) {
          prevEl.innerHTML = `<span style="color:#f87171;">⚠️ ${esc(detail.error || 'Chưa có Series này — bấm "Lập Series Mới" trước.')}</span>`;
          return;
        }
        if (typeof onStartNextEpisode === 'function') {
          onStartNextEpisode(detail.bible, detail.selectivePrompt);
        }
        prevEl.innerHTML = `<span style="color:#4ade80;">✅ Đã nạp Selective Memory + thời lượng <b>${detail.bible.defaultDurationSec || 120}s</b> cho <b>Tập ${detail.bible.episodes.length + 1}</b> của "${esc(detail.bible.title)}" vào form!</span>`;
      });

      newBtn?.addEventListener('click', async () => {
        const sid = (document.querySelector('#f-shadiao-series')?.value || '').trim() || `series_${Date.now().toString().slice(-4)}`;
        const title = prompt('Nhập tên bộ truyện / Series mới:', sid);
        if (!title) return;
        const premise = prompt('Tóm tắt thiết lập thế giới khởi đầu (1–2 câu):', title) || title;
        const macroArc = prompt('Định hướng tuyến truyện dài (tùy chọn — vd: Từ nhân viên quèn lên trùm công nghệ rồi chuyển map tinh không):', '') || '';
        const durInput = prompt('Thời lượng mặc định mỗi tập Series (giây — khuyên dùng 120 hoặc 180):', '120');
        const defaultDurationSec = Math.max(45, Math.min(300, Number(durInput) || 120));
        const rawGenre = document.querySelector('#f-shadiao-genre')?.value || 'auto';
        const genre = rawGenre === 'auto' ? 'modern' : rawGenre;
        const aspectRatio = document.querySelector('#f-shadiao-aspect')?.value || '16:9';
        const defaultFaceStyle = document.querySelector('#f-shadiao-face')?.value || 'full_chibi';
        const out = await apiPost('/api/shadiao/series', {
          seriesId: sid,
          title,
          genre,
          aspectRatio,
          defaultFaceStyle,
          corePremise: premise,
          defaultDurationSec,
          macroArc,
        });
        if (out.ok) {
          if (document.querySelector('#f-shadiao-series')) {
            document.querySelector('#f-shadiao-series').value = out.bible.seriesId;
          }
          await refreshSeriesBar();
        }
      });
    };
    refreshSeriesBar();
  }
}

/**
 * Mounts full Phase 2 Series Bible Inspector + Costume Evolution + Rollback + 0-Token Compilation Builder
 * inside Tab 3 (`studio/episode_editor.js`) for every `shadiao-bear` episode!
 */
export async function mountShadiaoSeriesPanel(container, episode, opts = {}) {
  const sid = episode?.script?.shadiao?.seriesId || '';
  container.innerHTML = `
    <details style="margin-top:12px;border:1px solid rgba(234,179,8,0.35);border-radius:12px;padding:12px;background:rgba(15,23,42,0.55);" open>
      <summary style="cursor:pointer;font-weight:700;font-size:14px;color:#fde047;">
        📚 Quản Lý Series Nhiều Tập · Tiến Hóa Trang Phục · Ghép Compilation Phim Dài (Phase 2)
      </summary>
      <div id="sh-series-body" style="margin-top:10px;font-size:13px;">Đang tải dữ liệu Series...</div>
    </details>
  `;
  const bodyEl = container.querySelector('#sh-series-body');

  const renderPanel = async (activeSeriesId) => {
    const allRes = await apiGet('/api/shadiao/series').catch(() => ({ series: [] }));
    const allSeries = allRes.series || [];
    const targetSid = activeSeriesId || sid || allSeries[0]?.seriesId || '';
    const detail = targetSid ? await apiGet(`/api/shadiao/series/${encodeURIComponent(targetSid)}`).catch(() => ({ ok: false })) : { ok: false };
    const bible = detail.ok ? detail.bible : null;
    const snapshots = detail.snapshots || [];

    bodyEl.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
        <select id="sh-tab3-series-sel" style="padding:5px 8px;border-radius:6px;background:#0f172a;color:#f8fafc;border:1px solid #334155;">
          <option value="">-- Chọn Series (${allSeries.length}) --</option>
          ${allSeries.map((s) => `<option value="${esc(s.seriesId)}" ${s.seriesId === targetSid ? 'selected' : ''}>${esc(s.title)} (${s.episodes.length} tập)</option>`).join('')}
        </select>
        <button type="button" class="btn btn-sm" id="sh-commit-ep-btn">💾 Lưu Tập "${esc(episode.id)}" vào Series Bible</button>
        <button type="button" class="btn btn-sm" id="sh-open-comp-btn">🎬 Ghép Compilation Nhiều Tập (0-Token FFmpeg)</button>
      </div>
      ${
        bible
          ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
          <div style="background:rgba(2,6,23,0.5);border:1px solid #1e293b;border-radius:8px;padding:10px;">
            <div style="font-weight:700;color:#38bdf8;margin-bottom:6px;">👥 Sổ Cái Nhân Vật (${Object.keys(bible.castRegistry || {}).length})</div>
            ${Object.values(bible.castRegistry || {})
              .map(
                (c) => `
              <div style="border-bottom:1px solid #1e293b;padding:6px 0;font-size:12px;">
                <div><b>${esc(c.name)}</b> (<code>${esc(c.id)}</code>) · <span style="color:#fde047;">${esc(c.currentRealm)}</span> · <span>${esc(c.status)}</span></div>
                <div style="color:#94a3b8;margin-top:2px;">Skin: ${(c.costumeHistory || []).length} phiên bản · Giọng: ${esc(c.voiceId)}</div>
                <div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm sh-evolve-btn" data-char="${esc(c.id)}">👘 Tiến hóa Skin</button>
                  <button type="button" class="btn btn-sm sh-realm-btn" data-char="${esc(c.id)}">⚡ Đổi Cảnh Giới / Trạng Thái</button>
                </div>
              </div>`,
              )
              .join('') || '<div style="color:#64748b;">Chưa có nhân vật nào được commit.</div>'}
          </div>
          <div style="background:rgba(2,6,23,0.5);border:1px solid #1e293b;border-radius:8px;padding:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-weight:700;color:#f59e0b;">🧵 Phục Bút (${(bible.openThreads || []).length})</span>
              <button type="button" class="btn btn-sm" id="sh-add-thread-btn">+ Phục bút</button>
            </div>
            ${(bible.openThreads || [])
              .map(
                (t) => `
              <div style="border-bottom:1px solid #1e293b;padding:5px 0;font-size:12px;display:flex;justify-content:space-between;gap:6px;">
                <span>[${t.status === 'OPEN' ? '🟠' : '✅'} ${esc(t.id)}] ${esc(t.text)}</span>
                ${t.status === 'OPEN' ? `<button type="button" class="btn btn-sm sh-resolve-thread" data-tid="${esc(t.id)}">Xong</button>` : ''}
              </div>`,
              )
              .join('') || '<div style="color:#64748b;">Chưa có phục bút mở.</div>'}
            <div style="margin-top:10px;border-top:1px solid #1e293b;padding-top:8px;">
              <div style="font-weight:700;color:#94a3b8;margin-bottom:4px;">⏪ Rollback Snapshot (${snapshots.length})</div>
              <div style="display:flex;gap:6px;">
                <select id="sh-snap-sel" style="font-size:11px;flex:1;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:4px;">
                  ${snapshots.map((sn) => `<option value="${esc(sn.file)}">${esc(sn.file)}</option>`).join('') || '<option value="">Chưa có snapshot</option>'}
                </select>
                <button type="button" class="btn btn-sm" id="sh-rollback-btn" ${snapshots.length === 0 ? 'disabled' : ''}>Rollback</button>
              </div>
            </div>
          </div>
        </div>
        <div id="sh-comp-box" hidden style="margin-top:10px;background:rgba(2,6,23,0.72);border:1px solid #38bdf8;border-radius:10px;padding:12px;">
          <div style="font-weight:700;color:#38bdf8;margin-bottom:6px;">🎬 Ghép Nhiều Tập Thành Phim Dài (0-Token FFmpeg + Tự Cắt Outro CTA + YouTube Chapters)</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
            <label style="font-size:12px;">Danh sách mã tập (phẩy): <input id="sh-comp-eps" type="text" value="${esc(bible.episodes.map((e) => e.episodeId).join(', ') || episode.id)}" style="width:260px;padding:4px 8px;border-radius:6px;background:#0f172a;color:#fff;border:1px solid #334155;"></label>
            <label style="font-size:12px;">Chuyển tập:
              <select id="sh-comp-trans" style="padding:4px 8px;border-radius:6px;background:#0f172a;color:#fff;border:1px solid #334155;">
                <option value="chapter_card">Chapter Card 1.5s + Chiêng đồng</option>
                <option value="crossfade">Crossfade 0.35s mượt</option>
                <option value="cut">Cắt nối trực tiếp</option>
              </select>
            </label>
            <label style="font-size:12px;"><input type="checkbox" id="sh-comp-trim" checked> Tự cắt Outro CTA tập 1..N-1</label>
            <button type="button" class="btn btn-sm" id="sh-comp-run-btn">🚀 Chạy Ghép Compilation</button>
          </div>
          <pre id="sh-comp-result" style="font-size:11px;white-space:pre-wrap;color:#a7f3d0;margin:0;"></pre>
        </div>
      `
          : `<div style="color:#94a3b8;">Tập này chưa thuộc Series nào. Bấm <b>"💾 Lưu Tập vào Series Bible"</b> để lập Series hoặc gắn tập vào một bộ truyện nhiều tập!</div>`
      }
      <div id="sh-series-msg" style="margin-top:6px;font-size:12px;color:#38bdf8;"></div>
    `;

    const msgEl = bodyEl.querySelector('#sh-series-msg');
    bodyEl.querySelector('#sh-tab3-series-sel')?.addEventListener('change', (e) => {
      renderPanel(e.target.value);
    });

    bodyEl.querySelector('#sh-commit-ep-btn')?.addEventListener('click', async () => {
      const commitSid = targetSid || prompt('Nhập mã Series để lưu tập này vào (VD: tong_mon_lao_luc):', 'tong_mon_lao_luc');
      if (!commitSid) return;
      msgEl.textContent = '⏳ Đang lưu tập vào Series Bible + tạo Snapshot backup...';
      const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(commitSid)}/commit`, {
        episodeId: episode.id,
        seriesTitle: episode.title || commitSid,
      });
      if (out.ok) {
        msgEl.textContent = `✅ Đã lưu tập "${episode.id}" vào Series "${out.bible.title}" (Tập ${out.bible.episodes.length})!`;
        await renderPanel(out.bible.seriesId);
      } else {
        msgEl.textContent = `❌ ${out.error || 'Lỗi lưu Series'}`;
      }
    });

    bodyEl.querySelector('#sh-open-comp-btn')?.addEventListener('click', () => {
      const box = bodyEl.querySelector('#sh-comp-box');
      if (box) box.hidden = !box.hidden;
    });

    bodyEl.querySelector('#sh-comp-run-btn')?.addEventListener('click', async () => {
      const epsVal = (bodyEl.querySelector('#sh-comp-eps')?.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const transVal = bodyEl.querySelector('#sh-comp-trans')?.value || 'chapter_card';
      const trimVal = Boolean(bodyEl.querySelector('#sh-comp-trim')?.checked);
      const outEl = bodyEl.querySelector('#sh-comp-result');
      outEl.textContent = '⏳ Đang ghép Compilation bằng FFmpeg VideoToolbox (0 token)...';
      const res = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid || '_custom')}/compile-compilation`, {
        episodeIds: epsVal,
        transitionMode: transVal,
        trimOutroCta: trimVal,
        aspectRatio: bible?.aspectRatio || episode?.script?.shadiao?.aspectRatio || '16:9',
      });
      if (!res.ok) {
        outEl.textContent = `❌ ${res.error || 'Ghép thất bại'}`;
      } else {
        outEl.textContent = `✅ Xong! Video: ${res.videoPath} (${res.totalDurationSec}s)\nSRT: ${res.srtPath || 'n/a'}\n\n=== YOUTUBE CHAPTERS ===\n${res.chaptersText}`;
        if (typeof opts.onChanged === 'function') opts.onChanged();
      }
    });

    bodyEl.querySelectorAll('.sh-evolve-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const charId = btn.dataset.char;
        const assetId = prompt(`Nhập Vault Asset ID skin mới cho "${charId}" (VD: char_xianxia_...):`, '');
        if (!assetId) return;
        const note = prompt('Ghi chú tiến hóa trang phục:', 'Đột phá cảnh giới — đổi chiến bào mới') || 'Đổi skin';
        const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid)}/cast/${encodeURIComponent(charId)}`, {
          evolveCostume: true,
          assetId,
          note,
        });
        if (out.ok) await renderPanel(targetSid);
      });
    });

    bodyEl.querySelectorAll('.sh-realm-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const charId = btn.dataset.char;
        const cur = bible.castRegistry[charId];
        const realm = prompt(`Cảnh giới mới của "${cur?.name || charId}":`, cur?.currentRealm || '');
        if (realm === null) return;
        const status = prompt('Trạng thái (alive / injured / dead / missing):', cur?.status || 'alive') || 'alive';
        const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid)}/cast/${encodeURIComponent(charId)}`, {
          currentRealm: realm,
          status,
        });
        if (out.ok) await renderPanel(targetSid);
      });
    });

    bodyEl.querySelector('#sh-add-thread-btn')?.addEventListener('click', async () => {
      const text = prompt('Nhập nội dung Phục bút (Foreshadowing) mới cho tập sau:');
      if (!text) return;
      const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid)}/thread`, { text, status: 'OPEN' });
      if (out.ok) await renderPanel(targetSid);
    });

    bodyEl.querySelectorAll('.sh-resolve-thread').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.dataset.tid;
        const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid)}/thread`, {
          id: tid,
          status: 'RESOLVED',
          resolution: `Giải quyết ở ${episode.id}`,
        });
        if (out.ok) await renderPanel(targetSid);
      });
    });

    bodyEl.querySelector('#sh-rollback-btn')?.addEventListener('click', async () => {
      const snapFile = bodyEl.querySelector('#sh-snap-sel')?.value;
      if (!snapFile || !confirm(`Khôi phục Series Bible về snapshot "${snapFile}"?`)) return;
      const out = await apiPost(`/api/shadiao/series/${encodeURIComponent(targetSid)}/rollback`, { snapshotFile: snapFile });
      if (out.ok) await renderPanel(targetSid);
    });
  };

  await renderPanel(sid);
}
