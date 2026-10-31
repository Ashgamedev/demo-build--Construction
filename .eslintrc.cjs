// ESLint for Deepthi Construction (from M P Industries / JB Builders, 14 Oct 2026). Kept deliberately light — TypeScript (strict, noUnusedLocals)
// already catches unused vars and type problems in `npm run typecheck`, so this
// focuses on React-hooks correctness and fast-refresh safety, which tsc can't see.
module.exports = {
  root: true,
  env: { browser: true, es2020: true, node: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', 'dev-dist', 'website', '.eslintrc.cjs', 'scripts', 'api', '*.config.js', '*.config.ts', 'vite.config.ts'],
  parser: '@typescript-eslint/parser',
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    // We use `any` deliberately in a few store/adapter spots; tsc keeps the rest honest.
    '@typescript-eslint/no-explicit-any': 'off',
    // TypeScript's noUnusedLocals/noUnusedParameters already enforce this, and the
    // TS-aware version avoids false positives on type-only usage.
    'no-unused-vars': 'off',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    '@typescript-eslint/ban-ts-comment': 'off',
    'no-empty': ['error', { allowEmptyCatch: true }],
  },
};
