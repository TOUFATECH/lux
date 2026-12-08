# Image de production LUX : légère, sans droits administrateur, avec vérification de santé.
#   docker build -t {{nom}} .
#   docker run -p 3000:3000 --env-file .env {{nom}}
ARG NODE_VERSION=26

# 1. Dépendances (mises en cache tant que le fichier de verrouillage ne change pas)
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
# git : nécessaire si LUX est installé depuis GitHub (avant sa publication sur npm)
RUN apk add --no-cache git
{{docker_deps}}

# 2. Compilation
FROM deps AS build
COPY . .
RUN {{docker_build}}
# On ne garde que les dépendances de production pour l'image finale.
RUN {{docker_prune}}

# 3. Image finale
FROM node:${NODE_VERSION}-alpine AS run
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
RUN addgroup -S lux && adduser -S lux -G lux && mkdir -p /app/.lux-cache && chown lux:lux /app/.lux-cache
COPY --from=build --chown=lux:lux /app/package.json ./
COPY --from=build --chown=lux:lux /app/node_modules ./node_modules
COPY --from=build --chown=lux:lux /app/.lux ./.lux
COPY --from=build --chown=lux:lux /app/public ./public
COPY --from=build --chown=lux:lux /app/lux.config.* ./
USER lux
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/_lux/health || exit 1
CMD ["node", "node_modules/@toufatech/lux/bin/lux.js", "start"]
