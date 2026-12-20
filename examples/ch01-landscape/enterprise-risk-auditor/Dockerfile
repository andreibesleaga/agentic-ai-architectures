FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 3000

# Run as the unprivileged "node" user that the base image provides.
RUN chown -R node:node /app
USER node

CMD ["npm", "start"]