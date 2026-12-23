# One image for clicon-api, clicon-batch and the seed; docker-compose picks the command.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:batch && npm run build:seed && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN mkdir uploads && chown node:node uploads
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/apps/clicon-api/seed/images ./apps/clicon-api/seed/images
USER node
EXPOSE 3007
CMD ["node", "dist/apps/clicon-api/main"]
