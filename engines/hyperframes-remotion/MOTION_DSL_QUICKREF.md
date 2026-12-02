# Motion Graphics Engine v2 — `MOTION-DSL` Quick Reference (`< 700` tok)

> **Golden Rule:** Emit compact **10–15 lines of `MOTION-DSL`** (`~400–700` tokens) and compile at **0 tokens** via `npm run motion:compile -- --dsl <ep>/motion.dsl`, followed by 0-token DOM QA (`render:motion --stills-only`) before any Vision QA.

## 1. Grammar
```text
META|<Title>|<theme>|<KICKER>|<vi|en>|<durSec>|bgm=<file>|voice=<narrator>
S1|<template>|<transition>|<sfx>|<Headline <=60 chars>|<DataSpec>|<Spoken narration>
```
- **5 Themes:** `editorial_dark`, `clean_finance`, `cyber_terminal`, `newsroom_crimson`, `emerald_wealth`
- **4 Transitions:** `fade`, `slide_up`, `zoom_in`, `wipe`
- **8 Templates & Compact `DataSpec` (separate key=val pairs with `;`):**
  1. `hook_stat`: `val=40%;from=0;label=Tài sản mất;badge=Chỉ 2%/năm;series=2,8,20,40`
  2. `bar_chart`: `bars=Quỹ ETF:951*,Quỹ chủ động:574;unit=tr;badge=Sau 30 năm`
  3. `line_chart`: `pts=Y0:0,Y10:33*,Y20:129*,Y30:377*;unit=tr;badge=Lỗ tích lũy`
  4. `comparison_split`: `left=ETF 0.2%/Lãi thực 7.8%/951tr/+;right=Quỹ 2%/Lãi thực 6%/574tr/-;delta=-377 triệu`
  5. `timeline_steps`: `steps=01:Chọn ETF:Phí dưới 0.3%,02:Mua đều:Tự động hàng tháng*,03:Giữ 30 năm:Lãi kép bùng nổ`
  6. `news_card`: `source=BÁO CÁO QUỸ;date=2026;highlight=Phí 2% gấp 10 lần ETF;quote=Trừ mỗi ngày bất kể lời lỗ`
  7. `pie_donut`: `slices=Lợi nhuận bạn:55*,Phí quản lý:45;center=45%;centerLabel=Bị phí ăn mất`
  8. `takeaway_cta`: `bullets=Kiểm tra phí quản lý,Ưu tiên quỹ chỉ số,Giữ tối thiểu 10 năm;cta=Theo dõi để xem thêm!`

## 2. 0-Token DOM QA Gate & Surgical Patch
`render:motion --stills-only` checks `EMPTY_STAGE`, `OUT_OF_SAFE_BOUNDS`, `SUBTITLE_CONTENT_OVERLAP`, `TEXT_OVERFLOW`, `ELEMENT_OVERLAP` at **0 tokens**. Fix any flagged scene by returning ONLY the 1–3 changed `S<id>|...` lines.
