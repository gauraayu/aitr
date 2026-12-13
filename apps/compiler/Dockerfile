# Code execution service. It starts one throw-away sandbox container per run via the host Docker daemon
# (mount /var/run/docker.sock). Run this service on its own VPS when you scale — see docs/DEPLOYMENT.md.
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx tsc -p tsconfig.json

FROM node:22-alpine
RUN apk add --no-cache docker-cli
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
EXPOSE 4100
CMD ["node", "dist/server.js"]
