function requestTimeout(timeoutMs = 15_000) {
  return (req, res, next) => {
    let timedOut = false;
    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);
    const originalEnd = res.end.bind(res);
    const abortController = new AbortController();
    req.abortController = abortController;

    res.json = (...args) => (timedOut ? res : originalJson(...args));
    res.send = (...args) => (timedOut ? res : originalSend(...args));
    res.end = (...args) => (timedOut ? res : originalEnd(...args));

    const timer = setTimeout(() => {
      if (res.headersSent || res.writableEnded) return;
      timedOut = true;
      req.timedOut = true;
      abortController.abort();
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      originalEnd(
        JSON.stringify({
          code: 'SERVICE_UNAVAILABLE',
          message: 'The request exceeded the allowed processing time.',
          requestId: req.id,
        }),
      );
    }, timeoutMs);

    timer.unref?.();
    res.once('finish', () => clearTimeout(timer));
    res.once('close', () => clearTimeout(timer));
    next();
  };
}

module.exports = { requestTimeout };
