FROM node:20-alpine
WORKDIR /app
COPY . .
RUN if [ -f package.json ]; then npm install --omit=dev; fi
ARG VERSION=dev
ENV VERSION=$VERSION PORT=8080
USER 1000
EXPOSE 8080
CMD ["node", "server.js"]
