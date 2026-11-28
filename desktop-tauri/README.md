# TrendingStudio Desktop App (Tauri v2 — macOS / Windows / Linux)

Wrapper siêu nhẹ (~10–15 MB) sử dụng **Tauri v2** bọc quanh Studio backend & UI để mang lại:
- **Mở 1-click:** Tự động khởi động ngầm `npm run studio` (`127.0.0.1:3333`) và tắt gọn khi đóng app.
- **Always-on-Top (`📌 Ghim nổi`):** Ghim cửa sổ `Agent & Token Live` nổi lên trên Antigravity IDE.
- **Menu Bar / System Tray:** Mở nhanh Studio, bật cửa sổ Agent Monitor ghim nổi, hoặc thoát sạch.
- **OS Notification & Reveal in Finder/Explorer:** Tích hợp thông báo hệ thống và mở thư mục sản phẩm.

## Yêu cầu build
- **Node.js 22+** (đã cấu hình sẵn trong repo via `./scripts/env_node.sh`)
- **Rust toolchain (`rustup`):**
  - macOS / Linux: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
  - Windows: cài `rustup-init.exe` + Microsoft C++ Build Tools + WebView2 (có sẵn trên Windows 10/11).

## Lệnh chạy & đóng gói
```bash
# 1. Cài Tauri CLI (chạy 1 lần)
./scripts/env_node.sh npm --prefix desktop-tauri install

# 2. Chạy chế độ dev (tự bật backend + mở cửa sổ Desktop)
./scripts/env_node.sh npm run desktop:dev

# 3. Đóng gói file cài đặt (.app / .dmg trên macOS, .exe / .msi trên Windows, .AppImage trên Linux)
./scripts/env_node.sh npm run desktop:build
```
