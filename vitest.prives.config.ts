// Tests sur les vrais PDF du dépôt privé (revision-pass-tests, à côté de ce dépôt) : `npm run test:prives`.
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['tests-prives/**/*.test.ts'], testTimeout: 180_000 } });
