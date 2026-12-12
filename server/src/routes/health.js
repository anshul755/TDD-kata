const express = require('express');

function runCheck(check, timeoutMs) {
  let timeout;
  return Promise.race([
    Promise.resolve().then(check),
    new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Readiness check timed out.')), timeoutMs);
      timeout.unref?.();
    }),
  ]).finally(() => clearTimeout(timeout));
}

function createHealthRouter(readinessChecks = [], { timeoutMs = 2000 } = {}) {
  const router = express.Router();

  router.get('/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    const results = await Promise.all(
      readinessChecks.map(async ({ name, check, required = true }) => {
        try {
          const checkResult = await runCheck(check, timeoutMs);
          return {
            name,
            required,
            status: checkResult === false ? (required ? 'unavailable' : 'degraded') : 'ok',
          };
        } catch {
          return { name, required, status: required ? 'unavailable' : 'degraded' };
        }
      }),
    );

    const unavailable = results.some((result) => result.required && result.status !== 'ok');
    const degraded = results.some((result) => result.status === 'degraded');
    const checks = results.map(({ name, status }) => ({ name, status }));

    res.status(unavailable ? 503 : 200).json({
      status: unavailable ? 'unavailable' : degraded ? 'degraded' : 'ok',
      checks,
    });
  });

  return router;
}

module.exports = { createHealthRouter, runCheck };
