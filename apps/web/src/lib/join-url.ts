import { ClientConfig } from '@track-arcade/contracts';

/**
 * The address other devices use to join. The server resolves it (PUBLIC_URL,
 * or the detected network address), so the client uses it as-is.
 */
export function joinBaseUrl(config: Pick<ClientConfig, 'publicUrl'>): string {
    return config.publicUrl;
}

export function joinUrl(base: string, code: string): string {
    return `${base}/join/${code}`;
}
