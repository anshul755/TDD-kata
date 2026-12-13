FROM node:20.19.0-alpine3.21 AS dependencies
WORKDIR /app/services/booking
COPY services/booking/package.json services/booking/package-lock.json ./
RUN npm ci --omit=dev

FROM node:20.19.0-alpine3.21 AS runtime
ENV NODE_ENV=production
WORKDIR /app/services/booking
COPY --from=dependencies --chown=node:node /app/services/booking/node_modules ./node_modules
COPY --chown=node:node services/booking/package.json services/booking/package-lock.json ./
COPY --chown=node:node services/booking/src ./src
COPY --chown=node:node services/booking/scripts ./scripts
COPY --chown=node:node services/booking/migrations ./migrations
COPY --chown=node:node packages/event-contracts /app/packages/event-contracts
USER node
EXPOSE 4104 4001
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 CMD node -e "fetch('http://127.0.0.1:4104/health/ready').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.js"]
