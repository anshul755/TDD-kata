FROM node:20.19.0-alpine3.21 AS dependencies
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY services/identity/package.json services/identity/package-lock.json ./services/identity/
COPY services/event-catalog/package.json services/event-catalog/package-lock.json ./services/event-catalog/
COPY services/inventory/package.json services/inventory/package-lock.json ./services/inventory/
COPY services/booking/package.json services/booking/package-lock.json ./services/booking/
RUN npm ci --omit=dev --prefix services/identity \
  && npm ci --omit=dev --prefix services/event-catalog \
  && npm ci --omit=dev --prefix services/inventory \
  && npm ci --omit=dev --prefix services/booking

FROM node:20.19.0-alpine3.21 AS runtime
ENV NODE_ENV=production
RUN apk add --no-cache libstdc++
WORKDIR /app
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/services/identity/node_modules ./services/identity/node_modules
COPY --from=dependencies --chown=node:node /app/services/event-catalog/node_modules ./services/event-catalog/node_modules
COPY --from=dependencies --chown=node:node /app/services/inventory/node_modules ./services/inventory/node_modules
COPY --from=dependencies --chown=node:node /app/services/booking/node_modules ./services/booking/node_modules
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node scripts/migrate-all.js scripts/create-topics.js ./scripts/
COPY --chown=node:node packages/event-contracts ./packages/event-contracts
COPY --chown=node:node services/identity/scripts/migrate.js services/identity/scripts/
COPY --chown=node:node services/identity/migrations services/identity/migrations
COPY --chown=node:node services/event-catalog/scripts/migrate.js services/event-catalog/scripts/
COPY --chown=node:node services/event-catalog/migrations services/event-catalog/migrations
COPY --chown=node:node services/inventory/scripts/migrate.js services/inventory/scripts/
COPY --chown=node:node services/inventory/migrations services/inventory/migrations
COPY --chown=node:node services/booking/scripts/migrate.js services/booking/scripts/
COPY --chown=node:node services/booking/migrations services/booking/migrations
USER node
CMD ["sh", "-c", "npm run migrate && npm run create-topics"]
