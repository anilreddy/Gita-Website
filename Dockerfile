FROM node:22-alpine
WORKDIR /app
ARG PUBLIC_SITE_URL=https://gita.example
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL} HOST=0.0.0.0 PORT=3000 NODE_ENV=development
COPY package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .
USER node
EXPOSE 3000
CMD ["npm", "run", "dev"]
