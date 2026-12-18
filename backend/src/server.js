import app from './app.js';
import env from './config/env.js';
import { closePool } from './config/db.js';

const server = app.listen(env.port, () => {
  console.log(
    `[${env.serviceName}] Server listening on http://localhost:${env.port} (${env.nodeEnv})`,
  );
});

let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`[${env.serviceName}] Received ${signal}. Shutting down gracefully...`);

  server.close(async (serverError) => {
    if (serverError) {
      console.error(`[${env.serviceName}] Error closing HTTP server:`, serverError);
    }
    try {
      await closePool();
      console.log(`[${env.serviceName}] MySQL pool closed.`);
      process.exit(serverError ? 1 : 0);
    } catch (dbError) {
      console.error(`[${env.serviceName}] Error closing MySQL pool:`, dbError);
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => {
  gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  gracefulShutdown('SIGTERM');
});

