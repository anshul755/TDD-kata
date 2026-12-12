const express = require('express');

function createHealthRouter(readinessChecks = [], { timeoutMs = 2_000 } = {}) {
  const router = express.Router();

  router.get('/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    const results = await Promise.all(
      readinessChecks.map(async ({ name, check, required = true }) => {
        let timer;
        try {
          const result = await Promise.race([
            Promise.resolve().then(check),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('Readiness check timed out.')), timeoutMs);
            }),
          ]);
          return {
            name,
            required,
            status: result === false ? (required ? 'unavailable' : 'degraded') : 'ok',
          };
        } catch {
          return { name, required, status: required ? 'unavailable' : 'degraded' };
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    const unavailable = results.some((result) => result.required && result.status !== 'ok');
    const degraded = results.some((result) => result.status === 'degraded');

    res.status(unavailable ? 503 : 200).json({
      status: unavailable ? 'unavailable' : degraded ? 'degraded' : 'ok',
      checks: results.map(({ name, status }) => ({ name, status })),
    });
  });

  return router;
}

module.exports = { createHealthRouter };
