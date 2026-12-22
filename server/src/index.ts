import { SERVER_CONFIG } from './config.js';
import { closeSingletonDb, getDb } from './db/client.js';
import { runSeed } from './db/seed.js';
import { createApp } from './app.js';

function start(): void {
  const db = getDb();

  // Auto-seed if database is empty (first boot)
  const schoolCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM schools`).get() as { c: number }
  ).c;
  if (schoolCount === 0) {
    console.log('Database empty — running initial idempotent CSV import...');
    const summary = runSeed(db);
    console.log('Initial import complete:', summary);
  }

  const app = createApp(db);
  const server = app.listen(SERVER_CONFIG.port, () => {
    console.log(
      `PBL Program Intelligence listening on http://localhost:${SERVER_CONFIG.port}`
    );
    console.log(`Database: ${SERVER_CONFIG.dbPath}`);
    console.log(`AI mode: ${SERVER_CONFIG.ai.provider} (no LLM integrated)`);
  });

  const shutdown = () => {
    server.close(() => {
      closeSingletonDb();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
