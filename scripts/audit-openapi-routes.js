const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '..');
const contractPath = path.join(root, 'docs/api/openapi.yaml');
const publicRouteFiles = [
  'server/src/routes/auth.js',
  'server/src/routes/events.js',
  'server/src/routes/bookings.js',
  'server/src/routes/health.js',
];
const routePattern = /router\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/g;
const mountPrefixes = {
  'server/src/routes/auth.js': '/api/auth',
  'server/src/routes/events.js': '/api/events',
  'server/src/routes/bookings.js': '/api/bookings',
  'server/src/routes/health.js': '/health',
};

function normalizePath(value) {
  return value
    .replace(/:([A-Za-z0-9_]+)/g, '{$1}')
    .replace(/\/$/, '') || '/';
}

const contract = yaml.load(fs.readFileSync(contractPath, 'utf8'));
const expected = new Set();
for (const [routePath, operations] of Object.entries(contract.paths || {})) {
  for (const method of Object.keys(operations)) {
    if (['get', 'post', 'put', 'delete', 'patch'].includes(method)) {
      expected.add(`${method.toUpperCase()} ${normalizePath(routePath)}`);
    }
  }
}

const actual = new Set();
for (const relativePath of publicRouteFiles) {
  const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
  for (const match of source.matchAll(routePattern)) {
    const fullPath = `${mountPrefixes[relativePath]}${match[2] === '/' ? '' : match[2]}`;
    actual.add(`${match[1].toUpperCase()} ${normalizePath(fullPath)}`);
  }
}

const missing = [...expected].filter((route) => !actual.has(route)).sort();
const undocumented = [...actual].filter((route) => !expected.has(route)).sort();
if (missing.length || undocumented.length) {
  console.error('OpenAPI route audit failed.');
  if (missing.length) console.error(`Missing in gateway: ${missing.join(', ')}`);
  if (undocumented.length) console.error(`Missing in OpenAPI: ${undocumented.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`OpenAPI route audit passed (${actual.size} public method/path pairs).`);
}
