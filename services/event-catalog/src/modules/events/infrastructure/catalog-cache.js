function createCatalogCacheInvalidator({ redisSafe, logger }) {
  return {
    async invalidate() {
      try {
        const result = await redisSafe?.incr('catalog:version');
        if (result === null || result === undefined) {
          logger?.warn?.({}, 'Catalog cache version was not incremented');
        }
        return result;
      } catch (error) {
        logger?.warn?.({ error: error.message }, 'Catalog cache version increment failed');
        return null;
      }
    },
  };
}

module.exports = { createCatalogCacheInvalidator };
