import { createApp } from './app.js';
import { loadConfig } from './infrastructure/config.js';
import { logger } from './infrastructure/logger.js';
import { createPrismaClient } from './infrastructure/prisma.js';

const config = loadConfig();
const prisma = createPrismaClient();
const app = createApp(prisma, config);

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, 'Dahira-Bi API started');
});

async function shutdown() {
  logger.info('Shutting down Dahira-Bi API');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
