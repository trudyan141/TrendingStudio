export const MOTION_THEMES = [
  'editorial_dark',
  'clean_finance',
  'cyber_terminal',
  'newsroom_crimson',
  'emerald_wealth',
] as const;

export type MotionThemeId = (typeof MOTION_THEMES)[number];

export const MOTION_TEMPLATES = [
  'hook_stat',
  'bar_chart',
  'line_chart',
  'comparison_split',
  'timeline_steps',
  'news_card',
  'pie_donut',
  'takeaway_cta',
  'custom',
] as const;

export type MotionTemplateId = (typeof MOTION_TEMPLATES)[number];

export const MOTION_TRANSITIONS = ['fade', 'slide_up', 'zoom_in', 'wipe', 'none'] as const;

export type MotionTransitionId = (typeof MOTION_TRANSITIONS)[number];

export interface MotionConfig {
  theme?: MotionThemeId | string;
  palette?: Record<string, string>;
  kicker?: string;
  channelHandle?: string;
  showProgressBar?: boolean;
  subtitleStyle?: 'kinetic_pill' | 'classic_stroke';
  customModule?: string;
}

export interface MotionMetricSpec {
  from?: number;
  to: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  label?: string;
}

export interface MotionBarItem {
  label: string;
  value: number;
  display?: string;
  highlight?: boolean;
  color?: string;
}

export interface MotionLinePoint {
  label: string;
  value: number;
  milestone?: boolean;
  note?: string;
}

export interface MotionComparisonSide {
  tag?: string;
  title: string;
  value: string;
  subtext?: string;
  tone?: 'positive' | 'negative' | 'neutral';
  points?: string[];
}

export interface MotionTimelineStep {
  stepLabel?: string;
  title: string;
  detail?: string;
  highlight?: boolean;
}

export interface MotionPieSlice {
  label: string;
  value: number;
  color?: string;
  highlight?: boolean;
}

export interface MotionVisualSpec {
  template: MotionTemplateId | string;
  kicker?: string;
  headline?: string;
  subheadline?: string;
  badge?: string;
  accent?: string;
  footerNote?: string;
  metric?: MotionMetricSpec;
  series?: number[];
  bars?: MotionBarItem[];
  unit?: string;
  benchmark?: { value: number; label: string };
  points?: MotionLinePoint[];
  left?: MotionComparisonSide;
  right?: MotionComparisonSide;
  delta?: string;
  steps?: MotionTimelineStep[];
  slices?: MotionPieSlice[];
  centerValue?: string;
  centerLabel?: string;
  bullets?: string[];
  formula?: string;
  cta?: string;
  source?: string;
  date?: string;
  highlightText?: string;
  quote?: string;
  props?: Record<string, unknown>;
}
