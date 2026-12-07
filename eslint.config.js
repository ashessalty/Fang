// ESLint 9 uses flat config: this replaces the old `.eslintrc.json`, which
// ESLint 9 no longer reads (eslintrc format) and which also extended "google"
// without having `eslint-config-google` installed.
import js from '@eslint/js';
import google from 'eslint-config-google';
import globals from 'globals';

// eslint-config-google 0.14.0 still ships three rules removed in ESLint 9
// (valid-jsdoc, require-jsdoc and no-catch-shadow): they are dropped from the
// set and the rest of Google's rules are used as-is.
const {
  'valid-jsdoc': _validJsdoc,
  'require-jsdoc': _requireJsdoc,
  'no-catch-shadow': _noCatchShadow,
  ...googleRules
} = google.rules;

export default [
  js.configs.recommended,
  {
    rules: googleRules,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },
  },
  {
    ignores: ['node_modules/**'],
  },
];
