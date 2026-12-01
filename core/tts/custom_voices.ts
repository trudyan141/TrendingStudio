import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BgmCategoryId } from '../audio/bgm_fetch.js';

export type VoiceYppTag = 'ypp_safe' | 'ypp_ai_label' | 'no_ypp';

export interface VoiceYppTagDef {
  id: VoiceYppTag;
  badge: string;
  labelVi: string;
  labelEn: string;
  tooltipVi: string;
  tooltipEn: string;
}

export const VOICE_YPP_TAGS: Record<VoiceYppTag, VoiceYppTagDef> = {
  ypp_safe: {
    id: 'ypp_safe',
    badge: '🟢 YPP Safe',
    labelVi: 'An toàn kiếm tiền YouTube YPP / TikTok',
    labelEn: 'Safe for YouTube YPP / TikTok Monetization',
    tooltipVi:
      'Giọng VieNeu Apache-2.0 gốc, giọng Lai tạo mới (Voice Morph từ Apache-2.0) hoặc giọng thu âm tự sở hữu. An toàn 100% để bật kiếm tiền YPP.',
    tooltipEn:
      'Apache-2.0 VieNeu preset, newly morphed Apache-2.0 voice, or your own licensed recording. 100% safe for YPP monetization.',
  },
  ypp_ai_label: {
    id: 'ypp_ai_label',
    badge: '🟡 YPP + Nhãn AI',
    labelVi: 'Bật YPP được (tick nhãn AI nếu tả thực)',
    labelEn: 'YPP Allowed (AI disclosure if realistic)',
    tooltipVi:
      'Giọng AI Gemini / Edge Neural: dùng thương mại hợp lệ, nên gắn nhãn "Nội dung tổng hợp/AI" trong YouTube Studio nếu nội dung mô phỏng người thật.',
    tooltipEn:
      'Gemini / Edge Neural AI voice: commercial use allowed; check YouTube AI disclosure if depicting realistic scenes.',
  },
  no_ypp: {
    id: 'no_ypp',
    badge: '🔴 No-YPP (Điều khoản)',
    labelVi: 'KHÔNG bật kiếm tiền (giới hạn điều khoản / phi thương mại)',
    labelEn: 'DO NOT Monetize (Restricted Terms / Non-Commercial)',
    tooltipVi:
      'Giọng clone trực tiếp (1:1) từ audio AI bên thứ 3 hoặc giọng chưa có giấy phép thương mại. Chỉ dùng để test hoặc kênh không bật YPP để tránh vi phạm điều khoản.',
    tooltipEn:
      'Direct 1:1 voice clone from 3rd-party AI audio or unlicensed speaker. For testing / non-monetized channels only.',
  },
};

export interface CustomVoiceMeta {
  id: string;
  kind: 'morph' | 'clone';
  lang: 'vi' | 'en';
  gender: 'male' | 'female';
  category: BgmCategoryId;
  yppTag: VoiceYppTag;
  sourceNote: string;
  voiceA?: string;
  voiceB?: string;
  styleVoice?: string;
  mix?: number;
  formantPct?: number;
  pitchSt?: number;
  recommendedRate?: string;
  createdAt: string;
}

const VOICES_DIR = resolve('workspace/assets/voices');
const META_PATH = join(VOICES_DIR, 'custom_voices_meta.json');
const VEC_PATH = join(VOICES_DIR, 'custom_voices.json');

export function readCustomVoicesMeta(): CustomVoiceMeta[] {
  if (!existsSync(META_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(META_PATH, 'utf8')) as CustomVoiceMeta[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertCustomVoiceMeta(entry: CustomVoiceMeta): CustomVoiceMeta[] {
  mkdirSync(VOICES_DIR, { recursive: true });
  const list = readCustomVoicesMeta().filter((x) => x.id !== entry.id);
  list.unshift(entry);
  writeFileSync(META_PATH, JSON.stringify(list, null, 2));
  return list;
}

export function deleteCustomVoice(voiceId: string): CustomVoiceMeta[] {
  const list = readCustomVoicesMeta().filter((x) => x.id !== voiceId);
  mkdirSync(VOICES_DIR, { recursive: true });
  writeFileSync(META_PATH, JSON.stringify(list, null, 2));
  if (existsSync(VEC_PATH)) {
    try {
      const vec = JSON.parse(readFileSync(VEC_PATH, 'utf8')) as { meta?: unknown; presets?: Record<string, unknown> };
      if (vec?.presets && voiceId in vec.presets) {
        delete vec.presets[voiceId];
        writeFileSync(VEC_PATH, JSON.stringify(vec, null, 2));
      }
    } catch {
      // ignore
    }
  }
  return list;
}
