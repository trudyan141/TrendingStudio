import type { CompiledShadiaoScript } from './local_director.js';
import type { SeriesBible } from './types.js';

export interface ConsistencyIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  sceneId?: number;
}

const GENRE_FORBIDDEN_VFX: Record<string, string[]> = {
  xianxia: ['gun_burst', 'sniper_lock', 'acid_cloud'],
  modern: ['domain_dark', 'ten_thousand_swords', 'lightning_tribulation', 'zombie_slash'],
};

/**
 * 0-Token Consistency Linter:
 * Checks compiled script.json against itself and SERIES_BIBLE.json before rendering:
 *  - Dead character revival detection (unless flashback)
 *  - Genre-mismatched VFX alert (e.g. gunfire in Xianxia without cross-genre intent)
 *  - Missing speaker/background bindings
 *  - Word count / duration pacing sanity
 */
export function lintShadiaoScript(
  script: CompiledShadiaoScript,
  bible?: SeriesBible | null,
): { ok: boolean; issues: ConsistencyIssue[] } {
  const issues: ConsistencyIssue[] = [];
  const genre = script.shadiao.genre;

  if (!script.scenes.length) {
    issues.push({ severity: 'error', code: 'EMPTY_SCENES', message: 'Kịch bản chưa có cảnh nào.' });
    return { ok: false, issues };
  }

  // 1. Check dead character revival against Series Bible
  if (bible) {
    for (const s of script.scenes) {
      const isFlashback = /hồi ức|quá khứ|trước kia|flashback/i.test(s.narration);
      if (isFlashback) continue;
      for (const a of s.shadiaoShot?.actors ?? []) {
        const entry = bible.castRegistry[a.id];
        if (entry?.status === 'dead') {
          issues.push({
            severity: 'error',
            code: 'DEAD_CHARACTER_REVIVED',
            sceneId: s.id,
            message: `Cảnh ${s.id}: Nhân vật "${entry.name}" (${a.id}) đã chết ở tập trước nhưng xuất hiện lại (không phải hồi ức).`,
          });
        }
      }
    }
  }

  // 2. Check missing character / background references + forbidden genre VFX
  const forbidden = new Set(GENRE_FORBIDDEN_VFX[genre] ?? []);
  for (const s of script.scenes) {
    if (s.speaker !== 'narrator' && !script.shadiao.characters[s.speaker]) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_SPEAKER',
        sceneId: s.id,
        message: `Cảnh ${s.id}: Speaker "${s.speaker}" chưa được khai báo trong danh sách nhân vật.`,
      });
    }
    if (s.shadiaoShot?.bgId && !script.shadiao.backgrounds[s.shadiaoShot.bgId]) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_BG',
        sceneId: s.id,
        message: `Cảnh ${s.id}: Bối cảnh "${s.shadiaoShot.bgId}" chưa được khai báo.`,
      });
    }
    for (const v of s.shadiaoShot?.vfx ?? []) {
      if (forbidden.has(v)) {
        issues.push({
          severity: 'warning',
          code: 'CROSS_GENRE_VFX',
          sceneId: s.id,
          message: `Cảnh ${s.id}: VFX "${v}" thường không thuộc thể loại "${genre}" (bỏ qua nếu truyện xuyên không cố ý).`,
        });
      }
    }
  }

  // 3. Check total spoken words vs target duration
  const totalWords = script.scenes.reduce((acc, s) => acc + s.narration.trim().split(/\s+/).filter(Boolean).length, 0);
  const estSec = totalWords / (script.ttsEngine === 'vieneu' ? 3.35 : 4.1);
  if (estSec > script.maxDurationSec * 1.15) {
    issues.push({
      severity: 'warning',
      code: 'DURATION_OVER_BUDGET',
      message: `Ước lượng thời lượng ~${estSec.toFixed(1)}s (${totalWords} từ) vượt mục tiêu ${script.targetDurationSec}s.`,
    });
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
