import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { STORY_MODES, STORY_STYLES } from '../threejs/story_styles.js';
import type { AiExecutionMode } from './types.js';

const ROOT = resolve('.');

export interface EngineEditorOption {
  value: string;
  labelVi: string;
  labelEn?: string;
}

export interface EngineEditorFieldSpec {
  /** Dot-path inside script.json (e.g. 'world', 'motion.theme', 'ai.styleBible') or scene object (e.g. 'narration', 'visual.template', 'aiShot.prompt'). */
  path: string;
  labelVi: string;
  labelEn: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'boolean' | 'json';
  /** Static dropdown options. */
  options?: EngineEditorOption[];
  /** Dynamic catalog key resolved from /api/overview (e.g. 'worlds', 'languages', 'sfxTracks', 'motionThemes', 'motionTemplates', 'motionTransitions', 'aiProviders', 'aiVisualStyles', 'aiSubtitleStyles', 'aiContinuityModes'). */
  catalogKey?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  hintVi?: string;
  hintEn?: string;
  wide?: boolean;
}

export interface EngineManageEditorSpec {
  /**
   * 'dedicated_module': shared UI module mounted identically in Create & Tab 3 Manage (e.g. studio/dub.js, studio/recap.js).
   * 'script_studio': schema-driven universal editor (studio/episode_editor.js) driven by configFields + sceneFields + raw JSON fallback.
   */
  kind: 'dedicated_module' | 'script_studio';
  /** Relative module path + exported mount function name (checked by npm run check:parity). */
  moduleRef: string;
  /** Workspace directory root scanned by listEpisodes() in studio/server.ts. */
  storageRoot: string;
  /** Non-destructive fork/clone route in studio/server.ts for creating _v2/_v3 without altering old versions. */
  forkEndpoint: string;
  /** Whether Tab 3 shows the AI Upgrade/Re-edit dispatch bar (Antigravity / Hybrid / Gemini Web). */
  supportsAiUpgrade?: boolean;
  /** Whether Tab 3 allows collapsible raw JSON editing for any custom/future fields (default true). */
  allowRawJsonEdit?: boolean;
  /** Schema-driven episode-level fields rendered in Tab 3 Editor (for 'script_studio'). */
  configFields?: EngineEditorFieldSpec[];
  /** Schema-driven per-scene fields rendered in Tab 3 Editor (for 'script_studio'). */
  sceneFields?: EngineEditorFieldSpec[];
}

export interface EngineContractSpec {
  id: string;
  version: string;
  displayName: string;
  displayNameEn?: string;
  icon?: string;
  /** Optional npm render script for 5-step stepper engines (e.g. 'render:2d3d', 'render:motion', 'render:ai'). */
  renderNpmScript?: string;
  /** Short markdown quick-reference injected into ALL AI modes (Antigravity, Hybrid, Gemini Web, future backends). */
  quickRefPath?: string;
  /** Ordered list of reference files to attach in Enhanced / external-LLM modes (first existing world is selected). */
  supportFiles?: string[];
  preferredReferenceWorlds?: string[];
  worldsDir?: string;
  /** Default execution target when `aiExecutionMode === 'hybrid'`. */
  hybridTarget: 'antigravity' | 'gemini_web';
  /** Short rules injected into BOTH Antigravity & external-LLM prompts so all modes stay 100% aligned. */
  promptRules: string[];
  /** Explicit module contract when the LLM generates code for this engine (e.g. worlds/*.js). */
  codeContractLines?: string[];
  /** Visual QA checklist enforced by BOTH Blind Self-QA (Gemini Web) and director-qa (Antigravity). */
  visionQaChecklist: string[];
  /** Mandatory Tab 3 Manage & Render editability contract (enforced by npm run check:parity). */
  manageEditor: EngineManageEditorSpec;
}

export interface ExecutionRoute {
  mode: AiExecutionMode;
  engineId: string;
  /** Resolved executor backend ('antigravity' | 'gemini_web', extensible for future backends like 'claude_code' | 'local_mlx'). */
  backend: 'antigravity' | 'gemini_web';
  reason: string;
}

const COMMON_SCRIPT_CONFIG_FIELDS: EngineEditorFieldSpec[] = [
  { path: 'title', labelVi: 'Tiêu đề tập', labelEn: 'Episode Title', type: 'text', wide: true },
  { path: 'language', labelVi: 'Ngôn ngữ', labelEn: 'Language', type: 'select', catalogKey: 'languages' },
  { path: 'targetDurationSec', labelVi: 'Thời lượng mục tiêu (giây)', labelEn: 'Target Duration (sec)', type: 'number', min: 8, max: 1200, step: 1 },
];

const BUILTIN_ENGINE_CONTRACTS: Record<string, EngineContractSpec> = {
  'threejs-2d3d': {
    id: 'threejs-2d3d',
    version: '5.7-declarative',
    displayName: 'Hoạt hình 2D trong cảnh 3D (Cinema Engine v5.7 · 19 Phong cách Kể chuyện · 0đ Local)',
    displayNameEn: '2D-in-3D Animation (Cinema Engine v5.7 · 19 Storytelling Styles · $0 Local)',
    icon: '🎨',
    renderNpmScript: 'render:2d3d',
    quickRefPath: 'engines/threejs-2d3d/WORLD_DSL_QUICKREF.md',
    supportFiles: [
      'engines/threejs-2d3d/WORLD_DSL_QUICKREF.md',
      '.agents/skills/storytelling-style-director/SKILL.md',
      '.agents/skills/cinematography-director/SKILL.md',
      'engines/threejs-2d3d/CINEMA_V2_QUICKREF.md',
      'engines/threejs-2d3d/prefabs.js',
    ],
    worldsDir: 'engines/threejs-2d3d/worlds',
    preferredReferenceWorlds: ['solar_death_ray.js', 'dimple_golf_lab.js', 'rat_bounty_town.js'],
    hybridTarget: 'gemini_web',
    promptRules: [
      'THREE.JS CINEMA ENGINE V5.6 (UNIVERSAL 3-TIER STAGE + MULTI-VOICE LIP-SYNC + 4-CLASS PROPS): Follow engines/threejs-2d3d/WORLD_DSL_QUICKREF.md and .agents/skills/cinematography-director/SKILL.md.',
      'PER-SCENE ENTITY PARITY & 4-CLASS PROPS: Every actor, vehicle, key object, or comparison mentioned in narration MUST appear on stage (`actors`, `PROP`, `SPLIT|`, or `CUTAWAY|`). ENVIRONMENT items (roads, paths, fields, rivers, landscapes) are FORBIDDEN as vertical 90° cutouts (routed to GroundedSkybox/GROUND_DECAL). Use `size=small` (0.45–0.65m handheld), `size=medium` (1.10–1.55m prop), `size=large` (1.85–2.60m structure at `z <= 0.4`). Max 2–3 generic gadgets/episode.',
      'UNIVERSAL 3-TIER STAGE & SPECIES AUTO-PROMOTE: Use `set:<kit_id>` only when semantically matched; otherwise use `set:ai_panorama:<EN 360 setting>` (`GroundedSkybox` painted $0 on Gemini Web — NEVER force rural/desert/ocean/space into `vibrant_high_street`). Any species outside native `vector_pro` rigs (e.g. `goat`, `dinosaur`, `shark`, `alien`) auto-promotes to `ai_25d` standee ($0 Gemini Web) — NEVER coerce to `human`.',
      'MULTI-VOICE NARRATOR VS CHARACTER LIP-SYNC + CUTAWAY: Separate `narrator` from character dialogue (`castId` / quotes / `[castId]:`). Actors NEVER move mouths during `narrator` voiceover (strict per-word `speakerId` + audio-envelope silence clamp). Use `CUTAWAY|S<n>|start-end|illustration:<EN prompt>` for narrator explanations/diagrams.',
      'SAME-STAGE PLACEMENT, SWEPT AABB & SAFE S1 CAMERA: `moveTo` paths check swept AABB collision; `TRUE_OTS` runs LOS occlusion avoidance; opening narrator scene `S1` establishes actors with `WIDE_DIORAMA`/`LOW_HERO` before any `ECU_PROP` (capped <= 35%).',
      '0-TOKEN LINTER, BLOCKOUT GATE & STRICT LOCAL QA: `compileWorldDsl()` runs Storyboard Continuity Linter + Blockout Sightline Cone pre-check; `local_metrics` QA fallback returns `FAIL` whenever `OCCLUDED_ACTOR` or `CLIPPED_EDGE` remains.',
    ],
    codeContractLines: [
      'CONTRACT (CINEMA V2.1): Export "export function createWorld(scene, keyLight, cinemaContext = null)" returning { update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera, activePipeline) } (return applyDirectedCamera(...) telemetry so QA knows shotIntent!).',
      'IMPORTS: Use root-relative browser ESM imports ONLY ("three", "three/addons/geometries/RoundedBoxGeometry.js", "/camera_director.js", "/lighting_rig.js", "/landscape_backdrop.js", "/pbr_textures.js", "/prefabs.js", "/props.js", "/characters.js") — NEVER "../prefabs.js".',
      'LIGHTING & HORIZON: Call lightingRig?.applyMood(moodName, nextMood, blend, pipeline) inside update(), call enableShadowsRecursive(root), add createLandscapeBackdrop(...) on outdoor worlds so pullbacks never show void edges, and use HDR emissiveIntensity (2.0..3.4, toneMapped: false) ONLY on true light sources.',
      'CONTENT-AWARE CAMERA: Define WORLD_CAMERA_PLANS choosing diverse presets/cuts from /camera_director.js matched to each beat\'s content (including logarithmic far_to_macro_dive / macro_to_landscape_reveal where justified by the story, NOT forced everywhere) and return applyDirectedCamera(plan, p, t, camera, activePipeline).',
    ],
    visionQaChecklist: [
      'Floating/sinking feet (y < 0), actors clipping into furniture/vehicles, or poles/trees blocking hero faces (note: macro_insert / prop_focus / landscape_reveal shots intentionally center objects or skyline without forcing actors into frame)',
      'Crowd/quantity parity (6–10+ figures when narration describes a crowd) and object/damage continuity across shots',
      'Content-matched cinematography & scale variety: reject monotonous identical front-facing stage angles across consecutive shots; verify camera scale/angle matches beat intent',
      'Cinema lighting & contrast: ensure visible directional shadows, balanced exposure (no washed-out white sky haze), PBR depth, 180m horizon continuity on pullbacks, and clean legibility',
    ],
    manageEditor: {
      kind: 'script_studio',
      moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
      storageRoot: 'workspace/output',
      forkEndpoint: '/api/episodes/:id/clone',
      supportsAiUpgrade: true,
      allowRawJsonEdit: true,
      configFields: [
        ...COMMON_SCRIPT_CONFIG_FIELDS,
        {
          path: 'aspectRatio',
          labelVi: 'Tỷ lệ khung hình',
          labelEn: 'Aspect Ratio',
          type: 'select',
          options: [
            { value: '9:16', labelVi: '9:16 Dọc (Shorts / TikTok)', labelEn: '9:16 Vertical' },
            { value: '16:9', labelVi: '16:9 Ngang (YouTube)', labelEn: '16:9 Landscape' },
          ],
        },
        {
          path: 'storyStyle',
          labelVi: 'Phong cách kể chuyện (19 kiểu · 0đ)',
          labelEn: 'Storytelling Style (19 Styles · $0)',
          type: 'select',
          options: STORY_STYLES.map((s) => ({
            value: s.id,
            labelVi: `${s.id} · ${s.nameVi}`,
            labelEn: `${s.id} · ${s.nameEn}`,
          })),
        },
        {
          path: 'storyMode',
          labelVi: 'Kiểu kể chuyện (Story Mode)',
          labelEn: 'Narrative Story Mode',
          type: 'select',
          options: STORY_MODES.map((m) => ({
            value: m.id,
            labelVi: m.labelVi,
            labelEn: m.labelEn,
          })),
        },
        {
          path: 'hostVaultId',
          labelVi: 'Khóa Nhân Vật Chủ Kênh (Host Vault ID)',
          labelEn: 'Pinned Channel Host Vault ID',
          type: 'text',
          placeholder: 'Để trống hoặc nhập ID nhân vật Vault (cho B5 / A2)',
        },
        {
          path: 'characterStyle',
          labelVi: 'Phong cách nhân vật 2D',
          labelEn: '2D Character Style',
          type: 'select',
          options: [
            { value: 'vector_pro', labelVi: '⚡ Người Que Chi Tiết (Vector 2D Pro · Mặc định · Khớp tay chân & Lip-sync gốc)', labelEn: '⚡ Detailed Stickman (Vector 2D Pro · Default · Native Rig & Lip-Sync)' },
            { value: 'ai_25d', labelVi: '🎨 AI 2.5D Illustrated (Standee Paper-Cut · Tùy chọn phụ)', labelEn: '🎨 AI 2.5D Paper-Cut Illustrated (Optional)' },
            { value: 'ai_stickman', labelVi: '🏃 AI Người Que Standee (Stickman Diorama · #111827)', labelEn: '🏃 AI Stickman Standee (Diorama)' },
          ],
        },
        {
          path: 'world',
          labelVi: 'Bối cảnh 3D (World)',
          labelEn: '3D World Module',
          type: 'select',
          catalogKey: 'worlds',
          hintVi: 'declarative (WORLD-DSL v3) hoặc file v2 trong engines/threejs-2d3d/worlds/*.js',
          hintEn: 'declarative (WORLD-DSL v3) or legacy module under engines/threejs-2d3d/worlds/*.js',
        },
      ],
      sceneFields: [
        { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text', placeholder: 'hook / twist / reveal / payoff' },
        { path: 'location', labelVi: 'Bối cảnh cảnh', labelEn: 'Location', type: 'text', placeholder: 'hangar / street / lab' },
        { path: 'camera', labelVi: 'Góc máy (Camera)', labelEn: 'Camera Preset', type: 'text', placeholder: 'wide / close / macro / pan' },
        { path: 'emotion', labelVi: 'Cảm xúc', labelEn: 'Emotion', type: 'text', placeholder: 'curious / shocked / calm' },
        { path: 'dialogueActor', labelVi: 'Nhân vật thoại (nếu có)', labelEn: 'Dialogue Actor', type: 'text', placeholder: 'Để trống = Narrator' },
        { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
        { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
      ],
    },
  },
  'hyperframes-remotion': {
    id: 'hyperframes-remotion',
    version: '2.0-dsl',
    displayName: 'Đồ họa chuyển động & Số liệu (v2 · MOTION-DSL)',
    displayNameEn: 'Motion Graphics & Data (v2 · MOTION-DSL)',
    icon: '📊',
    renderNpmScript: 'render:motion',
    quickRefPath: 'engines/hyperframes-remotion/MOTION_DSL_QUICKREF.md',
    supportFiles: ['engines/hyperframes-remotion/MOTION_DSL_QUICKREF.md'],
    hybridTarget: 'gemini_web',
    promptRules: [
      'MOTION GRAPHICS ENGINE V2 (7-10x TOKEN-OPTIMIZED MOTION-DSL): Follow engines/hyperframes-remotion/MOTION_DSL_QUICKREF.md. Emit compact 10-15 line pipe-delimited MOTION-DSL (`motion.dsl`) across the 8 built-in templates (hook_stat, bar_chart, line_chart, comparison_split, timeline_steps, news_card, pie_donut, takeaway_cta) + 5 themes (editorial_dark, clean_finance, cyber_terminal, newsroom_crimson, emerald_wealth) and compile at 0 tokens via `npm run motion:compile`.',
      '0-TOKEN DOM QA GATE: Always run `render:motion --stills-only` to verify 0 DOM issues (`EMPTY_STAGE`, `OUT_OF_SAFE_BOUNDS`, `SUBTITLE_CONTENT_OVERLAP`, `TEXT_OVERFLOW`, `ELEMENT_OVERLAP`) before Vision QA. All custom motion animations must be pure deterministic functions of (t, p) — no CSS @keyframes or transitions.',
    ],
    visionQaChecklist: [
      'No empty stage frames, text overflow, or elements clipped outside 9:16 safe bounds',
      'No overlap between subtitles and key chart numbers/labels',
      'High contrast visual hierarchy readable in 1 second with sound muted',
    ],
    manageEditor: {
      kind: 'script_studio',
      moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
      storageRoot: 'workspace/output',
      forkEndpoint: '/api/episodes/:id/clone',
      supportsAiUpgrade: true,
      allowRawJsonEdit: true,
      configFields: [
        ...COMMON_SCRIPT_CONFIG_FIELDS,
        { path: 'motion.theme', labelVi: 'Bảng màu (Theme)', labelEn: 'Color Theme', type: 'select', catalogKey: 'motionThemes' },
        { path: 'motion.kicker', labelVi: 'Nhãn góc trên (Kicker)', labelEn: 'Top Kicker', type: 'text', placeholder: 'TÀI CHÍNH 60S' },
        { path: 'motion.channelHandle', labelVi: 'Tên kênh / Watermark', labelEn: 'Channel Handle', type: 'text', placeholder: '@TrendingStudio' },
        {
          path: 'motion.subtitleStyle',
          labelVi: 'Kiểu phụ đề Motion',
          labelEn: 'Motion Subtitle Style',
          type: 'select',
          options: [
            { value: 'kinetic_pill', labelVi: 'Hộp Kinetic Pill', labelEn: 'Kinetic Pill' },
            { value: 'classic_stroke', labelVi: 'Chữ viền Classic', labelEn: 'Classic Stroke' },
          ],
        },
        { path: 'motion.showProgressBar', labelVi: 'Hiện thanh tiến độ trên cùng', labelEn: 'Show Top Progress Bar', type: 'boolean' },
      ],
      sceneFields: [
        { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text' },
        { path: 'visual.template', labelVi: 'Mẫu cảnh (Template)', labelEn: 'Template', type: 'select', catalogKey: 'motionTemplates' },
        { path: 'transition', labelVi: 'Hiệu ứng chuyển cảnh', labelEn: 'Transition', type: 'select', catalogKey: 'motionTransitions' },
        { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
        { path: 'visual.headline', labelVi: 'Tiêu đề cảnh (Headline)', labelEn: 'Scene Headline', type: 'text', wide: true },
        { path: 'visual.subheadline', labelVi: 'Phụ đề ngắn (Subheadline)', labelEn: 'Subheadline', type: 'text', wide: true },
        { path: 'visual.badge', labelVi: 'Nhãn nhỏ (Badge)', labelEn: 'Badge', type: 'text' },
        { path: 'visual.footerNote', labelVi: 'Ghi chú chân cảnh', labelEn: 'Footer Note', type: 'text' },
        { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
        { path: 'visual', labelVi: 'Dữ liệu biểu đồ / visual (JSON)', labelEn: 'Visual Data (JSON)', type: 'json', wide: true },
      ],
    },
  },
  'ai-video': {
    id: 'ai-video',
    version: '1.1',
    displayName: 'Video AI điện ảnh (Google Flow / Veo 3.1 / Kling)',
    displayNameEn: 'AI Cinema Video (Google Flow / Veo 3.1 / Kling)',
    icon: '🎬',
    renderNpmScript: 'render:ai',
    supportFiles: [
      '.agents/skills/cinematography-director/SKILL.md',
    ],
    hybridTarget: 'gemini_web',
    promptRules: [
      'AI VIDEO CONTINUITY: Always define 1–3 master anchors in ai.anchors + a unified ai.worldContext, and assign continuityMode ("ingredients" | "chain_last_frame" | "first_last_frame") on every shot so characters/locations never drift.',
      'CONTENT-DRIVEN CINEMATOGRAPHY (.agents/skills/cinematography-director/SKILL.md): Write crisp cinematic English aiShot.prompt + aiShot.camera choosing scale transitions & optics that fit each beat (far-to-macro aerial dives for cause/mechanism, macro-to-landscape pullbacks for mystery/payoff, tilt-shift diorama for crowds, OTS/crash-zoom for dialogue, vertigo dolly-zoom for twists — never repeat the same camera style consecutively) with zero on-screen text instructions.',
    ],
    visionQaChecklist: [
      'Visual continuity of hero character, outfit, lighting, and environment across shots',
      'Dynamic camera movement matching each narration beat',
      'No garbled AI text artifacts or broken anatomy',
    ],
    manageEditor: {
      kind: 'script_studio',
      moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
      storageRoot: 'workspace/output',
      forkEndpoint: '/api/episodes/:id/clone',
      supportsAiUpgrade: true,
      allowRawJsonEdit: true,
      configFields: [
        ...COMMON_SCRIPT_CONFIG_FIELDS,
        { path: 'ai.provider', labelVi: 'Nguồn tạo clip (Provider)', labelEn: 'Provider', type: 'select', catalogKey: 'aiProviders' },
        { path: 'ai.stylePreset', labelVi: 'Phong cách hình ảnh', labelEn: 'Visual Style', type: 'select', catalogKey: 'aiVisualStyles' },
        { path: 'ai.subtitleStyle', labelVi: 'Kiểu phụ đề ASS', labelEn: 'Subtitle Style', type: 'select', catalogKey: 'aiSubtitleStyles' },
        { path: 'ai.defaultContinuityMode', labelVi: 'Chế độ nối cảnh mặc định', labelEn: 'Default Continuity', type: 'select', catalogKey: 'aiContinuityModes' },
        {
          path: 'ai.aspectRatio',
          labelVi: 'Tỉ lệ khung hình',
          labelEn: 'Aspect Ratio',
          type: 'select',
          options: [
            { value: '9:16', labelVi: '9:16 Dọc (Shorts / TikTok)', labelEn: '9:16 Vertical' },
            { value: '16:9', labelVi: '16:9 Ngang (YouTube)', labelEn: '16:9 Landscape' },
            { value: '1:1', labelVi: '1:1 Vuông', labelEn: '1:1 Square' },
          ],
        },
        { path: 'ai.keepClipAudio', labelVi: 'Giữ âm thanh gốc từ clip AI', labelEn: 'Keep AI Clip Audio', type: 'boolean' },
        { path: 'ai.styleBible', labelVi: 'Style Bible (Ánh sáng / Ống kính)', labelEn: 'Style Bible', type: 'textarea', wide: true, placeholder: 'Golden hour lighting, warm amber palette, 35mm lens…' },
        { path: 'ai.worldContext', labelVi: 'Bối cảnh thế giới đồng nhất (World Context)', labelEn: 'World Context', type: 'textarea', wide: true },
        { path: 'ai.negativePrompt', labelVi: 'Negative Prompt (Tránh lỗi AI)', labelEn: 'Negative Prompt', type: 'text', wide: true },
      ],
      sceneFields: [
        { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text' },
        { path: 'aiShot.continuityMode', labelVi: 'Chế độ nối cảnh', labelEn: 'Continuity Mode', type: 'select', catalogKey: 'aiContinuityModes' },
        { path: 'aiShot.camera', labelVi: 'Chuyển động máy quay (Camera)', labelEn: 'Camera Motion', type: 'text', placeholder: 'Slow dolly-in, 35mm…' },
        { path: 'aiShot.mood', labelVi: 'Ánh sáng / Mood', labelEn: 'Mood', type: 'text' },
        { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
        { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
        { path: 'aiShot.prompt', labelVi: 'Prompt Video AI (Tiếng Anh)', labelEn: 'AI Video Prompt (English)', type: 'textarea', wide: true },
      ],
    },
  },
  'localized-dub': {
    id: 'localized-dub',
    version: '3.0-pro',
    displayName: 'Dịch Sub & Lồng tiếng Pro v3',
    displayNameEn: 'Subtitle & Dubbing Pro v3',
    icon: '🌐',
    quickRefPath: '.agents/skills/video-localizer/SKILL.md',
    hybridTarget: 'gemini_web',
    promptRules: [
      'VIDEO LOCALIZER V3: Follow .agents/skills/video-localizer/SKILL.md (Whole-Story Blueprint → Grouped Tín-Đạt-Nhã → Native Copyeditor Reflection).',
      'Respect spoken duration budgets, ASR homophone repair, and official lyrics grounding (LRCLIB) for music videos.',
    ],
    visionQaChecklist: [
      'Subtitles fit inside safe margins with zero clipping or overlap against burned-in source text',
      'Audio ducking/BGM separation clean with zero voice cutoff or excessive speed-up (>1.35x)',
    ],
    manageEditor: {
      kind: 'dedicated_module',
      moduleRef: 'studio/dub.js#mountDubPanel',
      storageRoot: 'workspace/dub',
      forkEndpoint: '/api/dub/new-version',
      supportsAiUpgrade: true,
      allowRawJsonEdit: false,
    },
  },
  'movie-recap': {
    id: 'movie-recap',
    version: '2.0-director',
    displayName: 'Review & Tóm tắt phim v2',
    displayNameEn: 'Movie Review & Recap v2',
    icon: '🍿',
    quickRefPath: '.agents/skills/movie-recap/SKILL.md',
    hybridTarget: 'gemini_web',
    promptRules: [
      'MOVIE RECAP DIRECTOR V2: Follow .agents/skills/movie-recap/SKILL.md (Story Bible + 4 Style Writing Bibles + Copyeditor Reflection + Local Multi-Clip Visual Matcher).',
      'Maintain >= 60% transformative commentary ratio, never reuse original film score, and verify multi-clip coverage per beat.',
    ],
    visionQaChecklist: [
      'Every beat displays visual footage matched to narration with zero frozen frames or subtitle overflow',
      'Clear transformative review structure, clean SFX/BGM mix (-14 LUFS), and accurate Vietnamese font rendering',
    ],
    manageEditor: {
      kind: 'dedicated_module',
      moduleRef: 'studio/recap.js#mountRecapPanel',
      storageRoot: 'workspace/recap',
      forkEndpoint: '/api/recap/new-version',
      supportsAiUpgrade: true,
      allowRawJsonEdit: false,
    },
  },
  'shadiao-bear': {
    id: 'shadiao-bear',
    version: '3.0-story-thread-pipeline',
    displayName: 'Hoạt hình Gấu / Truyện 2D (Tiên hiệp · Huyền huyễn · Zombie · Hài)',
    displayNameEn: 'Bear / Shadiao 2D Story Animation (v3.0 Story-Thread + 1-Turn)',
    icon: '🐼',
    renderNpmScript: 'render:shadiao',
    quickRefPath: 'engines/shadiao-bear/SHADIAO_QUICKREF.md',
    supportFiles: [
      'engines/shadiao-bear/SHADIAO_QUICKREF.md',
      '.agents/skills/webnovel-storyteller/SKILL.md',
      '.agents/skills/combat-vfx-choreographer/SKILL.md',
    ],
    hybridTarget: 'antigravity',
    promptRules: [
      'SHADIAO BEAR ENGINE V3.0 (STORY-DRIVEN WORLD RULES + 5-POINT WEBNOVEL CRAFT + 1-TURN INLINE WRITER + 1-THREAD STORY PAINT): Emits `# WORLD_SETTING`, `# POWER_SYSTEM`, `# VISUAL_ALLOW`, `# VISUAL_BAN`, `# STORY_SPINE` headers + compact SHADIAO-DSL (`story.dsl` with `BG|...|VARIANT_OF:<base>|EN:...`, default `full_chibi`, 90s full-short / 60s 9:16 / 120-180s series) in 1 single turn (0 read_file calls) -> Local Queue runs story-driven semantic auto-repair, audio:preview, 1-Thread Gemini Web painting (`storyChatUrl`), interactive milestone pauses, 0-AGY-token Vision QA, render, -14 LUFS master & STUDIO_MEMORY.',
      'Visuals, outfits, props & VFX MUST match the episode story context (NEVER inject cultivation magic_array/energy_clash into realistic modern plots unless explicitly justified by a cross-genre / DELTA|WORLD_SHIFT story arc).',
      'NEVER render an episode with procedural:// stick-figure placeholders or burn Antigravity image-generator tokens! Ensure Sakuga flipbook & CC0 VFX exist (`npm run shadiao:setup-assets`) and all characters/BGs resolve to real AI/Vault PNGs.',
      'Stage uses Articulated Neck-Pivot (`kneel`-matched) + Weapon Prop Rigs (`weaponGroup` w/ 6-barrel Gatling + `weapon_summon`), translucent shoulder-anchored `uHologram` System Spirits, annular chin-ring `mouthSkinColor` + clamped `mouthScale` lip-sync (`hasPrebakedOpenMouth` idle guard), `outro`-safe `camera_25d.js`, opaque center-check `_fg` guard, 90 MIT Sakuga VFX (`vfx_combat.js`), and actor-anchored HUD (`shadiao_hud.js`).',
    ],
    visionQaChecklist: [
      '0% procedural:// placeholders and 0% character identity cloning (e.g. female/system sprite must NOT clone male MC); all characters match their cast description with `beardGuard` and seamless chin-matched lip-sync (NO misaligned Bear stickers on monsters or action poses)',
      'Framing matches script shadiao.aspectRatio with grounded feet on hit/kneel (NO severed legs), ZERO half-sliced actors on edges, ZERO spectator audience silhouettes in zombie genre, and actor-anchored HUD/name tags clear of character heads',
      'Deterministic Sakuga Flipbook VFX (`sword_qi`, `explosion`, `lightning_tribulation`, `acid_cloud`, `gun_burst`, `aura`) anchored attacker -> target with ZERO white bloom blowout or 30fps worker flicker',
    ],
    manageEditor: {
      kind: 'script_studio',
      moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
      storageRoot: 'workspace/output',
      forkEndpoint: '/api/episodes/:id/clone',
      supportsAiUpgrade: true,
      allowRawJsonEdit: true,
      configFields: [
        ...COMMON_SCRIPT_CONFIG_FIELDS,
        {
          path: 'shadiao.genre',
          labelVi: 'Thể loại truyện',
          labelEn: 'Story Genre',
          type: 'select',
          options: [
            { value: 'auto', labelVi: 'Tự động theo Nội dung (Content-Driven)', labelEn: 'Auto (Content-Driven)' },
            { value: 'xianxia', labelVi: 'Tiên Hiệp / Tu Tiên (Hệ Thống · Trận Pháp)', labelEn: 'Xianxia Cultivation' },
            { value: 'xuanhuan', labelVi: 'Huyền Huyễn / Dị Năng', labelEn: 'Xuanhuan Fantasy' },
            { value: 'zombie', labelVi: 'Mạt Thế Zombie / Sinh Tồn', labelEn: 'Zombie Apocalypse' },
            { value: 'modern', labelVi: 'Đô Thị Hài / Tổng Tài', labelEn: 'Modern Comedy' },
          ],
        },
        {
          path: 'shadiao.aspectRatio',
          labelVi: 'Tỷ lệ khung hình',
          labelEn: 'Aspect Ratio',
          type: 'select',
          options: [
            { value: '9:16', labelVi: '9:16 Dọc (TikTok / Shorts)', labelEn: '9:16 Vertical' },
            { value: '16:9', labelVi: '16:9 Ngang (YouTube / Bilibili)', labelEn: '16:9 Landscape' },
            { value: '9:16-letterbox', labelVi: '9:16 Letterbox 16:9 (Kiểu @凡十三)', labelEn: '9:16 Letterbox 16:9' },
          ],
        },
        {
          path: 'shadiao.faceStyle',
          labelVi: 'Gu gương mặt nhân vật',
          labelEn: 'Character Face Style',
          type: 'select',
          options: [
            { value: 'hybrid_flip', labelVi: 'Hybrid Lật Mặt (Anime + Gấu khi twist)', labelEn: 'Hybrid Flip' },
            { value: 'full_bear', labelVi: '100% Mặt Gấu / 熊猫头 (Shadiao Pro)', labelEn: '100% Bear Meme Pro' },
            { value: 'full_chibi', labelVi: '100% Chibi Anime (Manhua Pro)', labelEn: '100% Chibi Anime Pro' },
            { value: 'stickman', labelVi: 'Người Que Pro / 火柴人 (Stickman 2D)', labelEn: '2D Stickman Pro' },
          ],
        },
        {
          path: 'shadiao.motionStyle',
          labelVi: 'Phong cách chuyển động 2D',
          labelEn: '2D Motion Style',
          type: 'select',
          options: [
            { value: 'anime_cinematic', labelVi: '2B Anime Nghiêm Túc / Điện Ảnh (Khuyên dùng)', labelEn: 'Anime Cinematic (Default)' },
            { value: 'comedy_bouncy', labelVi: '2A Nhún Bật Tấu Hài (沙雕 Comedy)', labelEn: 'Comedy Bouncy' },
          ],
        },
        {
          path: 'shadiao.seriesId',
          labelVi: 'Mã Series nhiều tập (nếu có)',
          labelEn: 'Series ID (optional)',
          type: 'text',
          placeholder: 'VD: tong_mon_lao_luc',
        },
      ],
      sceneFields: [
        { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text' },
        { path: 'shadiaoShot.bgId', labelVi: 'Bối cảnh (BG ID)', labelEn: 'Background ID', type: 'text' },
        { path: 'speaker', labelVi: 'Nhân vật nói (Speaker)', labelEn: 'Speaker ID', type: 'text' },
        { path: 'emotion', labelVi: 'Cảm xúc', labelEn: 'Emotion', type: 'text', placeholder: 'deadpan / smug / shock / angry / sweat' },
        { path: 'shadiaoShot.camera', labelVi: 'Góc máy 2.5D', labelEn: '2.5D Camera', type: 'text', placeholder: 'low_angle_hero / dutch_tension / high_overwatch / crash_zoom_punch / impact_shake' },
        {
          path: 'shadiaoShot.crowd',
          labelVi: 'Đám đông hóng hớt',
          labelEn: 'Spectator Crowd',
          type: 'select',
          options: [
            { value: 'none', labelVi: 'Không có', labelEn: 'None' },
            { value: 'gossip', labelVi: 'Bóng mờ hóng hớt', labelEn: 'Gossip Silhouettes' },
            { value: 'panic', labelVi: 'Hoảng loạn chạy', labelEn: 'Panic' },
            { value: 'cheer', labelVi: 'Hò reo cổ vũ', labelEn: 'Cheer' },
          ],
        },
        { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
        { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
        { path: 'shadiaoShot.vfx', labelVi: 'Hiệu ứng VFX (JSON array)', labelEn: 'VFX Codes (JSON)', type: 'json', wide: true },
        { path: 'shadiaoShot.hud', labelVi: 'HUD Hệ thống / Thẻ tên (JSON)', labelEn: 'HUD Directives (JSON)', type: 'json', wide: true },
      ],
    },
  },
};

const CUSTOM_CONTRACTS: Record<string, EngineContractSpec> = {};

/**
 * Allows future plugins, formats, or custom engines to register their contract once
 * so ALL execution modes (Antigravity, Hybrid, Gemini Web, future backends) AND Tab 3 Manage/Edit inherit it automatically.
 */
export function registerEngineContract(spec: EngineContractSpec): void {
  CUSTOM_CONTRACTS[spec.id] = spec;
}

export function listEngineContracts(): EngineContractSpec[] {
  return Object.values({ ...BUILTIN_ENGINE_CONTRACTS, ...CUSTOM_CONTRACTS });
}

export function getEngineContract(engineId: string): EngineContractSpec {
  return (
    CUSTOM_CONTRACTS[engineId] ??
    BUILTIN_ENGINE_CONTRACTS[engineId] ?? {
      id: engineId,
      version: '1.0',
      displayName: engineId,
      displayNameEn: engineId,
      icon: '🎞',
      renderNpmScript: 'render:2d3d',
      hybridTarget: 'antigravity',
      promptRules: [`CUSTOM ENGINE "${engineId}": Follow its workspace engine contract and pass --stills-only QA.`],
      visionQaChecklist: [
        'Clean framing matching script aspectRatio (9:16 or 16:9) with zero clipped subjects or subtitle overlaps',
        'Visual variety, clear lighting contrast, and 1-second narrative clarity',
      ],
      manageEditor: {
        kind: 'script_studio',
        moduleRef: 'studio/episode_editor.js#mountEpisodeEditor',
        storageRoot: 'workspace/output',
        forkEndpoint: '/api/episodes/:id/clone',
        supportsAiUpgrade: true,
        allowRawJsonEdit: true,
        configFields: [...COMMON_SCRIPT_CONFIG_FIELDS],
        sceneFields: [
          { path: 'beat', labelVi: 'Nhịp (Beat)', labelEn: 'Beat', type: 'text' },
          { path: 'sfx', labelVi: 'Âm thanh SFX', labelEn: 'SFX Cue', type: 'select', catalogKey: 'sfxTracks' },
          { path: 'narration', labelVi: 'Lời thoại / Thuyết minh', labelEn: 'Narration', type: 'textarea', wide: true },
        ],
      },
    }
  );
}

/**
 * Single routing resolver for ALL AI execution modes (extensible for future backends).
 */
export function resolveExecutionRoute(mode: AiExecutionMode, engineId: string): ExecutionRoute {
  if (mode === 'gemini_web') {
    return {
      mode,
      engineId,
      backend: 'gemini_web',
      reason: `Gemini Web mode executes "${engineId}" directly via Gemini Web (0 AGY tokens).`,
    };
  }
  if (mode === 'hybrid') {
    const contract = getEngineContract(engineId);
    const backend = contract.hybridTarget;
    return {
      mode,
      engineId,
      backend,
      reason:
        backend === 'antigravity'
          ? `Hybrid mode routes "${engineId}" (${contract.version}) to Antigravity for high-precision code/3D builds.`
          : `Hybrid mode routes "${engineId}" to Gemini Web to save Antigravity tokens.`,
    };
  }
  return {
    mode,
    engineId,
    backend: 'antigravity',
    reason: `Antigravity mode executes "${engineId}" via local multi-agent studio pipeline.`,
  };
}

function readSafe(absPath: string, maxChars: number): string {
  if (!existsSync(absPath)) return '';
  const txt = readFileSync(absPath, 'utf8');
  return txt.length > maxChars ? txt.slice(0, maxChars) : txt;
}

export function readEngineQuickRef(engineId: string, maxChars = 6500): string {
  const contract = getEngineContract(engineId);
  if (!contract.quickRefPath) return '';
  return readSafe(resolve(ROOT, contract.quickRefPath), maxChars);
}

export function resolveEngineReferenceWorld(engineId: string): string | null {
  const contract = getEngineContract(engineId);
  if (!contract.worldsDir) return null;
  const dirAbs = resolve(ROOT, contract.worldsDir);
  if (!existsSync(dirAbs)) return null;
  for (const name of contract.preferredReferenceWorlds ?? []) {
    const candidate = join(dirAbs, name);
    if (existsSync(candidate)) return candidate;
  }
  const first = readdirSync(dirAbs).filter((f) => f.endsWith('.js')).sort()[0];
  return first ? join(dirAbs, first) : null;
}

export function resolveEngineAttachmentFiles(engineId: string): string[] {
  const contract = getEngineContract(engineId);
  const files: string[] = [];
  for (const rel of contract.supportFiles ?? []) {
    const abs = resolve(ROOT, rel);
    if (existsSync(abs)) files.push(abs);
  }
  const refWorld = resolveEngineReferenceWorld(engineId);
  if (refWorld && !files.includes(refWorld)) files.push(refWorld);
  return files;
}

/**
 * Concise addendum appended to Antigravity prompts (`buildPrompt`) so Antigravity & Gemini Web
 * never drift out of sync when an engine is upgraded or added.
 */
export function buildAntigravityEngineAddendum(engineId: string): string {
  const contract = getEngineContract(engineId);
  const refHint = contract.quickRefPath ? ` Đọc chuẩn mới nhất tại ${contract.quickRefPath}.` : '';
  return ` [${contract.displayName} v${contract.version}]${refHint}`;
}
