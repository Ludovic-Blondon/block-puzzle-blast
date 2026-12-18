import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '../locales/i18n': fileURLToPath(new URL('./src/__mocks__/i18n.ts', import.meta.url)),
      '@react-native-async-storage/async-storage': fileURLToPath(
        new URL('./src/__mocks__/async-storage.ts', import.meta.url)
      ),
    },
  },
});
