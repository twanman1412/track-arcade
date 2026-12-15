import { readJson, writeJson } from '../lib/storage';

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const TOKENS_KEY = 'track-arcade:spotify-tokens';
const VERIFIER_KEY = 'track-arcade:spotify-verifier';

export const SPOTIFY_SCOPES = [
    'streaming', // Web Playback SDK
    'user-read-email', // required by the Web Playback SDK
    'user-read-private', // required by the Web Playback SDK
    'user-modify-playback-state', // start songs on the in-browser player
    'playlist-read-private',
    'playlist-read-collaborative',
];

interface Tokens {
    accessToken: string;
    refreshToken: string | null;
    expiresAt: number;
    clientId: string;
}

interface TokenResponse {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
}

export function redirectUri(): string {
    return `${window.location.origin}/callback`;
}

export function base64UrlEncode(bytes: Uint8Array): string {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
    const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(64)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier, challenge: base64UrlEncode(new Uint8Array(digest)) };
}

/** Sends the browser to Spotify's login page. Returns via /callback. */
export async function startLogin(clientId: string): Promise<void> {
    const { verifier, challenge } = await createPkcePair();
    sessionStorage.setItem(VERIFIER_KEY, verifier);
    const params = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri(),
        code_challenge_method: 'S256',
        code_challenge: challenge,
        scope: SPOTIFY_SCOPES.join(' '),
    });
    window.location.assign(`${AUTHORIZE_URL}?${params}`);
}

export async function completeLogin(clientId: string, code: string): Promise<void> {
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    if (!verifier) throw new Error('Login expired. Please try again.');
    const tokens = await requestTokens({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri(),
        client_id: clientId,
        code_verifier: verifier,
    });
    saveTokens(toTokens(tokens, clientId, null));
}

export function isLoggedIn(clientId: string): boolean {
    const tokens = readJson<Tokens>(localStorage, TOKENS_KEY);
    return !!tokens && tokens.clientId === clientId && (!!tokens.refreshToken || tokens.expiresAt > Date.now());
}

export function logout(): void {
    writeJson(localStorage, TOKENS_KEY, null);
}

let refreshing: Promise<string> | null = null;

/** A valid access token, refreshed when it is about to expire. */
export async function getAccessToken(): Promise<string> {
    const tokens = readJson<Tokens>(localStorage, TOKENS_KEY);
    if (!tokens) throw new Error('Not logged in to Spotify.');
    if (tokens.expiresAt - Date.now() > 60_000) return tokens.accessToken;
    if (!tokens.refreshToken) throw new Error('Spotify login expired.');

    refreshing ??= requestTokens({
        grant_type: 'refresh_token',
        refresh_token: tokens.refreshToken,
        client_id: tokens.clientId,
    })
        .then((res) => {
            const next = toTokens(res, tokens.clientId, tokens.refreshToken);
            saveTokens(next);
            return next.accessToken;
        })
        .catch((error) => {
            logout();
            throw error;
        })
        .finally(() => (refreshing = null));
    return refreshing;
}

async function requestTokens(body: Record<string, string>): Promise<TokenResponse> {
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body),
    });
    if (!res.ok) throw new Error(`Spotify login failed (${res.status}).`);
    return res.json();
}

function toTokens(res: TokenResponse, clientId: string, previousRefresh: string | null): Tokens {
    return {
        accessToken: res.access_token,
        refreshToken: res.refresh_token ?? previousRefresh,
        expiresAt: Date.now() + res.expires_in * 1000,
        clientId,
    };
}

function saveTokens(tokens: Tokens): void {
    writeJson(localStorage, TOKENS_KEY, tokens);
}
