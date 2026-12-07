[English](README.md) | **Tiếng Việt**

# TrendingStudio — Săn Trend Đa Nền Tảng, Giải Mã DNA & Sản Xuất Video AI

> Hệ thống **Studio Sản Xuất Video AI Hybrid** tương thích **Antigravity**, **Claude Code** và **Desktop App Tauri v2 (macOS / Windows / Linux)** giúp quét video đang hot trên nhiều nền tảng, chấm độ hot & khả năng bật kiếm tiền, giải mã DNA cốt lõi với mức token siêu tiết kiệm, và dựng video dọc `9:16` (`1080x1920`) hoặc ngang `16:9` (`1920x1080`) thời lượng **8s–1200s (20 phút)** bằng **Tiếng Việt (`vi`)** hoặc **Tiếng Anh (`en`)** chuẩn âm thanh **`-14 LUFS`**.

---

## Kiến Trúc Tổng Quan

```mermaid
flowchart LR
    TR["Săn Trend Đa Nền Tảng (0-Token)\nYouTube, TikTok, Bilibili, Douyin,\nReddit, Google Trends, Weibo, Zhihu"] --> INSP["Bóc tách thô 0-Token\nyt-dlp + faster-whisper + Lưới 4x4"]
    INSP --> DNA["channel-analyst (Flash)\nGiải mã VIRAL_DNA + 3 Chủ đề mới"]
    DNA --> AG["Audio Gate (0-Video)\nVieNeu-TTS (VI) / Edge Neural (EN)"]

    AG --> E1["Hoạt hình 2D trong cảnh 3D\nThree.js + Playwright (0đ API)"]
    AG --> E2["Đồ họa chuyển động & Số liệu\nHTML/CSS/SVG/Canvas (0đ API)"]
    AG --> E3["Video AI điện ảnh\nGoogle Flow Credit / Veo 3.1 / Kling"]

    E1 --> QA["Stills QA & Blind Director\nBox3/Raycast/DOM + director-qa"]
    E2 --> QA
    E3 --> QA

    QA --> L3["Master & Remux\nNhạc nền -30 LUFS Ducking + SFX -> MP4 -14 LUFS"]
    AG -. "Telemetry SSE Live" .-> MON["Tab 4 & /monitor\nĐồ thị SVG Animation + Token HUD"]
```

### Tính Năng Cốt Lõi
- **Săn Trend Đa Nền Tảng (0-Token) & Thư Viện Dạng Video Động:**
  - Quét nhóm **Ưu tiên** (`YouTube Shorts` qua `youtubei.js` 0-Key + Outlier kênh, `Bilibili`, `TikTok` Creative Center, `Douyin` Hotboard + tùy chọn Docker) và nhóm **Mở rộng** (`Reddit`, `Google Trends`, `Weibo`, `Zhihu`, cùng kiểm tra URL trực tiếp cho Reels/X).
  - Đo lường rõ **Views, VPH (lượt xem/giờ), Outlier Score, Engagement Rate, Hot Score**, **Đánh giá AI 2 lớp** (khả năng AI làm được + tự động khớp dạng sẵn có trong Studio lẫn các dạng mới bạn tự lưu vào `workspace/formats/registry.json`), và **Đánh giá bật kiếm tiền (YouTube YPP 2025–2026 & TikTok)**.
  - **Backup & Import:** Xuất và khôi phục thư viện các dạng video mới (`trendingstudio-formats-backup.json`) ngay trên UI.
- **Các Engine Sản Xuất & Studio Chuyên Biệt:**
  1. **Hoạt hình 2D trong cảnh 3D (`engines/threejs-2d3d/` v5.8):** Dựng cảnh theo `WORLD-DSL` với **19 Phong cách Kể chuyện (`S0` + `A1–A9` + `B1–B9`)**, compositor `state_plate_25d`, Frozen DNA, Bảng trắng hữu cơ, Voxel/Pixel, thoại nhiều giọng và Chaptered DSL lên tới **1200s (20 phút)** (**0đ API**).
  2. **Hoạt hình Gấu / Truyện 2D-in-2.5D (`engines/shadiao-bear/` v3.0):** Dựng truyện theo `SHADIAO-DSL` với vẽ 1 luồng Gemini Web, rig Neck-Pivot, Sakuga VFX và lip-sync tới **1200s** (**0đ API**).
  3. **Đồ họa chuyển động & Số liệu (`engines/hyperframes-remotion/` v2.0):** Dựng biểu đồ/bản tin/so sánh theo `MOTION-DSL` tới **1200s** (**0đ API**).
  4. **Video AI điện ảnh (`engines/ai-video/`):** Google Flow Credit (`0đ` API mặc định), Veo 3.1 API, Kling API hoặc Mock, hỗ trợ ảnh neo nhất quán (`ai.anchors`, `chain_last_frame`, `first_last_frame`) và phụ đề ASS karaoke.
  5. **Lồng tiếng Đa ngôn ngữ (`localized-dub` v3.0) & Recap Phim (`movie-recap` v2.0):** Dịch & lồng tiếng phân tách người nói (`dub:render`), ghép cảnh & bình luận phim (`recap:render`).
- **Giao Diện 4 Tab Tinh Gọn + Desktop App Tauri v2 (`desktop-tauri/`):**
  - **Tab 1 (`Săn Trend & Phân tích`):** Bộ lọc đa nền tảng, từ khoá `+`/`!`, bảng sắp xếp đa cột, phân trang, bóc tách 0-token, giải mã DNA (`Flash`), lưu Dạng Video Mới và chuyển thẳng sang dựng tập mới.
  - **Tab 2 (`Tạo tập mới & Kiểu video`):** Gộp thư viện kiểu video + Backup/Import + xem trước `9:16` trực tiếp + tạo brief Tự động A–Z / Tự chọn chi tiết.
  - **Tab 3 (`Quản lý & Render`):** **Stepper 5 bước trực quan** chỉ rõ bước đã xong, nút tiếp theo cần bấm, ẩn tùy chọn nâng cao (`remux`, `dry-run`) cho gọn mắt + nút mở thẳng Finder/Explorer.
  - **Tab 4 (`Agent & Token Live`):** Đồ thị SVG hiển thị node **`CLI Trend Radar` (0-token)**, **`channel-analyst` (Flash)**, các subagent, cảnh báo vỡ cache và phát lại luồng.
  - **Desktop App Tauri v2 (`desktop-tauri/`):** Chạy 1-click trên macOS / Windows / Linux, có nút **Ghim nổi Always-on-Top**, Menu Bar / System Tray và tự khởi động backend.

---

## Cài Đặt & Khởi Chạy

```bash
git clone https://github.com/trudyan141/TrendingStudio.git
cd TrendingStudio
./scripts/env_node.sh npm install

python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip yt-dlp faster-whisper numpy
```

### Tải Thư Viện Asset CC0 & Runtime *(Bắt buộc khi clone mới)*
Các file nặng như kho model 3D `.glb`, Effekseer WebGL, gói VFX CC0 và index tìm kiếm ONNX (~365 MB) **không đẩy lên GitHub** để repo gọn nhẹ. Chạy 1 lệnh sau để tự động tải về và lập chỉ mục khi triển khai:
```bash
./scripts/env_node.sh npm run setup
```
Hoặc tải riêng từng kho nếu cần:
```bash
# Kho 1.170+ model 3D .glb CC0 + ONNX index -> workspace/assets/3d_vault/
./scripts/env_node.sh npm run 3d:setup-assets

# EffekseerForWebGL + VFX/Particles/Sakuga CC0 + AnimeFace cascade + ONNX index -> workspace/assets/shadiao_vault/
./scripts/env_node.sh npm run shadiao:setup-assets
```
*(Tuỳ chọn)* Vẽ nhân vật / bối cảnh Shadiao tuỳ chỉnh khi cần:
```bash
./scripts/env_node.sh npm run shadiao:paint -- --provider gemini_web
```

Chạy Web Studio tại `http://127.0.0.1:3333`:
```bash
./scripts/env_node.sh npm run studio
```

Hoặc chạy bản **Desktop App Tauri v2** (cần cài Rust qua `rustup`):
```bash
./scripts/env_node.sh npm --prefix desktop-tauri install
./scripts/env_node.sh npm run desktop:dev
```

---

## Lệnh CLI Nhanh

```bash
# Quét Trend đa nền tảng & bóc tách 1 video (0 Token)
./scripts/env_node.sh npm run trends:scan -- --platforms youtube,bilibili,reddit,google_trends --limit 10
./scripts/env_node.sh npm run trends:inspect -- --url "https://www.youtube.com/shorts/..."

# Audio Gate (0 video token)
./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json

# Hoạt hình 2D trong cảnh 3D (v5.8)
./scripts/env_node.sh npm run 3d:compile -- --dsl workspace/output/<ep>/world.dsl
./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3

# Hoạt hình Gấu / Truyện 2D-in-2.5D (v3.0)
./scripts/env_node.sh npm run shadiao:compile -- --dsl workspace/output/<ep>/story.dsl
./scripts/env_node.sh npm run shadiao:paint -- --provider gemini_web
./scripts/env_node.sh npm run render:shadiao -- --timeline workspace/output/<ep>/timeline.json

# Đồ họa chuyển động & Số liệu
./scripts/env_node.sh npm run motion:compile -- --dsl workspace/output/<ep>/motion.dsl
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3

# Đồ họa chuyển động & Số liệu
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3

# Video AI điện ảnh
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run
./scripts/env_node.sh npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json --extract-chain
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json

# Master âm thanh -14 LUFS & Remux nhanh
./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only
```
