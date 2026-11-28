---
name: trend-scout
description: >-
  Use this skill when decoding a single viral video's DNA (core formula, camera grammar,
  character staging, AI feasibility, YouTube YPP / TikTok monetization safety, and
  generating 3 brand-new non-repeating topic ideas) with ultra-low token usage.
---

# Trend Scout & Viral DNA Decoder

## Token-Optimization Contract (Mandatory)
1. **0-Token Preprocessing First:** Never browse web pages or read raw HTML to hunt trends. Always rely on `npm run trends:scan` / `npm run trends:inspect` (`core/trends/radar.ts` + `core/analyze/inspect_single_video.py`), which already compute Hot Score, VPH, Outlier Score, shot cuts, `faster-whisper` transcript, and a single `frames_4x4.jpg` contact sheet at 0 tokens.
2. **Ultra-Lean Input Set:** Delegate DNA decoding to `channel-analyst` (`Model: "flash"`) passing ONLY:
   - `workspace/trends/inspected/<id>/inspection.json`
   - `workspace/trends/inspected/<id>/frames_4x4.jpg`
   - `workspace/STUDIO_MEMORY.md` (anti-repetition guard)
3. **Permanent Caching:** Save output strictly as JSON at `workspace/trends/dna_cache/<id>.json` (`ViralDnaSpec`) so the same viral video is never decoded twice.

## Output Schema (`ViralDnaSpec`)
```json
{
  "id": "<itemId>",
  "sourceUrl": "<url>",
  "sourcePlatform": "youtube|tiktok|bilibili|douyin|reddit|google_trends|other",
  "sourceTitle": "<original title>",
  "analyzedAt": "<ISO timestamp>",
  "coreFormula": {
    "hookPattern": "Exact psychological hook used in first 3 seconds",
    "hookDurationSec": 3.0,
    "emotionalArc": "Setup -> Tension -> Reversal -> Takeaway",
    "retentionBeats": ["0-3s ...", "3-15s ...", "15-40s ..."],
    "twistOrPayoff": "How the payoff resolves the curiosity gap"
  },
  "cameraAndPacing": {
    "estimatedShots": 8,
    "avgShotSec": 4.5,
    "cameraStyle": "Continuous forward drift / kinetic data cards / dynamic closeups",
    "visualLanguage": "Concrete visual metaphors & pacing rhythm"
  },
  "castAndStaging": {
    "characterCount": 2,
    "roles": ["Narrator", "Curious Skeptic"],
    "dialogueStyle": "Fast call-and-response / solo narrator with reaction cutaways",
    "keyProps": ["prop 1", "prop 2"]
  },
  "aiAndMonetizationAudit": {
    "aiFeasibilityPct": 92,
    "recommendedEngine": "threejs-2d3d | hyperframes-remotion | ai-video",
    "studioReady": true,
    "proposedNewFormatName": "Optional name if this is a brand new visual format",
    "monetizationVerdict": "safe | caution | risky",
    "monetizationNotes": "YouTube YPP Inauthentic Content & TikTok Creator Rewards reasoning",
    "aiDisclosureRequired": false
  },
  "matchSignals": {
    "keywords": ["8-12 lowercase topic/style keywords for 0-token future auto-tagging"],
    "hashtags": ["5-8 lowercase hashtags without #"],
    "visualStyleTags": ["e.g. 2d_character, 3d_stage, whiteboard, kinetic_chart"],
    "narrativeArchetypes": ["e.g. paradox_story, stat_hook, myth_buster"],
    "durationRange": [25, 65],
    "platforms": ["youtube", "tiktok"]
  },
  "newTopicIdeas": [
    {
      "title": "Brand-new Vietnamese/English topic 100% distinct from source content",
      "hook": "Opening 3-second hook matching the viral formula",
      "angle": "How it preserves core retention rhythm without copying facts/plot",
      "targetEngine": "threejs-2d3d",
      "targetDurationSec": 50
    }
  ]
}
```

## Monetization & Originality Guardrails (YPP 2025–2026 & TikTok)
- **Never copy source facts/script:** Every `newTopicIdeas` entry MUST be a completely different subject/story that borrows ONLY the structural hook, pacing, and emotional arc.
- **Check `workspace/STUDIO_MEMORY.md`:** Never suggest a topic, hook motif, or palette already used in recent episodes.
- **Original Transformative Value:** Prefer **`Hoạt hình 2D trong cảnh 3D`** (`threejs-2d3d`) or **`Đồ họa chuyển động & Số liệu`** (`hyperframes-remotion`) whenever storytelling or data fits (0 API cost, high originality, no deepfake disclosure needed); recommend **`Video AI điện ảnh`** (`ai-video`) for epic nature/scifi/documentary visuals with `aiDisclosureRequired: true`.
