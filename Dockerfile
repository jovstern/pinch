# One image for the API and the worker (design §15.1, D31): Fly runs it as two process groups.

# The build: every dependency, then the client's build.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY shared shared
COPY client client
RUN npm run build -w client

# What runs: Node, ffmpeg, yt-dlp, the production dependencies, the server's TypeScript as it is
# (D17: Node runs it, no build) and the client's build.
FROM node:24-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates python3 \
  && rm -rf /var/lib/apt/lists/*
# curl_cffi lets yt-dlp pass as a browser: TikTok answers others with a JS challenge yt-dlp can
# only solve as one (K0, D59). Pinned, as yt-dlp (it takes 0.10 to 0.17); into Debian's Python,
# which runs yt-dlp. pip only for this, then gone.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3-pip \
  && pip3 install --no-cache-dir --break-system-packages curl_cffi==0.17.0 \
  && apt-get purge -y python3-pip && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*
# yt-dlp's own release, its version pinned (§11): a new one changes how the platforms are read,
# so it's raised by hand, here. Its Python build, run by Debian's Python: one process that starts
# at once. The single-file yt-dlp_linux unpacks itself on every run (3 s of a shared CPU) and runs
# as a launcher and a child, so a timeout killed the launcher and left the child holding the
# output open (S0, docs/spike-results.md).
ARG YTDLP_VERSION=2026.10.26
ADD --chmod=755 https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp /usr/local/bin/yt-dlp
# The build fails if yt-dlp can't pass as a browser: without curl_cffi, or with a version it
# refuses, it still lists the targets, each "curl_cffi (unavailable)".
RUN yt-dlp --ignore-config --list-impersonate-targets | grep curl_cffi | grep -v unavailable | grep -q .
# No JavaScript runtime for yt-dlp (it would use Deno for YouTube's player): the worker only
# reads a YouTube link's info, which needs none, and on 512 MB Deno ran out of memory (S0,
# docs/spike-results.md).

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev -w server -w shared && npm cache clean --force
COPY shared shared
COPY server server
COPY --from=build /app/client/dist client/dist

USER node
CMD ["node", "server/src/index.ts"]
