// Process entry point: validates config, starts HTTP server, handles graceful shutdown.
import { env, validateEnvironment } from './config/environment.js';
import { checkDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';
import { cleanupExpired } from './services/download.service.js';

validateEnvironment();

const app = createApp();

const server = app.listen(env.port, async () => {
  const dbOk = await checkDatabase();
  console.log(`[videofetch] API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[videofetch] Database: ${dbOk ? 'connected' : 'UNAVAILABLE - check DATABASE_URL'}`);
});

// Remove expired authorized files every 10 minutes.
const cleanupTimer = setInterval(async () => {
  try {
    const n = await cleanupExpired();
    if (n) console.log(`[videofetch] Removed ${n} expired file(s).`);
  } catch (err) {
    console.error(`[videofetch] Cleanup failed: ${err.message}`);
  }
}, 10 * 60 * 1000);
cleanupTimer.unref();

async function shutdown(signal) {
  console.log(`[videofetch] ${signal} received, shutting down.`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('unhandledRejection', (reason) => {
  console.error(`[videofetch] Unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
});

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
