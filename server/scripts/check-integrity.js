const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SERVICES = Object.freeze(['identity', 'event-catalog', 'inventory', 'booking']);

function runServiceCheck(
  service,
  outboxMaxAgeMinutes,
  { env = process.env, root = path.resolve(__dirname, '../..') } = {},
) {
  const script = path.join(root, 'services', service, 'scripts', 'check-integrity.js');
  return spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: 'utf8',
    env: { ...env, INTEGRITY_OUTBOX_MAX_AGE_MINUTES: String(outboxMaxAgeMinutes) },
  });
}

function runIntegrityChecks({
  runCommand = (service, age) => runServiceCheck(service, age),
  outboxMaxAgeMinutes = Number(process.env.INTEGRITY_OUTBOX_MAX_AGE_MINUTES || 15),
  services = SERVICES,
} = {}) {
  const results = services.map((service) => ({
    service,
    ...runCommand(service, outboxMaxAgeMinutes),
  }));
  const output = results
    .map(
      ({ service, stdout, stderr }) =>
        [stdout?.trim(), stderr?.trim()].filter(Boolean).join('\n') || `${service}: no output`,
    )
    .join('\n');
  return {
    exitCode: results.some((result) => result.status !== 0) ? 1 : 0,
    output,
    results,
  };
}

if (require.main === module) {
  const result = runIntegrityChecks();
  if (result.output) process.stdout.write(`${result.output}\n`);
  process.exitCode = result.exitCode;
}

module.exports = { SERVICES, runIntegrityChecks, runServiceCheck };
