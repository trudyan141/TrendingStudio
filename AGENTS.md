# Workspace Rules — `TrendingStudio`

> Chi tiết kỹ thuật & dev checklist xem tại [ENGINE_HANDBOOK.md](docs/ENGINE_HANDBOOK.md) *(chỉ đọc khi sửa code engine hoặc thêm format; KHÔNG cần đọc khi tạo tập video)*.

0. **Cross-Session Memory (`workspace/STUDIO_MEMORY.md`):**
   - Đọc `workspace/STUDIO_MEMORY.md` đầu phiên khi làm task mới/tạo tập; cập nhật ngắn gọn khi hoàn thành tập hoặc sửa code/CLI.
   - Riêng chế độ tạo tập **1-Turn (`WRITER_PACK_COMPACT`)**: chỉ viết `story.dsl` từ prompt được nhúng sẵn rồi DỪNG NGAY (không đọc thêm `.ts/.js/.py` hay sửa engine code).

1. **Runtime & CLI Discipline:**
   - Mọi lệnh Node/npm PHẢI chạy qua `./scripts/env_node.sh` (khóa native `arm64`).
   - Trước khi render 3D: chạy `audio:preview` kiểm tra `shortsSafe` & độ rõ tiếng. Tweak audio sau khi đã có `video_raw.mp4` dùng `npm run remux -- --check-only` trước.
   - `shadiao-bear` chạy qua Local Queue (`compile -> audio -> Gemini Web 1-Thread paint -> stills QA -> render -> -14 LUFS master -> STUDIO_MEMORY`) ở 0 AGY token.

2. **Quality & Continuity Non-Negotiables:**
   - Đa dạng hóa hook, bảng màu, camera giữa các tập (YPP Safe); không lặp khuôn mẫu 2 tập liền.
   - Crowd Parity (`6–10+` người khi tả đám đông), Zero-Collision, Content-Driven Shots/Cast, Object & Character Continuity (trừ phi flashback trong Series).
   - `ai-video` nhiều shot bắt buộc có `ai.anchors` + `continuityMode` per cut (`npm run ai:anchors -- --extract-chain`).

3. **Engine & Tab 3 Manage & Edit Parity Guarantee (Khi dev thêm/sửa Engine):**
   - Mọi thay đổi engine/schema PHẢI đồng bộ trong `core/llm/engine_contracts.ts` (`promptRules`, `manageEditor`, `forkEndpoint`, `storageRoot`) + `*_QUICKREF.md`, không hardcode rải rác trong `studio/server.ts`.
   - Bắt buộc verify `./scripts/env_node.sh npx tsc --noEmit` + `./scripts/env_node.sh npm run check:parity` = 0 lỗi trước khi kết thúc task dev.

4. **Active Gemini 3.x Stack (Không dùng `gemini-2.5-*`):**
   - Text / Vision: `gemini-3.5-flash-lite` (fallback: `gemini-3.8-flash` -> `gemini-3.6-flash` -> `gemini-3.1-flash-lite`), đọc động từ `readTrendSettings().geminiVisionModel`.
   - Image Gen / Remaster: `gemini-3.1-flash-image` hoặc **Gemini Web Free** / Google Flow.
   - TTS Fallback: `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts` (ưu tiên VieNeu-TTS local).

5. **Token Cost Gate & Zero-Image-Bloat QA:**
   - Ảnh AI ưu tiên **Gemini Web Free (`gemini_web`)** trước (0 AGY tok, \$0), rồi `gemini_api` (`gemini-3.1-flash-image`); chỉ gọi `image-generator` (`Model: "flash"`) khi cả 2 thất bại và được user duyệt.
   - Cấm `read_file` ảnh PNG/JPG thô trực tiếp vào main chat: luôn nén qua `scripts/pack_qa_sheet.py` hoặc dùng Gemini Web / `gemini-3.5-flash-lite` API cho Vision QA.
   - Xin phép user trước khi spawn `>=2` subagent, dùng `Model: "inherit"/"pro"`, hoặc vượt `>20` tool calls; nhắc `/compact` nếu ngữ cảnh dài.
