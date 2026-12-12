import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';

export interface AppConfig {
  port: number;
  spotifyClientId: string;
  /** Public base URL when hosted, e.g. https://arcade.example.com. */
  publicUrl: string | null;
  demoMode: boolean;
  /** Directory with the built web client; served when it exists. */
  webDist: string;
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
    spotifyClientId: env['SPOTIFY_CLIENT_ID']?.trim() ?? '',
    publicUrl: env['PUBLIC_URL']?.trim().replace(/\/+$/, '') || null,
    demoMode: env['DEMO_MODE'] === 'true',
    webDist: defaultWebDist(),
  };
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
