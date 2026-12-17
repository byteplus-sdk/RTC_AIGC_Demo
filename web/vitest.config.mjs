import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  envDir: false,
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/**/*.test.{js,jsx,ts,tsx}'],
    env: { REACT_APP_MODE: 'flexible', REACT_APP_SESSION_DURATION_SECONDS: '1800' },
  },
});
