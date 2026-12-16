FROM node:22-alpine AS build

RUN corepack enable
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @hearty22/chess-core build
RUN pnpm --filter @hearty22/chess-contracts build
RUN pnpm --filter @hearty22/chess-api build
RUN pnpm --filter @hearty22/chess-api deploy --prod /out

FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
COPY --from=build /repo/apps/api/drizzle ./drizzle
EXPOSE 3001

CMD ["sh", "-c", "node dist/db/migrate.js && node dist/index.js"]
