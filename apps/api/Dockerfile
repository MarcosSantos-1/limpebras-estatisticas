FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/db/package.json packages/db/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile --prod --filter @limpebras/api...
COPY apps/api/src apps/api/src
COPY packages/db/src packages/db/src
COPY packages/domain/src packages/domain/src
USER node
WORKDIR /app/apps/api
CMD ["node", "--import", "tsx", "src/server.ts"]
