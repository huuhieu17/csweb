# syntax=docker/dockerfile:1
FROM --platform=linux/amd64 node:20-bookworm-slim AS web-builder

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
COPY web/vendor/xash3d-fwgs ./vendor/xash3d-fwgs
RUN npm ci

COPY web/tsconfig.json web/vite.config.ts ./
COPY web/vendor/cs16-client ./vendor/cs16-client
COPY web/client ./client
RUN npm run build

FROM --platform=linux/amd64 node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    HTTP_PORT=27016 \
    WEBRTC_PORT=27018 \
    GAME_PATH=/app \
    DISPLAY=:99 \
    WINEDEBUG=-all

# Install Wine (32-bit for win32-i386 xash3d.exe / Metamod / AMXModX / YaPB DLLs) + Xvfb + tini
RUN dpkg --add-architecture i386 \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        wine \
        wine32:i386 \
        xvfb \
        ca-certificates \
        tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
COPY web/vendor/xash3d-fwgs ./vendor/xash3d-fwgs
RUN npm ci --omit=dev

# Built frontend & server runtime scripts
COPY --from=web-builder /app/web/dist ./dist
COPY web/server ./server
COPY web/scripts ./scripts
COPY web/config.json ./config.json
COPY web/runtime/server ./runtime/server
COPY web/runtime/suic-ui ./runtime/suic-ui

# Game assets required by dedicated rooms, HTTP streaming & core asset pack generation
WORKDIR /app
COPY valve ./valve
COPY cstrike ./cstrike
COPY rez ./rez
COPY gpdata ./gpdata
COPY NaiZi ./NaiZi

# Build /app/web/runtime/web/valve.zip & assets.json during image build (excluded from Git >100MB limit)
RUN cd /app/web && node scripts/setup.mjs --pack-only

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 27016/tcp 27018/udp

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/docker-entrypoint.sh"]
