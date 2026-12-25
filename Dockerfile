# syntax = docker/dockerfile:1
ARG NODE_VERSION=22.21.1
FROM node:${NODE_VERSION}-slim AS base
LABEL fly_launch_runtime="Node.js"
WORKDIR /app
ENV NODE_ENV="production"
FROM base AS build
RUN apt-get update -qq && apt-get install --no-install-recommends -y build-essential node-gyp pkg-config python-is-python3
COPY package-lock.json package.json ./
RUN npm ci --include=dev
COPY . .
RUN npm --prefix client install --include=dev && npm --prefix client run build
RUN npm prune --omit=dev
FROM base
COPY --from=build /app /app
RUN mkdir -p /data
VOLUME /data
EXPOSE 8080
ENV PORT="8080"
ENV DATABASE_URL="file:///data/sqlite.db"
CMD [ "npm", "run", "start" ]
