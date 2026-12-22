FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules/ws node_modules/ws
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
RUN echo '{"type":"module"}' > package.json
USER node
EXPOSE 3001
CMD ["node", "server/dist/main.js"]
