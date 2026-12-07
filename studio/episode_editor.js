// Universal Schema-Driven Episode Editor for Tab 3 (Manage & Render).
// Driven directly by `core/llm/engine_contracts.ts` (`overview.engineContracts`) so
// `threejs-2d3d`, `hyperframes-remotion`, `ai-video`, `shadiao-bear`, AND any future engine/format
// automatically inherit full editing + non-destructive `_v2` cloning + AI upgrade parity.
import { mountCastingDeck } from '/casting_deck.js';
import { mountShadiaoSeriesPanel } from '/series_manager.js';
import { buildRichVoiceSelect } from '/voice_picker_helper.js';

function getNested(obj, dotPath) {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = String(dotPath).split('.').filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function resolveCatalogOptions(catalogKey, overview, isEn) {
  if (!catalogKey || !overview) return [];
  switch (catalogKey) {
    case 'languages':
      return (overview.languages || [
        { id: 'vi', label: 'Tiếng Việt (VI)' },
        { id: 'en', label: 'English (EN)' },
      ]).map((l) => ({ value: l.id, label: l.label }));
    case 'worlds':
      return [
        { value: '', label: isEn ? '— Select 3D World —' : '— Chọn bối cảnh 3D —' },
        ...(overview.worlds || []).map((w) => ({ value: w, label: w })),
      ];
    case 'sfxTracks':
      return [
        { value: '', label: isEn ? '— None —' : '— Không dùng SFX —' },
        ...(overview.sfxTracks || []).map((s) => ({ value: s, label: s })),
      ];
    case 'motionThemes':
      return (overview.phase2?.themes || []).map((th) => ({ value: th, label: th }));
    case 'motionTemplates':
      return (overview.phase2?.templates || []).map((tpl) => ({ value: tpl, label: tpl }));
    case 'motionTransitions':
      return (overview.phase2?.transitions || []).map((tr) => ({ value: tr, label: tr }));
    case 'aiProviders':
      return (overview.phase3?.providers || []).map((p) => ({ value: p, label: p }));
    case 'aiVisualStyles':
      return (overview.phase3?.visualStyles || []).map((v) => ({ value: v.id, label: v.label || v.id }));
    case 'aiSubtitleStyles':
      return (overview.phase3?.subtitleStyles || []).map((s) => ({ value: s, label: s }));
    case 'aiContinuityModes':
      return (overview.phase3?.continuityModes || ['ingredients', 'chain_last_frame', 'first_last_frame', 'extend', 'independent']).map((m) => ({
        value: m,
        label: m,
      }));
    default:
      return [];
  }
}

function buildFieldControl(field, currentValue, overview, isEn) {
  const wrap = document.createElement('label');
  wrap.className = `ep-ed-field${field.wide ? ' is-wide' : ''}`;
  const titleSpan = document.createElement('span');
  titleSpan.className = 'ep-ed-lbl';
  titleSpan.textContent = isEn ? (field.labelEn || field.labelVi) : field.labelVi;

  if (field.type === 'boolean') {
    wrap.classList.add('is-check');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(currentValue);
    wrap.append(cb, titleSpan);
    return {
      el: wrap,
      readValue: () => cb.checked,
    };
  }

  wrap.append(titleSpan);
  let inputEl;

  if (field.type === 'select') {
    inputEl = document.createElement('select');
    const opts = Array.isArray(field.options) && field.options.length
      ? field.options.map((o) => ({ value: o.value, label: isEn ? (o.labelEn || o.labelVi) : o.labelVi }))
      : resolveCatalogOptions(field.catalogKey, overview, isEn);
    const curStr = currentValue == null ? '' : String(currentValue);
    const hasCur = opts.some((o) => o.value === curStr);
    if (curStr && !hasCur) {
      opts.unshift({ value: curStr, label: `${curStr} (custom)` });
    }
    opts.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      inputEl.append(opt);
    });
    inputEl.value = curStr;
    wrap.append(inputEl);
    if (field.hintVi || field.hintEn) {
      const h = document.createElement('span');
      h.className = 'hint';
      h.textContent = isEn ? (field.hintEn || field.hintVi) : (field.hintVi || field.hintEn);
      wrap.append(h);
    }
    return {
      el: wrap,
      readValue: () => inputEl.value,
    };
  }

  if (field.type === 'textarea') {
    inputEl = document.createElement('textarea');
    inputEl.rows = field.path === 'narration' || field.path === 'aiShot.prompt' ? 3 : 2;
    inputEl.value = currentValue == null ? '' : String(currentValue);
    if (field.placeholder) inputEl.placeholder = field.placeholder;
    wrap.append(inputEl);
    return {
      el: wrap,
      readValue: () => inputEl.value.trim(),
    };
  }

  if (field.type === 'json') {
    inputEl = document.createElement('textarea');
    inputEl.className = 'ep-ed-json';
    inputEl.rows = 4;
    inputEl.spellcheck = false;
    inputEl.value = currentValue && typeof currentValue === 'object'
      ? JSON.stringify(currentValue, null, 2)
      : '';
    wrap.append(inputEl);
    return {
      el: wrap,
      readValue: () => {
        const raw = inputEl.value.trim();
        if (!raw) return undefined;
        try {
          return JSON.parse(raw);
        } catch (err) {
          throw new Error(`JSON không hợp lệ tại "${field.path}": ${err.message}`);
        }
      },
    };
  }

  if (field.type === 'number') {
    inputEl = document.createElement('input');
    inputEl.type = 'number';
    if (field.min != null) inputEl.min = String(field.min);
    if (field.max != null) inputEl.max = String(field.max);
    if (field.step != null) inputEl.step = String(field.step);
    inputEl.value = currentValue == null ? '' : String(currentValue);
    wrap.append(inputEl);
    return {
      el: wrap,
      readValue: () => {
        const n = Number(inputEl.value);
        return Number.isFinite(n) && inputEl.value !== '' ? n : undefined;
      },
    };
  }

  inputEl = document.createElement('input');
  inputEl.type = 'text';
  inputEl.value = currentValue == null ? '' : String(currentValue);
  if (field.placeholder) inputEl.placeholder = field.placeholder;
  wrap.append(inputEl);
  return {
    el: wrap,
    readValue: () => inputEl.value.trim(),
  };
}

function getFallbackContract(engineId) {
  return {
    id: engineId || 'custom',
    version: '1.0',
    displayName: engineId || 'Custom Video',
    displayNameEn: engineId || 'Custom Video',
    icon: '🎞',
    manageEditor: {
      kind: 'script_studio',
      moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
      storageRoot: 'workspace/output',
      forkEndpoint: '/api/episodes/:id/clone',
      supportsAiUpgrade: true,
      allowRawJsonEdit: true,
      configFields: [
        { path: 'title', labelVi: 'Tiêu đề tập', labelEn: 'Episode Title', type: 'text', wide: true },
        { path: 'language', labelVi: 'Ngôn ngữ', labelEn: 'Language', type: 'select', catalogKey: 'languages' },
        { path: 'targetDurationSec', labelVi: 'Thời lượng mục tiêu (giây)', labelEn: 'Target Duration (sec)', type: 'number', min: 8, max: 1200, step: 1 },
      ],
      sceneFields: [
        { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text' },
        { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
        { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
      ],
    },
  };
}

export async function mountEpisodeEditor(container, episode, opts = {}) {
  if (!container || !episode) return;
  const {
    overview = null,
    isEn = false,
    post,
    toast = () => {},
    withButtonLoading = (_btn, _lbl, fn) => fn(),
    onSaved = () => {},
    onSaveAndValidate = () => {},
    onCloned = () => {},
    onClose = () => {},
  } = opts;

  container.replaceChildren();
  const loadingP = document.createElement('p');
  loadingP.className = 'hint';
  loadingP.textContent = isEn ? 'Loading episode script & contract…' : 'Đang tải kịch bản & cấu hình định dạng…';
  container.append(loadingP);

  let scriptRes;
  try {
    scriptRes = await fetch(`/api/episodes/${encodeURIComponent(episode.id)}/script`).then((r) => r.json());
  } catch (err) {
    container.replaceChildren();
    const errP = document.createElement('p');
    errP.className = 'hint';
    errP.textContent = `Không đọc được script.json: ${err.message}`;
    container.append(errP);
    return;
  }

  const sc = scriptRes?.script || (Array.isArray(scriptRes?.scenes) ? scriptRes : null);
  if (!sc) {
    container.replaceChildren();
    const errP = document.createElement('p');
    errP.className = 'hint';
    errP.textContent = scriptRes?.error || (isEn ? 'script.json not found for this episode.' : 'Tập này chưa có script.json để chỉnh sửa.');
    container.append(errP);
    return;
  }

  const contracts = Array.isArray(overview?.engineContracts) ? overview.engineContracts : [];
  const contract = contracts.find((c) => c.id === episode.engine) || getFallbackContract(episode.engine);
  const editorSpec = contract.manageEditor || getFallbackContract(episode.engine).manageEditor;
  const configFields = Array.isArray(editorSpec.configFields) && editorSpec.configFields.length
    ? editorSpec.configFields
    : getFallbackContract(episode.engine).manageEditor.configFields;
  const sceneFields = Array.isArray(editorSpec.sceneFields) && editorSpec.sceneFields.length
    ? editorSpec.sceneFields
    : getFallbackContract(episode.engine).manageEditor.sceneFields;

  let workingScenes = Array.isArray(sc.scenes) ? JSON.parse(JSON.stringify(sc.scenes)) : [];
  const castWasObject = Boolean(sc.cast && typeof sc.cast === 'object' && !Array.isArray(sc.cast));
  let workingCast = Array.isArray(sc.cast)
    ? JSON.parse(JSON.stringify(sc.cast))
    : castWasObject
      ? Object.entries(sc.cast).map(([cid, entry]) => ({ id: cid, ...(entry && typeof entry === 'object' ? JSON.parse(JSON.stringify(entry)) : {}) }))
      : null;
  let workingAnchors = Array.isArray(sc.ai?.anchors) ? JSON.parse(JSON.stringify(sc.ai.anchors)) : null;

  container.replaceChildren();
  const root = document.createElement('div');
  root.className = 'ep-universal-editor';

  // 1. Collapsible Config Section (Always open by default)
  const cfgDet = document.createElement('details');
  cfgDet.className = 'ep-ed-collapse';
  cfgDet.open = true;
  const cfgSum = document.createElement('summary');
  cfgSum.textContent = isEn
    ? `⚙️ Format Settings & Metadata (${contract.displayNameEn || contract.displayName} v${contract.version})`
    : `⚙️ Cấu hình định dạng & Thông số tập (${contract.displayName} v${contract.version})`;
  cfgDet.append(cfgSum);

  const cfgGrid = document.createElement('div');
  cfgGrid.className = 'ep-ed-grid';
  const configBindings = [];
  configFields.forEach((field) => {
    const curVal = getNested(sc, field.path);
    const ctrl = buildFieldControl(field, curVal, overview, isEn);
    configBindings.push({ field, readValue: ctrl.readValue });
    cfgGrid.append(ctrl.el);
  });
  cfgDet.append(cfgGrid);
  root.append(cfgDet);

  // 1.5 Pre-Render Asset Casting Deck for BOTH `shadiao-bear` AND `threejs-2d3d` (+ Series Bible for Shadiao Bear)
  if (episode.engine === 'shadiao-bear' || episode.engine === 'threejs-2d3d') {
    const deckHost = document.createElement('div');
    root.append(deckHost);
    mountCastingDeck(deckHost, episode, {
      api,
      post,
      toast,
      overview,
      onMutated: () => onEpisodeUpdated?.(episode.id),
    });

    if (episode.engine === 'shadiao-bear') {
      const seriesHost = document.createElement('div');
      root.append(seriesHost);
      mountShadiaoSeriesPanel(seriesHost, episode, {
        onChanged: () => onEpisodeUpdated?.(episode.id),
      });
    }
  }

  // 2. Optional Cast Editor (3D / character-based formats)
  let castRowsState = [];
  if (workingCast && workingCast.length > 0) {
    const castDet = document.createElement('details');
    castDet.className = 'ep-ed-collapse';
    castDet.open = !episode.hasFinalMp4 && workingCast.length <= 5;
    const castSum = document.createElement('summary');
    castSum.textContent = isEn
      ? `🎭 Character Cast (${workingCast.length})`
      : `🎭 Dàn nhân vật (${workingCast.length} nhân vật)`;
    castDet.append(castSum);

    const castList = document.createElement('div');
    castList.className = 'ep-ed-sublist';
    workingCast.forEach((ch, idx) => {
      const card = document.createElement('div');
      card.className = 'ep-ed-card';
      const grid = document.createElement('div');
      grid.className = 'ep-ed-grid';
      const mkInp = (lbl, key, val) => {
        const l = document.createElement('label');
        l.className = 'ep-ed-field';
        l.innerHTML = `<span class="ep-ed-lbl">${lbl}</span>`;
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = val == null ? '' : String(val);
        l.append(inp);
        return { l, inp, key };
      };
      const fName = mkInp(isEn ? 'Name / Role' : 'Tên / Vai trò', 'name', ch.name || ch.role || ch.id || `Char ${idx + 1}`);
      const charSample = (workingScenes || []).find((sc) => sc.speaker === ch.id || sc.dialogueActor === ch.id)?.narration || '';
      const voiceLbl = document.createElement('label');
      voiceLbl.className = 'ep-ed-field';
      voiceLbl.innerHTML = `<span class="ep-ed-lbl">${isEn ? 'Voice' : 'Giọng đọc'}</span>`;
      const voicePicker = buildRichVoiceSelect({
        overview,
        lang: workingScript.language || 'vi',
        value: ch.voice || workingScript.voice_defaults?.[ch.id] || '',
        sampleText: charSample,
        compact: true,
      });
      voiceLbl.append(voicePicker.root);
      const fVoice = { l: voiceLbl, inp: voicePicker.select, key: 'voice' };
      const mkSel = (lbl, key, val, optsList) => {
        const l = document.createElement('label');
        l.className = 'ep-ed-field';
        l.innerHTML = `<span class="ep-ed-lbl">${lbl}</span>`;
        const sel = document.createElement('select');
        const cur = val == null ? '' : String(val);
        const list = [...optsList];
        if (cur && !list.some((x) => (Array.isArray(x) ? x[0] : x) === cur)) list.unshift(cur);
        list.forEach((item) => {
          const [v, text] = Array.isArray(item) ? item : [item, item];
          const o = document.createElement('option');
          o.value = v;
          o.textContent = text;
          if (v === cur) o.selected = true;
          sel.append(o);
        });
        l.append(sel);
        return { l, inp: sel, key };
      };
      const fStyle = mkSel(isEn ? 'Style' : 'Kiểu nhân vật', 'characterStyle', ch.characterStyle || sc.characterStyle || 'vector_pro', [
        ['vector_pro', '⚡ Người Que Chi Tiết (Vector 2D Pro)'],
        ['ai_25d', '🎨 AI 2.5D Cartoon Standee'],
        ['ai_stickman', '🏃 AI Người Que Standee'],
      ]);
      const fSpecies = mkSel(isEn ? 'Species' : 'Loài', 'species', ch.species || 'human', [
        'human', 'cat', 'dog', 'rat', 'cow', 'horse', 'bird', 'ogre', 'dragon', 'robot', 'animal', 'object',
      ]);
      const fBody = mkSel('Body Type', 'bodyType', ch.bodyType || 'normal', ['normal', 'tall', 'short', 'slim', 'chubby']);
      const fOutfit = mkSel(isEn ? 'Outfit' : 'Trang phục', 'outfit', ch.outfit || 'hoodie', [
        'hoodie', 'suit_tie', 'polo_lanyard', 'uniform', 'apron', 'bomber', 'sweater', 'safety_vest', 'cardigan',
        'lab_coat', 'peasant_vest', 'merchant_cloak', 'giant_tunic', 'royal_robe', 'chef_coat', 'trench_coat', 'dress', 'ancient_hanfu', 'sport_jersey', 'astronaut',
      ]);
      const fHair = mkSel(isEn ? 'Hair Style' : 'Kiểu tóc', 'hairStyle', ch.hairStyle || 'side_part', [
        'none', 'side_part', 'spiky', 'curly_crop', 'bob_clip', 'bun', 'inventor_tufts', 'bald_tufts',
        'long_straight', 'wavy_long', 'ponytail', 'twin_tails', 'pompadour', 'afro', 'messy_bangs', 'ancient_topknot', 'elder_silver_long', 'slick_back',
      ]);
      const fHat = mkSel(isEn ? 'Hat / Glasses' : 'Mũ / Kính', 'hat', ch.hat || 'none', [
        'none', 'crown', 'wizard_hat', 'straw_hat', 'chef_toque', 'beret', 'hood_cloak', 'hard_hat', 'cap', 'headset', 'glasses', 'round_glasses', 'monocle',
      ]);
      const fHeld = mkSel(isEn ? 'Held Item' : 'Đạo cụ cầm tay', 'heldItem', ch.heldItem || 'none', [
        'none', 'coffee_cup', 'flask', 'pouch', 'axe', 'book', 'briefcase', 'magnifying_glass', 'sword', 'wand', 'megaphone',
      ]);
      grid.append(fName.l, fVoice.l, fStyle.l, fSpecies.l, fBody.l, fOutfit.l, fHair.l, fHat.l, fHeld.l);
      card.append(grid);
      castList.append(card);
      castRowsState.push({ orig: ch, inputs: [fName, fVoice, fStyle, fSpecies, fBody, fOutfit, fHair, fHat, fHeld] });
    });
    castDet.append(castList);
    root.append(castDet);
  }

  // 3. Optional AI Anchors Editor (ai-video)
  let anchorRowsState = [];
  if (workingAnchors && workingAnchors.length > 0) {
    const ancDet = document.createElement('details');
    ancDet.className = 'ep-ed-collapse';
    ancDet.open = !episode.hasFinalMp4;
    const ancSum = document.createElement('summary');
    ancSum.textContent = isEn
      ? `🧲 Continuity Master Anchors (${workingAnchors.length})`
      : `🧲 Ảnh neo đồng nhất Master Anchors (${workingAnchors.length})`;
    ancDet.append(ancSum);

    const ancList = document.createElement('div');
    ancList.className = 'ep-ed-sublist';
    workingAnchors.forEach((anc) => {
      const card = document.createElement('div');
      card.className = 'ep-ed-card';
      const hd = document.createElement('strong');
      hd.textContent = `${anc.id} (${anc.type || 'environment'})`;
      const grid = document.createElement('div');
      grid.className = 'ep-ed-grid';
      const mkField = (lbl, val, isTa = false, wide = false) => {
        const l = document.createElement('label');
        l.className = `ep-ed-field${wide ? ' is-wide' : ''}`;
        l.innerHTML = `<span class="ep-ed-lbl">${lbl}</span>`;
        const el = document.createElement(isTa ? 'textarea' : 'input');
        if (isTa) el.rows = 2;
        else el.type = 'text';
        el.value = val == null ? '' : String(val);
        l.append(el);
        return { l, el };
      };
      const fName = mkField(isEn ? 'Name' : 'Tên neo', anc.name || '');
      const fDesc = mkField(isEn ? 'Description' : 'Mô tả', anc.description || '');
      const fPrompt = mkField(isEn ? 'Image Prompt (EN)' : 'Prompt tạo ảnh neo (EN)', anc.imagePrompt || '', true, true);
      grid.append(fName.l, fDesc.l, fPrompt.l);
      card.append(hd, grid);
      ancList.append(card);
      anchorRowsState.push({ orig: anc, fName, fDesc, fPrompt });
    });
    ancDet.append(ancList);
    root.append(ancDet);
  }

  // 4. Collapsible Scenes Editor (Content-based default: open if draft or <= 8 scenes; collapsed if rendered & > 8 scenes)
  const scenesDet = document.createElement('details');
  scenesDet.className = 'ep-ed-collapse';
  scenesDet.open = !episode.hasFinalMp4 || workingScenes.length <= 8;
  const scenesSum = document.createElement('summary');
  const scenesListEl = document.createElement('div');
  scenesListEl.className = 'ep-ed-sublist';

  let sceneCardBindings = [];
  let scenesDirtyStructure = false;

  const updateScenesSummary = () => {
    const totalWords = workingScenes.reduce((acc, s) => {
      const w = String(s.narration || '').trim().split(/\s+/).filter(Boolean).length;
      return acc + w;
    }, 0);
    scenesSum.textContent = isEn
      ? `🎬 Manual Scene-by-Scene Editor (${workingScenes.length} scenes · ~${totalWords} words)`
      : `🎬 Biên tập từng cảnh chi tiết (${workingScenes.length} cảnh · ~${totalWords} từ)`;
  };

  const syncWorkingScenesFromDom = () => {
    sceneCardBindings.forEach((binding) => {
      const target = workingScenes[binding.idx];
      if (!target) return;
      binding.fields.forEach(({ field, readValue }) => {
        try {
          const val = readValue();
          if (field.path.includes('.')) {
            const parts = field.path.split('.');
            let cur = target;
            for (let i = 0; i < parts.length - 1; i++) {
              if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
              cur = cur[parts[i]];
            }
            cur[parts[parts.length - 1]] = val;
          } else {
            target[field.path] = val;
          }
        } catch {
          // keep raw validation for save time
        }
      });
    });
  };

  const renderSceneCards = () => {
    scenesListEl.replaceChildren();
    sceneCardBindings = [];
    updateScenesSummary();

    workingScenes.forEach((sceneObj, idx) => {
      const card = document.createElement('div');
      card.className = 'ep-ed-card';

      const cardHead = document.createElement('div');
      cardHead.className = 'ep-ed-card-head';
      const title = document.createElement('strong');
      title.textContent = isEn
        ? `Scene ${idx + 1}${sceneObj.beat ? ` · ${sceneObj.beat}` : ''}`
        : `Cảnh ${idx + 1}${sceneObj.beat ? ` · ${sceneObj.beat}` : ''}`;

      const cardBtns = document.createElement('div');
      cardBtns.className = 'stage-head-actions';
      if (workingScenes.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm';
        delBtn.textContent = isEn ? '🗑 Remove' : '🗑 Xoá cảnh';
        delBtn.addEventListener('click', () => {
          syncWorkingScenesFromDom();
          workingScenes.splice(idx, 1);
          scenesDirtyStructure = true;
          renderSceneCards();
        });
        cardBtns.append(delBtn);
      }
      cardHead.append(title, cardBtns);
      card.append(cardHead);

      const grid = document.createElement('div');
      grid.className = 'ep-ed-grid';
      const fieldReaders = [];
      sceneFields.forEach((field) => {
        // Avoid duplicating individual visual.* subfields with the full visual JSON unless visual exists
        if (field.path === 'visual' && !sceneObj.visual) return;
        const curVal = getNested(sceneObj, field.path);
        const ctrl = buildFieldControl(field, curVal, overview, isEn);
        fieldReaders.push({ field, readValue: ctrl.readValue });
        grid.append(ctrl.el);
      });
      card.append(grid);
      scenesListEl.append(card);
      sceneCardBindings.push({ idx, origId: sceneObj.id, fields: fieldReaders });
    });

    const addRow = document.createElement('div');
    addRow.className = 'stage-head-actions';
    const addSceneBtn = document.createElement('button');
    addSceneBtn.type = 'button';
    addSceneBtn.className = 'btn btn-sm';
    addSceneBtn.textContent = isEn ? '➕ Add Scene' : '➕ Thêm cảnh mới';
    addSceneBtn.addEventListener('click', () => {
      syncWorkingScenesFromDom();
      const prev = workingScenes[workingScenes.length - 1] || {};
      const nextScene = {
        id: workingScenes.length + 1,
        beat: 'new_beat',
        narration: '',
      };
      if (episode.engine === 'hyperframes-remotion') {
        nextScene.transition = prev.transition || 'fade';
        nextScene.visual = { template: 'takeaway_cta', headline: '', subheadline: '' };
      } else if (episode.engine === 'ai-video') {
        nextScene.aiShot = { prompt: '', camera: 'Slow dolly-in', continuityMode: sc.ai?.defaultContinuityMode || 'ingredients' };
      } else if (episode.engine === 'threejs-2d3d') {
        nextScene.location = prev.location || 'main';
        nextScene.camera = 'medium';
      }
      workingScenes.push(nextScene);
      scenesDirtyStructure = true;
      renderSceneCards();
    });
    addRow.append(addSceneBtn);
    scenesListEl.append(addRow);
  };

  renderSceneCards();
  scenesDet.append(scenesSum, scenesListEl);
  root.append(scenesDet);

  // 5. Collapsible AI Upgrade / Re-edit Bar (Contract-Synced across Antigravity / Hybrid / Gemini Web)
  if (editorSpec.supportsAiUpgrade !== false) {
    const aiDet = document.createElement('details');
    aiDet.className = 'ep-ed-collapse';
    aiDet.open = false;
    const aiSum = document.createElement('summary');
    aiSum.textContent = isEn
      ? `✨ Ask AI to Upgrade / Re-edit with Latest Contract (v${contract.version})`
      : `✨ Nhờ AI nâng cấp / chỉnh sửa tập theo Engine Contract mới nhất (v${contract.version})`;
    aiDet.append(aiSum);

    const aiBody = document.createElement('div');
    aiBody.className = 'ep-ed-ai-box';
    const presetRow = document.createElement('div');
    presetRow.className = 'stage-head-actions';
    const aiInp = document.createElement('textarea');
    aiInp.rows = 2;
    aiInp.placeholder = isEn
      ? 'Describe what to upgrade or edit (e.g. Upgrade to Cinema v2.1 lighting & camera, tighten hook, adjust pacing)…'
      : 'Nhập yêu cầu sửa/nâng cấp (vd: Nâng cấp cảnh 3D lên chuẩn Cinema v2.1, viết lại hook sắc hơn, chỉnh biểu đồ)…';

    const presets = [
      [
        isEn ? '⚡ Upgrade to Latest Engine Contract' : '⚡ Nâng cấp chuẩn Engine mới nhất',
        `Nâng cấp tập "${episode.id}" theo chuẩn ${contract.displayName} v${contract.version} mới nhất (ánh sáng, góc máy, bố cục & QA sạch lỗi).`,
      ],
      [
        isEn ? '🎯 Sharpen Hook & Pacing' : '🎯 Tối ưu Hook 3s & nhịp kể',
        'Viết lại Hook 3 giây đầu cuốn hơn, cắt gọn các câu thoại dài để nhịp nhanh, súc tích và đảm bảo <= 59.5s.',
      ],
    ];
    presets.forEach(([label, text]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm';
      b.textContent = label;
      b.addEventListener('click', () => { aiInp.value = text; });
      presetRow.append(b);
    });

    const aiActRow = document.createElement('div');
    aiActRow.className = 'stage-head-actions';
    const sendAiBtn = document.createElement('button');
    sendAiBtn.type = 'button';
    sendAiBtn.className = 'btn btn-sm primary';
    sendAiBtn.textContent = isEn ? '🚀 Send to AI (Antigravity / Gemini Web)' : '🚀 Gửi lệnh cho AI xử lý';
    const copyAiBtn = document.createElement('button');
    copyAiBtn.type = 'button';
    copyAiBtn.className = 'btn btn-sm';
    copyAiBtn.textContent = isEn ? '📋 Copy Upgrade Prompt' : '📋 Copy lệnh nâng cấp';

    const buildUpgradePrompt = async () => {
      const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/ai-edit-prompt`, {
        instruction: aiInp.value.trim(),
      });
      if (!out.ok || !out.promptText) throw new Error(out.error || 'Không tạo được prompt nâng cấp.');
      return out.promptText;
    };

    sendAiBtn.addEventListener('click', () => withButtonLoading(sendAiBtn, isEn ? 'Sending…' : 'Đang gửi…', async () => {
      try {
        const promptText = await buildUpgradePrompt();
        const sent = await post('/api/send', { promptText, engine: episode.engine });
        if (sent.ok) {
          toast(isEn ? 'Sent upgrade request to AI!' : 'Đã gửi yêu cầu nâng cấp sang AI!', 'ok');
        } else {
          await navigator.clipboard?.writeText(promptText).catch(() => {});
          toast(sent.reason || (isEn ? 'Copied prompt to clipboard — paste in chat.' : 'Đã copy lệnh vào clipboard — dán vào chat AI.'), 'warn');
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    }));

    copyAiBtn.addEventListener('click', () => withButtonLoading(copyAiBtn, '…', async () => {
      try {
        const promptText = await buildUpgradePrompt();
        await navigator.clipboard.writeText(promptText);
        toast(isEn ? 'Copied contract-synced upgrade prompt!' : 'Đã sao chép lệnh nâng cấp chuẩn Engine Contract!', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    }));

    aiActRow.append(sendAiBtn, copyAiBtn);
    aiBody.append(presetRow, aiInp, aiActRow);
    aiDet.append(aiBody);
    root.append(aiDet);
  }

  // 6. Collapsible Advanced Raw JSON Fallback (100% future-proof for ANY custom/unknown engine key)
  if (editorSpec.allowRawJsonEdit !== false) {
    const rawDet = document.createElement('details');
    rawDet.className = 'ep-ed-collapse';
    rawDet.open = false;
    const rawSum = document.createElement('summary');
    rawSum.textContent = isEn
      ? '🛠 Advanced Raw JSON (script.json — Edit any custom/future field)'
      : '🛠 JSON Nâng cao (script.json — Sửa trực tiếp mọi trường tuỳ biến / định dạng mới)';
    rawDet.append(rawSum);

    const rawBox = document.createElement('div');
    rawBox.className = 'ep-ed-ai-box';
    const rawTa = document.createElement('textarea');
    rawTa.className = 'ep-ed-json';
    rawTa.rows = 12;
    rawTa.spellcheck = false;
    rawTa.value = JSON.stringify(sc, null, 2);

    const rawRow = document.createElement('div');
    rawRow.className = 'stage-head-actions';
    const saveRawBtn = document.createElement('button');
    saveRawBtn.type = 'button';
    saveRawBtn.className = 'btn btn-sm primary';
    saveRawBtn.textContent = isEn ? '💾 Save Raw JSON' : '💾 Lưu Raw JSON';
    saveRawBtn.addEventListener('click', () => withButtonLoading(saveRawBtn, isEn ? 'Saving…' : 'Đang lưu…', async () => {
      let parsed;
      try {
        parsed = JSON.parse(rawTa.value);
      } catch (err) {
        toast(`JSON lỗi cú pháp: ${err.message}`, 'error');
        return;
      }
      const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/script`, { rawScript: parsed });
      if (!out.ok) {
        toast(out.error || 'Lưu JSON thất bại', 'error');
        return;
      }
      toast(isEn ? 'Saved script.json!' : 'Đã lưu script.json thành công!', 'ok');
      onSaved(out.script);
    }));
    rawRow.append(saveRawBtn);
    rawBox.append(rawTa, rawRow);
    rawDet.append(rawBox);
    root.append(rawDet);
  }

  // Bottom Save / Validate / Non-Destructive Clone Bar
  const collectPayload = () => {
    const configPatch = {};
    for (const { field, readValue } of configBindings) {
      const val = readValue();
      if (val !== undefined) configPatch[field.path] = val;
    }

    const scenesPatch = sceneCardBindings.map((binding, idx) => {
      const fieldPatch = {};
      for (const { field, readValue } of binding.fields) {
        const val = readValue();
        if (val !== undefined) fieldPatch[field.path] = val;
      }
      return {
        id: binding.origId ?? idx + 1,
        fieldPatch,
      };
    });

    const payload = {
      configPatch,
      scenes: scenesPatch,
      replaceScenes: scenesDirtyStructure,
    };

    if (castRowsState.length > 0) {
      const updatedCastList = castRowsState.map(({ orig, inputs }) => {
        const nextCh = { ...orig };
        inputs.forEach(({ key, inp }) => {
          const v = inp.value.trim();
          if (v && v !== 'none') nextCh[key] = v;
          else if (key !== 'name') delete nextCh[key];
        });
        return nextCh;
      });
      if (castWasObject) {
        const obj = {};
        updatedCastList.forEach((ch, i) => {
          const cid = ch.id || `char_${i + 1}`;
          const copy = { ...ch };
          delete copy.id;
          obj[cid] = copy;
        });
        payload.cast = obj;
      } else {
        payload.cast = updatedCastList;
      }
    }

    if (anchorRowsState.length > 0) {
      payload.aiAnchors = anchorRowsState.map(({ orig, fName, fDesc, fPrompt }) => ({
        ...orig,
        name: fName.el.value.trim() || orig.name,
        description: fDesc.el.value.trim(),
        imagePrompt: fPrompt.el.value.trim(),
      }));
    }

    return payload;
  };

  const footer = document.createElement('div');
  footer.className = 'stage-head-actions ep-ed-footer';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-sm primary';
  saveBtn.textContent = isEn ? '💾 Save Changes' : '💾 Lưu thay đổi';
  saveBtn.addEventListener('click', () => withButtonLoading(saveBtn, isEn ? 'Saving…' : 'Đang lưu…', async () => {
    let payload;
    try {
      payload = collectPayload();
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/script`, payload);
    if (!out.ok) {
      toast(out.error || 'Lưu thất bại', 'error');
      return;
    }
    toast(isEn ? 'Saved episode changes!' : 'Đã lưu toàn bộ chỉnh sửa tập video!', 'ok');
    onSaved(out.script);
  }));

  const saveValBtn = document.createElement('button');
  saveValBtn.type = 'button';
  saveValBtn.className = 'btn btn-sm';
  saveValBtn.textContent = isEn ? '💾 Save & Validate' : '💾 Lưu & Kiểm tra kịch bản';
  saveValBtn.addEventListener('click', () => withButtonLoading(saveValBtn, isEn ? 'Saving…' : 'Đang lưu…', async () => {
    let payload;
    try {
      payload = collectPayload();
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/script`, payload);
    if (!out.ok) {
      toast(out.error || 'Lưu thất bại', 'error');
      return;
    }
    toast(isEn ? 'Saved! Running validation…' : 'Đã lưu! Đang chạy kiểm tra kịch bản…', 'ok');
    onSaveAndValidate(out.script);
  }));

  const cloneBtn = document.createElement('button');
  cloneBtn.type = 'button';
  cloneBtn.className = 'btn btn-sm';
  cloneBtn.textContent = isEn ? '🆕 Clone as New Version (_v2)' : '🆕 Nhân bản sang tập mới (_v2)';
  cloneBtn.title = isEn
    ? 'Creates a separate _v2 episode so this original episode stays 100% untouched.'
    : 'Tạo tập độc lập _v2 (giữ nguyên 100% tập gốc để thử chỉnh sửa mới không ảnh hưởng bản cũ).';
  cloneBtn.addEventListener('click', () => withButtonLoading(cloneBtn, isEn ? 'Cloning…' : 'Đang nhân bản…', async () => {
    const out = await post(`/api/episodes/${encodeURIComponent(episode.id)}/clone`, { copyAnchors: true });
    if (!out.ok || !out.newId) {
      toast(out.error || 'Nhân bản thất bại', 'error');
      return;
    }
    toast(
      isEn ? `Created independent version "${out.newId}"!` : `Đã tạo tập mới "${out.newId}" (bản gốc giữ nguyên)!`,
      'ok',
    );
    onCloned(out.newId);
  }));

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.textContent = isEn ? 'Collapse' : 'Thu gọn';
  closeBtn.addEventListener('click', () => onClose());

  footer.append(saveBtn, saveValBtn, cloneBtn, closeBtn);
  root.append(footer);
  container.append(root);
}
