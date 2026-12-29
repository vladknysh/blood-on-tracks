# The Fastify entry of the $12 Server Challenge, by melroy89 (MIT). Its code stays in the challenge's repo:
#   docker build -f bench/others/fastify.Dockerfile -t bench-fastify $CHALLENGE/submissions/typescript-fastify-melroy89
FROM node:26.11.1-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends python3 make g++ > /dev/null
WORKDIR /app
COPY . .
# Above 60,000 connections it would close each one after its answer. Our own app has no such limit in the benchmark.
RUN sed -i 's/let connectionBudget = 60000;/let connectionBudget = 300000;/' server.ts && grep -q 'connectionBudget = 300000' server.ts
RUN npm ci --ignore-scripts --no-audit --no-fund \
 && node node_modules/node-gyp/bin/node-gyp.js rebuild --release --force_build=1 --directory=node_modules/better-sqlite3 \
 && npm run build
CMD ["node", "dist/server.js"]
