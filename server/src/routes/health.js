const express = require('express');

function createHealthRouter(readinessChecks = []) {
  const router = express.Router();

  router.get('/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    const results = await Promise.all(
      readinessChecks.map(async ({ name, check, required = true }) => {
        try {
          const checkResult = await check();
          return {
            name,
            required,
            status: checkResult === false ? 'unavailable' : 'ok',
          };
        } catch {
          return { name, required, status: 'unavailable' };
        }
      }),
    );

    const unavailable = results.some((result) => result.required && result.status !== 'ok');
    const checks = results.map(({ name, status }) => ({ name, status }));

    res.status(unavailable ? 503 : 200).json({
      status: unavailable ? 'unavailable' : 'ok',
      checks,
    });
  });

  return router;
}

module.exports = { createHealthRouter };
