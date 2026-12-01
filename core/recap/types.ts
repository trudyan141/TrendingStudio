export type RecapStyle = 'story_recap' | 'review_critique' | 'funny_roast' | 'deep_analysis';
export type RecapDurationPreset = 'shorts_60' | 'short_3m' | 'mid_6m' | 'yt_12m' | 'custom';
export type RecapAudioOwner = 'narration' | 'original_dialogue' | 'action_sound';
export type RecapAspect = '9:16' | '16:9';
export type RecapSubMode = 'clean_pill' | 'blur_band' | 'delogo' | 'none';
export type RecapVoiceEngine = 'vieneu' | 'edge';
export type PlatformStatus = 'green' | 'yellow' | 'red';
export type RecapSourceGenre =
  | 'movie_drama'
  | 'anime_donghua'
  | 'food_travel_vlog'
  | 'documentary_knowledge'
  | 'tech_product'
  | 'comedy_skit'
  | 'general';
export type RecapGenerationMode = 'pro' | 'fast';
export type RecapBeatAct = 'hook' | 'setup' | 'rising' | 'twist' | 'climax' | 'verdict';
export type RecapBeatDelivery = 'punchy' | 'tense' | 'warm' | 'sarcastic' | 'calm' | 'normal';
export type RecapSfxCue = 'none' | 'whoosh' | 'slam' | 'ding' | 'pop';

export interface CharacterAlias {
  original: string;
  alias: string;
  role?: string;
}

export interface RecapClipSlice {
  start: number;
  end: number;
}

export interface RecapAdRange {
  start: number;
  end: number;
  brand?: string;
  reason?: string;
}

export interface RecapRatingCriterion {
  label: string;
  score: string;
}

export interface RecapStoryBible {
  sourceGenre: RecapSourceGenre;
  premise: string;
  storyArc: string;
  adRanges: RecapAdRange[];
  verifiedFacts: string[];
  pronounGuide?: string;
  visualNotes?: string[];
  ratingBreakdown?: RecapRatingCriterion[];
}

export interface RecapLinterReport {
  totalWords: number;
  targetWords: number;
  estimatedDurationSec: number;
  adsAvoidedCount: number;
  dialogueSnappedCount: number;
  multiClipBeatsCount: number;
  flashFramesFixed: number;
  duplicateClipsFixed: number;
  warnings: string[];
}

export interface RecapBeat {
  id: number;
  clipStart: number;
  clipEnd: number;
  /** Optional multi-shot B-roll sequence (each slice <= maxContinuousClipSec) */
  clips?: RecapClipSlice[];
  /** Semantic block anchor ID(s) from timeline_digest.txt */
  anchorBlock?: number;
  anchorBlocks?: number[];
  /** Optional phrase/time hint used to snap original_dialogue accurately */
  quoteHint?: string;
  audioOwner: RecapAudioOwner;
  narrationText: string;
  originalQuote?: string;
  commentaryNote?: string;
  act?: RecapBeatAct;
  delivery?: RecapBeatDelivery;
  pauseAfterSec?: number;
  sfxCue?: RecapSfxCue;
  speed?: number;
}

export interface RecapConfig {
  targetLang: 'vi' | 'en';
  durationPreset: RecapDurationPreset;
  targetDurationSec: number;
  style: RecapStyle;
  /** 0 = 100% pure plot summary, 100 = 100% critique/commentary */
  commentaryRatio: number;
  /** Keep punchy original dialogue/action beats instead of talking over 100% of the film */
  audioOwnership: boolean;
  /** Isolate original vocals via demucs-mlx & drop original copyrighted movie BGM */
  removeOriginalMusic: boolean;
  /** Max continuous clip duration in seconds (micro-cuts to reduce Content ID matches) */
  maxContinuousClipSec: number;
  /** Automatically invent/replace original character & movie names with Vietnamese/safe aliases */
  aliasCharacters: boolean;
  aspect: RecapAspect;
  subMode: RecapSubMode;
  /** OpenType font family from core/subtitles/fonts.ts (default: Be Vietnam Pro) */
  subFont?: string;
  band?: { yPct: number; hPct: number };
  voiceEngine: RecapVoiceEngine;
  voiceId: string;
  bgmTrack?: string;
  /** Optional creator custom angle / focus note before AI writes the script */
  customAngle?: string;
  /** 'pro' = 2-call (Story Bible+Script + Copyeditor Reflection), 'fast' = 1-call ultra-lean */
  generationMode?: RecapGenerationMode;
  /** Mix subtle SFX cues (whoosh/slam/ding/pop) on hook/twist/punchline beats */
  enableSfx?: boolean;
}

export interface PlatformMonetizationVerdict {
  status: PlatformStatus;
  labelVi: string;
  labelEn: string;
  reasonsVi: string[];
  reasonsEn: string[];
}

export interface MonetizationAssessment {
  youtubeYpp: PlatformMonetizationVerdict & { midRollEligible: boolean };
  tiktokRewards: PlatformMonetizationVerdict;
  facebookWatch: PlatformMonetizationVerdict;
  overallTag: 'ypp_safe' | 'ypp_caution' | 'no_ypp_recap';
  score: number;
}

export interface TimelineFusionChapter {
  chapterId: number;
  start: number;
  end: number;
  sceneCount: number;
  speechRatio: number;
  transcriptPreview: string;
  contactSheet?: string | null;
}

export interface TimelineWord {
  start: number;
  end: number;
  word: string;
}

export interface TimelineSegment {
  id: number;
  start: number;
  end: number;
  speaker?: string;
  text: string;
  source?: string;
  asrText?: string;
  ocrText?: string;
  ocrMatch?: number;
  words?: TimelineWord[];
}

export interface TimelineBlock {
  id: number;
  start: number;
  end: number;
  speaker: string;
  segIds: number[];
  text: string;
  ocrHints?: string[];
}

export interface TimelineFusion {
  version?: number;
  id: string;
  video: string;
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
  sourceLang: string;
  langProbability: number;
  asrModel?: string;
  asrAudioSource?: string;
  detectedBand?: { yPct: number; hPct: number } | null;
  ocr?: {
    available: boolean;
    engine?: string | null;
    matched: number;
    rescuedCount: number;
    reason?: string;
  };
  speakers?: Array<{
    id: string;
    gender: string;
    medianF0: number;
    segmentCount: number;
  }>;
  energyPeaks?: Array<{ t: number; score: number }>;
  sceneCutCount: number;
  sceneCuts: number[];
  segmentCount: number;
  segments: TimelineSegment[];
  blockCount?: number;
  blocks?: TimelineBlock[];
  digestFile?: string;
  digestChars?: number;
  contactSheets: Array<{ file: string; start: number; end: number; timestamps?: number[] }>;
  chapters: TimelineFusionChapter[];
  separation: {
    available: boolean;
    engine?: string | null;
    mode?: 'full_preseparated' | 'on_demand_beats' | 'none';
    vocalsPath?: string;
    reason?: string;
  };
}

export interface RecapLastGenStats {
  engine: string;
  model?: string;
  tokensUsed?: number;
  mode: RecapGenerationMode;
  reflectionFixes?: number;
  elapsedMs: number;
  generatedAt: string;
}

export interface RecapProject {
  id: string;
  itemId: string;
  /** Original recap id when branched into a fresh non-destructive version (_v2, _v3…). */
  parentId?: string;
  /** Original inspected folder id inside workspace/trends/inspected/ (shared by forks to avoid re-download). */
  sourceItemId?: string;
  title: string;
  translatedTitle?: string;
  hookTitle?: string;
  showOpeningTitle?: boolean;
  ratingScore?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  sourcePlatform?: string;
  sourceDurationSec: number;
  video: string;
  config: RecapConfig;
  storyBible?: RecapStoryBible;
  characterAliases: CharacterAlias[];
  beats: RecapBeat[];
  linterReport?: RecapLinterReport;
  lastGenStats?: RecapLastGenStats;
  monetization: MonetizationAssessment;
  updatedAt: string;
}

export interface RecapRenderResult {
  ok: boolean;
  outDir: string;
  finalMp4: string;
  qaGrid: string;
  durationSec: number;
  lufs: number | null;
  warnings: string[];
}
