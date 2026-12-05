import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    // Las de Postgres real van aparte (pnpm test:pg): arrancan un servidor de verdad.
    exclude: ['tests/pg/**', 'node_modules/**'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Con la máquina cargada, PGlite tarda en encender: 3 workers y 60 s alcanzan sin banderas.
    maxWorkers: 3,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
