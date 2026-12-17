# The three images of the production server. compose.yaml picks one per service.

FROM node:26-alpine AS source
WORKDIR /app
RUN npm install --global pnpm@9.15.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/

FROM source AS web-build
RUN pnpm install --frozen-lockfile --filter "@settle/web..."
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @settle/web build

# The web app, HTTPS, and the way in to the API.
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv

# The API. Node runs the TypeScript files as they are.
FROM source AS server
ENV NODE_ENV=production
RUN pnpm install --frozen-lockfile --prod --filter "@settle/server..."
COPY packages packages
COPY apps/server apps/server
USER node
CMD ["node", "apps/server/src/main.ts"]

# The same Postgres version as the database, plus rclone to copy files away.
FROM postgres:18-alpine AS backup
RUN apk add --no-cache rclone
COPY deploy/backup.sh /usr/local/bin/backup
USER postgres
ENTRYPOINT []
CMD ["backup", "nightly"]
