export type ShadiaoGenre = 'xianxia' | 'xuanhuan' | 'zombie' | 'modern';
export type ShadiaoAspectRatio = '9:16' | '16:9' | '9:16-letterbox';
export type ShadiaoFaceStyle = 'hybrid_flip' | 'full_bear' | 'full_chibi' | 'stickman';
export type ShadiaoMotionStyle = 'anime_cinematic' | 'comedy_bouncy';

export type ShadiaoVoiceRole =
  | 'narrator'
  | 'mc_witty'
  | 'villain_arrogant'
  | 'elder_reverb'
  | 'system_robot'
  | 'girl_cute'
  | 'crowd_gossip';

export type ShadiaoEmotion =
  | 'deadpan'
  | 'smug'
  | 'shock'
  | 'angry'
  | 'sweat'
  | 'cry'
  | 'laugh'
  | 'fear'
  | 'cool';

export type ShadiaoAction =
  | 'idle'
  | 'walk'
  | 'run_dash'
  | 'cross_arms'
  | 'point_mock'
  | 'kneel'
  | 'sweat_freeze'
  | 'back_talk'
  | 'float_hover'
  | 'drink_tea'
  | 'charge'
  | 'slash'
  | 'cast'
  | 'beam'
  | 'shoot'
  | 'claw'
  | 'dodge_blink'
  | 'hit'
  | 'breakthrough';

export type ShadiaoVfxCode =
  | 'sword_qi'
  | 'ten_thousand_swords'
  | 'domain_dark'
  | 'magic_array'
  | 'energy_clash'
  | 'lightning_tribulation'
  | 'aura_gold'
  | 'aura_dark'
  | 'afterimage'
  | 'gun_burst'
  | 'sniper_lock'
  | 'explosion'
  | 'zombie_slash'
  | 'acid_cloud'
  | 'speedlines'
  | 'impact_bw'
  | 'comic_burst'
  | 'sweat_drop'
  | 'question_marks'
  | 'anger_vein'
  | 'crow_flyby'
  | 'system_ding'
  | 'weapon_summon';

export type ShadiaoCamera25D =
  | 'establishing_wide'
  | 'medium_two_shot'
  | 'closeup_speaker'
  | 'crash_zoom'
  | 'crash_zoom_punch'
  | 'ots_back'
  | 'whip_pan'
  | 'impact_shake'
  | 'dolly_push'
  | 'arena_duel_wide'
  | 'low_angle_hero'
  | 'dutch_tension'
  | 'high_overwatch';

export type ShadiaoCrowdMode = 'none' | 'gossip' | 'panic' | 'cheer';

export interface ShadiaoHudDirective {
  type: 'system_ding' | 'name_tag' | 'skill_banner' | 'realm_badge' | 'pip_reaction';
  text: string;
  subtext?: string;
  actorId?: string;
  accentColor?: string;
}

export interface ShadiaoFaceBox {
  x: number; // normalized 0..1 of sprite canvas width
  y: number; // normalized 0..1 of sprite canvas height
  w: number;
  h: number;
}

export interface ShadiaoPointAnchor {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface AiAssetDecision {
  decision: 'reuse' | 'create_new';
  assetId?: string;
  reason: string;
  decidedBy: 'ai_llm' | 'semantic_guard' | 'user';
}

export interface ShadiaoCharacterSpec {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'neutral';
  age: 'child' | 'young' | 'middle' | 'elder';
  genre: ShadiaoGenre;
  description: string;
  /** Pure English visual appearance prompt for AI image generation (0 Vietnamese mixing). */
  visualEn?: string;
  /** True when character has a prominent beard covering chin/mouth (`beardGuard`). */
  hasBeard?: boolean;
  voiceRole: ShadiaoVoiceRole;
  faceStyle?: ShadiaoFaceStyle;
  /** Resolved vault asset ID (filled by 0-token AssetResolver or user manual pick). */
  vaultAssetId?: string;
  /** Resolved front idle image path (relative to workspace root). */
  imagePath?: string;
  /** Optional action/combat pose sprite path (from 3-pose sheet). */
  actionImagePath?: string;
  /** Optional 180-degree back-view sprite path (from 3-pose sheet for OTS shots). */
  backImagePath?: string;
  /** Extracted bangs overlay PNG so Bear Meme Face sits UNDER original anime bangs. */
  bangsMaskPath?: string;
  /** Articulated head layer PNG (neck-split from front.png) for independent head pivot animation. */
  headImagePath?: string;
  /** Articulated torso/body layer PNG (neck-split from front.png) beneath headGroup. */
  bodyImagePath?: string;
  /** Normalized Y (0..1 from top) of neck pivot joint between head and body. */
  neckPivotY?: number;
  /** Auto-detected face bounding box (normalized 0..1) on front sprite for Bear Face + Lip-Sync. */
  faceBox?: ShadiaoFaceBox;
  /** Auto-detected exact mouth center (normalized 0..1) on front sprite for seamless AI lip-sync. */
  mouthAnchor?: ShadiaoPointAnchor;
  /** Auto-detected face bounding box (normalized 0..1) on action sprite so Lip-Sync & Bear Face work during action poses! */
  actionFaceBox?: ShadiaoFaceBox;
  /** Auto-detected exact mouth center (normalized 0..1) on action sprite. */
  actionMouthAnchor?: ShadiaoPointAnchor;
  /** Extracted bangs overlay PNG for action pose. */
  actionBangsMaskPath?: string;
  /** Sampled cheek skin hex color (#rrggbb) for seamless Bear Face blending. */
  skinColor?: string;
  /** Sampled lower-chin skin hex color directly around mouthAnchor for invisible Lip-Sync patch. */
  mouthSkinColor?: string;
  /** Sampled chin skin hex color (#rrggbb) for action pose lip-sync blending. */
  actionSkinColor?: string;
  /** Sampled lower-chin skin hex color around actionMouthAnchor. */
  actionMouthSkinColor?: string;
  /** True when the base character sprite already has a pre-baked open mouth / visible teeth. */
  hasPrebakedOpenMouth?: boolean;
  /** Relative height scale (e.g. 0.72 for child/system fairy, 1.0 young, 1.12 tall rival). */
  heightScale?: number;
  /** Color palette fallback for procedural Paper-Doll rendering when offline. */
  palette?: {
    primary: string;
    secondary: string;
    accent: string;
    hair: string;
    skin?: string;
  };
  realm?: string;
  role?: 'mc' | 'antagonist' | 'ally' | 'system' | 'extra';
  aiDecision?: AiAssetDecision;
}

export interface ShadiaoBackgroundSpec {
  id: string;
  name: string;
  genre: ShadiaoGenre;
  description: string;
  /** Pure English background setting prompt for AI image generation (0 Vietnamese mixing). */
  visualEn?: string;
  timeOfDay?: 'day' | 'dusk' | 'night' | 'storm';
  /** Optional base background ID when this BG is a state/weather variant of the same physical location. */
  variantOfBgId?: string;
  vaultAssetId?: string;
  imagePath?: string;
  /** Transparent foreground framing PNG (e.g. wooden pavilion pillars + draped curtains at Z=+1.65). */
  foregroundImagePath?: string;
  /** Transparent mid-layer prop PNG (e.g. stone tea table + teapot at Z=+0.22). */
  midPropImagePath?: string;
  /** Optional ambient color grading tint synced between BG and actors. */
  ambientTint?: string;
  aiDecision?: AiAssetDecision;
  palette?: {
    skyTop: string;
    skyBottom: string;
    ground: string;
    accent: string;
  };
}

export interface ShadiaoShotActorState {
  id: string;
  x: number;
  y: number;
  z: number;
  toX?: number;
  toY?: number;
  toZ?: number;
  facing: number; // 1 = right, -1 = left
  scale?: number;
  emotion: ShadiaoEmotion;
  /** Optional explicit Bear Meme Face preset ID from the 36-face library (e.g. 'bear_shock_spit_blood'). */
  facePreset?: string;
  /** True = snap instantly to Bear/Panda meme face regardless of hybrid_flip default. */
  bearFlip?: boolean;
  action: ShadiaoAction;
  backView?: boolean;
  /** Optional explicit weapon prop override ('gatling' | 'rifle' | 'sword' | 'orb'). */
  weapon?: 'rifle' | 'gatling' | 'sword' | 'orb';
  /** True during gift/summon scene so the weapon materializes from cyan digital aura in-shot! */
  weaponSummon?: boolean;
  /** True on lethal finisher hit so target flashes intensely and topples/fades cleanly. */
  defeatFade?: boolean;
}

export interface ShadiaoCustomVfxTexture {
  /** Workspace-relative path to a CC0 PNG texture in shadiao_vault (Effekseer / Kenney / Runes / Crosshairs). */
  path: string;
  /** Populated by render.ts HTTP server (`/ws/...`). */
  url?: string;
  role: string;
  tint?: string;
  scale?: number;
}

export interface ShadiaoShotSpec {
  bgId: string;
  camera: ShadiaoCamera25D;
  crowd: ShadiaoCrowdMode;
  vfx: ShadiaoVfxCode[];
  /** Optional dynamic CC0 VFX PNG overlays resolved from the 1,000+ asset Vault by semantic content search. */
  customVfxTextures?: ShadiaoCustomVfxTexture[];
  /** Optional Kenney Comic Emote bubble PNG path for comedy/reaction beats. */
  emotePropPath?: string;
  emotePropUrl?: string;
  hud: ShadiaoHudDirective[];
  hitStopAtRatio?: number;
  impactBwAtRatio?: number;
  shakeStrength?: number;
  actors: ShadiaoShotActorState[];
  /** Explicit target opponent character ID for combat/taunt staging (prevents wrong-target mismatch in >=3 cast). */
  targetId?: string;
  isCombat?: boolean;
  isOutroCta?: boolean;
  /** Manual review approval flag for Step 3 Scene Checklist. */
  approved?: boolean;
}

export interface ShadiaoWorldRules {
  worldSetting?: string;
  powerSystem?: string;
  visualAllow?: string[];
  visualBan?: string[];
  storySpine?: string;
}

export interface ShadiaoConfig {
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  faceStyle: ShadiaoFaceStyle;
  /** 'anime_cinematic' (2B default: crisp easeOutExpo dashes, subtle neck pivot, dramatic combat) or 'comedy_bouncy'. */
  motionStyle?: ShadiaoMotionStyle;
  worldRules?: ShadiaoWorldRules;
  seriesId?: string;
  episodeNumber?: number;
  inputMode?: 'idea' | 'paste_novel' | 'paste_script' | 'series_continue' | 'comic_ocr';
  characters: Record<string, ShadiaoCharacterSpec>;
  backgrounds: Record<string, ShadiaoBackgroundSpec>;
  dslSource?: string;
  castingConfirmed?: boolean;
}

export type VaultAssetCategory = 'character' | 'background' | 'prop' | 'vfx' | 'face' | 'sfx';

export interface VaultAssetItem {
  id: string;
  name: string;
  category: VaultAssetCategory;
  genres: ShadiaoGenre[];
  gender?: 'male' | 'female' | 'neutral';
  age?: 'child' | 'young' | 'middle' | 'elder';
  tags: string[];
  description: string;
  source: 'cc0_builtin' | 'ai_generated' | 'user_upload' | 'procedural';
  license: string;
  /** Relative path from workspace root (e.g. workspace/assets/shadiao_vault/...) */
  filePath: string;
  previewPath?: string;
  palette?: {
    primary: string;
    secondary: string;
    accent: string;
    hair?: string;
    skyTop?: string;
    skyBottom?: string;
    ground?: string;
  };
  rigMeta?: {
    hasTransparentBg?: boolean;
    hasBackView?: boolean;
    headAnchorY?: number; // 0..1 normalized Y for Bear Face overlay
    neckPivotY?: number; // 0..1 normalized Y for articulated head/body split
    faceBox?: ShadiaoFaceBox;
    mouthAnchor?: ShadiaoPointAnchor;
    actionFaceBox?: ShadiaoFaceBox;
    actionMouthAnchor?: ShadiaoPointAnchor;
    skinColor?: string;
    mouthSkinColor?: string;
    actionSkinColor?: string;
    actionMouthSkinColor?: string;
    hasPrebakedOpenMouth?: boolean;
    hasBeard?: boolean;
    heightScale?: number;
    headFilePath?: string;
    bodyFilePath?: string;
    actionFilePath?: string;
    backFilePath?: string;
    bangsMaskPath?: string;
    actionBangsMaskPath?: string;
    foregroundFilePath?: string;
    midPropFilePath?: string;
    efkefcPath?: string;
  };
  createdAt: string;
}

export interface VaultCatalog {
  schemaVersion: 1;
  updatedAt: string;
  items: VaultAssetItem[];
}

export type AssetMatchTier = 'SERIES_LOCKED' | 'EXACT_DICT' | 'REUSE_EXACT' | 'SUGGEST_REMIX' | 'NEEDS_GENERATE';

export interface AssetMatchCandidate {
  assetId: string;
  name: string;
  score: number;
  reason: string;
  previewPath?: string;
  source: VaultAssetItem['source'];
}

export interface CastingDeckSlot {
  slotKey: string; // e.g. 'char:lam_than' or 'bg:arena' or 'vfx:domain_dark'
  slotType: 'character' | 'background' | 'vfx';
  id: string;
  label: string;
  genre: ShadiaoGenre;
  description: string;
  tier: AssetMatchTier;
  confidence: number; // 0..1
  selectedAssetId?: string;
  selectedFilePath?: string;
  selectedSource?: VaultAssetItem['source'];
  suggestedPrompt: string;
  alternatives: AssetMatchCandidate[];
  /** Character-specific editable overrides right on the Casting Deck */
  faceStyle?: ShadiaoFaceStyle;
  voiceId?: string;
  voiceRole?: ShadiaoVoiceRole;
  lockedBySeries?: boolean;
  variantOfBgId?: string;
  approved?: boolean;
  editNotes?: string;
  vfxTint?: string;
  vfxScale?: number;
  aiDecision?: AiAssetDecision;
}

export interface CastingDeckManifest {
  episodeId: string;
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  faceStyle: ShadiaoFaceStyle;
  generatedAt: string;
  /** Saved Gemini Web Story Bible conversation URL so all slots & later single-slot edits share story context. */
  storyChatUrl?: string;
  summary: {
    totalSlots: number;
    reusedCount: number;
    remixCount: number;
    needsGenerateCount: number;
  };
  slots: CastingDeckSlot[];
}

export interface SeriesDeltaOp {
  op:
    | 'NEW_CHAR'
    | 'REALM_UP'
    | 'STATUS'
    | 'THREAD_ADD'
    | 'THREAD_CLOSE'
    | 'NEXT_HOOK'
    | 'EP_SUMMARY'
    | 'WORLD_SHIFT'
    | 'ITEM_ADD'
    | 'RELATION'
    | 'ARC_PROGRESS';
  args: string[];
}

export interface SeriesCastEntry {
  id: string;
  name: string;
  aliases: string[];
  gender: 'male' | 'female' | 'neutral';
  vaultAssetId?: string;
  imagePath?: string;
  costumeHistory: Array<{ fromEp: number; assetId?: string; note: string }>;
  faceStyle: ShadiaoFaceStyle;
  voiceId: string;
  voiceRole: ShadiaoVoiceRole;
  currentRealm: string;
  inventory: string[];
  status: 'alive' | 'injured' | 'dead' | 'missing';
  personality: string;
  relationships: Record<string, string>;
}

export interface SeriesThread {
  id: string;
  status: 'OPEN' | 'RESOLVED';
  sinceEp: number;
  resolvedEp?: number;
  text: string;
  resolution?: string;
}

export interface SeriesEpisodeSummary {
  ep: number;
  episodeId: string;
  episodeDir: string;
  title: string;
  summary: string;
  endingHook: string;
  lastLocation: string;
  durationSec: number;
  createdAt: string;
}

export interface SeriesBible {
  schemaVersion: 1;
  seriesId: string;
  title: string;
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  defaultFaceStyle: ShadiaoFaceStyle;
  /** Preferred duration (seconds) per episode in this series (recommended 120–180s). */
  defaultDurationSec?: number;
  /** Multi-episode overarching plot progression / arc goal. */
  macroArc?: string;
  worldRules: {
    powerTiers: string[];
    corePremise: string;
    currentMap?: string;
    powerSystem?: string;
    visualAllow?: string[];
    visualBan?: string[];
  };
  castRegistry: Record<string, SeriesCastEntry>;
  openThreads: SeriesThread[];
  episodes: SeriesEpisodeSummary[];
  updatedAt: string;
}

export const SHADIAO_GENRES: ReadonlyArray<{ value: ShadiaoGenre; labelVi: string; labelEn: string }> = [
  { value: 'xianxia', labelVi: 'Tiên Hiệp / Tu Tiên (Hệ Thống · Trận Pháp)', labelEn: 'Xianxia Cultivation' },
  { value: 'xuanhuan', labelVi: 'Huyền Huyễn / Dị Năng (Thức Tỉnh · Ma Pháp)', labelEn: 'Xuanhuan Fantasy' },
  { value: 'zombie', labelVi: 'Mạt Thế Zombie / Sinh Tồn (Súng · Biến Dị)', labelEn: 'Zombie Apocalypse' },
  { value: 'modern', labelVi: 'Đô Thị Hài / Tổng Tài (Vả Mặt · Công Sở)', labelEn: 'Modern Comedy' },
];

export const SHADIAO_ASPECT_RATIOS: ReadonlyArray<{
  value: ShadiaoAspectRatio;
  labelVi: string;
  labelEn: string;
  width: number;
  height: number;
}> = [
  { value: '9:16', labelVi: '9:16 Dọc (TikTok / Shorts / Reels)', labelEn: '9:16 Vertical', width: 1080, height: 1920 },
  { value: '16:9', labelVi: '16:9 Ngang (YouTube / Bilibili / Phim dài)', labelEn: '16:9 Landscape', width: 1920, height: 1080 },
  { value: '9:16-letterbox', labelVi: '9:16 Letterbox 16:9 (Kiểu @凡十三)', labelEn: '9:16 Letterboxed 16:9', width: 1080, height: 1920 },
];

export const SHADIAO_FACE_STYLES: ReadonlyArray<{ value: ShadiaoFaceStyle; labelVi: string; labelEn: string }> = [
  { value: 'hybrid_flip', labelVi: 'Hybrid Lật Mặt (Anime đẹp + Lật mặt Gấu khi twist)', labelEn: 'Hybrid Anime + Bear Flip' },
  { value: 'full_bear', labelVi: '100% Mặt Gấu / 熊猫头 (Tối đa độ bựa tấu hài)', labelEn: '100% Bear Meme Face' },
  { value: 'full_chibi', labelVi: '100% Chibi Anime (Dễ thương / Ngầu)', labelEn: '100% Chibi Anime' },
  { value: 'stickman', labelVi: 'Người Que Pro / 火柴人 (Stickman hành động & hài)', labelEn: '2D Stickman Pro (Action & Comedy)' },
];

export function resolveShadiaoDimensions(aspect: ShadiaoAspectRatio = '9:16'): { width: number; height: number } {
  const found = SHADIAO_ASPECT_RATIOS.find((a) => a.value === aspect);
  return found ? { width: found.width, height: found.height } : { width: 1080, height: 1920 };
}
