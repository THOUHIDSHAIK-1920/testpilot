FROM mcr.microsoft.com/playwright:v1.51.1-jammy

WORKDIR /app

# Install root Playwright framework + backend dependencies
COPY package*.json ./
RUN npm ci

COPY backend/package*.json ./backend/
RUN npm --prefix backend install

COPY . .
RUN npm --prefix backend run db:init

ENV BACKEND_PORT=4100
EXPOSE 4100

CMD ["npm", "--prefix", "backend", "run", "start"]
