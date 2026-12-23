import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const here = path.resolve(import.meta.dirname);
export default defineConfig({
  root: here,
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^(\.\.?\/)+(lib\/)?api\.js$|^\.\/api\.js$/, replacement: path.join(here, 'mockApi.js') },
      { find: '@convex-dev/auth/react', replacement: path.join(here, 'authStub.jsx') },
    ],
  },
  server: { fs: { allow: [path.resolve(here, '..')] } },
  build: { outDir: '/tmp/claude-0/-home-claude/d73a6f3b-8be6-5ea7-9af1-e61a23a5b880/scratchpad/harness-dist', emptyOutDir: true },
});
