// ESLint 9 flat config. The previous config extended eslint-config-google,
// which was never installed and enforces a style the codebase does not follow
// (semicolons, jsdoc...). We keep ESLint's recommended correctness rules and
// the Node globals instead, so `npm run lint` catches real mistakes.
import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        fetch: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        AbortSignal: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', {argsIgnorePattern: '^_', caughtErrors: 'none'}],
      // best-effort operations (optional API data, unreadable files) use empty catches on purpose
      'no-empty': ['error', {allowEmptyCatch: true}],
    },
  },
  {
    ignores: [
      'node_modules/**',
      'session/**',
      'sessions/**',
      'data/**',
      'src/tmp/**',
      'FangSession/**',
    ],
  },
];
