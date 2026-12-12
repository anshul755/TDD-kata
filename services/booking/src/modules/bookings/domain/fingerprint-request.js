const { createHash } = require('node:crypto');

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((result, key) => {
      if (value[key] !== undefined) result[key] = canonicalize(value[key]);
      return result;
    }, {});
  }
  return value;
}

function fingerprintRequest({ method, path, body }) {
  const canonicalRequest = {
    method: String(method).toUpperCase(),
    path,
    body: body === undefined ? null : canonicalize(body),
  };
  return createHash('sha256').update(JSON.stringify(canonicalRequest)).digest('hex');
}

module.exports = { fingerprintRequest };
