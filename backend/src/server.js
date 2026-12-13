// Process entry point: validates config, starts HTTP server, handles graceful shutdown.
import { env, validateEnvironment } from './config/environment.js';
import { checkDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';

validateEnvironment();

const app = createApp();

const server = app.listen(env.port, async () => {
  const dbOk = await checkDatabase();
  console.log(`[videofetch] API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[videofetch] Database: ${dbOk ? 'connected' : 'UNAVAILABLE - check DATABASE_URL'}`);
});

async function shutdown(signal) {
  console.log(`[videofetch] ${signal} received, shutting down.`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
