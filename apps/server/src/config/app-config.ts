import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';

export interface AppConfig {
    port: number;
    /** Network interface the server listens on. Default 0.0.0.0 (all interfaces). */
    bindAddress: string;
    spotifyClientId: string;
    /** The address other devices use to reach this server (PUBLIC_URL). Null when not set. */
    publicUrl: string | null;
    demoMode: boolean;
    /** Directory with the built web client; served when it exists. */
    webDist: string;
    /** Development only: run Vite as middleware for the web app (hot reload) instead of serving the build. */
    webDevServer: boolean;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

/**
 * The built web client sits next to the server bundle (dist/apps/server/server.js
 * and dist/apps/web), so it is found relative to this file's location rather than
 * the working directory or an environment variable.
 */
export function defaultWebDist(): string {
    return resolve(__dirname, '../web');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
    return {
        port: Number(env['PORT']) || 3000,
        bindAddress: env['BIND_ADDRESS']?.trim() || '0.0.0.0',
        spotifyClientId: env['SPOTIFY_CLIENT_ID']?.trim() ?? '',
        publicUrl: env['PUBLIC_URL']?.trim().replace(/\/+$/, '') || null,
        demoMode: env['DEMO_MODE'] === 'true',
        webDist: defaultWebDist(),
        webDevServer: env['WEB_DEV_SERVER'] === 'true',
    };
}

/**
 * The address other devices use to reach this server. When PUBLIC_URL is set it
 * is used as-is; otherwise it is derived from the detected network address and port.
 */
export function joinAddress(
    config: Pick<AppConfig, 'publicUrl' | 'port'>,
    lanAddress: string | null = findLanAddress(),
): string {
    if (config.publicUrl) return config.publicUrl;
    return `http://${lanAddress ?? '127.0.0.1'}:${config.port}`;
}

/** First non-internal IPv4 address, so phones on the same network can reach this machine. */
export function findLanAddress(): string | null {
    for (const addresses of Object.values(networkInterfaces())) {
        for (const address of addresses ?? []) {
            if (address.family === 'IPv4' && !address.internal) return address.address;
        }
    }
    return null;
}
