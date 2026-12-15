import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the NestJS server runs Vite in middleware mode on a single
// origin (see ADR 0010), so no standalone dev server or proxy is configured here.
export default defineConfig({
    root: import.meta.dirname,
    cacheDir: '../../node_modules/.vite/apps/web',
    resolve: { tsconfigPaths: true },
    plugins: [react()],
    build: {
        outDir: '../../dist/apps/web',
        emptyOutDir: true,
        reportCompressedSize: false,
    },
});
