const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVICES = ['identity', 'event-catalog', 'inventory', 'booking'];

function runMigrations({ run = spawnSync, services = SERVICES, env = process.env } = {}) {
  for (const service of services) {
    const script = path.join(ROOT, 'services', service, 'scripts', 'migrate.js');
    const result = run(process.execPath, [script, 'production'], {
      cwd: ROOT,
      env,
      stdio: 'inherit',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`${service} migration exited with status ${String(result.status)}.`);
    }
  }
}

if (require.main === module) {
  try {
    runMigrations();
  } catch (error) {
    process.stderr.write(`Service migrations failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { SERVICES, runMigrations };
