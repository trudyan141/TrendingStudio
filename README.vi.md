[English](README.md) | **Tiếng Việt**

# makeVideoTrending — Studio Sản Xuất Video AI Đa Phase (Antigravity & Claude Code)

> Hệ thống **Studio AI Video 3 Tầng (Option C Hybrid)** tương thích đồng thời **Antigravity** và **Claude Code** để sản xuất video dọc `9:16` (`1080x1920`) cho YouTube Shorts, TikTok, Reels bằng **Tiếng Việt (`vi`)** hoặc **Tiếng Anh (`en`)** — tích hợp **3 Engine dựng hình**, **Master âm thanh chuẩn `-14 LUFS`**, **Đạo diễn QA chấm mù (Blind Review)**, và **Giao diện Web Studio song ngữ kèm Đồ thị Agent & Token Real-Time**.

---

## Kiến Trúc Tổng Quan (Option C Hybrid)

```mermaid
flowchart LR
    U["Brief / Chủ đề\n(Studio UI hoặc Chat)"] --> L1["Tầng 1: Phân tích & Kịch bản\n(yt-dlp + faster-whisper + validate_script)"]
    L1 --> AG["Audio Gate (0-Video)\nVieNeu-TTS (VI) / Edge Neural (EN)\nTimestamp từng từ"]

    AG --> P1["Phase 1: 2D trong 3D\nThree.js + Playwright (0đ API)"]
    AG --> P2["Phase 2: Motion Graphics\nHTML/CSS/SVG/Canvas (0đ API)"]
    AG --> P3["Phase 3: Video AI Điện Ảnh\nGoogle Flow Credit / Veo 3.1 / Kling"]

    P1 --> QA["Stills QA & Blind Director\nBox3/Raycast/DOM + director-qa"]
    P2 --> QA
    P3 --> QA

    QA --> L3["Tầng 3: Master & Remux\nNhạc nền -30 LUFS Ducking + SFX -> MP4 -14 LUFS"]
    AG -. "Telemetry SSE Live" .-> MON["Studio Tab 4 & /monitor\nĐồ thị SVG Animation + Token HUD"]
```

### Tính Năng Cốt Lõi
- **3 Engine Dựng Video Cắm-Rút:** Chuyển đổi linh hoạt giữa **Phase 1 (Nhân vật 2D trong cảnh 3D)**, **Phase 2 (Motion Graphics & Số liệu)**, và **Phase 3 (Video AI điện ảnh giữ nhất quán nhiều cảnh)** trên cùng một quy trình kiểm tra, tạo giọng, master và QA.
- **Hỗ Trợ Song Ngữ Âm Thanh & Phụ Đề (`VI` / `EN`):**
  - **Tiếng Việt (`vi`):** **VieNeu-TTS** local Apache-2.0 (25 giọng Bắc/Trung/Nam + `faster-whisper` canh chữ + tách đa giọng `dialogueActor`) hoặc Edge TTS.
  - **Tiếng Anh (`en`):** 8 giọng Microsoft Edge Neural (`en-US-AndrewNeural`, `en-US-EmmaNeural`, `en-US-GuyNeural`, `en-US-AriaNeural`, `en-GB-RyanNeural`...) kèm timestamp từng từ và tách hội thoại đa nhân vật.
- **Chuẩn Âm Thanh Broadcast (`-14 LUFS`):** Pre-normalize thoại về `-14.5 LUFS`, trộn BGM CC0 ở mức `-30 LUFS` (lọc dải giọng + sidechain ducking) + SFX chuyển cảnh, xuất `final.mp4` chuẩn **`-14.0 LUFS`** (`true peak <= -1.0 dBTP`).
- **Kiểm Tra Hình Học 0-Token & Đạo Diễn QA Độc Lập (`Option B+`):** Quét va chạm `Box3`, cắt mép Frustum, Raycast che khuất / DOM QA (`qa_metrics.json`) + `stills_qa.jpg` trước khi render MP4, khóa vòng lặp bằng `qa:gate` và subagent chỉ-đọc `director-qa`.
- **Web Studio Song Ngữ (`VI / EN`):** Xem trước Phase 2 real-time, chế độ **Tự động A–Z** / **Tự chọn chi tiết**, tìm & tải nhạc CC0 Openverse, bàn làm việc Google Flow Tab 3, và **Đồ thị phân phối Agent + Theo dõi Token trực tiếp**.

---

## Chi Tiết 3 Phase Sản Xuất Video

### Phase 1 — Hoạt Hình 2D Trong Bối Cảnh 3D (`engines/threejs-2d3d/`)

Phù hợp cho video kể chuyện, nghịch lý tâm lý/thống kê, lịch sử, hội thoại nhiều nhân vật (**chi phí API: 0đ**).

![Minh họa Phase 1 2D-in-3D](docs/assets/phase1_2d3d.jpg)

- **Công nghệ:** Nhân vật 2D vẽ nét biến thiên + lip-sync 5 khẩu hình (`characters.js`), kho vật thể 3D tái sử dụng (`prefabs.js`, `props.js`), camera trôi mượt (`camera_rig.js`), render hàng loạt bằng Chromium headless Pipe sang FFmpeg (`render.ts`).
- **Chốt chặn an toàn:** Đo va chạm `Box3` 0-token, kiểm tra cây/cột chắn camera, kiểm tra số lượng đám đông theo lời thoại, xuất bảng tạo hình cast `bang_nhan_vat.png`.

---

### Phase 2 — Motion Graphics & Biểu Đồ Số Liệu (`engines/hyperframes-remotion/`)

Phù hợp cho tài chính, kinh tế, bản tin nhanh, giải thích kiến thức (**chi phí API: 0đ**).

![Minh họa Phase 2 Motion Graphics](docs/assets/phase2_motion.jpg)

- **8 Mẫu Cảnh Dựng Sẵn:** `hook_stat`, `bar_chart`, `line_chart`, `comparison_split`, `timeline_steps`, `news_card`, `pie_donut`, `takeaway_cta` (hỗ trợ module riêng `/compositions/*.js` qua `motion.customModule`).
- **5 Bảng Màu Broadcast:** `editorial_dark`, `clean_finance`, `cyber_terminal`, `newsroom_crimson`, `emerald_wealth`.
- **DOM QA 0-Token:** Tự động bắt lỗi `EMPTY_STAGE`, `OUT_OF_SAFE_BOUNDS`, `SUBTITLE_CONTENT_OVERLAP`, `TEXT_OVERFLOW`, `ELEMENT_OVERLAP` ở bước `--stills-only`.

---

### Phase 3 — Video AI Điện Ảnh (`engines/ai-video/`)

Phù hợp cho phim tài liệu ngắn, khoa học viễn tưởng, lịch sử điện ảnh với kiểm soát chi phí chặt chẽ và **giữ nhất quán nhân vật/bối cảnh xuyên suốt nhiều shot**.

![Minh họa Phase 3 AI Cinema](docs/assets/phase3_ai.jpg)

- **4 Nguồn Tạo Clip:**
  - **`google-flow` (Mặc định — 0 USD API):** Xuất `flow_pack.json` & `flow_prompts.md` (gồm Bước 0 tạo ảnh neo) dùng với credit Google Flow (`Veo 3.1 Fast / Quality / Lite`), kéo-thả hoặc import 1-click từ `~/Downloads` ngay tại Studio UI Tab 3.
  - **`veo-api`:** Gọi trực tiếp Gemini `predictLongRunning` Veo 3.1 API (`GEMINI_API_KEY`).
  - **`kling-api`:** Kling AI REST API xác thực HS256 JWT (`KLING_ACCESS_KEY` / `KLING_SECRET_KEY`).
  - **`mock`:** Sinh clip FFmpeg thử nghiệm 0đ để test nhịp, giọng đọc và phụ đề ASS.
- **Tính năng Continuity Đa Cảnh:** Hỗ trợ tối đa 3 Master Anchors (`ai.anchors` / `@Tags` cho `Ingredients to Video`), nối khung cuối (`chain_last_frame` qua `npm run ai:anchors -- --extract-chain`), `first_last_frame`, và `extend`.
- **Chốt chặn chi phí & Cache:** Bắt buộc `--dry-run` báo giá USD/credit trước khi gọi API trả phí, cache SHA-256 từng clip (`workspace/.cache/ai-video/`), và burn-in phụ đề ASS karaoke/pill.

---

## Giao Diện Web Studio & Theo Dõi Agent/Token Live

Khởi chạy giao diện tại `http://127.0.0.1:3333` bằng lệnh **`./scripts/env_node.sh npm run studio`**. Nút **`VI | EN`** ở góc phải cho phép đổi ngôn ngữ toàn bộ giao diện ngay lập tức.

![Giao diện Studio Web UI](docs/assets/studio_ui_en.png)

### Đồ Thị Phân Phối Agent & Token Real-Time (Tab 4 & `/monitor`)

Theo dõi trực tiếp `Coordinator`, các subagent con (`channel-analyst`, `script-architect`, `scene-builder`, `director-qa`, `pipeline-runner`, `browser`) và các bước **CLI 0-Token** bằng cách đọc log `transcript.jsonl` theo `byteOffset` qua SSE (**tốn `0` token AI**).

![Đồ thị Agent và Token HUD](docs/assets/studio_agent_graph_en.png)

- **Đồ thị Pure SVG Animation:** Hiển thị hạt tín hiệu chạy dọc cạnh nối khi giao việc, luồng trả kết quả, vòng lặp sửa lỗi QA, và bộ đếm token trên từng node.
- **Token HUD Chi Tiết:** Tách rõ `Uncached Input`, `Cache Read`, `Output`, `Cache Hit %`, chi phí ước tính USD, và tô đỏ cảnh báo các bước **vỡ cache (`>50K`)**.
- **Xem Lại Lịch Sử & Cửa Sổ Gọn:** Chọn phiên cũ để **Phát lại luồng (`Replay Flow`)**, bấm vào node để lọc thao tác, hoặc bấm **`Cửa sổ gọn ↗`** (`/monitor`) để ghim đặt cạnh cửa sổ code.

---

## Hướng Dẫn Cài Đặt (Install)

### 1. Yêu Cầu Hệ Thống
- **macOS (Apple Silicon khuyên dùng)** hoặc Linux
- **Node.js `>= 20`** (`arm64` qua `nvm` — script `./scripts/env_node.sh` tự khóa đúng Node `arm64`)
- **Python `3.11+`**
- **Google Chrome** hoặc **Microsoft Edge** (phục vụ render headless `playwright-core`)

> `ffmpeg-static` và `ffprobe-static` đã được gói sẵn qua `npm`, không cần cài `ffmpeg` ngoài hệ thống.

### 2. Cài Dependencies Node
```bash
git clone https://github.com/trudyan141/makeVideoTrending.git
cd makeVideoTrending
./scripts/env_node.sh npm install
```

### 3. Cài Môi Trường Python (Phân Tích Kênh Mẫu & Canh Chữ Whisper)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip yt-dlp faster-whisper numpy
```

*(Tùy chọn — nếu muốn chạy giọng đọc Tiếng Việt local VieNeu-TTS)*:
```bash
python3.11 -m venv .venv-vieneu
source .venv-vieneu/bin/activate
pip install vieneu faster-whisper soundfile
```

### 4. Tạo Nhạc Nền & SFX CC0 (Tùy chọn)
```bash
python3 workspace/assets/generate_cc0_audio.py
# Hoặc tải thêm nhạc nền CC0 mới từ Openverse:
./scripts/env_node.sh npm run bgm:fetch -- --query "curious lofi marimba"
```

### 5. Biến Môi Trường API Trả Phí (Chỉ dùng khi gọi Veo/Kling API trực tiếp)
```bash
export GEMINI_API_KEY="your_gemini_api_key"
export KLING_ACCESS_KEY="your_kling_access_key"
export KLING_SECRET_KEY="your_kling_secret_key"
```

---

## Hướng Dẫn Tạo Video Cho Cả 3 Phase

### Cách 1: Dùng Web Studio UI (Nhanh Nhất)
1. Chạy `./scripts/env_node.sh npm run studio` và mở `http://127.0.0.1:3333`.
2. Ở Tab **`Chọn phong cách`**: chọn kiểu video (**Phase 1 / 2 / 3**), chọn **Ngôn ngữ (`Tiếng Việt` hoặc `English`)**, chọn **Thời lượng (`30s`–`180s`)**.
3. Bấm **`Để Antigravity tự sáng tạo A–Z`** (hoặc **`Dùng cấu hình này tạo tập mới`** để tự chỉnh chi tiết), nhập chủ đề (hoặc bỏ trống để AI tự nghĩ) rồi bấm gửi sang Antigravity.
4. Giao diện tự động mở Tab **`Agent & Token Live`** để bạn theo dõi tiến trình và lượng token tiêu thụ.

### Cách 2: Chạy Lệnh CLI Từng Bước Theo Từng Phase

#### Phase 1 — Hoạt hình 2D trong 3D (`threejs-2d3d`)
```bash
# 1. Audio Gate (validate kịch bản + tạo voice + timeline.json + check độ dài)
./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json

# 2. Xuất bảng nhân vật & chạy Stills QA 0-token (Box3 / Raycast / Frustum)
./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only

# 3. Render full MP4 & Master âm thanh -14 LUFS
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3
./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
```

#### Phase 2 — Motion Graphics (`hyperframes-remotion`)
```bash
# 1. Kiểm tra ma trận 8 template x 5 theme (tùy chọn)
./scripts/env_node.sh npm run test:motion

# 2. Audio Gate -> Stills DOM QA -> Render & Master
./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3
./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
```

#### Phase 3 — Video AI Điện Ảnh (`ai-video`)
```bash
# 1. Audio Gate & xuất bảng prompt / báo giá (--dry-run)
./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run

# 2. Nạp ảnh neo & trích khung cuối cho các cảnh chain (nếu dùng Google Flow)
./scripts/env_node.sh npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json --extract-chain

# 3. Storyboard QA -> Ghép clip + phụ đề ASS + Master -14 LUFS
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json
./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
```

### Sửa Nhanh Âm Thanh Không Cần Render Lại Video (`remux`)
```bash
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --bgm cc0_curious_lofi.wav --bgm-lufs -30
```
