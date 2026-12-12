const fs = require('node:fs');
const path = require('node:path');

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  'playwright-report',
  'test-results',
]);
const IGNORED_FILES = new Set(['.env', '.env.example', 'package-lock.json']);
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
];

function findSecretMatches(rootDirectory) {
  const matches = [];

  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) continue;
      if (entry.isFile() && IGNORED_FILES.has(entry.name)) continue;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.isFile()) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (SECRET_PATTERNS.some((pattern) => pattern.test(content))) {
          matches.push(path.relative(rootDirectory, fullPath));
        }
      }
    }
  }

  visit(rootDirectory);
  return matches;
}

if (require.main === module) {
  const repositoryRoot = path.resolve(__dirname, '..');
  const matches = findSecretMatches(repositoryRoot);
  if (matches.length > 0) {
    process.stderr.write(`Potential secrets found in ${matches.length} file(s):\n`);
    for (const file of matches) process.stderr.write(`- ${file}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write('Secret scan passed (high-confidence token patterns).\n');
  }
}

module.exports = { findSecretMatches };
