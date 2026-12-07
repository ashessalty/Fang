FROM node:26-bookworm

WORKDIR /app

RUN apt-get update && \
  apt-get install -y \
  ffmpeg \
  imagemagick \
  webp \
  git \
  yt-dlp && \
  apt-get upgrade -y && \
  rm -rf /var/lib/apt/lists/*

COPY package.json .

# qrcode-terminal ya está en package.json: basta un solo npm install.
# --omit=dev: the image only needs runtime dependencies (tests and lint run in CI).
RUN npm install --omit=dev

COPY . .

EXPOSE 3000

CMD ["node", "index.js", "--server"]
