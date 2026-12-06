FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --prefix backend

COPY frontend/frontendSE/package.json frontend/frontendSE/package-lock.json ./frontend/frontendSE/
RUN npm ci --prefix frontend/frontendSE

COPY . .

EXPOSE 3000 5173

CMD ["npm", "run", "dev:docker"]
