FROM node:22-slim

WORKDIR /app/sut
COPY sut/client/package*.json ./client/
RUN npm --prefix client install

COPY sut/client ./client
RUN npm --prefix client run build

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY sut/db.js sut/server.js ./sut/

ENV SUT_PORT=3100
EXPOSE 3100

CMD ["node", "sut/server.js"]
