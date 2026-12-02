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
  const clean = String(filePath).replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.startsWith('workspace/assets/shadiao_vault/')) {
    return `/media/shadiao-vault/${clean.slice('workspace/assets/shadiao_vault/'.length)}`;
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
    bannerText.innerHTML = castingConfirmed
      ? '<strong>✅ Đã duyệt Nhân vật, Bối cảnh & Chiêu thức.</strong> Bạn vẫn có thể đổi tài nguyên/Mặt Gấu rồi bấm Render lại bất kỳ lúc nào.'
      : '<strong>👀 Bước 2 — Duyệt Assets trước khi Tạo Video:</strong> Kiểm tra AI đã chọn <em>Tái dùng Kho</em> hay <em>Tạo mới</em> từng Nhân vật/Bối cảnh & tinh chỉnh Mặt Gấu từng cảnh, rồi bấm nút xanh để tạo Video.';

    const confirmBtnTop = document.createElement('button');
    confirmBtnTop.type = 'button';
    confirmBtnTop.className = 'btn btn-sm primary';
    confirmBtnTop.style.cssText = 'background:#16a34a;border-color:#22c55e;color:#fff;font-weight:700;padding:7px 14px;';
    confirmBtnTop.textContent = castingConfirmed ? '🎬 Render Video (MP4) ngay' : '✅ Duyệt Assets & Tạo Video (Next → Render MP4)';
    confirmBtnTop.onclick = async () => {
      confirmBtnTop.disabled = true;
      confirmBtnTop.textContent = '⏳ Đang gửi lệnh Render MP4…';
      const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/confirm`, {
        triggerRender: true,
      });
      if (out?.ok) {
        const jobId = out.resumedJobId || out.enqueuedJobId || '';
        toast(
          jobId
            ? '✅ Đã duyệt Assets! Đang chuyển sang Render Video & Master -14 LUFS…'
            : '✅ Đã duyệt Assets!',
          'ok',
        );
        window.dispatchEvent(new CustomEvent('studio:shadiao-approved', { detail: { episodeId: episode.id, jobId } }));
        await renderDeck(false);
        onMutated?.();
      } else {
        confirmBtnTop.disabled = false;
        confirmBtnTop.textContent = castingConfirmed ? '🎬 Render Video (MP4) ngay' : '✅ Duyệt Assets & Tạo Video (Next → Render MP4)';
        toast(out?.error || 'Duyệt Assets thất bại', 'error');
      }
    };
    banner.append(bannerText, confirmBtnTop);
    body.append(banner);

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
      head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
      const typeIcon = slot.slotType === 'character' ? '🧑' : slot.slotType === 'background' ? '🏞️' : '⚔️';
      head.innerHTML = `
        <strong style="font-size:13px">${typeIcon} ${slot.label}</strong>
        <span class="pill" style="font-size:11px">${badge.text}</span>
      `;
      card.append(head);

      // Preview box
      const prev = document.createElement('div');
      prev.style.cssText =
        'height:124px;border-radius:8px;background:#0f172a;border:1px solid rgba(148,163,184,.2);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;';
      if (imgUrl) {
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

      // Character quick controls: FaceStyle + Voice
      if (slot.slotType === 'character') {
        const row = document.createElement('div');
        row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;';

        const faceSel = document.createElement('select');
        faceSel.style.fontSize = '12px';
        for (const [v, lbl] of [
          ['hybrid_flip', 'Mặt: Hybrid Lật'],
          ['full_bear', 'Mặt: 100% Gấu'],
          ['full_chibi', 'Mặt: 100% Anime'],
        ]) {
          const o = document.createElement('option');
          o.value = v; o.textContent = lbl;
          faceSel.append(o);
        }
        faceSel.value = slot.faceStyle || manifest.faceStyle || 'hybrid_flip';
        faceSel.onchange = async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
            slotKey: slot.slotKey,
            faceStyle: faceSel.value,
          });
          if (out?.ok) toast(`Đã đổi gu mặt cho ${slot.label}`, 'ok');
        };

        const voiceSel = document.createElement('select');
        voiceSel.style.fontSize = '12px';
        const voices = overview?.voicesByLang?.vi || ['Minh Đức', 'Hải Đăng', 'Quốc Bảo', 'Ngọc Huyền', 'Thu Hà'];
        voices.forEach((v) => {
          const o = document.createElement('option');
          o.value = v; o.textContent = `🎙 ${v}`;
          voiceSel.append(o);
        });
        if (slot.voiceId) voiceSel.value = slot.voiceId;
        voiceSel.onchange = async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/select`, {
            slotKey: slot.slotKey,
            voiceId: voiceSel.value,
          });
          if (out?.ok) toast(`Đã đổi giọng đọc cho ${slot.label}`, 'ok');
        };

        row.append(faceSel, voiceSel);
        card.append(row);
      }

      // Action buttons for Character & Background slots
      if (slot.slotType !== 'vfx') {
        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;';

        // 1. Manual Vault Picker + Upload
        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn btn-sm';
        pickBtn.textContent = '📂 Chọn từ Kho / Upload';

        // 2. AI Generate / Img2Img Remix
        const aiBtn = document.createElement('button');
        aiBtn.type = 'button';
        aiBtn.className = 'btn btn-sm primary';
        aiBtn.textContent = imgUrl ? '✨ AI Biến tấu' : '✨ AI Tạo mới';

        // 3. Save current asset to Global Vault
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-sm';
        saveBtn.textContent = '💾 Lưu Kho Chung';

        const drawer = document.createElement('div');
        drawer.hidden = true;
        drawer.style.cssText = 'padding:8px;border-radius:8px;background:rgba(15,23,42,.55);border:1px solid rgba(148,163,184,.2);display:flex;flex-direction:column;gap:6px;';

        pickBtn.onclick = async () => {
          drawer.hidden = false;
          drawer.innerHTML = '<span class="hint">Đang mở Kho Tài Nguyên Chung…</span>';
          const vRes = await api(`/api/shadiao/vault?category=${encodeURIComponent(slot.slotType)}&genre=${encodeURIComponent(slot.genre)}`);
          const items = vRes?.items || [];
          drawer.replaceChildren();

          const sel = document.createElement('select');
          sel.style.fontSize = '12px';
          items.forEach((it) => {
            const o = document.createElement('option');
            o.value = it.id;
            o.textContent = `${it.name} [${it.source}]`;
            if (it.id === slot.selectedAssetId) o.selected = true;
            sel.append(o);
          });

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

          drawer.append(sel, applyBtn, upLbl, upInp);
        };

        aiBtn.onclick = () => {
          drawer.hidden = false;
          drawer.replaceChildren();
          const ta = document.createElement('textarea');
          ta.rows = 3;
          ta.style.fontSize = '12px';
          ta.value = slot.suggestedPrompt || slot.description;

          const provSel = document.createElement('select');
          provSel.style.fontSize = '12px';
          provSel.innerHTML = `
            <option value="gemini_web">Gemini Web Free (Nano Banana 2 · 0đ)</option>
            <option value="gemini_api">Gemini Image API (gemini-3.1-flash-image)</option>
          `;

          const saveChkLbl = document.createElement('label');
          saveChkLbl.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:12px;';
          const saveChk = document.createElement('input');
          saveChk.type = 'checkbox';
          saveChk.checked = true;
          saveChkLbl.append(saveChk, document.createTextNode('Tự lưu ảnh AI vào Kho Tài Nguyên Chung'));

          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'btn btn-sm primary';
          goBtn.textContent = '🚀 Bắt đầu AI tạo ảnh';
          goBtn.onclick = async () => {
            goBtn.disabled = true;
            goBtn.textContent = '⏳ Đang gọi AI + tách nền…';
            const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/casting-deck/generate`, {
              slotKey: slot.slotKey,
              prompt: ta.value.trim(),
              provider: provSel.value,
              remixFromCurrent: Boolean(imgUrl),
              saveToVault: saveChk.checked,
            });
            goBtn.disabled = false;
            goBtn.textContent = '🚀 Bắt đầu AI tạo ảnh';
            if (out?.ok) {
              toast(`AI đã tạo ảnh mới cho ${slot.label}${out.cutoutApplied ? ' (đã tách nền Apple Vision)' : ''}!`, 'ok');
              await renderDeck(false);
              onMutated?.();
            } else {
              toast(out?.error || 'AI tạo ảnh thất bại', 'error');
            }
          };

          drawer.append(ta, provSel, saveChkLbl, goBtn);
        };

        saveBtn.onclick = async () => {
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

        btnRow.append(pickBtn, aiBtn, saveBtn);
        card.append(btnRow, drawer);
      }

      grid.append(card);
    }

    body.append(grid);

    // Per-Scene Storyboard, Bear Face & VFX Inspector (pre-render human review)
    if (scenesList.length > 0) {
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

      for (const sc of scenesList) {
        const row = document.createElement('div');
        row.className = 'ep-ed-card';
        row.style.cssText = 'padding:8px 10px;display:flex;flex-direction:column;gap:6px;';
        const vfxBadges = (sc.vfx || []).map((v) => `<code>${v}</code>`).join(' ');
        const headerHtml = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;font-size:12px;">
          <div><strong>#S${sc.id}</strong> <span class="pill" style="font-size:10.5px">${sc.camera || 'medium'}</span> ${vfxBadges || '<span style="opacity:.6">no-vfx</span>'}${sc.customVfxCount ? ` <span class="pill" style="font-size:10.5px">+${sc.customVfxCount} overlay</span>` : ''}</div>
          <span style="opacity:.75;font-size:11px">🎙 ${sc.dialogueActor || sc.speaker || 'narrator'}</span>
        </div>`;
        const lineEl = document.createElement('div');
        lineEl.style.cssText = 'font-size:12px;color:#cbd5e1;';
        lineEl.textContent = `"${sc.narration}"`;
        row.innerHTML = headerHtml;
        row.append(lineEl);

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
