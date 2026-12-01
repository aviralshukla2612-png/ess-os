# 1. Builder Stage
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Copy package files and prisma schema
COPY package.json package-lock.json ./
COPY prisma ./prisma

# Install dependencies cleanly (runs postinstall prisma generate)
RUN npm ci --prefer-offline --no-audit --no-fund

# Copy source code
COPY . .

# Build Next.js with safe memory limit for VPS
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_BASE_PATH=/crmtesting
ENV NODE_OPTIONS="--max-old-space-size=1536"

RUN npm run build

# 2. Production Runner Stage
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_BASE_PATH=/crmtesting

RUN apk add --no-cache libc6-compat openssl sqlite

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

RUN mkdir -p .next /app/prisma/data/uploads/kyc /tmp/uploads && \
    chown -R nextjs:nodejs .next /app/prisma /tmp/uploads && \
    chmod 750 /app/prisma /app/prisma/data /app/prisma/data/uploads /app/prisma/data/uploads/kyc /tmp/uploads

# Copy standalone build
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# Never expose public/uploads directly; all uploads are served via authenticated /api/uploads
RUN rm -rf /app/public/uploads && \
    chown -R nextjs:nodejs /app/prisma && \
    chmod 750 /app/prisma /app/prisma/data /app/prisma/data/uploads /app/prisma/data/uploads/kyc

USER nextjs

EXPOSE 3040

ENV PORT=3040
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3040/crmtesting/api/health || exit 1

CMD ["node", "server.js"]
