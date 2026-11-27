# Hướng Dẫn Vận Hành & Tối Ưu Tokens (`makeVideoTrending`)

> Tài liệu tra cứu nhanh mỗi khi mở chat mới để làm video (`demo_06+`), sửa âm thanh, hoặc code tiếp Phase 2 / Phase 3 mà **tiết kiệm quota tối đa**.

---

## 1. Bảng Chọn Model & Chế Độ Tối Ưu Nhất

**Quy tắc vàng:** Mỗi việc lớn (1 video mới hoặc 1 Phase mới) hãy **bấm tạo Chat Mới**, chọn đúng 1 cấu hình dưới đây ngay từ đầu và **không đổi qua lại giữa chừng** để tránh vỡ Prompt Cache.

| Bạn sắp làm gì? | Chọn gì ở ô Model (trong **1 chat mới**) | Lý do tối ưu |
| :--- | :--- | :--- |
| **1. Code Phase 2 / Phase 3 mới**<br>*(xây engine `hyperframes-remotion` hoặc `ai-video`)* | **Bật `Orchestrator Gemini 4 Neon High`**<br>*(tách riêng 1 chat cho Phase 2, 1 chat cho Phase 3)* | Đúng sở trường của Orchestrator: `Neon High` thiết kế kiến trúc & hợp đồng 1 lần → bàn giao cho model thực thi code 1 mạch. |
| **2. Tạo 1 video mới (`demo_06+`)**<br>*(dùng bất kỳ engine nào: Phase 1 3D, Phase 2 Motion, Phase 3 AI)* | **Chọn 1 model `High` đơn lẻ**<br>*(Tắt Orchestrator — ví dụ `Hydrogen High`, `Opus`, hoặc `Pro`)* | Giữ **Prompt Cache liền mạch** xuyên suốt cả tập; 3 subagent nặng (`script-architect`, `scene-builder`, `director-qa`) tự kế thừa `High`, còn `pipeline-runner` tự chạy `flash_lite` siêu rẻ. |
| **3. Sửa audio, đổi BGM/SFX, `remux`, chỉnh nhẹ 1 cảnh** | **Chọn 1 model `Flash` / `Medium` đơn lẻ**<br>*(Tắt Orchestrator)* | Không cần lập plan 2 pha, chi phí rẻ hơn nhiều lần, chạy `audio:preview` / `remux` cực nhanh. |
| **4. Phân tích kênh mẫu TikTok / Shorts mới** | **Chọn 1 model `Flash` / `Medium` đơn lẻ**<br>*(Tắt Orchestrator)* | Tác vụ đọc transcript & ảnh khung hình thuộc về `channel-analyst` (`flash`), không cần `High`. |

---

## 2. Vì Sao Đã Có 5 Multi-Subagent Mà Vẫn Phải Chọn Model Ở UI?

Repo đang chia việc qua 5 subagent trong `core/agents/team_routing.json`:

| Thành phần | Vai trò | Model chạy trên Antigravity |
| :--- | :--- | :--- |
| **Coordinator** (chat chính) | Điều phối, đọc `STUDIO_MEMORY.md`, chạy gate | **Chính là model bạn chọn ở UI** |
| `script-architect` | Viết kịch bản + chia dàn nhân vật | `inherit` *(ăn theo model ở UI)* |
| `scene-builder` | Code bối cảnh 3D / cảnh quay + xuất stills QA | `inherit` *(ăn theo model ở UI)* |
| `director-qa` | Đạo diễn chấm lỗi mù trên `stills_qa.jpg` | `inherit` *(ăn theo model ở UI)* |
| `channel-analyst` | Phân tích kênh mẫu TikTok/Shorts | Cố định **`flash`** |
| `pipeline-runner` | Render MP4 + mix audio `-14 LUFS` + `qa_grid.jpg` | Cố định **`flash_lite`** |

- Nếu bật **`Orchestrator`** khi làm video hàng ngày: thành **2 tầng điều phối chồng nhau**, mỗi lần `Neon High ↔ Execution` đảo pha là **vỡ Prompt Cache toàn phần**.
- Khi đã code xong Phase 2 hoặc Phase 3: lúc **làm video thật** bằng engine mới đó, hãy quay lại dòng **#2** (tắt `Orchestrator`, dùng 1 model `High` đơn lẻ).

---

## 3. Kịch Bản Thao Tác Thực Tế + Prompt Mẫu (Copy Dùng Ngay)

### A. Tạo 1 video mới (`demo_06+`) — *Chọn `High` đơn lẻ*
1. Mở **Chat mới** → Chọn **1 model `High` đơn lẻ** (tắt Orchestrator).
2. Dán prompt:
   > `Đọc workspace/STUDIO_MEMORY.md để tránh lặp tập cũ. Làm video demo_06 về chủ đề [điền chủ đề hoặc "tự nghĩ chủ đề mới"], gửi tao kịch bản + vượt qua Audio Gate (audio:preview) trước khi dựng cảnh 3D.`
3. **4 cổng tự động chống đốt tokens:**
   - **Cổng 1:** Đọc `workspace/STUDIO_MEMORY.md` (`< 2K` tokens thay vì lục lại các tập cũ).
   - **Cổng 2 (`npm run validate`):** Kiểm tra từ khóa/giọng `VieNeu` (`~175–205` từ cho Shorts `<= 59.5s`).
   - **Cổng 3 (Audio Gate `npm run audio:preview`):** Tạo voice + kiểm tra `shortsSafe: true` + nghe duyệt âm thanh **trước** khi code/render 3D.
   - **Cổng 4 (`--stills-only` + Blind QA):** Soi `qa_metrics.json` (0-token) & `stills_qa.jpg` trước khi render full MP4, cuối cùng ghi thêm 1 dòng vào `workspace/STUDIO_MEMORY.md`.

### B. Sửa nhẹ âm thanh / BGM / SFX cho video đã có — *Chọn `Flash` / `Medium` đơn lẻ*
1. Mở **Chat mới** → Chọn **1 model `Flash` hoặc `Medium`** (tắt Orchestrator).
2. Dán prompt:
   > `Chỉnh lại audio cho workspace/output/demo_06 ([nêu yêu cầu: đổi BGM / tăng giảm tốc độ / sửa 1 câu ngắn]). Chạy npm run remux -- --dir workspace/output/demo_06 --check-only trước để báo tao độ lệch từng cảnh rồi tao quyết định remux hay render lại.`
3. Nếu lệch nhỏ (`<= 0.5s` hoặc chấp nhận được) → chỉ chạy `npm run remux` (~3 giây, **0% render lại 3D**).

### C. Triển khai Phase 2 (`engines/hyperframes-remotion/` — Motion Graphics / Tài chính / Explainer)
Làm theo **2 chat tách biệt**:
- **Bước 1 (Code Engine):** Mở **Chat mới** → Giữ **`Orchestrator Gemini 4 Neon High`** → Dán prompt:
  > `Đọc workspace/STUDIO_MEMORY.md (Mục 5). Lên plan triển khai Phase 2 trong engines/hyperframes-remotion/ (lệnh npm run render:motion), tuân thủ hợp đồng timeline.json, hỗ trợ --stills-only và timeline.rendered.json để dùng chung audio:preview / master / remux / qa:gate. Làm xong test thử 1 mẫu ngắn 15s trước khi dừng.`
- **Bước 2 (Sản xuất video bằng Phase 2):** Khi Phase 2 đã chạy ổn → **Mở Chat mới khác**, **tắt Orchestrator**, chọn **1 model `High` đơn lẻ** để làm video thật.

### D. Triển khai Phase 3 (`engines/ai-video/` — Kling / Veo / ElevenLabs)
- **Bước 1 (Code Connector):** Mở **Chat mới** → Giữ **`Orchestrator Gemini 4 Neon High`** → Dán prompt:
  > `Đọc workspace/STUDIO_MEMORY.md (Mục 5). Lên plan triển khai Phase 3 trong engines/ai-video/ (lệnh npm run render:ai), bắt buộc có: (1) cổng --dry-run báo giá USD & hỏi xác nhận trước khi gọi API trả phí, (2) cache clip từng shot theo SHA-256 trong workspace/.cache/ai-video/ để sửa 1 shot không tốn tiền gọi lại các shot khác, (3) hỗ trợ --stills-only storyboard và timeline.rendered.json dùng chung master / remux.`
- **Bước 2 (Sản xuất video AI thật):** **Mở Chat mới**, chọn **1 model `High` đơn lẻ** (tắt Orchestrator), luôn chạy **Audio Gate** + **`--dry-run` báo giá** trước khi bấm render trả phí.

---

## 4. Bảng Lệnh 1-Click Cheat Sheet *(Luôn chạy qua `./scripts/env_node.sh`)*

| Mục đích | Câu lệnh chuẩn (`arm64` Node + tắt log rác FFmpeg) |
| :--- | :--- |
| Mở giao diện Web Studio (`http://127.0.0.1:3333` — Tự động A–Z hoặc Tự chọn, xem mẫu 8 template, tải nhạc CC0, chạy render) | `./scripts/env_node.sh npm run studio` |
| Tìm & tải nhạc nền CC0 mới hợp mood vào `workspace/assets/bgm/` | `./scripts/env_node.sh npm run bgm:fetch -- --query "<mood tiếng Anh>" [--search-only]` |
| Kiểm tra kịch bản trước khi tạo giọng | `./scripts/env_node.sh npm run validate -- --script workspace/output/<ep>/script.json` |
| **Audio Gate 0-Video** *(validate + VieNeu TTS + check `<59.5s` + mix preview)* | `./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json` |
| Xuất bảng nhân vật (`bang_nhan_vat.png`) | `./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json` |
| Xuất ảnh stills + đo va chạm 0-token (`stills_qa.jpg`) | `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only` |
| Render full 3D + mix master `-14 LUFS` + `qa_grid.jpg` | `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>` |
| Kiểm tra ma trận 8 template × 5 theme Phase 2 | `./scripts/env_node.sh npm run test:motion` |
| Xuất ảnh stills + đo DOM QA Phase 2 (`stills_qa.jpg`) | `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only` |
| Render full Phase 2 Motion + mix master `-14 LUFS` | `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>` |
| Kiểm tra Phase 3 AI Video (`test:ai` — Google Flow / Mock / ASS) | `./scripts/env_node.sh npm run test:ai` |
| Báo giá USD / Google Flow Credit & xuất `flow_prompts.md` | `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run` |
| Xuất ảnh storyboard QA Phase 3 (`stills_qa.jpg`) | `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only` |
| Render Phase 3 AI + ghép audio `-14 LUFS` | `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>` |
| Kiểm tra độ lệch khi sửa audio *(không render lại)* | `./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only` |
| Ghép lại audio mới vào `video_raw.mp4` cũ *(3 giây)* | `./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep>` |

---

## 5. 5 Nguyên Tắc Vàng Chống Đốt Quota

1. **1 Việc Lớn = 1 Chat Mới** (hoặc chạy `/compact` ngay khi xong 1 video) — giữ ngữ cảnh ở mức `10K–25K` tokens thay vì phình `300K`.
2. **Không đổi model giữa chừng** trong cùng 1 chat dài (đặc biệt tránh nhảy `Orchestrator ↔ Single` khi context đã nặng).
3. **Luôn qua `./scripts/env_node.sh`** — khóa cứng Node `arm64` trong `~/.nvm`, tránh lỗi `npm not found` hoặc trượt sang Node `x64` Rosetta.
4. **Chốt Audio trước, Hình ảnh sau** — luôn chạy `npm run audio:preview` và nghe thử trước khi đụng tới render 3D hay gọi API video trả phí.
5. **Sửa âm thanh nhẹ không tự re-render** — luôn chạy `npm run remux -- --check-only` xem chính xác cảnh nào lệch và lệnh `rerenderCommand` rồi mới quyết định.
