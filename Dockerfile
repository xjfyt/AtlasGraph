FROM node:26-bookworm-slim AS ui
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund --maxsockets=5
COPY index.html tsconfig*.json vite.config.ts ./
COPY public/ public/
COPY src/ src/
RUN npm run build

FROM node:26-alpine
WORKDIR /app/web
COPY web/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit --no-fund --maxsockets=5
COPY web/*.mjs ./
COPY --from=ui /app/dist /app/dist
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1))"
CMD ["node", "server.mjs"]
