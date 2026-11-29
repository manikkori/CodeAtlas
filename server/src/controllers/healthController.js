import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Returns service liveness and database connection status.
 */
export function getHealth(req, res) {
  const dbState = mongoose.connection.readyState;
  res.json({
    status: 'ok',
    db: READY_STATE_LABELS[dbState] || 'unknown',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
