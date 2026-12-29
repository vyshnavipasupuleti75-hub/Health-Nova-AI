import { Router } from 'express';
import mongoose from 'mongoose';

const DATABASE_STATES = new Map([
  [0, 'disconnected'],
  [1, 'connected'],
  [2, 'connecting'],
  [3, 'disconnecting'],
]);

export function createReadinessHandler(connection = mongoose.connection) {
  return (_req, res) => {
    const ready = connection.readyState === 1;
    const database = DATABASE_STATES.get(connection.readyState) || 'unknown';
    return res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not-ready',
      database,
    });
  };
}

const router = Router();
router.get('/ready', createReadinessHandler());

export default router;
