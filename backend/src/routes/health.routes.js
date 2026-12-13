import { Router } from 'express';
import { checkDatabase } from '../config/database.js';

const router = Router();

// Liveness + database connectivity check, used by local dev and hosting health checks.
router.get('/', async (req, res) => {
  const database = await checkDatabase();
  res.status(database ? 200 : 503).json({
    success: database,
    status: database ? 'ok' : 'degraded',
    database: database ? 'connected' : 'unavailable',
    uptime: Math.round(process.uptime()),
  });
});

export default router;
