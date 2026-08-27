# Multi-stage Production Dockerfile for Node.js API
FROM node:18-alpine AS builder

WORKDIR /app

# Install production dependencies only
COPY package*.json ./
RUN npm ci --only=production

# Final lightweight runner image
FROM node:18-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Copy node_modules from builder
COPY --from=builder /app/node_modules ./node_modules
COPY . .

# Run as non-root node user for container security
USER node

EXPOSE 3000

CMD ["node", "index.js"]
