FROM node:22.24.0-alpine
WORKDIR /app

# Vite bundles vite.config.ts to a temporary file in WORKDIR at startup.
# Make the work directory writable before dropping root privileges.
RUN chown node:node /app

ARG PUBLIC_SITE_URL=https://gita.example
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL} HOST=0.0.0.0 PORT=3000 NODE_ENV=development

COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci

COPY --chown=node:node . .
EXPOSE 3000
CMD ["npm", "run", "dev"]
