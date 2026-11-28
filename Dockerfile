FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
COPY admin ./admin
COPY config ./config
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
RUN mkdir -p /app/data && chown node:node /app/data
USER node
CMD ["node", "src/server.js"]
