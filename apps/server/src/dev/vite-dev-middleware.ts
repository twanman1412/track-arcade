import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';

/**
 * True for requests the Vite dev middleware should handle: everything except
 * the API and the socket endpoint, which Nest serves. Keeping these on one
 * origin mirrors production (see ADR 0010).
 */
export function isViteManagedPath(path: string): boolean {
    return !path.startsWith('/api') && !path.startsWith('/socket.io');
}

interface ViteDevServer {
    middlewares: (req: unknown, res: unknown, next: () => void) => void;
}

/**
 * Development only. Runs Vite in middleware mode so the web app (with hot
 * reload), the API and the socket all share the server's single origin on
 * `PORT`. Loaded through a dynamic `import()` from a dev-only branch so Vite
 * never reaches the production bundle or the runtime dependencies.
 */
export async function attachViteDevServer(app: NestExpressApplication): Promise<void> {
    // A non-literal specifier keeps the server tsconfig (moduleResolution "node10")
    // from needing Vite's package types, and keeps swc from inlining the import.
    const viteSpecifier = 'vite';
    const { createServer } = (await import(viteSpecifier)) as {
        createServer: (config: unknown) => Promise<ViteDevServer>;
    };
    const webRoot = resolve(process.cwd(), 'apps/web');

    const vite = await createServer({
        root: webRoot,
        configFile: resolve(webRoot, 'vite.config.mts'),
        appType: 'spa',
        server: { middlewareMode: true },
    });

    app.use((req: { path: string }, res: unknown, next: () => void) => {
        if (isViteManagedPath(req.path)) vite.middlewares(req, res, next);
        else next();
    });

    Logger.log('Vite dev server mounted; the web app hot-reloads on save.', 'Bootstrap');
}
