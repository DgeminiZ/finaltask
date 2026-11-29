import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const pool = createPool(config.databaseUrl);
const server = createApp(config, pool).listen(config.port, '0.0.0.0', () => {
  console.log(`Список дел запущен на порту ${config.port}.`);
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 9000);
  timeout.unref();
  server.close(async () => {
    try {
      await pool.end();
      clearTimeout(timeout);
    } catch {
      process.exitCode = 1;
    }
  });
}

server.on('error', () => {
  console.error('Не удалось запустить HTTP-сервер.');
  process.exitCode = 1;
  shutdown();
});
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
