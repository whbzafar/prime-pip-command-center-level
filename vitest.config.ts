import { defineConfig } from 'vitest/config';
import { terminalMap } from './vite.terminal-map';

export default defineConfig({
  plugins: [terminalMap()],
  test: {
    globals: true,
    environment: 'node',
    include: ['server/agent/**/*.test.ts', 'server/director/**/*.test.ts', 'server/util/**/*.test.ts', 'backend/tests/**/*.test.ts', 'src/**/*.test.ts', 'src/**/*.test.tsx', 'server/macro/**/*.test.ts', 'server/history/**/*.test.ts', 'server/pine/**/*.test.ts', 'server/routes/**/*.test.ts', 'server/sbt/**/*.test.ts', 'server/news/**/*.test.ts'],
    // Self-running assertion scripts (no describe/it) — run directly with tsx, not as vitest suites.
    exclude: ['**/node_modules/**', 'src/cotEngine.test.ts', 'src/cotPairEngine.test.ts', 'src/riskEngine.test.ts'],
  },
});
