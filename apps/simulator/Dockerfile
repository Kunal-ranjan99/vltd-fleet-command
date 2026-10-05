FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/simulator/package.json ./apps/simulator/

COPY packages/shared ./packages/shared
RUN cd packages/shared && npm install && npm run build

WORKDIR /app/apps/simulator
RUN npm install

COPY apps/simulator ./

ENV REDIS_URL=redis://redis:6379

CMD ["npx", "ts-node", "src/index.ts"]
