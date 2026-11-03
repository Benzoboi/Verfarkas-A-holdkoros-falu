# Vérfarkas — konténer. Nincs npm-függőség, csak a Node kell (a beépített SQLite miatt 22.13+).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=4600 DATA_DIR=/data
COPY package.json ./
COPY *.js ./
COPY public ./public
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4600
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:4600/api/whoami || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
