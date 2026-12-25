FROM node:22-slim AS base
# Prisma's migration tool needs OpenSSL, which the slim image leaves out.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The build never connects. Prisma only checks that an address is there.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build && npm prune --omit=dev && rm -rf .next/cache .next/dev

FROM base
ENV NODE_ENV=production
# Keeps the forum inside a 512 MB server. Raise the first number if yours has more.
ENV NODE_OPTIONS=--max-old-space-size=256 MALLOC_ARENA_MAX=2
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "scripts/start.ts"]
