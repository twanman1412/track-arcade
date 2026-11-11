import { ClientConfig } from '@track-arcade/contracts';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isLoopback(hostname: string): boolean {
  return LOOPBACK.has(hostname);
}

/**
 * The address phones should use. Hosted: PUBLIC_URL. Local: the host screen
 * runs on 127.0.0.1 (required by Spotify), so swap in the machine's LAN address.
 */
export function joinBaseUrl(
  config: Pick<ClientConfig, 'publicUrl' | 'lanAddress'>,
  location: Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>
): string {
  if (config.publicUrl) return config.publicUrl;
  if (isLoopback(location.hostname) && config.lanAddress) {
    const port = location.port ? `:${location.port}` : '';
    return `${location.protocol}//${config.lanAddress}${port}`;
  }
  return location.origin;
}

export function joinUrl(base: string, code: string): string {
  return `${base}/join/${code}`;
}
