/**
 * Frozen Character DNA Anchors, Environment Specs, Negative Constraints,
 * Motion Grammar & High-Craft Showcase Prompts for all 19 Storytelling Styles
 * (`S0` + `A1–A9` + `B1–B9`).
 *
 * Synthesizes battle-tested stickman direction contracts (kaomei/stickman-video-director
 * Mode A & Mode B) upgraded for TrendingStudio's $0 Local State-Plate 2.5D Compositor
 * (Three Golden Laws: 4-frame pose_dissolve, overscan 1376x768/768x1376 camera motion,
 * sliding_doors/foreground_wipe, live style VFX, and Rough/Freehand strokes).
 */

import type { StoryStyleId } from './story_styles.js';

export interface StoryStyleDna {
  /** Verbatim anti-deformation character identity lock repeated on every plate/clip */
  characterDnaAnchor: string;
  /** Verbatim world, lighting, surface & palette specification */
  environmentSpec: string;
  /** Strict negative constraints preventing diffusion clutter, bug-eyes, or gibberish text */
  negativeConstraints: string;
  /** Recommended camera & animation rhythm for State-Plate 2.5D / AI Video */
  motionGrammar: string;
  /** Whether this style uses full-bleed overscan State Plates + 4-frame pose_dissolve */
  usesStatePlates: boolean;
  /** High-craft 16:9 showcase keyframe prompt used to paint `studio/assets/story-styles/<id>.webp` */
  previewShowcasePrompt: string;
}

export const STORY_STYLE_DNA: Record<StoryStyleId, StoryStyleDna> = {
  S0: {
    characterDnaAnchor:
      'Stylized 2D cartoon stick-figure / chibi-bean explainer character with bold thick black ink outlines, crisp flat cel-shading, expressive round head, simple dot eyes, and vibrant colored outfit standing inside a rich 3D PBR diorama set.',
    environmentSpec:
      'Miniature 3D PBR isometric architectural diorama with realistic soft directional daylight shadows, warm wood and brick textures, miniature props, and subtle depth-of-field bokeh.',
    negativeConstraints:
      'No photorealistic human skin, no creepy hyper-real faces, no cluttered watermark text, no broken anatomy, no flat empty void.',
    motionGrammar:
      'Multi-cut 3D cinema camera (establishing -> push-in -> over-shoulder -> hero close-up) with 3D gadgets and cutaway overlays.',
    usesStatePlates: false,
    previewShowcasePrompt:
      '3D PBR isometric diorama explainer scene, stylized 2D bold-ink cartoon stick-figure character with bright sky-blue hoodie standing inside a cozy miniature sunlit cafe and city street diorama with tiny glowing 3D bar chart hologram and golden coins, crisp Pixar-like miniature tilt-shift lighting, rich depth, ultra-clean 16:9 composition, zero text, zero watermark.',
  },

  A1: {
    characterDnaAnchor:
      'Minimalist two-dimensional white line animation stick figure with a crisp round white head, clean expressive cartoon eyes and mouth, connected white stick limbs, uniform medium-thick white ink weight, surrounded by darker muted gray crowd silhouettes for contrast. Accent colors affect only dramatic props and graphic metaphors.',
    environmentSpec:
      'Pure jet-black pitch-dark canvas (#050505), high-contrast minimalist composition with dramatic split-panel or spotlight framing, maximum of two saturated accent colors (vivid crimson red and glowing amber gold).',
    negativeConstraints:
      'No muddy gray background, no photorealistic textures, no 3D render gradients, no cluttered scenery, no extra limbs, no gibberish text, no watermarks.',
    motionGrammar:
      'Crisp 4-frame pose_dissolve between psychological states, dramatic slow push-in, selective neon accent pulse, split-panel slash reveals.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Ultra-clean minimalist 2D animated illustration on a pure pitch-black background (#050505), dramatic three-panel diagonal split composition: left panel shows one bright glowing white stick figure standing calm while a dense crowd of muted gray stick figures angrily point fingers at them; middle panel shows a crisp white envelope stamped with a bold vivid crimson red X; right panel shows a dramatic red-gloved hand slamming a rubber stamp with a glowing red X onto a white document. Bold crisp 2D editorial cartoon ink, viral YouTube philosophy explainer aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  A2: {
    characterDnaAnchor:
      'Minimalist 2D animated stick figure wearing a bright red knit beanie (smooth rounded top, strictly NO pom-pom) and a vibrant golden-yellow t-shirt, crisp white round head with simple expressive dot eyes and slight smile, clean black stick arms and legs, smooth modern 2D animation linework.',
    environmentSpec:
      'High-key Apple-keynote minimalist pure white studio space with subtle light-gray architectural perspective grid lines on the floor and clean white geometric abyss ledges, sleek glowing cyan and electric-blue holographic light trails and translucent glass UI elements.',
    negativeConstraints:
      'Strictly minimalist bright white studio aesthetic, NO pom-pom on beanie, no circuit board textures, no sci-fi spaceship corridors, no cracked concrete, no grunge textures, no photorealistic human skin, no speech bubbles, no text.',
    motionGrammar:
      'Smooth overscan dolly pan across studio grid, glowing cyan light-pen trail reveal, crisp 4-frame pose_dissolve on physical gestures.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Modern minimalist 2D animation frame in a bright high-key pure white architectural studio with subtle light-gray perspective floor grid and two sleek white geometric ledges separated by a clean gap. A charming 2D stick figure wearing a smooth bright red beanie (no pom-pom) and a yellow t-shirt with crisp black stick limbs stands on the left ledge holding a glowing cyan light-pen, drawing a luminous electric-blue energy bridge curving across the abyss toward the right ledge. Soft studio bounce lighting, crisp modern tech explainer aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  A3: {
    characterDnaAnchor:
      'Expressive hand-drawn 2D dark-comedy cartoon caveman stick figure with a white-filled round head, exaggerated deadpan or panicked cartoon eyes and eyebrows, thin black stick arms and legs, wearing a rough spotted leopard-fur or earthy brown animal-hide tunic, holding primitive stone props.',
    environmentSpec:
      'Warm earthy prehistoric cave interior and rocky cliffside painted in textured gouache and rough ink outlines, flickering orange campfire glow casting warm amber highlights against deep umber rock walls, subtle warm parchment paper grain.',
    negativeConstraints:
      'No modern electronics unless explicitly satirical, no sleek neon gradients, no 3D plastic CGI, no photorealism, no text, no watermarks.',
    motionGrammar:
      'Snappy comedic freeze-frames, 4-frame pose_dissolve for double-take reactions, flickering warm campfire light overlay, subtle handheld shake on punchlines.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Hand-drawn 2D dark-comedy cartoon illustration inside a warm earthy prehistoric stone cave lit by a crackling orange campfire. Two expressive stick-figure cavemen with white round heads, funny skeptical cartoon faces, black stick limbs, and rugged brown spotted animal-hide tunics sit around the fire while one proudly holds up a comically tiny stone wheel as the other stares deadpan. Rich textured rocky cave walls, warm amber firelight shadows, rough ink outlines, viral animated comedy style, 16:9 widescreen, zero text, zero watermark.',
  },

  A4: {
    characterDnaAnchor:
      'Warm minimalist 2D cartoon stick figure with a soft cream-white round head, gentle expressive dot eyes and subtle empathetic smile, slim cozy sweater or cardigan torso, thin dark ink stick limbs, natural relaxed posture.',
    environmentSpec:
      'Full-color cozy 2D animated everyday environment at golden hour or rainy twilight — warm neighborhood cafe, quiet train station platform, or sunlit window desk with glowing amber table lamps, soft atmospheric light rays, lush warm terracotta, ochre, and sage tones.',
    negativeConstraints:
      'No harsh neon cyberpunk colors, no aggressive clickbait arrows, no horror shadows, no photorealistic faces, no text, no watermarks.',
    motionGrammar:
      'Gentle slow overscan drift (1.5%–3% Ken Burns), warm floating dust motes, unhurried 5-frame pose_dissolve for quiet breathing and sipping tea.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Heartwarming full-color 2D animated cozy storytelling frame inside a quiet rainy evening neighborhood cafe. A minimalist white-headed stick figure wearing a cozy warm mustard-orange sweater sits by a rain-streaked wooden window holding a steaming ceramic mug of coffee, softly illuminated by a warm amber pendant lamp while golden bokeh street lights glow outside in the twilight blue rain. Gentle painterly gouache background, crisp warm dark-brown ink lines, healing lofi animation aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  A5: {
    characterDnaAnchor:
      'Historical cartoon character with a crisp white-filled round head and connected short white neck, expressive individual cartoon face with solid black oval eyes, thin black exposed stick limbs and small solid black mitten-shaped palms continuous with the wrists (no individual fingers), wearing rich period-accurate historical garments.',
    environmentSpec:
      'Full-color painterly cel-shaded historical setting (Edo Japan wooden street, Ancient Egypt temple, Roman forum, or Imperial Vietnamese courtyard) with authentic architecture, warm sunlit atmosphere, and crisp dark ink outlines.',
    negativeConstraints:
      'No individual drawn fingers or white cartoon gloves, no modern clothes, no photorealistic skin, no 3D plastic shaders, no text, no watermarks.',
    motionGrammar:
      'Storybook pan across historical architecture, crisp 4-frame pose_dissolve for witty character reactions, dramatic zoom-in on historical artifacts.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Vibrant full-color 2D historical cartoon animation frame set in sunlit Edo-period Japan. A witty round white-headed stick-figure samurai with a connected short white neck, expressive solid black oval eyes, thin black stick arms with small solid black mitten palms, topknot hair, and an indigo kimono with armor plates stands dramatically on a wooden temple courtyard holding a rolled bamboo scroll, with a crimson pagoda roof, drifting cherry blossom petals, and Mount Fuji in the painterly cel-shaded background. Crisp bold ink outlines, 16:9 widescreen, zero text, zero watermark.',
  },

  A6: {
    characterDnaAnchor:
      'Noir 2D animated stick figure with a crisp pale-white round head, introspective tired or focused eyes, wearing a signature burnt-orange hoodie with dark shadows across the folds, thin black stick limbs, subtle rim-lighting from nearby amber lamps.',
    environmentSpec:
      'Cinematic midnight-navy (#090d16) and deep charcoal urban night environment with dramatic volumetric glowing amber (#f59e0b) streetlamps, wet asphalt reflections, falling night rain streaks, and deep moody noir shadows.',
    negativeConstraints:
      'No bright sunny daytime sky, no pastel rainbow colors, no chibi kawaii sparkles, no photorealistic faces, no text, no watermarks.',
    motionGrammar:
      'Slow moody noir dolly zoom, live diagonal rain streaks + amber streetlamp bloom pulse, low-key 5-frame pose_dissolve.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Cinematic 2D Amber Noir animation frame on a quiet rain-slicked midnight city street. A minimalist white-headed stick figure wearing a glowing burnt-orange hoodie with hands in pockets stands beneath a tall vintage iron streetlamp casting a dramatic warm golden-amber cone of light through falling rain against deep midnight-navy (#090d16) building silhouettes and wet glowing pavement reflections. Moody film-noir atmosphere, crisp 2D animation art, 16:9 widescreen, zero text, zero watermark.',
  },

  A7: {
    characterDnaAnchor:
      '1930s vintage Fleischer/Cuphead rubber-hose cartoon character with pie-cut black eyes, cheerful mischievous grin, curved noodle-like black elastic hose arms and legs, oversized puffy white cartoon gloves with three black back-lines, and big rounded vintage cartoon shoes.',
    environmentSpec:
      'Warm cream-sepia vintage 1930s watercolor-painted theatrical background (classic street corner, quirky clockwork workshop, or seaside pier) with subtle halftone texture, warm aged parchment tint, and nostalgic cinema vignette.',
    negativeConstraints:
      'No modern flat vector UI, no crisp neon sci-fi glow, no straight stiff stick limbs, no modern smartphones, no text, no watermarks.',
    motionGrammar:
      'Stepped 12fps vintage animation cadence, rhythmic rubber-hose bounce, live sepia film grain + vertical vintage film scratches + vignette flicker.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Authentic 1930s vintage rubber-hose cartoon animation frame in Cuphead and classic Fleischer style. A lively vintage cartoon character with a round cream-white head, classic pie-cut black eyes, wide grin, bouncy curved black hose limbs, big white three-line gloves, and vintage brown shoes walks cheerfully with an exaggerated strut past a whimsical vintage sepia-toned bakery and lamppost with smiling clouds in a warm aged-parchment sky. Classic hand-inked outlines, subtle 1930s film grain and warm sepia watercolor backdrop, 16:9 widescreen, zero text, zero watermark.',
  },

  A8: {
    characterDnaAnchor:
      'Poetic hand-painted Studio Ghibli-inspired 2D animated character with soft warm ink outlines, gentle expressive face, wind-swept hair and simple linen traveler outfit, seamlessly integrated into a lush gouache world.',
    environmentSpec:
      'Breathtaking hand-painted Studio Ghibli watercolor and gouache panorama: towering cumulus summer clouds in cerulean sky, sunlit emerald hillside meadow swaying in the breeze, quaint tiled-roof coastal cottage or stone path, warm dappled sunlight.',
    negativeConstraints:
      'No harsh neon outlines, no flat empty white background, no 3D plastic CGI, no dark horror grime, no text, no watermarks.',
    motionGrammar:
      'Lush slow parallax drift across clouds & meadow, live drifting sakura petals and warm sunbeams, gentle 6-frame pose_dissolve.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Breathtaking hand-painted Studio Ghibli style 2D gouache animation frame of a sunlit coastal summer hillside. A gentle minimalist animated traveler character in a cream linen shirt and satchel stands on a winding stone path overlooking sparkling turquoise sea, emerald grassy hills dotted with wildflowers, a charming red-roofed hilltop cottage, and towering luminous cumulus clouds in a bright cerulean sky. Rich painterly brushstrokes, warm nostalgic afternoon sunlight, 16:9 widescreen, zero text, zero watermark.',
  },

  A9: {
    characterDnaAnchor:
      'Charming blocky 3D voxel character with a crisp square head, expressive minimal pixel-block eyes, colorful blocky tunic and articulated cubic arms and legs standing on a miniature voxel landscape.',
    environmentSpec:
      'Vibrant isometric 3D Minecraft/MagicaVoxel-style cubic sandbox world with grassy stepped terrain blocks, chunky voxel pine trees, glowing blocky lanterns, crisp sunlight shadows, and bright sky-blue horizon.',
    negativeConstraints:
      'No smooth organic curved meshes, no photorealistic textures, no flat 2D line art, no text, no watermarks.',
    motionGrammar:
      'True 3D Three.js InstancedMesh voxel camera orbit & push-in, blocky walk-cycle bounce, crisp voxel sunlight shadows.',
    usesStatePlates: false,
    previewShowcasePrompt:
      'Vibrant MagicaVoxel 3D isometric voxel art diorama scene. A cute blocky square-headed voxel character wearing a bright red cap and blue adventure tunic stands beside a glowing golden treasure chest on a lush stepped green voxel meadow with blocky pine trees, a sparkling turquoise cubic waterfall, and a cozy wooden voxel cabin under a bright sunny sky with fluffy blocky clouds. Crisp global illumination shadows, 16:9 widescreen, zero text, zero watermark.',
  },

  B1: {
    characterDnaAnchor:
      'Expressive hand-drawn minimalist black-ink stick figure with fine slightly organic pen outlines, round head with vivid cartoon facial expressions (wide shocked eyes, hands clutching cheeks, or excited pointing), tiny hair tuft, and clean stick body.',
    environmentSpec:
      'Clean warm ivory-white paper surface (#FDFDFC) with an extremely faint broad square notebook grid, paired with vibrant hand-drawn crayon/marker-colored props (red play button, glowing yellow lightbulb, curved ink arrows) and generous clean negative space.',
    negativeConstraints:
      'No dark background, no heavy beige parchment grunge, no 3D CGI rendering, no photorealism, no cluttered busy background, no gibberish text, no watermarks.',
    motionGrammar:
      'Ordered hand-drawn element reveals, expressive 4-frame pose_dissolve on character reactions, subtle ink jitter (hand-drawn boil), kinetic Chalkboard/handwritten callouts.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Ultra-clean minimalist hand-drawn 2D explainer illustration on crisp near-white warm paper (#FDFDFC) with an extremely faint square grid. On the right, an expressive hand-drawn black-ink stick figure with a tiny hair tuft clutches its head in comical wide-eyed panic; on the left, a bright hand-colored red crayon YouTube play button icon, a glowing yellow hand-drawn lightbulb, and a playful curved black ink arrow connecting them. Authentic fine black pen linework, clean generous white space, viral faceless explainer aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  B2: {
    characterDnaAnchor:
      'Gentle hand-drawn pastel-colored 2D cartoon stick figure with a soft cream-white round head, expressive minimalist dot eyes, thin dark-brown/charcoal hand-drawn ink limbs, cozy everyday posture inside a softly shaded world.',
    environmentSpec:
      'Soft storybook hand-drawn illustration with warm muted watercolor/colored-pencil shading, cozy intimate interior or quiet nature scene (moonlit bedroom with glowing phone screen, quiet river at dusk, wooden desk with alarm clock), gentle warm-vs-cool contrast.',
    negativeConstraints:
      'No harsh neon cyberpunk colors, no sterile pure-white corporate vector graphics, no 3D plastic CGI, no text, no watermarks.',
    motionGrammar:
      'Gentle overscan breathe/pan, soft glowing screen or moonlight pulse, unhurried 5-frame pose_dissolve for poetic storytelling.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Charming hand-drawn colorful 2D animated illustration of a quiet dark-navy moonlit bedroom at 2 AM. A minimalist white-headed stick figure lies wide awake tucked under a soft slate-blue blanket in a simple wooden bed, holding a small softly glowing smartphone up to its face; a crescent moon shines through a dark square window on the right above a small wooden nightstand with a vintage round alarm clock. Cozy colored-pencil and soft gouache storybook texture, clean hand-drawn ink outlines, 16:9 widescreen, zero text, zero watermark.',
  },

  B3: {
    characterDnaAnchor:
      'Eerie vintage cartoon white rounded-bean/stick-figure character with stark dark hollow or wide staring eyes, simple chunky silhouette, slightly soft phosphor-glowing outline as if broadcast on a 1980s late-night television.',
    environmentSpec:
      'Dark eerie 3 AM retro CRT television broadcast world: deep charcoal-teal and dark static-gray living room or liminal hallway, glowing cyan-green CRT monitor light, subtle analog VHS scanlines, phosphor bloom, and nostalgic liminal mystery atmosphere.',
    negativeConstraints:
      'No bright cheerful daytime colors, no crisp modern flat UI, no gore, no photorealism, no text, no watermarks.',
    motionGrammar:
      'Real-time CRT scanlines + phosphor bloom + subtle VHS tracking jitter + vignette pulse, eerie slow push-in, 4-frame uncanny pose_dissolve.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Eerie 1980s late-night retro CRT television 2D animation frame. Inside a dim dark-teal 3 AM living room, a glowing bulky vintage CRT TV sits on a wooden stand projecting ghostly cyan-white static light onto a wide-eyed rounded white cartoon stick figure sitting frozen in an armchair facing the screen, with a silhouette of a strange signal antenna outside the dark window. Subtle analog scanlines, soft phosphor glow, liminal late-night mystery aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  B4: {
    characterDnaAnchor:
      'High-contrast survival-thriller 2D stick-figure protagonist with stark white round head, tense wide alert eyes and furrowed brows, dramatic half-shadowed lighting across the body, frozen in a high-stakes survival moment.',
    environmentSpec:
      'Stark chiaroscuro thriller composition with deep pitch-black shadows (#0b0f17), razor-sharp cold slate-blue flashlight beam or emergency crimson-red (#ef4444) warning glow, looming ominous silhouette in the doorway or dark corridor.',
    negativeConstraints:
      'No bright cheerful pastel colors, no cute comedy emotes, no sunny outdoor park, no gore, no text, no watermarks.',
    motionGrammar:
      'Tense claustrophobic close-up push-in, sudden crash zoom on threat reveal, subtle crimson emergency light pulse, heartbeat camera shake.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Tense high-contrast chiaroscuro 2D survival thriller animation frame. Inside a pitch-dark emergency dispatch corridor lit only by a flashing crimson-red alarm beacon and a narrow cold flashlight beam, a tense white-headed stick figure with wide alert eyes looks back over its shoulder toward a towering ominous shadowed silhouette standing behind a half-open frosted glass door. Stark black-and-white contrast with vivid crimson warning accents, suspenseful horror rules aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  B5: {
    characterDnaAnchor:
      'Signature recurring Channel Host 2D cartoon avatar (expressive stylized illustrated presenter with glasses/hoodie or signature quirky hair, bold clean dark ink outlines, crisp flat cel-shading, dynamic pointing/presenting hand gestures) anchored consistently on the right or left presenter stage.',
    environmentSpec:
      'Warm textured cream-paper studio backdrop (#f6f1e7) with clean editorial poster layout, bold red-and-black graphic accent cards, clean floating illustrated visual props and icons on the opposite stage side.',
    negativeConstraints:
      'No cluttered dark messy background, no photorealistic webcam photo, no inconsistent character face, no gibberish text, no watermarks.',
    motionGrammar:
      'Pinned Channel Host on presenter side with crisp 4-frame pose_dissolve gestures while left/right visual props relay in and out cleanly.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Crisp 2D Avatar Explainer illustration on a warm subtly textured cream-paper background (#f6f1e7). On the right side stands an expressive charismatic 2D cartoon channel-host stick-figure presenter wearing round black glasses and a stylish dark blazer with bold ink outlines, enthusiastically pointing left toward a clean bold red-and-black illustrated graphic diagram featuring a sleek rocket, rising bar chart, and glowing golden coin. Clean editorial poster aesthetic, sharp cel-shading, 16:9 widescreen, zero text, zero watermark.',
  },

  B6: {
    characterDnaAnchor:
      'Viral 2D Dynamic Meme Stickman with bold thick brush-ink black limbs (heavier expressive limb stroke), slightly asymmetric round white cartoon head, hilarious deadpan / smug / dramatic anime-shock meme facial expressions, comedic dynamic posture.',
    environmentSpec:
      'Vibrant full-bleed painted 2D meme world with rich sunlit cityscapes, dramatic anime speed-lines, exaggerated comedic props (giant megaphone, flying cash, dramatic spotlight), punchy saturated colors and crisp hand-painted brushwork.',
    negativeConstraints:
      'No boring sterile empty white background, no thin timid hair-line strokes, no stiff geometric stickman, no text, no watermarks.',
    motionGrammar:
      'Snappy crash zooms, comedic camera shake on punchlines, rapid 4-frame pose_dissolve for dramatic expression flips, speed-line overlay.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'High-energy 2D Dynamic Meme Animation frame with bold thick brush-ink outlines and vibrant painted brushwork. A hilarious smug white-headed meme stickman with heavy bold black stick limbs, raised eyebrows, and a dramatic side-eye grin leans casually against a gleaming Parisian balcony overlooking the painted Eiffel Tower while holding a golden croissant as dramatic anime comedy speed-lines burst in the bright sky behind them. Expressive viral TikTok/Shorts meme animation aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  B7: {
    characterDnaAnchor:
      'Authentic 16-bit SNES/GBA pixel-art character sprite with crisp integer pixel edges, expressive tiny pixel face, colorful adventure tunic, standing in a charming retro RPG pixel theater scene.',
    environmentSpec:
      'True low-resolution 320x180 retro 16-bit pixel art world with rich dithered twilight sky, cozy pixel-art lantern-lit village or enchanted forest, crisp nearest-neighbor pixel blocks, and classic RPG atmosphere.',
    negativeConstraints:
      'No blurry anti-aliased vector curves, no high-res smooth painterly gradients, no mixels (inconsistent pixel sizes), no text, no watermarks.',
    motionGrammar:
      'True 320x180 integer nearest-neighbor 6x pixel renderer (pixel_stage.js) with sprite walk/talk frames, twinkling pixel stars, and retro RPG dialogue box.',
    usesStatePlates: false,
    previewShowcasePrompt:
      'Authentic 16-bit SNES/GBA retro pixel art RPG scene (crisp integer pixels, zero blur). A charming pixel-art stick-knight traveler with a red scarf stands on a mossy stone bridge at twilight overlooking a glowing pixel-art lantern village, shimmering pixel river reflections, towering pixel pine trees, and a starry indigo pixel sky with a crescent moon. Classic indie pixel theater aesthetic, 16:9 widescreen, zero text, zero watermark.',
  },

  B8: {
    characterDnaAnchor:
      'Classical Greek mythology cartoon stick-figure hero or deity with crisp white-filled round head, expressive dramatic black eyes, golden olive laurel wreath crown, flowing white-and-gold draped Greek toga, and clean bold dark-ink stick limbs with solid mitten palms.',
    environmentSpec:
      'Majestic golden-hour Mount Olympus and marble Parthenon temple colonnade painted in warm luminous Mediterranean sunlight, glowing golden marble pillars, dramatic drifting sunlit clouds, and classical gilded ornamental tones.',
    negativeConstraints:
      'No modern props or clothing, no sci-fi neon, no stiff geometric cutouts, no photorealistic marble statues replacing the cartoon cast, no text, no watermarks.',
    motionGrammar:
      'Epic slow theatrical pan across marble temples, crisp 4-frame whole-cel pose_dissolve, golden sunbeam particles, gilded serif captions.',
    usesStatePlates: true,
    previewShowcasePrompt:
      'Majestic 2D Greek Mythology animated illustration bathed in warm golden-hour Mediterranean sunlight. A charismatic round white-headed Greek cartoon stick-figure king wearing a gleaming golden laurel wreath and flowing white-and-gold draped toga stands dramatically between towering sunlit marble Parthenon columns on Mount Olympus, holding up a glowing golden goblet as luminous clouds and warm amber sunbeams swirl across the sky behind him. Crisp hand-inked outlines, rich painted cel-shaded backdrop, 16:9 widescreen, zero text, zero watermark.',
  },

  B9: {
    characterDnaAnchor:
      'Crisp dry-erase black marker hand-drawn stick figure on a bright glossy whiteboard, clean expressive marker lines with selective royal-blue (#2563eb) and crimson-red (#dc2626) marker highlights.',
    environmentSpec:
      'Pure bright clean dry-erase whiteboard surface (#ffffff) with structured hand-drawn mind-map boxes, curved marker arrows, lightbulb/gear/chart doodles, and a realistic black dry-erase marker pen actively sketching the final stroke.',
    negativeConstraints:
      'No dark background, no heavy watercolor washes, no 3D CGI rendering, no messy illegible clutter, no gibberish text, no watermarks.',
    motionGrammar:
      'Dedicated single-pen progressive stroke renderer (whiteboard_stage.js) drawing organic pressure-sensitive paths stroke-by-stroke synced to TTS word timestamps.',
    usesStatePlates: false,
    previewShowcasePrompt:
      'Clean crisp RSA-Animate style Whiteboard Animation frame on a pure bright white dry-erase board (#ffffff). A realistic black dry-erase marker pen angled on the right is actively sketching a clean hand-drawn black-marker stick figure pointing at a neat 3-step visual diagram with a blue-marker lightbulb icon, curved red-marker arrows, a rising bar chart, and tidy hand-sketched boxes. Authentic organic felt-tip marker ink strokes with subtle line weight variation, 16:9 widescreen, zero text, zero watermark.',
  },
};
