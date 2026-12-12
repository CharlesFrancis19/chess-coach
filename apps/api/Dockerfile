FROM node:22-alpine AS build

RUN corepack enable
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @hearty22/chess-core build
RUN pnpm --filter @hearty22/chess-api build
RUN pnpm --filter @hearty22/chess-api deploy --prod /out

FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
EXPOSE 3001

CMD ["node", "dist/index.js"]
