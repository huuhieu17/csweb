# CF Steve — Đột Kích Web Edition

Phiên bản Đột Kích (CrossFire) chạy trực tiếp trên trình duyệt web bằng **Xash3D-FWGS WebAssembly**, kết hợp máy chủ phòng đấu riêng cho từng phòng (**Multi-Room Dedicated Pool**) và giao diện CrossFire HUD / Kho đồ / Cửa hàng / Quay Báu Vật (QCMM).

## Tính năng chính

- **5 chế độ chơi**:
  - **Đấu Đội (`td`)**: Chọn giới hạn mạng (`40 / 80 / 120 Mạng` — không giới hạn thời gian) hoặc giới hạn thời gian (`5 / 10 Phút` — không giới hạn mạng).
  - **Đặt Bom C4 (`bp`)**, **Ghost (`ghost`)**, **Zombie V4 (`TERMINATOR`)**, **Hero vs Zombie (`nano_d`)**.
- **Hệ thống phòng độc lập (`RoomServerPool`)**: Mỗi phòng chạy 1 tiến trình server riêng và WebSocket/HUD/WebRTC riêng (tự động giải phóng khi phòng trống).
- **Kho đồ, Cửa hàng & Quay Báu Vật (QCMM)**:
  - **7 Balo** trang bị riêng biệt, lưu tài khoản qua **MongoDB** (tự fallback về JSON nếu chưa kết nối MongoDB).
  - **Cửa hàng** chỉ bán vũ khí thường bằng GP.
  - **Toàn bộ 30 súng VIP/VVIP & nhân vật VIP** chỉ mở khóa qua **Quay Báu Vật (QCMM)** với 6 bộ QCMM, hiệu ứng Roulette / Mở 5 Quả Cầu và bảo hiểm **Điểm May Mắn `10/10`**.
- **Hỗ trợ PC & Mobile**:
  - PC: Điều khiển chuẩn FPS (Pointer Lock, `WASD`, chuột trái/phải, `B` đổi balo, `TAB` bảng điểm, `Y`/`U` chat).
  - Mobile: Bắt buộc xoay ngang, Joystick, xoay góc nhìn 360° trực tiếp bằng vuốt vùng trống trên màn hình, tùy chỉnh bố cục nút cảm ứng.

---

## Chạy trực tiếp trên Windows

Yêu cầu **Node.js 20+**.

```bash
cd web
npm install
# Chạy lần đầu để kiểm tra/đóng gói asset nếu chưa có web/runtime/web/valve.zip
npm run setup
# Build client & khởi chạy server
npm run build
npm start
```

Mở trình duyệt tại `http://localhost:27016` (hoặc truy cập qua IP LAN HTTPS được in ra trên terminal).

Các script hỗ trợ khác trong `web/package.json`:
- `npm run typecheck` — kiểm tra TypeScript (`tsc --noEmit`).
- `npm run dev:client` — chạy Vite dev server (proxy `/api`, `/hud`, `/signal` sang `localhost:27016`).

---

## Chạy bằng Docker & Docker Compose

> Dedicated server (`xash3d.exe` cùng Metamod, AMXModX, YaPB, ReGameDLL) là binary `win32-i386`, nên image Linux (`linux/amd64`) chạy tiến trình phòng đấu thông qua **Wine 32-bit + Xvfb**.

### 1. Chạy chỉ với duy nhất file `docker-compose.yml` (không cần mã nguồn / `Dockerfile`)

Copy đúng file `docker-compose.yml` lên máy chủ rồi chạy:

```bash
docker compose up -d
```

Khi có bản mới trên Docker Hub (`huuhieu17/cf-steve:latest`), chỉ cần chạy lại (không mất DB):

```bash
docker compose pull
docker compose up -d
```

### 2. Tự build Docker image từ mã nguồn trên máy

```bash
docker build -t huuhieu17/cf-steve:latest .
docker compose up -d
```

### Cổng mạng cần mở
- `27016/tcp`: Giao diện Web (HTTP/HTTPS) + WebSocket (`/hud`, `/signal`, `/wsnet`).
- `27018/udp`: Kênh truyền WebRTC UDP (nếu mạng/firewall chặn UDP, client tự dự phòng qua `/wsnet`).

### Lưu trữ DB bền vững khi `docker pull`
`docker-compose.yml` gắn sẵn 3 named volume cố định tên để dữ liệu **không bị mất** khi pull image mới và recreate container:
- `cf_steve_mongo_data` → `/data/db` (MongoDB)
- `cf_steve_db_data` → `/app/web/runtime/db` (dự phòng JSON `users.json`)
- `cf_steve_https_data` → `/app/web/runtime/https` (chứng chỉ HTTPS tự ký)

> **Lưu ý**: Khi cập nhật chỉ chạy `docker compose pull && docker compose up -d`. Không dùng `docker compose down -v` vì cờ `-v` sẽ xóa toàn bộ volume dữ liệu.

---

## Đẩy code lên Git & Tự động build Docker Hub (GitHub Actions)

### 1. Chuẩn bị Git & Push lên GitHub
File `.gitignore` đã loại trừ các file dump (`*.mdmp`), thư viện `web/node_modules`, bản build `web/dist`, file cache `web/vendor/downloads`, dữ liệu live (`web/runtime/db`, `web/runtime/rooms`) và `web/runtime/web/valve.zip` (559.8 MB — vượt giới hạn 100 MB của GitHub; Docker sẽ tự tạo lại file này lúc build bằng `node scripts/setup.mjs --pack-only`).

```bash
git add .
git commit -m "Initial commit: CF Steve Web Edition + Docker + Gacha"
git remote add origin <URL_REPO_GITHUB_CUA_BAN>
git push -u origin master
```

### 2. Cấu hình GitHub Actions Push lên Docker Hub
Workflow tại [`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml) tự động build `linux/amd64` và push lên Docker Hub khi bạn push lên nhánh `main` / `master` hoặc tạo tag `v*`.

Trên GitHub repository, vào **Settings → Secrets and variables → Actions** và thêm:
- **Secrets**:
  - `DOCKERHUB_TOKEN`: Access Token tạo từ Docker Hub (**Account Settings → Personal access tokens**).
  - `DOCKERHUB_USERNAME` *(tuỳ chọn)*: Mặc định là `huuhieu17`.
- **Variables** *(tuỳ chọn)*:
  - `DOCKERHUB_REPO`: Tên repository Docker Hub (mặc định là `huuhieu17/cf-steve`).

---

## Cấu trúc thư mục chính

```text
.
├── .github/workflows/docker-publish.yml  # CI/CD build & push Docker Hub
├── .gitignore / .dockerignore            # Lọc file rác, crash dump, cache lớn
├── Dockerfile                            # Image Node 20 + Wine32 + Xvfb + Vite build
├── docker-compose.yml                    # Stack MongoDB + Web Server với persistent volumes
├── docker-entrypoint.sh                  # Khởi chạy Xvfb, Wine và node server/index.mjs
├── cstrike/, valve/, rez/, gpdata/, NaiZi/ # Tài nguyên game, map, model, âm thanh, UI
└── web/
    ├── config.json                       # Cấu hình mặc định (hỗ trợ override qua env)
    ├── client/                           # Frontend TypeScript (Vite, HUD, Mobile, Gacha UI)
    ├── server/                           # Backend HTTP/WS, WebRTC, RoomServerPool, Mongo/JSON DB
    ├── scripts/                          # setup.mjs (--pack-only), patch-menu-wasm, config
    ├── tools/amxxpc/                     # Mã nguồn & trình biên dịch plugin AMXX (.sma)
    └── runtime/
        ├── server/                       # Dedicated xash3d.exe, Metamod, AMXModX, YaPB
        └── suic-ui/                      # Sprite HUD CrossFire đã chuyển đổi PNG
```
