FROM node:22-alpine

ENV NODE_ENV=production HOST=0.0.0.0 PORT=4324
WORKDIR /app

# Nothing to install: the app has no dependencies.
COPY --chown=node:node package.json curriculum.md ./
COPY --chown=node:node app ./app
COPY --chown=node:node topics ./topics
COPY --chown=node:node patterns ./patterns
COPY --chown=node:node problems ./problems
COPY --chown=node:node boards ./boards
COPY --chown=node:node drawings ./drawings

# Your progress lives here. Mount a folder or a volume to keep it.
RUN mkdir data && chown node:node data
VOLUME /app/data

USER node
EXPOSE 4324
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD wget -q -O /dev/null http://127.0.0.1:4324/api/topics || exit 1
CMD ["node", "app/server.mjs"]
