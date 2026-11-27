"""Validate a Vietnamese script JSON against RicksClips3000 SCRIPT_FORMULA.md."""

import argparse
import json
import re
import sys
from pathlib import Path


def validate_script(script_path: Path) -> dict:
    """Check word count, beat coverage, numbers, dialogue, and question pivot."""
    data = json.loads(script_path.read_text(encoding="utf-8"))
    scenes = data.get("scenes", [])
    full_text = " ".join(s.get("narration", "").strip() for s in scenes).strip()
    words = re.findall(r"\S+", full_text)
    word_count = len(words)

    beats_present = {s.get("beat") for s in scenes}
    required_beats = {"hook", "context", "escalation", "reveal", "callback"}
    missing_beats = sorted(required_beats - beats_present)

    has_number = bool(re.search(r"\d+", full_text))
    has_question = "?" in full_text
    has_dialogue_or_quote = any(s.get("speaker") for s in scenes) or ('"' in full_text or "“" in full_text)

    checks = {
        "word_count_in_range_240_300": 240 <= word_count <= 300,
        "all_5_beats_present": len(missing_beats) == 0,
        "scene_count_8_to_16": 8 <= len(scenes) <= 16,
        "contains_concrete_number": has_number,
        "contains_reveal_question": has_question,
        "contains_character_dialogue": has_dialogue_or_quote,
    }
    passed = all(checks.values())
    return {
        "ok": passed,
        "word_count": word_count,
        "scene_count": len(scenes),
        "missing_beats": missing_beats,
        "checks": checks,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate generated script JSON.")
    parser.add_argument("--script", required=True, help="Path to script.json")
    args = parser.parse_args()
    report = validate_script(Path(args.script))
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if not report["ok"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
