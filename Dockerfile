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
# yt-dlp's own release, its version pinned (§11): a new one changes how the platforms are read,
# so it's raised by hand, here. Its Python build, run by Debian's Python: one process that starts
# at once. The single-file yt-dlp_linux unpacks itself on every run (3 s of a shared CPU) and runs
# as a launcher and a child, so a timeout killed the launcher and left the child holding the
# output open (S0, docs/spike-results.md).
ARG YTDLP_VERSION=2026.10.26
ADD --chmod=755 https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp /usr/local/bin/yt-dlp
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
