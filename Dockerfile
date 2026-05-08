FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production && npm install -g @google/gemini-cli@0.41.2
COPY src/ ./src/
COPY index.js ./
EXPOSE 3000
CMD ["node", "index.js"]
