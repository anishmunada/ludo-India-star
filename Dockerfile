FROM node:20-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

FROM node:20-alpine
ENV NODE_ENV=production PORT=4000 DATA_FILE=/data/db.json
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/ ./
COPY --from=client /app/client/dist /app/client/dist
VOLUME /data
EXPOSE 4000
CMD ["node", "src/index.js"]
