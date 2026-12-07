/**
 * Format-Separated Visual Style Prompt Engine (`core/llm/visual_style_prompts.ts`)
 *
 * Single Source of Truth for image-generation prompts across:
 *   1. `threejs-2d3d:ai_25d`       — 2D Chibi-Bean Cartoon Standees on 3D Diorama (Image-1 proven DNA)
 *   2. `threejs-2d3d:ai_stickman`  — 2D Stickman / Người Que Standees on 3D Diorama
 *   3. `shadiao-bear:full_chibi`   — 2D Chinese Manhua / Donghua Chibi Pro (bold ink + crisp 2-tone cel-shading)
 *   4. `shadiao-bear:full_bear`    — Viral Shadiao Panda-Bear (`熊猫头`) Head + Crisp Cel-Shaded Chibi Body
 *   5. `shadiao-bear:hybrid_flip`  — Clean Chibi Anime Head (unobstructed faceBox for Bear-Flip) + Chibi Body
 *   6. `shadiao-bear:stickman`     — High-Craft 2D Stickman (`火柴人` / Người Que) Character + Genre Costume
 *
 * Strictly separates each video format & style so prompts NEVER bleed across engines.
 */

export type VisualStyleProfileId =
  | 'threejs_ai_25d'
  | 'threejs_ai_stickman'
  | 'shadiao_full_chibi'
  | 'shadiao_full_bear'
  | 'shadiao_hybrid_flip'
  | 'shadiao_stickman';

export interface VisualStyleProfile {
  id: VisualStyleProfileId;
  engine: 'threejs-2d3d' | 'shadiao-bear';
  labelVi: string;
  labelEn: string;
  /** Core character art direction (bold ink, cel-shading, proportions, face rules). */
  characterStylePrompt: string;
  /** Pose & framing rule for single full-body front/idle sprite. */
  characterFrontPosePrompt: string;
  /** Chroma key & isolation suffix (guaranteed 4-corner alpha cutout). */
  isolationSuffix: string;
  /** Background style direction matching this character style. */
  backgroundStyleByGenre: (genre: string) => string;
  /** Prop / cutout style direction. */
  propStylePrompt: string;
  /** Story Bible Turn-0 lock lines for Gemini Web 1-Thread consistency. */
  storyBibleLockLines: string[];
  /** Rewrite lock for Studio Tab 3 `rewrite-prompt`. */
  rewriteLockCharacter: string;
  rewriteLockBackground: string;
}

const CHROMA_ISOLATION_SUFFIX =
  'Centered full-body with generous margin on a PURE FLAT SOLID NEON CHROMA GREEN (#00FF00) background, ZERO ground shadow, ZERO floor line, ZERO text, ZERO labels, ZERO watermark.';

export const VISUAL_STYLE_PROFILES: Record<VisualStyleProfileId, VisualStyleProfile> = {
  threejs_ai_25d: {
    id: 'threejs_ai_25d',
    engine: 'threejs-2d3d',
    labelVi: '2D-in-3D Chibi-Bean Cartoon (Paper-Cut Diorama)',
    labelEn: '2D-in-3D Chibi-Bean Cartoon Standee',
    characterStylePrompt:
      'Bold thick black ink outlines (#111827), stylized 2D stick-figure / chibi-bean cartoon character, expressive oversized round cartoon head, crisp flat cel-shading with subtle rim highlight, distinctive detailed hairstyle & role-accurate outfit, simplified expressive limbs',
    characterFrontPosePrompt:
      'full-body standing upright front view, neutral friendly closed-mouth pose ready for lip-sync, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: () =>
      'Stylized 2D cartoon illustration with bold thick black ink outlines (#111827), crisp flat cel-shading, vibrant clean colors, full-bleed edge-to-edge composition, zero text, zero watermark',
    propStylePrompt:
      'Bold thick black ink outlines (#111827), iconic stylized 2D cartoon prop, crisp flat cel-shading with bright clean colors, no human hands holding it unless requested',
    storyBibleLockLines: [
      '- LOCKED FORMAT: 2D-in-3D Paper-Cut Cartoon Diorama (`threejs-2d3d:ai_25d`).',
      '- Bold thick black ink outlines (#111827), oversized round chibi-bean cartoon head, crisp flat cel-shading, simplified expressive limbs.',
      '- Single full-body centered character per image, calm closed neutral mouth ready for lip-sync, on pure solid neon chroma green (#00FF00), ZERO ground shadow, ZERO text.',
    ],
    rewriteLockCharacter:
      'FORMAT: 2D-in-3D Cartoon Diorama (Chibi-Bean). Keep bold thick black ink outlines (#111827), crisp flat cel-shading, oversized round cartoon head, closed neutral mouth ready for lip-sync, full-body centered on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 2D-in-3D Cartoon Diorama Mural/Backdrop. Full-bleed edge-to-edge 2D cartoon ink + crisp flat cel-shading, zero text/watermarks.',
  },

  threejs_ai_stickman: {
    id: 'threejs_ai_stickman',
    engine: 'threejs-2d3d',
    labelVi: '2D-in-3D Người Que Biểu Cảm B6+ (Meme Stickman Diorama)',
    labelEn: '2D-in-3D Expressive Meme Stickman B6+ Standee',
    characterStylePrompt:
      'High-craft Expressive Meme Stickman / Stick-Figure cartoon character (B6+ viral explainer standard): slightly squashed hand-drawn asymmetric crisp matte-white head with bold variable-weight dark ink contour (#111827), subtle soft lavender-gray under-chin shadow harmonizing with 3D diorama lighting, expressive heavy-lidded eyes and asymmetric meme eyebrows with sharp personality, agile bold dark-ink stick arms and legs with confident line weight, wearing a vivid matte flat cel-shaded era/role-accurate outfit, hair, hat, or signature prop with unmistakable silhouette',
    characterFrontPosePrompt:
      'full-body standing upright front view, expressive meme stickman attitude, clean closed neutral mouth ready for lip-sync, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: () =>
      'Clean high-contrast 2D animated vector-comic background with bold crisp dark ink linework (#111827) and flat cel-shading so white-headed expressive stickman characters pop clearly, full-bleed edge-to-edge, zero text, zero watermark',
    propStylePrompt:
      'Bold thick black ink outlines (#111827), iconic stylized 2D stickman-animation prop, crisp matte flat cel-shading with vivid readable silhouette, no human hands holding it unless requested',
    storyBibleLockLines: [
      '- LOCKED FORMAT: 2D-in-3D Expressive Meme Stickman B6+ Diorama (`threejs-2d3d:ai_stickman`).',
      '- Slightly squashed asymmetric crisp matte-white stickman head with bold variable-weight dark ink outline (#111827), subtle lavender-gray chin shadow, expressive heavy-lidded eyes & asymmetric meme eyebrows, agile bold dark-ink stick limbs, vivid matte flat cel-shaded era-accurate outfit/accessories.',
      '- Single full-body centered stickman per image, clean closed neutral mouth ready for lip-sync, on pure solid neon chroma green (#00FF00), ZERO ground shadow, ZERO text.',
    ],
    rewriteLockCharacter:
      'FORMAT: 2D-in-3D Expressive Meme Stickman B6+. MUST keep slightly squashed asymmetric matte-white stickman head with bold variable-weight ink outline (#111827), soft lavender-gray chin shadow, heavy-lidded expressive eyes & asymmetric brows, bold dark-ink stick limbs, vivid matte flat cel-shaded outfit/props, closed neutral mouth ready for lip-sync, full-body centered on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 2D-in-3D Stickman Comic Backdrop. Crisp bold dark ink outlines + clean flat cel-shading so stickman characters stand out cleanly, zero text/watermarks.',
  },

  shadiao_full_chibi: {
    id: 'shadiao_full_chibi',
    engine: 'shadiao-bear',
    labelVi: 'Hoạt hình 2D Chibi Manhua / Donghua Pro',
    labelEn: '2D Manhua / Donghua Chibi Pro',
    characterStylePrompt:
      'Masterpiece 2D Chinese Manhua / Donghua Q-version Chibi character illustration (2.3-head proportion), bold crisp dark ink outlines (#111827) with clean line weight hierarchy, ultra-crisp 2-tone flat cel-shading with subtle rim highlight, expressive large glossy anime eyes, multi-strand sculpted hair, richly detailed genre-accurate layered costume with clean readable silhouette',
    characterFrontPosePrompt:
      'single centered full-body standing upright 3/4 front view looking slightly right, confident charismatic posture, calm closed neutral mouth (NO open mouth, NO teeth showing) ready for lip-sync, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: (genre: string) => {
      if (genre === 'xianxia') {
        return 'Masterpiece 2D Chinese Xianxia Donghua / Guofeng painted background illustration (16:9 widescreen), crisp architectural ink linework with rich luminous cel-watercolor shading, misty jade mountains, tranquil atmospheric depth, professional anime studio quality';
      }
      if (genre === 'xuanhuan') {
        return 'Masterpiece 2D East-Asian Xuanhuan fantasy painted background illustration (16:9 widescreen), crisp dark architectural ink outlines, ancient arcane monoliths, glowing floating runes, epic dramatic lighting, anime studio quality';
      }
      if (genre === 'zombie') {
        return 'Masterpiece 2D post-apocalyptic survival anime background illustration (16:9 widescreen), crisp dark architectural ink linework, overgrown broken concrete structures, moody cinematic rim lighting, clean high-contrast cel-shading';
      }
      return 'Masterpiece 2D modern East-Asian manhua interior/city background illustration (16:9 widescreen), crisp architectural ink perspective, vibrant clean cel-shading, warm cinematic lighting';
    },
    propStylePrompt:
      'Bold crisp dark ink outlines (#111827), high-craft 2D Chinese donghua/manhua stage prop illustration, clean 2-tone cel-shading with bright readable silhouette, eye-level 3/4 view',
    storyBibleLockLines: [
      '- LOCKED FORMAT: 2D Chinese Manhua / Donghua Q-Version Chibi Pro (`shadiao-bear:full_chibi`).',
      '- 2.3-head Q-version chibi anime proportions, bold crisp dark ink outlines (#111827), clean 2-tone cel-shading + subtle rim highlight, cohesive studio color harmony.',
      '- Single centered full-body character per draw (100% pixel resolution), calm closed neutral mouth (NO open teeth/grin) ready for lip-sync, pure flat solid chroma green (#00FF00) background, ZERO ground shadow, ZERO text.',
      '- Backgrounds MUST have a clean spacious foreground floor occupying the bottom 30% of the 16:9 frame with ZERO people.',
    ],
    rewriteLockCharacter:
      'FORMAT: 2D Manhua/Donghua Chibi Pro (`shadiao-bear:full_chibi`). Keep 2.3-head Q-version chibi anime proportions, bold crisp dark ink outlines (#111827), clean 2-tone cel-shading, calm closed neutral mouth ready for lip-sync, centered full-body on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 16:9 2D Manhua/Donghua Background. Keep crisp architectural ink linework, clean spacious foreground floor at bottom 30%, ZERO people/characters, zero text/watermarks.',
  },

  shadiao_full_bear: {
    id: 'shadiao_full_bear',
    engine: 'shadiao-bear',
    labelVi: 'Hoạt hình Gấu / 熊猫头 Shadiao Pro (100% Mặt Gấu)',
    labelEn: 'Shadiao Panda-Bear (熊猫头) Pro',
    characterStylePrompt:
      'Iconic viral Chinese Shadiao Panda-Bear (熊猫头 / Bilibili top-tier comedy donghua) 2D character illustration (2.3-head chibi proportion): pure crisp matte-white round/oval cartoon meme face with thick bold black ink contour (#111827), classic minimalist comic black-ink eyebrows, expressive deadpan/smug comic eyes, tiny rosy cheek blush, and clean closed neutral mouth — hilariously and seamlessly joined onto a sharp, bold-inked (#111827) 2D flat cel-shaded chibi costume body with vivid colors and crisp silhouette',
    characterFrontPosePrompt:
      'single centered full-body standing upright 3/4 front view looking slightly right, comedic charismatic posture, clean closed neutral mouth (NO open mouth, NO teeth showing) ready for lip-sync, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: (genre: string) => {
      if (genre === 'xianxia') {
        return 'Crisp high-contrast 2D Chinese Xianxia Shadiao Donghua background illustration (16:9 widescreen), clean dark ink architectural outlines, vibrant flat-to-cel painted jade mountains and wooden pavilions so white-faced Panda-Bear characters pop immediately';
      }
      if (genre === 'xuanhuan') {
        return 'Crisp high-contrast 2D Xuanhuan fantasy Shadiao animation background (16:9 widescreen), bold dark ink architectural outlines, vivid cel-shaded glowing rune arena and dramatic sky so white-faced Panda-Bear characters stand out sharply';
      }
      if (genre === 'zombie') {
        return 'Crisp high-contrast 2D post-apocalyptic Shadiao animation background (16:9 widescreen), bold dark ink linework, clean cel-shaded ruined city/bunker with clear color separation so white-faced Panda-Bear characters pop sharply';
      }
      return 'Crisp high-contrast 2D modern urban Shadiao comedy animation background (16:9 widescreen), bold clean architectural ink lines, vibrant flat cel-shading, bright readable interior/street lighting';
    },
    propStylePrompt:
      'Bold thick black ink outlines (#111827), iconic 2D Shadiao comedy animation prop, crisp flat cel-shading with bright high-contrast colors, eye-level 3/4 view',
    storyBibleLockLines: [
      '- LOCKED FORMAT: Viral Chinese Shadiao Panda-Bear (`熊猫头`) 2D Animation Pro (`shadiao-bear:full_bear`).',
      '- EVERY character has the iconic pure crisp white round/oval Shadiao Panda-Bear meme head with thick bold black ink outline (#111827), funny expressive comic ink brows/eyes, and clean closed neutral mouth, seamlessly wearing their genre-accurate bold-inked flat cel-shaded chibi hair/hat and costume body.',
      '- Single centered full-body character per draw on pure flat solid chroma green (#00FF00), ZERO ground shadow, ZERO text.',
      '- Backgrounds MUST use clean bold-ink 2D cel-shading with a spacious foreground floor at bottom 30% and ZERO people.',
    ],
    rewriteLockCharacter:
      'FORMAT: Shadiao Panda-Bear (`熊猫头` / Hoạt hình Gấu Pro). MUST keep pure white round/oval cartoon meme face with thick black ink outline (#111827), expressive comic ink brows/eyes, closed neutral mouth ready for lip-sync, paired with bold-inked flat cel-shaded chibi costume body, centered full-body on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 16:9 2D Shadiao Comedy Animation Background. Crisp bold ink outlines + vibrant clean cel-shading, spacious foreground floor at bottom 30%, ZERO people, zero text/watermarks.',
  },

  shadiao_hybrid_flip: {
    id: 'shadiao_hybrid_flip',
    engine: 'shadiao-bear',
    labelVi: 'Hybrid Anime + Lật Mặt Gấu Pro',
    labelEn: 'Hybrid Chibi Anime + Bear-Flip Pro',
    characterStylePrompt:
      'High-craft 2D Chinese Manhua / Donghua Q-version Chibi character illustration (2.3-head proportion), bold thick black ink outlines (#111827), crisp flat 2-tone cel-shading with subtle rim highlight, clean unobstructed front-facing anime face (no hands or heavy bangs covering cheeks/eyes so comedy Bear-Face flip overlays cleanly), expressive anime eyes, vibrant detailed genre costume',
    characterFrontPosePrompt:
      'single centered full-body standing upright front 3/4 view looking slightly right, unobstructed face, calm closed neutral mouth (NO open mouth, NO teeth showing) ready for lip-sync & bear-face flip, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: (genre: string) => VISUAL_STYLE_PROFILES.shadiao_full_chibi.backgroundStyleByGenre(genre),
    propStylePrompt:
      'Bold thick black ink outlines (#111827), crisp 2D Manhua/Shadiao stage prop illustration, flat 2-tone cel-shading with bright clean colors, eye-level 3/4 view',
    storyBibleLockLines: [
      '- LOCKED FORMAT: Hybrid 2D Manhua Chibi + Comedy Bear-Flip (`shadiao-bear:hybrid_flip`).',
      '- 2.3-head Q-version chibi anime proportions, bold thick black ink outlines (#111827), crisp flat 2-tone cel-shading, clean unobstructed face and calm closed neutral mouth so our engine can lip-sync and snap Bear-Face meme overlays cleanly.',
      '- Single centered full-body character per draw on pure flat solid chroma green (#00FF00), ZERO ground shadow, ZERO text.',
      '- Backgrounds MUST have a clean spacious foreground floor at bottom 30% with ZERO people.',
    ],
    rewriteLockCharacter:
      'FORMAT: Hybrid 2D Manhua Chibi + Bear-Flip (`shadiao-bear:hybrid_flip`). Keep 2.3-head chibi proportions, bold thick black ink outlines (#111827), crisp flat cel-shading, unobstructed face with calm closed neutral mouth, centered full-body on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 16:9 2D Manhua/Donghua Background. Crisp architectural ink linework, spacious foreground floor at bottom 30%, ZERO people, zero text/watermarks.',
  },

  shadiao_stickman: {
    id: 'shadiao_stickman',
    engine: 'shadiao-bear',
    labelVi: 'Hoạt hình Người Que / 火柴人 Stickman Pro',
    labelEn: '2D Stickman / Stick-Figure Action Pro',
    characterStylePrompt:
      'Masterpiece stylized 2D Stickman / Stick-Figure animation character (inspired by Henry Stickmin, Alan Becker & top viral stickman donghua): iconic pure crisp white circular head with bold thick uniform black ink outline (#111827), sharp expressive comic eyes & eyebrows, clean closed neutral mouth, sleek agile black-ink stickman body & limbs with dynamic silhouette, dressed in vivid flat cel-shaded role-accurate signature costume, hair/headband/hat, cape/jacket/armor and iconic prop so every stickman character has unmistakable personality',
    characterFrontPosePrompt:
      'single centered full-body standing upright dynamic front 3/4 view looking slightly right, iconic stickman silhouette, clean closed neutral mouth (NO open mouth, NO teeth showing) ready for lip-sync, feet fully visible',
    isolationSuffix: CHROMA_ISOLATION_SUFFIX,
    backgroundStyleByGenre: (genre: string) => {
      if (genre === 'xianxia') {
        return 'Crisp stylized 2D Stickman-Animation Xianxia background illustration (16:9 widescreen), bold clean dark ink architectural outlines (#111827), flat vibrant cel-shaded floating jade peaks, stone martial arena, and clean sky so black-and-white stickman fighters pop with 100% clarity';
      }
      if (genre === 'xuanhuan') {
        return 'Crisp stylized 2D Stickman-Animation fantasy battleground (16:9 widescreen), bold clean dark ink outlines (#111827), vibrant flat cel-shaded arcane pillars and dramatic energy horizon with clean visual breathing room for stickman combat';
      }
      if (genre === 'zombie') {
        return 'Crisp stylized 2D Stickman-Animation post-apocalyptic background (16:9 widescreen), bold dark ink comic outlines (#111827), clean flat cel-shaded ruined concrete highway/bunker with high-contrast lighting so stickman characters pop sharply';
      }
      return 'Crisp stylized 2D Stickman-Animation modern urban/office background (16:9 widescreen), bold clean dark ink comic outlines (#111827), vibrant flat cel-shading, clean uncluttered perspective so stickman characters stand out immediately';
    },
    propStylePrompt:
      'Bold thick black ink outlines (#111827), iconic 2D Stickman-Animation prop/weapon, crisp flat cel-shading with vibrant high-contrast silhouette, eye-level 3/4 view',
    storyBibleLockLines: [
      '- LOCKED FORMAT: High-Craft 2D Stickman / Người Que (`火柴人`) Animation Pro (`shadiao-bear:stickman`).',
      '- EVERY character is an iconic 2D Stickman: pure crisp white circular head with bold thick black ink outline (#111827), sharp expressive comic eyes/brows, sleek agile black-ink stick limbs, wearing vivid flat cel-shaded role-accurate outfit/accessories/props.',
      '- Single centered full-body stickman per draw on pure flat solid chroma green (#00FF00), calm closed neutral mouth ready for lip-sync, ZERO ground shadow, ZERO text.',
      '- Backgrounds MUST use clean bold-ink flat cel-shaded comic art (NOT cluttered photorealistic/watercolor) with a spacious foreground floor at bottom 30% and ZERO people.',
    ],
    rewriteLockCharacter:
      'FORMAT: 2D Stickman / Người Que Pro (`shadiao-bear:stickman`). MUST keep pure crisp white circular stickman head with bold thick black ink outline (#111827), sleek black-ink stickman body & limbs, vivid flat cel-shaded role-accurate outfit/props, closed neutral mouth ready for lip-sync, centered full-body on pure solid neon chroma green (#00FF00), zero ground shadow, zero text.',
    rewriteLockBackground:
      'FORMAT: 16:9 2D Stickman Comic/Animated Background. Crisp bold dark ink outlines (#111827) + clean flat cel-shading, spacious foreground floor at bottom 30%, ZERO people, zero text/watermarks.',
  },
};

export function resolveVisualStyleProfile(
  engine: 'threejs-2d3d' | 'shadiao-bear',
  styleMode?: string,
): VisualStyleProfile {
  if (engine === 'threejs-2d3d') {
    return styleMode === 'ai_stickman'
      ? VISUAL_STYLE_PROFILES.threejs_ai_stickman
      : VISUAL_STYLE_PROFILES.threejs_ai_25d;
  }
  if (styleMode === 'full_bear') return VISUAL_STYLE_PROFILES.shadiao_full_bear;
  if (styleMode === 'hybrid_flip') return VISUAL_STYLE_PROFILES.shadiao_hybrid_flip;
  if (styleMode === 'stickman') return VISUAL_STYLE_PROFILES.shadiao_stickman;
  return VISUAL_STYLE_PROFILES.shadiao_full_chibi;
}
