import { startVfxCanvasPreview, openVfxPreviewModal, openVfxVaultPickerModal } from '/vfx_preview.js';
import { buildRichVoiceSelect } from '/voice_picker_helper.js';

/**
 * Pre-Render Asset Casting Deck (`studio/casting_deck.js`):
 * Mounted automatically inside Tab 3 (`studio/episode_editor.js`) for every `shadiao-bear` episode.
 * Shows every Character, Background, and VFX slot with its 0-Token Hybrid Asset Resolver match score,
 * and provides direct per-slot controls:
 *   1. 📂 Manual Vault Picker (filter by category/genre) + Local File Upload
 *   2. ✨ AI Generate / Img2Img Remix (Gemini Web Free / Nano Banana 2 + Apple Vision Cutout)
 *   3. 💾 Save to Global Asset Vault (reuse across all future stories & series at 0 tokens!)
 */

function toMediaUrl(filePath) {
  if (!filePath || filePath.includes('://')) return '';
  if (filePath.startsWith('/media/') || filePath.startsWith('/assets/')) return filePath;
  const clean = String(filePath).replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.startsWith('workspace/assets/shadiao_vault/')) {
    return `/media/shadiao-vault/${clean.slice('workspace/assets/shadiao_vault/'.length)}`;
  }
  if (clean.startsWith('workspace/assets/3d_char_vault/')) {
    return `/media/char-vault/${clean.slice('workspace/assets/3d_char_vault/'.length)}`;
  }
  if (clean.startsWith('workspace/output/')) {
    return `/media/output/${clean.slice('workspace/output/'.length)}`;
  }
  return '';
}

function tierBadge(tier, confidence) {
  const pct = Math.round((confidence || 0) * 100);
  if (tier === 'SERIES_LOCKED') return { cls: 'ok', text: '🔒 Khóa từ Series (100%)' };
  if (tier === 'EXACT_DICT') return { cls: 'ok', text: '⚡ Khớp chuẩn CC0/VFX' };
  if (tier === 'REUSE_EXACT') return { cls: 'ok', text: `🟢 Tái dùng Kho (${pct}%)` };
  if (tier === 'SUGGEST_REMIX') return { cls: 'warn', text: `🟡 Đề xuất Biến tấu (${pct}%)` };
  return { cls: 'err', text: `🔴 Cần AI tạo mới (${pct}%)` };
}

export async function mountCastingDeck(container, episode, opts = {}) {
  const { api, post, toast, overview, onMutated } = opts;
  if (!container || !episode?.id) return;

  const det = document.createElement('details');
  det.id = 'ep-casting-deck-panel';
  det.className = 'ep-ed-collapse';
  det.open = true;

  const sum = document.createElement('summary');
  sum.textContent = '🎭 Duyệt & Chọn Tài Nguyên Trước Khi Render (Pre-Render Casting Deck · Kho Chung 0-Token)';
  det.append(sum);

  const body = document.createElement('div');
  body.className = 'ep-ed-sublist';
  body.style.padding = '12px';
  det.append(body);
  container.append(det);

  async function renderDeck(forceRefresh = false) {
    body.innerHTML = '<p class="hint">Đang chạy 0-Token Hybrid Asset Resolver…</p>';
    const res = await api(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck${forceRefresh ? '?refresh=1' : ''}`);
    if (!res?.ok || !res.manifest) {
      body.innerHTML = `<p class="hint">Chưa tải được Casting Deck: ${res?.error || 'Không có dữ liệu'}</p>`;
      return;
    }
    const manifest = res.manifest;
    const isThreeJs = manifest.engine === 'threejs-2d3d' || episode.engine === 'threejs-2d3d';
    const scenesList = Array.isArray(res.scenes) ? res.scenes : [];
    const facePresets = Array.isArray(res.facePresets) ? res.facePresets : [];
    const castingConfirmed = Boolean(res.castingConfirmed);
    const stillsExists = Boolean(res.stillsExists);
    body.replaceChildren();

    // Guided Workflow Banner (Step 2 Assets Review -> Step 3 Render Video)
    const banner = document.createElement('div');
    banner.style.cssText =
      'display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;margin-bottom:10px;border-radius:10px;border:1px solid ' +
      (castingConfirmed ? 'rgba(34,197,94,.45);background:rgba(20,83,45,.25)' : 'rgba(234,179,8,.45);background:rgba(113,63,18,.22)');
    const bannerText = document.createElement('div');
    bannerText.style.cssText = 'font-size:12.5px;line-height:1.45;';
    const editableSlots = manifest.slots.filter((s) => s.slotType !== 'vfx');
    const approvedSlotCount = editableSlots.filter((s) => Boolean(s.approved)).length;
    const approvedSceneCount = scenesList.filter((sc) => Boolean(sc.approved)).length;
    const allReviewed =
      (editableSlots.length === 0 || approvedSlotCount === editableSlots.length) &&
      (scenesList.length === 0 || approvedSceneCount === scenesList.length);
    const storyThreadTag = manifest.storyChatUrl
      ? ' <span class="pill" style="border-color:#38bdf8;color:#7dd3fc;font-size:11px">📖 Chung luồng Story Bible Gemini Web</span>'
      : '';
    bannerText.innerHTML = castingConfirmed
      ? `<strong>✅ Đã duyệt Nhân vật, Bối cảnh & Cảnh.</strong>${storyThreadTag}`
      : `<strong>👀 Mốc 3 — Duyệt từng Nhân vật, Bối cảnh & từng Cảnh (${approvedSlotCount}/${editableSlots.length} slot · ${approvedSceneCount}/${scenesList.length} cảnh):</strong> Kiểm tra, chỉnh hoặc bấm ✨ Vẽ lại theo đúng luồng cốt truyện rồi bấm nút xanh.${storyThreadTag}`;

    const bannerActs = document.createElement('div');
    bannerActs.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';

    const approveAllBtn = document.createElement('button');
    approveAllBtn.type = 'button';
    approveAllBtn.className = 'btn btn-sm';
    approveAllBtn.style.cssText = allReviewed
      ? 'border-color:#22c55e;color:#4ade80;'
      : 'border-color:#38bdf8;color:#7dd3fc;font-weight:600;';
    approveAllBtn.textContent = allReviewed ? '✅ Đã duyệt tất cả' : '☑ Duyệt tất cả Slot & Cảnh';
    approveAllBtn.onclick = async () => {
      const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/approve`, {
        approveAll: true,
        approved: !allReviewed,
      });
      if (out?.ok) {
        toast(!allReviewed ? '✅ Đã đánh dấu duyệt tất cả Nhân vật, Bối cảnh & Cảnh!' : 'Đã bỏ đánh dấu duyệt tất cả', 'ok');
        await renderDeck(false);
        onMutated?.();
      }
    };

    const confirmBtnTop = document.createElement('button');
    confirmBtnTop.type = 'button';
    confirmBtnTop.className = 'btn btn-sm primary';
    confirmBtnTop.style.cssText = 'background:#16a34a;border-color:#22c55e;color:#fff;font-weight:700;padding:7px 14px;';
    confirmBtnTop.textContent = opts.nextButtonLabel || (castingConfirmed ? '🎬 Render Video (MP4) ngay' : '✅ Duyệt & Chạy bước tiếp theo');
    confirmBtnTop.onclick = async () => {
      confirmBtnTop.disabled = true;
      confirmBtnTop.textContent = '⏳ Đang chuyển sang bước tiếp theo…';
      await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/approve`, {
        approveAll: true,
        approved: true,
      });
      const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/confirm`, {
        triggerRender: true,
      });
      if (out?.ok) {
        const jobId = out.resumedJobId || out.enqueuedJobId || '';
        toast(
          jobId
            ? '✅ Đã duyệt Assets! Đang chuyển sang bước tiếp theo…'
            : '✅ Đã duyệt Assets!',
          'ok',
        );
        window.dispatchEvent(new CustomEvent('studio:shadiao-approved', { detail: { episodeId: episode.id, jobId } }));
        await renderDeck(false);
        onMutated?.();
      } else {
        confirmBtnTop.disabled = false;
        confirmBtnTop.textContent = opts.nextButtonLabel || (castingConfirmed ? '🎬 Render Video (MP4) ngay' : '✅ Duyệt & Chạy bước tiếp theo');
        toast(out?.error || 'Duyệt Assets thất bại', 'error');
      }
    };
    if (typeof opts.onRegenerateAllAssets === 'function') {
      const regenAllBtn = document.createElement('button');
      regenAllBtn.type = 'button';
      regenAllBtn.className = 'btn btn-sm';
      regenAllBtn.textContent = '🤖 AI Vẽ lại Bước 3';
      regenAllBtn.title = 'Cho Gemini Web chạy lại bước Nhân vật & Bối cảnh cho toàn tập';
      regenAllBtn.onclick = () => opts.onRegenerateAllAssets();
      bannerActs.append(regenAllBtn);
    }
    bannerActs.append(approveAllBtn, confirmBtnTop);
    banner.append(bannerText, bannerActs);
    body.append(banner);

    // ── DIRECTOR PROPOSAL BOARD (Pre-Flight Audit v5.5: Narration <-> Hero Prop <-> Shot Size Contrast) ──
    if (isThreeJs && res.directorBoard && Array.isArray(res.directorBoard.scenes) && res.directorBoard.scenes.length > 0) {
      const db = res.directorBoard;
      const boardDet = document.createElement('details');
      boardDet.open = (db.warnings && db.warnings.length > 0) || (db.autoPromotedProps && db.autoPromotedProps.length > 0);
      boardDet.style.cssText =
        'padding:10px 12px;margin-bottom:12px;border-radius:10px;border:1px solid rgba(168,85,247,0.42);background:rgba(15,23,42,0.78);';
      const warnCount = Array.isArray(db.warnings) ? db.warnings.length : 0;
      const autoCount = Array.isArray(db.autoPromotedProps) ? db.autoPromotedProps.length : 0;
      const sum = document.createElement('summary');
      sum.style.cssText = 'cursor:pointer;font-size:13px;font-weight:700;color:#e9d5ff;display:flex;flex-wrap:wrap;gap:8px;align-items:center;';
      sum.innerHTML =
        `<span>🎬 Director Proposal Board (Pre-Flight Audit v5.5 · ${db.scenes.length} cảnh)</span>` +
        (autoCount > 0 ? `<span class="pill" style="font-size:11px;background:rgba(16,185,129,0.2);color:#6ee7b7">✨ ${autoCount} Auto-Promoted Cutout ($0)</span>` : '') +
        (warnCount > 0 ? `<span class="pill" style="font-size:11px;background:rgba(245,158,11,0.2);color:#fcd34d">⚠️ ${warnCount} lưu ý</span>` : `<span class="pill" style="font-size:11px;background:rgba(34,197,94,0.18);color:#86efac">✓ Sạch cảnh báo</span>`);
      boardDet.append(sum);

      const boardBody = document.createElement('div');
      boardBody.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px;font-size:12px;';

      if (db.lookBrief) {
        const lb = document.createElement('div');
        lb.style.cssText = 'padding:6px 9px;border-radius:6px;background:rgba(99,102,241,0.14);color:#c7d2fe;';
        lb.innerHTML = `<strong>🎨 LOOK_BRIEF:</strong> ${String(db.lookBrief).replace(/</g, '&lt;')}`;
        boardBody.append(lb);
      }

      const tblWrap = document.createElement('div');
      tblWrap.style.cssText = 'overflow-x:auto;';
      const tbl = document.createElement('table');
      tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:11.5px;color:#e2e8f0;';
      tbl.innerHTML =
        `<thead><tr style="text-align:left;border-bottom:1px solid rgba(148,163,184,0.25);color:#94a3b8;">` +
        `<th style="padding:5px 6px">Cảnh</th>` +
        `<th style="padding:5px 6px">Lời thoại</th>` +
        `<th style="padding:5px 6px">Hero Prop &amp; Nguồn</th>` +
        `<th style="padding:5px 6px">Cỡ cảnh (Cut 1 → Cut 2)</th>` +
        `</tr></thead><tbody></tbody>`;
      const tbody = tbl.querySelector('tbody');
      const originBadge = (origin) => {
        if (origin === 'AUTO_PROMOTED_CUTOUT') return '<span style="color:#6ee7b7;font-weight:700">[AUTO-CUTOUT]</span>';
        if (origin === 'CUTOUT') return '<span style="color:#38bdf8;font-weight:700">[CUTOUT]</span>';
        if (origin === 'GLB') return '<span style="color:#a5b4fc">[GLB]</span>';
        if (origin === 'GADGET') return '<span style="color:#fcd34d">[GADGET]</span>';
        if (origin === 'NONE') return '<span style="color:#f87171;font-weight:700">[NONE ⚠️]</span>';
        return `<span style="color:#cbd5e1">[${origin || 'PROP'}]</span>`;
      };
      db.scenes.forEach((sc) => {
        const tr = document.createElement('tr');
        tr.style.cssText = 'border-bottom:1px solid rgba(148,163,184,0.12);vertical-align:top;';
        const safeNar = String(sc.narration || '').slice(0, 95).replace(/</g, '&lt;');
        const propTxt = sc.heroPropId
          ? `${originBadge(sc.heroPropOrigin)} <code>${sc.heroPropId}</code>`
          : originBadge('NONE');
        tr.innerHTML =
          `<td style="padding:5px 6px;white-space:nowrap"><strong>S${sc.sceneId}</strong><div style="opacity:.65;font-size:10.5px">${sc.beat || ''}</div></td>` +
          `<td style="padding:5px 6px;max-width:280px">${safeNar}${String(sc.narration || '').length > 95 ? '…' : ''}</td>` +
          `<td style="padding:5px 6px">${propTxt}</td>` +
          `<td style="padding:5px 6px;white-space:nowrap;color:#cbd5e1">${String(sc.shotSizeContrast || '').replace(/</g, '&lt;')}</td>`;
        tbody.append(tr);
      });
      tblWrap.append(tbl);
      boardBody.append(tblWrap);

      if (warnCount > 0) {
        const warnBox = document.createElement('div');
        warnBox.style.cssText = 'padding:6px 9px;border-radius:6px;background:rgba(245,158,11,0.12);color:#fde68a;font-size:11px;';
        warnBox.innerHTML = `<strong>Lưu ý Pre-Flight:</strong><ul style="margin:4px 0 0 16px;padding:0">${db.warnings.slice(0, 6).map((w) => `<li>${String(w).replace(/</g, '&lt;')}</li>`).join('')}</ul>`;
        boardBody.append(warnBox);
      }

      boardDet.append(boardBody);
      body.append(boardDet);
    }

    // ── THREE.JS VECTOR_PRO CHARACTER SHEET & GEMINI WEB CHAR_PART_SPEC DESIGNER ──
    if (isThreeJs && (manifest.characterStyle === 'vector_pro' || (Array.isArray(res.vectorCast) && res.vectorCast.length > 0))) {
      const vecCard = document.createElement('div');
      vecCard.style.cssText =
        'padding:12px 14px;margin-bottom:12px;border-radius:10px;border:1px solid rgba(56,189,248,0.42);background:rgba(15,23,42,0.72);display:flex;flex-direction:column;gap:10px;';

      const vecHead = document.createElement('div');
      vecHead.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;';
      vecHead.innerHTML =
        `<div><strong style="font-size:13.5px;color:#e0f2fe">🎭 Bảng Nhân Vật Người Que Chi Tiết (<code>vector_pro</code> · Khớp 100% 3D)</strong>` +
        `<div class="hint" style="margin:2px 0 0">Đầu tròn · thân hạt đậu · khớp tay chân thật &amp; lip-sync gốc (0 lỗi 2 miệng) · Custom <code>CHAR_PART_SPEC</code> trong Kho 3D: <strong>${res.customCharPartsCount || 0}</strong></div></div>`;

      const regenSheetBtn = document.createElement('button');
      regenSheetBtn.type = 'button';
      regenSheetBtn.className = 'btn btn-sm';
      regenSheetBtn.textContent = '🔄 Xuất lại bang_nhan_vat.png';
      vecHead.append(regenSheetBtn);
      vecCard.append(vecHead);

      const sheetWrap = document.createElement('div');
      sheetWrap.style.cssText = 'border-radius:8px;overflow:hidden;border:1px solid rgba(148,163,184,0.28);background:#f4efe6;min-height:110px;display:flex;align-items:center;justify-content:center;';
      const renderSheetPreview = (url) => {
        sheetWrap.replaceChildren();
        if (url) {
          const im = document.createElement('img');
          im.src = `${url}?t=${Date.now()}`;
          im.alt = 'bang_nhan_vat.png';
          im.style.cssText = 'width:100%;max-height:460px;object-fit:contain;display:block;';
          sheetWrap.append(im);
        } else {
          const p = document.createElement('p');
          p.className = 'hint';
          p.style.color = '#475569';
          p.textContent = 'Chưa có bang_nhan_vat.png — bấm "Xuất lại bang_nhan_vat.png" hoặc "Gemini Web thiết kế" bên dưới.';
          sheetWrap.append(p);
        }
      };
      renderSheetPreview(res.sheetUrl);
      vecCard.append(sheetWrap);

      if (Array.isArray(res.vectorCast) && res.vectorCast.length > 0) {
        const chipsRow = document.createElement('div');
        chipsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
        res.vectorCast.forEach((vc) => {
          const chip = document.createElement('span');
          chip.className = 'pill';
          chip.style.cssText = 'font-size:11px;display:inline-flex;align-items:center;gap:5px;';
          const extras = [vc.outfit, vc.hairStyle, vc.hat, vc.facialHair, vc.heldItem].filter((x) => x && x !== 'none').join(' · ');
          chip.innerHTML = `<span style="width:10px;height:10px;border-radius:50%;background:${vc.color || '#2563eb'};border:1px solid #fff;display:inline-block"></span><strong>${vc.displayName}</strong> <span style="opacity:.8">(${extras})</span>`;
          chipsRow.append(chip);
        });
        vecCard.append(chipsRow);
      }

      const editBox = document.createElement('div');
      editBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;';
      const instInput = document.createElement('textarea');
      instInput.rows = 2;
      instInput.placeholder =
        'Nhập yêu cầu thiết kế / sửa ngoại hình bằng tiếng Việt (để trống = AI tự phối màu tương phản & sinh CHAR_PART_SPEC theo truyện). VD: "Cho Bố Minh thêm râu mép, áo vest xanh navy đeo cà vạt đỏ, tay cầm cặp da; Cô Giáo Mai tóc búi cao đeo kính tròn"';
      instInput.style.cssText = 'flex:1;min-width:260px;font-size:12px;padding:7px 9px;border-radius:8px;';

      const designBtn = document.createElement('button');
      designBtn.type = 'button';
      designBtn.className = 'btn btn-sm primary';
      designBtn.textContent = '✨ Gemini Web thiết kế / sửa ngoại hình (0 AGY tok)';

      const statusMsg = document.createElement('div');
      statusMsg.className = 'hint';
      statusMsg.style.cssText = 'width:100%;margin:0;font-size:11.5px;';

      regenSheetBtn.onclick = async () => {
        regenSheetBtn.disabled = true;
        regenSheetBtn.textContent = '⏳ Đang xuất…';
        try {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/regen-sheet`, {});
          if (out?.ok && out.sheetUrl) {
            renderSheetPreview(out.sheetUrl);
            toast('✅ Đã xuất lại bang_nhan_vat.png khớp 100% 3D!', 'ok');
          } else {
            toast(out?.error || 'Xuất bang_nhan_vat.png thất bại', 'error');
          }
        } finally {
          regenSheetBtn.disabled = false;
          regenSheetBtn.textContent = '🔄 Xuất lại bang_nhan_vat.png';
        }
      };

      designBtn.onclick = async () => {
        designBtn.disabled = true;
        designBtn.textContent = '⏳ Gemini Web đang thiết kế & xuất bảng nhân vật…';
        statusMsg.textContent = 'Đang gửi sang Gemini Web (0 AGY tok) để tinh chỉnh ngoại hình + sinh CHAR_PART_SPEC vào 3d_char_vault…';
        try {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/design-vector`, {
            instruction: instInput.value.trim(),
          });
          if (out?.ok) {
            toast(`✨ ${out.summaryVi || 'Đã thiết kế nhân vật & xuất bang_nhan_vat.png!'}`, 'ok');
            await renderDeck(false);
            onMutated?.();
          } else {
            statusMsg.textContent = `⚠️ ${out?.error || out?.summaryVi || 'Thiết kế thất bại'}`;
            toast(out?.error || out?.summaryVi || 'Thiết kế nhân vật thất bại', 'error');
            designBtn.disabled = false;
            designBtn.textContent = '✨ Gemini Web thiết kế / sửa ngoại hình (0 AGY tok)';
          }
        } catch (err) {
          statusMsg.textContent = `⚠️ ${err?.message || 'Lỗi kết nối'}`;
          toast(err?.message || 'Lỗi thiết kế nhân vật', 'error');
          designBtn.disabled = false;
          designBtn.textContent = '✨ Gemini Web thiết kế / sửa ngoại hình (0 AGY tok)';
        }
      };

      editBox.append(instInput, designBtn);
      vecCard.append(editBox, statusMsg);
      body.append(vecCard);
    }

    // Top Summary & Global Toolbar
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px;';

    const stats = document.createElement('div');
    stats.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;font-size:12px;';
    stats.innerHTML = `
      <span class="pill">📦 Tổng: <strong>${manifest.summary.totalSlots}</strong></span>
      <span class="pill" style="border-color:#22c55e;color:#4ade80">🟢 Tái dùng/Chuẩn: <strong>${manifest.summary.reusedCount}</strong></span>
      <span class="pill" style="border-color:#eab308;color:#facc15">🟡 Gợi ý biến tấu: <strong>${manifest.summary.remixCount}</strong></span>
      <span class="pill" style="border-color:#ef4444;color:#f87171">🔴 Cần tạo mới: <strong>${manifest.summary.needsGenerateCount}</strong></span>
    `;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    const rescanBtn = document.createElement('button');
    rescanBtn.type = 'button';
    rescanBtn.className = 'btn btn-sm';
    rescanBtn.textContent = '🔄 Quét lại Kho (0-Token)';
    rescanBtn.onclick = () => renderDeck(true);
    actions.append(rescanBtn);
    topBar.append(stats, actions);
    body.append(topBar);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px;';

    for (const slot of manifest.slots) {
      const card = document.createElement('div');
      card.className = 'ep-ed-card';
      card.style.cssText = 'display:flex;flex-direction:column;gap:8px;padding:10px;';

      const badge = tierBadge(slot.tier, slot.confidence);
      const imgUrl = toMediaUrl(slot.selectedFilePath);

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;';
      const typeIcon =
        slot.slotType === 'character' || slot.slotType === 'cast'
          ? '🧑'
          : slot.slotType === 'cutout'
            ? '📦'
            : slot.slotType === 'mural'
              ? '🪧'
              : slot.slotType === 'panorama' || slot.slotType === 'background'
                ? '🏞️'
                : '⚔️';
      const alphaWarnBadge =
        isThreeJs && slot.paperCutOutline && slot.alphaOk === false
          ? `<span class="pill" style="font-size:10.5px;border-color:#ef4444;background:rgba(127,29,29,.45);color:#fca5a5" title="${slot.alphaError || 'Ảnh nền đục'}">⚠️ Thiếu alpha</span>`
          : '';
      const vaultTag =
        isThreeJs && slot.vaultSource === 'reused'
          ? '<span class="pill" style="font-size:10.5px;border-color:#22c55e;color:#86efac">📂 Kho 3D</span>'
          : '';
      head.innerHTML = `
        <strong style="font-size:13px">${typeIcon} ${slot.label}</strong>
        <span style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">${alphaWarnBadge}${vaultTag}<span class="pill" style="font-size:11px">${badge.text}</span></span>
      `;
      card.append(head);

      // Preview box (checkerboard background for transparent paper-cut PNGs so broken white backgrounds pop out immediately!)
      const prev = document.createElement('div');
      const useChecker = Boolean(slot.paperCutOutline || slot.slotType === 'character' || slot.slotType === 'cast' || slot.slotType === 'cutout');
      prev.style.cssText =
        'height:132px;border-radius:8px;border:1px solid ' +
        (isThreeJs && slot.paperCutOutline && slot.alphaOk === false ? 'rgba(239,68,68,.75)' : 'rgba(148,163,184,.2)') +
        ';display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;' +
        (useChecker
          ? 'background-color:#1e293b;background-image:linear-gradient(45deg,#334155 25%,transparent 25%),linear-gradient(-45deg,#334155 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#334155 75%),linear-gradient(-45deg,transparent 75%,#334155 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;'
          : 'background:#0f172a;');
      if (slot.slotType === 'vfx') {
        const vfxCanvas = document.createElement('canvas');
        vfxCanvas.width = 280;
        vfxCanvas.height = 124;
        vfxCanvas.style.cssText = 'width:100%;height:100%;object-fit:cover;cursor:pointer;display:block;';
        vfxCanvas.title = 'Bấm để phóng to xem thử hiệu ứng & các cảnh sử dụng';
        vfxCanvas.onclick = () => openVfxPreviewModal({ slot, scenesList, customImgUrl: imgUrl });
        prev.append(vfxCanvas);
        startVfxCanvasPreview(vfxCanvas, slot.id, imgUrl, slot.vfxTint || '');

        const tag = document.createElement('span');
        tag.style.cssText =
          'position:absolute;right:6px;bottom:6px;font-size:10.5px;padding:2px 6px;border-radius:6px;background:rgba(2,6,23,.78);border:1px solid rgba(56,189,248,.35);color:#bae6fd;pointer-events:none;';
        tag.textContent = imgUrl ? '🖼️ Tuỳ chỉnh Kho/AI' : slot.vfxTint ? `🎨 ${slot.vfxTint}` : '▶ Xem động';
        prev.append(tag);
      } else if (imgUrl) {
        const im = document.createElement('img');
        im.src = `${imgUrl}?t=${Date.now()}`;
        im.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;';
        prev.append(im);
      } else {
        const tagText = slot.selectedAssetId || slot.id;
        prev.innerHTML = `<div style="text-align:center;padding:8px;color:#94a3b8;font-size:12px">
          <div style="font-size:26px;margin-bottom:4px">${typeIcon}</div>
          <div><code>${tagText}</code></div>
          <div style="font-size:11px;opacity:.75">${slot.selectedSource === 'procedural' ? 'Mẫu Procedural sẵn (chạy ngay 0đ)' : slot.selectedSource || 'Chưa có ảnh'}</div>
        </div>`;
      }
      card.append(prev);

      const descEl = document.createElement('div');
      descEl.className = 'hint';
      descEl.style.fontSize = '12px';
      descEl.textContent = slot.description;
      card.append(descEl);

      // AI Asset Decision badge (Reuse vs Create New + Reason)
      if (slot.aiDecision && (slot.slotType === 'character' || slot.slotType === 'background')) {
        const aiDec = document.createElement('div');
        const isCreate = slot.aiDecision.decision === 'create_new';
        aiDec.style.cssText =
          'font-size:11.5px;padding:6px 8px;border-radius:6px;line-height:1.35;border:1px solid ' +
          (isCreate
            ? 'rgba(249,115,22,.4);background:rgba(124,45,18,.28);color:#fdba74'
            : 'rgba(56,189,248,.38);background:rgba(12,74,110,.28);color:#bae6fd');
        const headLbl = isCreate
          ? '🤖 AI quyết định: Vẽ MỚI (khác ngoại hình/bối cảnh Kho)'
          : `🤖 AI quyết định: TÁI DÙNG (${slot.aiDecision.assetId || slot.aiDecision.vaultAssetId || slot.selectedAssetId || 'Kho'})`;
        const srcTag = slot.aiDecision.decidedBy === 'gemini_web' ? 'Gemini Web' : 'Semantic Guard';
        aiDec.innerHTML = `<div style="font-weight:600">${headLbl} <span style="opacity:.7;font-weight:400">[${srcTag}]</span></div>${
          slot.aiDecision.reason ? `<div style="opacity:.88;margin-top:2px">${slot.aiDecision.reason}</div>` : ''
        }`;
        card.append(aiDec);
      }

      // Character quick controls: FaceStyle + Rich Voice Picker (with description & Play character dialogue)
      if (slot.slotType === 'character') {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

        const faceSel = document.createElement('select');
        faceSel.style.fontSize = '12px';
        for (const [v, lbl] of [
          ['hybrid_flip', 'Mặt: Hybrid Lật (Anime + Gấu khi twist)'],
          ['full_bear', 'Mặt: 100% Gấu (熊猫头)'],
          ['full_chibi', 'Mặt: 100% Anime Chibi'],
        ]) {
          const o = document.createElement('option');
          o.value = v; o.textContent = lbl;
          faceSel.append(o);
        }
        faceSel.value = slot.faceStyle || manifest.faceStyle || 'full_chibi';
        faceSel.onchange = async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
            slotKey: slot.slotKey,
            faceStyle: faceSel.value,
          });
          if (out?.ok) toast(`Đã đổi gu mặt cho ${slot.label}`, 'ok');
        };

        const charLine =
          scenesList.find((sc) => sc.speaker === slot.id || sc.dialogueActor === slot.id)?.narration || '';
        const fxGuess = slot.voiceRole === 'system_robot' ? 'robot' : slot.voiceRole === 'elder_reverb' ? 'reverb' : 'none';
        const voicePicker = buildRichVoiceSelect({
          overview,
          lang: episode.language || 'vi',
          value: slot.voiceId || '',
          sampleText: charLine,
          voiceFx: fxGuess,
          compact: true,
          onError: (err) => toast(err?.message || 'Lỗi nghe thử giọng', 'error'),
          onChange: async (nextVoice) => {
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
              slotKey: slot.slotKey,
              voiceId: nextVoice,
            });
            if (out?.ok) toast(`Đã đổi giọng đọc cho ${slot.label}`, 'ok');
          },
        });

        row.append(faceSel, voicePicker.root);
        card.append(row);
      }

      // Action buttons (shared Approve + Vault Picker for all slots; AI Remix/Save for Character & Background; Preview/Reset for VFX)
      const isVfx = slot.slotType === 'vfx';
      const isSlotApproved = isVfx ? slot.approved !== false : Boolean(slot.approved);
      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;';

      const appBtn = document.createElement('button');
      appBtn.type = 'button';
      appBtn.className = 'btn btn-sm';
      appBtn.style.cssText = isSlotApproved
        ? 'background:rgba(22,163,74,.25);border-color:#22c55e;color:#86efac;font-weight:600;'
        : 'border-color:#64748b;color:#cbd5e1;';
      appBtn.textContent = isSlotApproved ? '✅ Đã duyệt' : '☐ Duyệt';
      appBtn.onclick = async () => {
        const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/approve`, {
          slotKey: slot.slotKey,
          approved: !isSlotApproved,
        });
        if (out?.ok) {
          toast(!isSlotApproved ? `✅ Đã duyệt ${slot.label}` : `Bỏ duyệt ${slot.label}`, 'ok');
          await renderDeck(false);
          onMutated?.();
        }
      };

      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'btn btn-sm';
      pickBtn.textContent = '📂 Chọn từ Kho / Upload';

      const drawer = document.createElement('div');
      drawer.hidden = true;
      drawer.style.cssText = 'padding:8px;border-radius:8px;background:rgba(15,23,42,.55);border:1px solid rgba(148,163,184,.2);display:flex;flex-direction:column;gap:6px;';

      pickBtn.onclick = async () => {
        if (isVfx) {
          const vRes = await api('/api/shadiao/vault?category=vfx&limit=200');
          const items = vRes?.items || [];
          openVfxVaultPickerModal({
            slot,
            items,
            scenesList,
            onApply: async (chosen) => {
              const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
                slotKey: slot.slotKey,
                assetId: chosen.id,
              });
              if (out?.ok) {
                toast(`✅ Đã áp dụng VFX "${chosen.name}" cho ${slot.label}`, 'ok');
                await renderDeck(false);
                onMutated?.();
              } else {
                toast(out?.error || 'Lỗi chọn tài nguyên VFX', 'error');
              }
            },
            onUpload: async (dataUrl, fileName) => {
              const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
                slotKey: slot.slotKey,
                uploadDataUrl: dataUrl,
                uploadName: fileName,
                saveToVault: true,
              });
              if (out?.ok) {
                toast(`Đã tải lên & áp dụng VFX cho ${slot.label}`, 'ok');
                await renderDeck(false);
                onMutated?.();
              } else {
                toast(out?.error || 'Lỗi tải VFX', 'error');
              }
            },
          });
          return;
        }
        drawer.hidden = false;
        drawer.dataset.mode = 'pick';
        drawer.innerHTML = '<span class="hint">Đang mở Kho Tài Nguyên Chung…</span>';
        const qUrl = isThreeJs
          ? `/api/threejs/char-vault?kind=${encodeURIComponent(slot.slotType === 'cutout' ? 'cutout' : 'standee')}`
          : `/api/shadiao/vault?category=${encodeURIComponent(slot.slotType)}&genre=${encodeURIComponent(slot.genre)}`;
        const vRes = await api(qUrl);
        const items = vRes?.items || [];
        drawer.replaceChildren();

        const searchInp = document.createElement('input');
        searchInp.type = 'search';
        searchInp.placeholder = 'Lọc nhanh theo tên / tag…';
        searchInp.style.fontSize = '12px';

        const sel = document.createElement('select');
        sel.style.fontSize = '12px';
        const previewThumb = document.createElement('img');
        previewThumb.style.cssText = 'display:none;max-height:72px;object-fit:contain;border-radius:6px;background:#020617;padding:4px;';

        const populateSelect = (q = '') => {
          const needle = q.trim().toLowerCase();
          sel.replaceChildren();
          const filtered = needle
            ? items.filter((it) => `${it.name} ${it.id} ${(it.tags || []).join(' ')}`.toLowerCase().includes(needle))
            : items;
          filtered.forEach((it) => {
            const o = document.createElement('option');
            o.value = it.id;
            o.textContent = `${it.name} [${it.source}]`;
            if (it.id === slot.selectedAssetId) o.selected = true;
            sel.append(o);
          });
          const cur = filtered.find((it) => it.id === sel.value) || filtered[0];
          const u = toMediaUrl(cur?.previewPath || cur?.filePath);
          if (u) {
            previewThumb.src = u;
            previewThumb.style.display = 'block';
          } else {
            previewThumb.style.display = 'none';
          }
        };
        searchInp.oninput = () => populateSelect(searchInp.value);
        sel.onchange = () => {
          const cur = items.find((it) => it.id === sel.value);
          const u = toMediaUrl(cur?.previewPath || cur?.filePath);
          if (u) {
            previewThumb.src = u;
            previewThumb.style.display = 'block';
          } else {
            previewThumb.style.display = 'none';
          }
        };
        populateSelect();

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'btn btn-sm primary';
        applyBtn.textContent = '✅ Dùng tài nguyên này';
        applyBtn.onclick = async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
            slotKey: slot.slotKey,
            assetId: sel.value,
          });
          if (out?.ok) {
            toast(`Đã gắn tài nguyên từ Kho cho ${slot.label}`, 'ok');
            await renderDeck(false);
            onMutated?.();
          } else {
            toast(out?.error || 'Lỗi chọn tài nguyên', 'error');
          }
        };

        const upLbl = document.createElement('label');
        upLbl.className = 'hint';
        upLbl.style.fontSize = '11px';
        upLbl.textContent = 'Hoặc upload ảnh PNG/JPG từ máy:';
        const upInp = document.createElement('input');
        upInp.type = 'file';
        upInp.accept = 'image/png,image/jpeg,image/webp';
        upInp.onchange = async () => {
          const file = upInp.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async () => {
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
              slotKey: slot.slotKey,
              uploadDataUrl: reader.result,
              uploadName: file.name,
              saveToVault: true,
            });
            if (out?.ok) {
              toast(`Đã tải lên & lưu vào Kho cho ${slot.label}`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'Lỗi tải ảnh', 'error');
            }
          };
          reader.readAsDataURL(file);
        };

        drawer.append(searchInp, sel, previewThumb, applyBtn, upLbl, upInp);
      };

      if (isVfx) {
        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'btn btn-sm';
        previewBtn.textContent = '🔍 Xem thử';
        previewBtn.onclick = () => openVfxPreviewModal({ slot, scenesList, customImgUrl: imgUrl });

        const editVfxBtn = document.createElement('button');
        editVfxBtn.type = 'button';
        editVfxBtn.className = 'btn btn-sm primary';
        editVfxBtn.textContent = '✏️ Sửa / ✨ AI Đổi VFX';
        editVfxBtn.onclick = () => {
          drawer.hidden = false;
          drawer.replaceChildren();

          const hint = document.createElement('div');
          hint.className = 'hint';
          hint.style.fontSize = '11px';
          hint.textContent = 'Nhập ý tưởng VFX mới (đổi hiệu ứng chuẩn, đổi màu hoặc để AI vẽ sprite mới):';

          const ta = document.createElement('textarea');
          ta.rows = 2;
          ta.style.fontSize = '12px';
          ta.placeholder = 'VD: Đổi sang sét tím thiên lôi đánh xuống, hoặc vẽ vòng code ma trận neon cam phát sáng…';
          ta.value = slot.editNotes || '';

          const chips = document.createElement('div');
          chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
          for (const [lbl, txt] of [
            ['⚡ Sét tím', 'Đổi sang thiên lôi sét tím đánh xuống mạnh hơn'],
            ['🗡️ Kiếm khí đỏ', 'Đổi thành kiếm khí chém ngang màu đỏ rực'],
            ['🔮 Trận pháp xanh', 'Đổi sang vòng trận pháp ma thuật màu xanh dương lớn hơn'],
            ['💥 Nổ lửa lớn', 'Đổi sang vụ nổ lửa xung kích lớn hơn'],
            ['💻 Bảng code cam', 'Vẽ hiệu ứng vòng tròn code terminal neon màu cam phát sáng'],
          ]) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'btn btn-sm';
            chip.style.cssText = 'font-size:10.5px;padding:2px 6px;';
            chip.textContent = lbl;
            chip.onclick = () => { ta.value = txt; };
            chips.append(chip);
          }

          const provSel = document.createElement('select');
          provSel.style.fontSize = '11.5px';
          provSel.innerHTML = `
            <option value="gemini_web">AI Vẽ bằng Gemini Web Free (0đ)</option>
            <option value="gemini_api">AI Vẽ bằng Gemini Image API (gemini-3.1-flash-image)</option>
          `;

          const actRow = document.createElement('div');
          actRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';

          const smartBtn = document.createElement('button');
          smartBtn.type = 'button';
          smartBtn.className = 'btn btn-sm';
          smartBtn.style.cssText = 'border-color:#38bdf8;color:#7dd3fc;';
          smartBtn.textContent = '🧠 Phân tích & Đổi VFX chuẩn';
          smartBtn.onclick = async () => {
            const instruction = ta.value.trim();
            if (!instruction) {
              toast('Hãy nhập mô tả hiệu ứng bạn muốn đổi', 'error');
              return;
            }
            smartBtn.disabled = true;
            smartBtn.textContent = '⏳ Đang phân tích…';
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/vfx-edit`, {
              slotKey: slot.slotKey,
              instruction,
              mode: 'smart_remap',
            });
            smartBtn.disabled = false;
            smartBtn.textContent = '🧠 Phân tích & Đổi VFX chuẩn';
            if (out?.ok) {
              toast(
                `✅ ${out.analysis?.reasonVi || 'Đã cập nhật VFX!'}${typeof out.replacedScenesCount === 'number' ? ` (${out.replacedScenesCount} cảnh)` : ''}`,
                'ok',
              );
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'Phân tích đổi VFX thất bại', 'error');
            }
          };

          const genBtn = document.createElement('button');
          genBtn.type = 'button';
          genBtn.className = 'btn btn-sm primary';
          genBtn.textContent = '✨ AI Vẽ Texture VFX mới';
          genBtn.onclick = async () => {
            const instruction = ta.value.trim();
            if (!instruction) {
              toast('Hãy nhập mô tả VFX bạn muốn AI vẽ', 'error');
              return;
            }
            genBtn.disabled = true;
            genBtn.textContent = '⏳ Đang vẽ VFX mới…';
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/vfx-edit`, {
              slotKey: slot.slotKey,
              instruction,
              mode: 'generate_texture',
              provider: provSel.value,
              saveToVault: true,
            });
            genBtn.disabled = false;
            genBtn.textContent = '✨ AI Vẽ Texture VFX mới';
            if (out?.ok) {
              toast(`✨ Đã tạo & gắn VFX mới cho ${slot.label}!`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'AI vẽ VFX thất bại', 'error');
            }
          };

          actRow.append(smartBtn, genBtn);
          drawer.append(hint, ta, chips, provSel, actRow);
        };

        btnRow.append(appBtn, previewBtn, editVfxBtn, pickBtn);
        if (imgUrl || slot.vfxTint) {
          const resetBtn = document.createElement('button');
          resetBtn.type = 'button';
          resetBtn.className = 'btn btn-sm';
          resetBtn.textContent = '↺ Mặc định CC0';
          resetBtn.onclick = async () => {
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
              slotKey: slot.slotKey,
              resetVfxDefault: true,
            });
            if (out?.ok) {
              toast(`Đã khôi phục hiệu ứng CC0 mặc định cho ${slot.label}`, 'ok');
              await renderDeck(false);
              onMutated?.();
            }
          };
          btnRow.append(resetBtn);
        }
        card.append(btnRow, drawer);
      } else {
        const aiBtn = document.createElement('button');
        aiBtn.type = 'button';
        aiBtn.className = 'btn btn-sm primary';
        aiBtn.setAttribute('aria-expanded', 'false');
        aiBtn.textContent = imgUrl ? '✏️ Sửa / ✨ AI Vẽ lại' : '✏️ Sửa / ✨ AI Tạo mới';

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-sm';
        saveBtn.textContent = '💾 Lưu Kho Chung';

        aiBtn.onclick = () => {
          const isAlreadyAiDrawer = !drawer.hidden && drawer.dataset.mode === 'ai-edit';
          if (isAlreadyAiDrawer) {
            drawer.hidden = true;
            drawer.dataset.mode = '';
            aiBtn.setAttribute('aria-expanded', 'false');
            return;
          }
          drawer.hidden = false;
          drawer.dataset.mode = 'ai-edit';
          aiBtn.setAttribute('aria-expanded', 'true');
          drawer.replaceChildren();

          const uid = `${slot.slotKey.replace(/[^a-z0-9_-]/gi, '_')}_${Math.random().toString(36).slice(2, 6)}`;
          const originalPrompt = slot.suggestedPrompt || slot.description || '';
          let promptSyncedWithNotes = false;

          const form = document.createElement('form');
          form.className = 'cd-ai-form';

          // Header bar
          const head = document.createElement('div');
          head.className = 'cd-ai-head';
          const title = document.createElement('strong');
          title.className = 'cd-ai-title';
          title.textContent = imgUrl ? '✨ Chỉnh sửa & Vẽ lại bằng AI' : '✨ Tạo hình mới bằng AI';
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'cd-ai-close';
          closeBtn.setAttribute('aria-label', 'Đóng khung chỉnh sửa AI');
          closeBtn.textContent = '✕';
          closeBtn.onclick = () => {
            drawer.hidden = true;
            drawer.dataset.mode = '';
            aiBtn.setAttribute('aria-expanded', 'false');
          };
          head.append(title, closeBtn);
          form.append(head);

          if (manifest.storyChatUrl) {
            const threadNote = document.createElement('div');
            threadNote.className = 'cd-ai-thread-pill';
            threadNote.textContent = '📖 Đang nối tiếp đúng luồng Story Bible Gemini Web của tập này';
            form.append(threadNote);
          }

          // STEP 1: Natural Vietnamese edit instruction + AI Rewrite button
          const step1 = document.createElement('div');
          step1.className = 'cd-ai-step';

          const step1Lbl = document.createElement('label');
          step1Lbl.className = 'cd-ai-lbl';
          step1Lbl.htmlFor = `cd-note-${uid}`;
          step1Lbl.innerHTML = `<span>1. Bạn muốn AI sửa gì?</span> <span class="cd-ai-tag">Tiếng Việt</span>`;

          const notesTa = document.createElement('textarea');
          notesTa.id = `cd-note-${uid}`;
          notesTa.name = 'editNotes';
          notesTa.className = 'cd-ai-textarea';
          notesTa.rows = 2;
          notesTa.placeholder =
            slot.slotType === 'background' || slot.slotType === 'mural'
              ? 'VD: đổi sang buổi tối đèn neon ấm, thêm cây xanh, bỏ vật cản giữa khung…'
              : 'VD: đổi áo khoác sang màu đỏ, thêm kính râm, cười tự tin hơn, cầm tách cà phê…';
          notesTa.value = slot.editNotes || '';

          const chipList =
            slot.slotType === 'background' || slot.slotType === 'mural'
              ? [
                  ['+ Sáng rực rỡ', 'ánh sáng ban ngày rực rỡ, màu sắc tươi hơn'],
                  ['+ Kịch tính tối', 'ánh sáng kịch tính, tương phản cao hơn'],
                  ['+ Thêm chi tiết', 'thêm chi tiết bối cảnh sinh động nhưng vẫn thoáng ở giữa'],
                ]
              : [
                  ['+ Áo màu nổi', 'đổi màu trang phục nổi bật, tương phản rõ hơn'],
                  ['+ Cười tự tin', 'biểu cảm cười tự tin, mắt sáng thân thiện'],
                  ['+ Góc chính diện', 'dáng đứng toàn thân chính diện, tay thả tự nhiên'],
                  ['+ Cầm đạo cụ', 'tay cầm đạo cụ phù hợp bối cảnh'],
                ];
          const chipsRow = document.createElement('div');
          chipsRow.className = 'cd-ai-chips';
          for (const [chipLabel, chipText] of chipList) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'cd-ai-chip';
            chip.textContent = chipLabel;
            chip.onclick = () => {
              const cur = notesTa.value.trim();
              notesTa.value = cur ? `${cur}, ${chipText}` : chipText;
              promptSyncedWithNotes = false;
              updateStatusHint();
              notesTa.focus();
            };
            chipsRow.append(chip);
          }

          const rewriteRow = document.createElement('div');
          rewriteRow.className = 'cd-ai-rewrite-row';
          const rewriteBtn = document.createElement('button');
          rewriteBtn.type = 'button';
          rewriteBtn.className = 'btn btn-sm cd-ai-rewrite-btn';
          rewriteBtn.textContent = '🪄 AI viết lại Prompt';
          const rewriteTip = document.createElement('span');
          rewriteTip.className = 'cd-ai-subhint';
          rewriteTip.textContent = 'Tự dịch ý bạn thành Prompt chuẩn gửi Gemini Web';
          rewriteRow.append(rewriteBtn, rewriteTip);

          step1.append(step1Lbl, notesTa, chipsRow, rewriteRow);

          // STEP 2: Final English prompt sent to Gemini Web / Image AI
          const step2 = document.createElement('div');
          step2.className = 'cd-ai-step';

          const step2Head = document.createElement('div');
          step2Head.className = 'cd-ai-lbl-row';
          const step2Lbl = document.createElement('label');
          step2Lbl.className = 'cd-ai-lbl';
          step2Lbl.htmlFor = `cd-prompt-${uid}`;
          step2Lbl.innerHTML = `<span>2. Prompt gửi cho AI vẽ ảnh</span> <span class="cd-ai-tag is-en">Tiếng Anh · sửa tay được</span>`;

          const resetPromptBtn = document.createElement('button');
          resetPromptBtn.type = 'button';
          resetPromptBtn.className = 'cd-ai-reset';
          resetPromptBtn.textContent = '↺ Khôi phục gốc';
          resetPromptBtn.hidden = true;
          step2Head.append(step2Lbl, resetPromptBtn);

          const ta = document.createElement('textarea');
          ta.id = `cd-prompt-${uid}`;
          ta.name = 'prompt';
          ta.className = 'cd-ai-textarea cd-ai-prompt';
          ta.rows = 4;
          ta.required = true;
          ta.value = originalPrompt;

          const statusLine = document.createElement('div');
          statusLine.className = 'cd-ai-status';
          statusLine.setAttribute('role', 'status');
          statusLine.setAttribute('aria-live', 'polite');

          const updateStatusHint = (customMsg, tone) => {
            resetPromptBtn.hidden = ta.value.trim() === originalPrompt.trim();
            if (customMsg) {
              statusLine.textContent = customMsg;
              statusLine.dataset.tone = tone || 'info';
              statusLine.hidden = false;
              return;
            }
            const hasNotes = Boolean(notesTa.value.trim());
            if (hasNotes && !promptSyncedWithNotes) {
              statusLine.textContent =
                '💡 Bấm "🪄 AI viết lại Prompt" để xem trước prompt mới, hoặc bấm "🚀 Vẽ lại" để AI tự ghép luôn.';
              statusLine.dataset.tone = 'warn';
              statusLine.hidden = false;
            } else {
              statusLine.textContent = '';
              statusLine.hidden = true;
            }
          };

          resetPromptBtn.onclick = () => {
            ta.value = originalPrompt;
            promptSyncedWithNotes = false;
            updateStatusHint('↺ Đã khôi phục prompt gốc ban đầu.', 'info');
          };

          notesTa.addEventListener('input', () => {
            promptSyncedWithNotes = false;
            updateStatusHint();
          });
          ta.addEventListener('input', () => {
            resetPromptBtn.hidden = ta.value.trim() === originalPrompt.trim();
          });

          const runRewritePrompt = async () => {
            const instruction = notesTa.value.trim();
            if (!instruction) {
              toast('Hãy nhập yêu cầu sửa ở bước 1 trước (VD: đổi áo sang màu đỏ)', 'error');
              notesTa.focus();
              return;
            }
            rewriteBtn.disabled = true;
            goBtn.disabled = true;
            rewriteBtn.textContent = '⏳ AI đang viết lại Prompt…';
            updateStatusHint('⏳ Đang nhờ AI cập nhật Prompt chuẩn cho Gemini Web…', 'info');
            try {
              const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/rewrite-prompt`, {
                slotKey: slot.slotKey,
                instruction,
                currentPrompt: ta.value.trim() || originalPrompt,
              });
              if (out?.ok && out.rewrittenPrompt) {
                ta.value = out.rewrittenPrompt;
                promptSyncedWithNotes = true;
                ta.classList.remove('cd-ai-flash');
                void ta.offsetWidth;
                ta.classList.add('cd-ai-flash');
                const via = out.modelUsed ? ` (${out.modelUsed})` : '';
                updateStatusHint(`✅ ${out.summaryVi || 'Đã cập nhật Prompt mới'}${via} — kiểm tra rồi bấm vẽ lại!`, 'ok');
                toast(`🪄 AI đã viết lại Prompt cho ${slot.label}!`, 'ok');
              } else {
                updateStatusHint(`❌ ${out?.error || 'Không viết lại được Prompt'}`, 'error');
                toast(out?.error || 'AI viết lại Prompt thất bại', 'error');
              }
            } finally {
              rewriteBtn.disabled = false;
              goBtn.disabled = false;
              rewriteBtn.textContent = '🪄 AI viết lại Prompt';
            }
          };

          rewriteBtn.onclick = runRewritePrompt;
          notesTa.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
              e.preventDefault();
              void runRewritePrompt();
            }
          });

          step2.append(step2Head, ta, statusLine);

          // Options: provider + saveToVault (+ optional Vietnamese display label for Shadiao only)
          const optsBox = document.createElement('div');
          optsBox.className = 'cd-ai-opts';

          const provField = document.createElement('div');
          provField.className = 'cd-ai-field';
          const provLbl = document.createElement('label');
          provLbl.className = 'cd-ai-lbl-sm';
          provLbl.htmlFor = `cd-prov-${uid}`;
          provLbl.textContent = 'Công cụ vẽ ảnh';
          const provSel = document.createElement('select');
          provSel.id = `cd-prov-${uid}`;
          provSel.name = 'provider';
          provSel.className = 'cd-ai-select';
          provSel.innerHTML = isThreeJs
            ? `<option value="gemini_web">Gemini Web Free (1-Thread Story Bible · 0đ)</option>`
            : `
              <option value="gemini_web">Gemini Web Free (Nano Banana 2 · 0đ)</option>
              <option value="gemini_api">Gemini Image API (gemini-3.1-flash-image)</option>
            `;
          provField.append(provLbl, provSel);

          const saveChkWrap = document.createElement('div');
          saveChkWrap.className = 'cd-ai-check';
          const saveChk = document.createElement('input');
          saveChk.type = 'checkbox';
          saveChk.id = `cd-save-${uid}`;
          saveChk.name = 'saveToVault';
          saveChk.checked = true;
          const saveChkLbl = document.createElement('label');
          saveChkLbl.htmlFor = `cd-save-${uid}`;
          saveChkLbl.textContent = 'Tự lưu ảnh AI vào Kho Tài Nguyên Chung';
          saveChkWrap.append(saveChk, saveChkLbl);

          optsBox.append(provField, saveChkWrap);

          let descInp = null;
          if (!isThreeJs) {
            const moreDet = document.createElement('details');
            moreDet.className = 'cd-ai-more';
            const moreSum = document.createElement('summary');
            moreSum.textContent = '📝 Sửa mô tả hiển thị tiếng Việt (tùy chọn)';
            const descField = document.createElement('div');
            descField.className = 'cd-ai-field';
            descField.style.marginTop = '6px';
            const descLbl = document.createElement('label');
            descLbl.className = 'cd-ai-lbl-sm';
            descLbl.htmlFor = `cd-desc-${uid}`;
            descLbl.textContent = 'Mô tả hiển thị trên thẻ';
            descInp = document.createElement('input');
            descInp.type = 'text';
            descInp.id = `cd-desc-${uid}`;
            descInp.name = 'description';
            descInp.className = 'cd-ai-input';
            descInp.placeholder = 'Mô tả ngắn tiếng Việt hiển thị trên thẻ Casting Deck';
            descInp.value = slot.description || '';
            descField.append(descLbl, descInp);
            moreDet.append(moreSum, descField);
            optsBox.append(moreDet);
          }

          // Action Row
          const drawActRow = document.createElement('div');
          drawActRow.className = 'cd-ai-actions';

          const saveManualBtn = document.createElement('button');
          saveManualBtn.type = 'button';
          saveManualBtn.className = 'btn btn-sm';
          saveManualBtn.textContent = '💾 Lưu Prompt';
          saveManualBtn.onclick = async () => {
            saveManualBtn.disabled = true;
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
              slotKey: slot.slotKey,
              ...(descInp ? { description: descInp.value.trim() } : {}),
              suggestedPrompt: ta.value.trim(),
            });
            saveManualBtn.disabled = false;
            if (out?.ok) {
              toast(`✅ Đã lưu prompt cho ${slot.label}`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'Lưu prompt thất bại', 'error');
            }
          };

          const goBtn = document.createElement('button');
          goBtn.type = 'submit';
          goBtn.className = 'btn btn-sm primary';
          goBtn.textContent = imgUrl ? '🚀 Vẽ lại bằng AI' : '🚀 Tạo ảnh bằng AI';

          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const promptVal = ta.value.trim();
            const notesVal = notesTa.value.trim();
            if (!promptVal && !notesVal) {
              toast('Hãy nhập yêu cầu sửa hoặc Prompt trước khi vẽ', 'error');
              notesTa.focus();
              return;
            }
            goBtn.disabled = true;
            rewriteBtn.disabled = true;
            saveManualBtn.disabled = true;
            goBtn.textContent =
              notesVal && !promptSyncedWithNotes
                ? '⏳ Đang ghép ý + gửi Gemini vẽ lại…'
                : '⏳ Đang gửi Gemini vẽ lại + tách nền…';
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/generate`, {
              slotKey: slot.slotKey,
              prompt: promptVal,
              editNotes: notesVal,
              autoRewriteIfNotes: Boolean(notesVal && !promptSyncedWithNotes),
              provider: provSel.value,
              remixFromCurrent: Boolean(imgUrl),
              saveToVault: saveChk.checked,
            });
            goBtn.disabled = false;
            rewriteBtn.disabled = false;
            saveManualBtn.disabled = false;
            goBtn.textContent = imgUrl ? '🚀 Vẽ lại bằng AI' : '🚀 Tạo ảnh bằng AI';
            if (out?.ok) {
              toast(`AI đã vẽ lại ${slot.label}${out.cutoutApplied ? ' (đã tách nền Apple Vision)' : ''}!`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'AI tạo ảnh thất bại', 'error');
            }
          });

          drawActRow.append(saveManualBtn, goBtn);
          form.append(step1, step2, optsBox, drawActRow);
          drawer.append(form);
          updateStatusHint();
          notesTa.focus();
        };

        saveBtn.onclick = async () => {
          if (isThreeJs) {
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
              slotKey: slot.slotKey,
              saveCurrentToVault: true,
            });
            if (out?.ok) {
              toast(`💾 Đã lưu "${slot.label}" vào Kho 3D Chung (3d_char_vault)!`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'Lưu Kho 3D thất bại', 'error');
            }
            return;
          }
          const out = await post('/api/shadiao/vault/save', {
            name: slot.label,
            category: slot.slotType,
            genres: [slot.genre],
            description: slot.description,
            tags: [slot.genre, slot.id, slot.label],
            sourceFilePath: slot.selectedFilePath || `procedural://${slot.id}`,
          });
          if (out?.ok) toast(`Đã lưu "${slot.label}" vào Kho Tài Nguyên Chung!`, 'ok');
          else toast(out?.error || 'Lưu Kho thất bại', 'error');
        };

        btnRow.append(appBtn, pickBtn, aiBtn, saveBtn);
        card.append(btnRow, drawer);
      }

      grid.append(card);
    }

    body.append(grid);

    // Per-Scene Storyboard, Bear Face & VFX Inspector (pre-render human review — Shadiao Bear only)
    if (!isThreeJs && scenesList.length > 0) {
      const sbDet = document.createElement('details');
      sbDet.className = 'ep-ed-collapse';
      sbDet.style.marginTop = '12px';
      sbDet.open = !castingConfirmed;

      const sbSum = document.createElement('summary');
      sbSum.textContent = `🎞️ Kiểm tra Biểu cảm & Chiêu thức từng cảnh (${scenesList.length} cảnh · Sửa Mặt Gấu / Stills QA)`;
      sbDet.append(sbSum);

      const sbBody = document.createElement('div');
      sbBody.style.cssText = 'padding:10px;display:flex;flex-direction:column;gap:8px;';

      // Quick Stills QA Preview + Rerender button
      const stillsRow = document.createElement('div');
      stillsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;';
      const rerenderBtn = document.createElement('button');
      rerenderBtn.type = 'button';
      rerenderBtn.className = 'btn btn-sm';
      rerenderBtn.textContent = '📸 Chụp lại Stills QA (sau khi chỉnh Mặt/VFX)';
      stillsRow.innerHTML = stillsExists
        ? `<a href="/media/output/${encodeURIComponent(episode.id)}/stills_qa.jpg?t=${Date.now()}" target="_blank" class="btn btn-sm">🔍 Mở ảnh Stills QA hiện tại</a>`
        : '<span class="hint">Chưa có ảnh stills_qa.jpg</span>';
      rerenderBtn.onclick = async () => {
        rerenderBtn.disabled = true;
        rerenderBtn.textContent = '⏳ Đang chụp lại Stills QA…';
        const firstId = scenesList[0]?.id ?? 1;
        const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/update-scene`, {
          sceneId: firstId,
          rerenderStills: true,
        });
        rerenderBtn.disabled = false;
        rerenderBtn.textContent = '📸 Chụp lại Stills QA (sau khi chỉnh Mặt/VFX)';
        if (out?.ok && out.stillsOk) {
          toast('Đã chụp xong Stills QA mới!', 'ok');
          await renderDeck(false);
          onMutated?.();
        } else {
          toast(out?.error || 'Chụp Stills QA chưa thành công', 'error');
        }
      };
      stillsRow.append(rerenderBtn);
      sbBody.append(stillsRow);

      if (stillsExists) {
        const qaImg = document.createElement('img');
        qaImg.src = `/media/output/${encodeURIComponent(episode.id)}/stills_qa.jpg?t=${Date.now()}`;
        qaImg.style.cssText = 'width:100%;max-height:320px;object-fit:contain;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:#020617;';
        sbBody.append(qaImg);
      }

      const bgSlotsList = manifest.slots.filter((s) => s.slotType === 'background');
      for (const sc of scenesList) {
        const row = document.createElement('div');
        row.className = 'ep-ed-card';
        row.style.cssText =
          'padding:8px 10px;display:flex;flex-direction:column;gap:6px;' +
          (sc.approved ? 'border-color:rgba(34,197,94,.45);' : '');
        const vfxBadges = (sc.vfx || []).map((v) => `<code>${v}</code>`).join(' ');
        const headerDiv = document.createElement('div');
        headerDiv.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;font-size:12px;';
        headerDiv.innerHTML = `<div><strong>#S${sc.id}</strong> <span class="pill" style="font-size:10.5px">${sc.camera || 'medium'}</span> ${vfxBadges || '<span style="opacity:.6">no-vfx</span>'}${sc.customVfxCount ? ` <span class="pill" style="font-size:10.5px">+${sc.customVfxCount} overlay</span>` : ''}</div>`;

        const rightMeta = document.createElement('div');
        rightMeta.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11px;';
        if (bgSlotsList.length > 0) {
          const bgSel = document.createElement('select');
          bgSel.style.fontSize = '11px';
          bgSlotsList.forEach((b) => {
            const o = document.createElement('option');
            o.value = b.id;
            o.textContent = `🏞 ${b.label}`;
            if (b.id === sc.bgId) o.selected = true;
            bgSel.append(o);
          });
          bgSel.onchange = async () => {
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/update-scene`, {
              sceneId: sc.id,
              bgId: bgSel.value,
            });
            if (out?.ok) toast(`Đã đổi bối cảnh #S${sc.id}`, 'ok');
          };
          rightMeta.append(bgSel);
        }
        const spkSpan = document.createElement('span');
        spkSpan.style.opacity = '0.78';
        spkSpan.textContent = `🎙 ${sc.dialogueActor || sc.speaker || 'narrator'}`;
        const scAppBtn = document.createElement('button');
        scAppBtn.type = 'button';
        scAppBtn.className = 'btn btn-sm';
        scAppBtn.style.cssText = sc.approved
          ? 'padding:2px 8px;font-size:11px;background:rgba(22,163,74,.25);border-color:#22c55e;color:#86efac;'
          : 'padding:2px 8px;font-size:11px;';
        scAppBtn.textContent = sc.approved ? '✅ Đã duyệt cảnh' : '☐ Duyệt cảnh';
        scAppBtn.onclick = async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/approve`, {
            sceneId: sc.id,
            approved: !sc.approved,
          });
          if (out?.ok) {
            await renderDeck(false);
            onMutated?.();
          }
        };
        rightMeta.append(spkSpan, scAppBtn);
        headerDiv.append(rightMeta);

        const lineEl = document.createElement('div');
        lineEl.style.cssText = 'font-size:12px;color:#cbd5e1;';
        lineEl.textContent = `"${sc.narration}"`;
        row.append(headerDiv, lineEl);

        if (Array.isArray(sc.actors) && sc.actors.length > 0) {
          const actorsWrap = document.createElement('div');
          actorsWrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;';
          for (const actor of sc.actors) {
            const box = document.createElement('div');
            box.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:6px;background:rgba(15,23,42,.5);font-size:11.5px;';
            const nameSpan = document.createElement('span');
            nameSpan.style.cssText = 'font-weight:600;min-width:72px;';
            nameSpan.textContent = `${actor.name} (${actor.action})`;

            const fpSel = document.createElement('select');
            fpSel.style.cssText = 'font-size:11.5px;flex:1;min-width:120px;';
            const autoOpt = document.createElement('option');
            autoOpt.value = '';
            autoOpt.textContent = `Tự động (${actor.emotion})`;
            fpSel.append(autoOpt);
            for (const fp of facePresets) {
              const o = document.createElement('option');
              o.value = fp.id;
              o.textContent = `${fp.viLabel}${fp.modernOnly ? ' [Modern]' : ''}`;
              fpSel.append(o);
            }
            fpSel.value = actor.facePreset || '';

            const flipLbl = document.createElement('label');
            flipLbl.style.cssText = 'display:flex;align-items:center;gap:3px;cursor:pointer;white-space:nowrap;';
            const flipChk = document.createElement('input');
            flipChk.type = 'checkbox';
            flipChk.checked = Boolean(actor.bearFlip);
            flipLbl.append(flipChk, 'Lật Gấu');

            const saveActorChange = async () => {
              const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/update-scene`, {
                sceneId: sc.id,
                actors: [{ id: actor.id, facePreset: fpSel.value, bearFlip: flipChk.checked }],
              });
              if (out?.ok) toast(`Đã cập nhật #S${sc.id} (${actor.name})`, 'ok');
              else toast(out?.error || 'Lưu thất bại', 'error');
            };
            fpSel.onchange = saveActorChange;
            flipChk.onchange = saveActorChange;

            box.append(nameSpan, fpSel, flipLbl);
            actorsWrap.append(box);
          }
          row.append(actorsWrap);
        }
        sbBody.append(row);
      }

      sbDet.append(sbBody);
      body.append(sbDet);
    }
  }

  await renderDeck(false);
}
