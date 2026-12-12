const js = require('@eslint/js');
const globals = require('globals');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');

module.exports = [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  {
    files: [
      'eslint.config.js',
      'scripts/**/*.js',
      'packages/**/*.js',
      'playwright.config.js',
      'tests/e2e/**/*.js',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['tests/e2e/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['tests/performance/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, __VU: 'readonly', __ITER: 'readonly', open: 'readonly' },
    },
  },
  js.configs.recommended,
  {
    files: ['server/**/*.js', 'server/**/*.cjs', 'services/**/*.js', 'services/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: globals.node,
    },
  },
  {
    files: ['client/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['**/__tests__/**/*.{js,jsx}', '**/*.test.js'],
    languageOptions: {
      globals: globals.jest,
    },
  },
  {
    files: ['client/**/*.{test,spec}.{js,jsx}', 'client/**/__tests__/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.vitest,
    },
  },
];
