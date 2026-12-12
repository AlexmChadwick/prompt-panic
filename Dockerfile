FROM node:24-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/data
COPY package.json server.js ./
COPY public ./public
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME /app/data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
