export type RecapStyle = 'story_recap' | 'review_critique' | 'funny_roast' | 'deep_analysis';
export type RecapDurationPreset = 'shorts_60' | 'short_3m' | 'mid_6m' | 'yt_12m' | 'custom';
export type RecapAudioOwner = 'narration' | 'original_dialogue' | 'action_sound';
export type RecapAspect = '9:16' | '16:9';
export type RecapSubMode = 'clean_pill' | 'blur_band' | 'delogo' | 'none';
export type RecapVoiceEngine = 'vieneu' | 'edge';
export type PlatformStatus = 'green' | 'yellow' | 'red';

export interface CharacterAlias {
  original: string;
  alias: string;
  role?: string;
}

export interface RecapBeat {
  id: number;
  clipStart: number;
  clipEnd: number;
  audioOwner: RecapAudioOwner;
  narrationText: string;
  originalQuote?: string;
  commentaryNote?: string;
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
  band?: { yPct: number; hPct: number };
  voiceEngine: RecapVoiceEngine;
  voiceId: string;
  bgmTrack?: string;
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

export interface TimelineFusion {
  id: string;
  video: string;
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
  sourceLang: string;
  langProbability: number;
  sceneCutCount: number;
  sceneCuts: number[];
  segmentCount: number;
  segments: Array<{ id: number; start: number; end: number; text: string }>;
  contactSheets: Array<{ file: string; start: number; end: number }>;
  chapters: TimelineFusionChapter[];
  separation: {
    available: boolean;
    engine?: string | null;
    mode?: 'full_preseparated' | 'on_demand_beats' | 'none';
    vocalsPath?: string;
    reason?: string;
  };
}

export interface RecapProject {
  id: string;
  itemId: string;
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
  characterAliases: CharacterAlias[];
  beats: RecapBeat[];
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
