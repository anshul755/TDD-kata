function buildContainer({ config, logger, pool, clock }) {
  return {
    config,
    logger,
    pool,
    clock,
    repositories: {},
    useCases: {},
    readinessChecks: [
      {
        name: 'postgres',
        required: true,
        check: () => pool.query('SELECT 1'),
      },
    ],
  };
}

module.exports = { buildContainer };
