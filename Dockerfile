# PrimePipFX Command Center — one image that runs on any machine (your own server, Oracle Cloud, a home PC, any cloud).
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ git ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY scripts ./scripts
RUN npm ci --no-audit --no-fund
COPY . .
ENV NODE_OPTIONS=--max-old-space-size=4096
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg chromium ca-certificates curl fonts-dejavu-core espeak-ng && rm -rf /var/lib/apt/lists/*
# Build-time proof that the media toolchain works in the final image (fails the build if not): encode, probe, count frames.
RUN ffmpeg -version | head -1 && ffprobe -version | head -1 && chromium --version \
 && ffmpeg -v error -f lavfi -i testsrc=duration=2:size=320x240:rate=10 -f lavfi -i sine=frequency=440:duration=2 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest /tmp/smoke.mp4 \
 && test "$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 /tmp/smoke.mp4)" -ge 18 \
 && test -n "$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 /tmp/smoke.mp4)" \
 && rm -f /tmp/smoke.mp4
ENV NODE_ENV=production PORT=3000 NODE_OPTIONS=--max-old-space-size=3072
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
COPY scripts/verify-pdf-build.cjs ./scripts/verify-pdf-build.cjs
# Build-time proof that THIS image renders Urdu PDFs: bundled font checksums, Chromium >= 131, fonts load, Noto subsets embedded (fails the build otherwise).
RUN node scripts/verify-pdf-build.cjs
# Video narration: prove offline speech works in English and Urdu at build time.
# Prime Pointer: offline text reading (OCR). Optional: if the packages are unavailable the build continues and the feature says so.
RUN (apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-urd && rm -rf /var/lib/apt/lists/*) || (apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*) || echo 'OCR packages not installed; Prime Pointer will use the AI model only'
RUN espeak-ng -v en-us -w /tmp/en.wav "Prime Agent narration check" && espeak-ng -v ur -w /tmp/ur.wav "سونے کی قیمت" && test -s /tmp/en.wav && test -s /tmp/ur.wav && rm -f /tmp/en.wav /tmp/ur.wav
COPY --from=build /app/data /app/seed-data
COPY deploy/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh && mkdir -p /app/data
VOLUME ["/app/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=8s --start-period=60s --retries=3 CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", "dist/server.cjs"]
