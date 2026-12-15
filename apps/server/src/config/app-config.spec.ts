import { resolve } from 'node:path';
import { defaultWebDist, joinAddress, loadConfig } from './app-config';

describe('loadConfig', () => {
    it('applies defaults when nothing is set', () => {
        const config = loadConfig({});
        expect(config.port).toBe(3000);
        expect(config.bindAddress).toBe('0.0.0.0');
        expect(config.spotifyClientId).toBe('');
        expect(config.publicUrl).toBeNull();
        expect(config.demoMode).toBe(false);
    });

    it('reads BIND_ADDRESS', () => {
        expect(loadConfig({ BIND_ADDRESS: '127.0.0.1' }).bindAddress).toBe('127.0.0.1');
    });

    it('trims surrounding whitespace from BIND_ADDRESS', () => {
        expect(loadConfig({ BIND_ADDRESS: '  127.0.0.1  ' }).bindAddress).toBe('127.0.0.1');
    });

    it('reads PORT and PUBLIC_URL, trimming a trailing slash', () => {
        const config = loadConfig({ PORT: '8080', PUBLIC_URL: 'https://arcade.example.com/' });
        expect(config.port).toBe(8080);
        expect(config.publicUrl).toBe('https://arcade.example.com');
    });

    it('reads and trims SPOTIFY_CLIENT_ID', () => {
        expect(loadConfig({ SPOTIFY_CLIENT_ID: '  abc  ' }).spotifyClientId).toBe('abc');
    });

    it('reads DEMO_MODE', () => {
        expect(loadConfig({ DEMO_MODE: 'true' }).demoMode).toBe(true);
    });

    it('derives the web build directory from the server location, ignoring WEB_DIST', () => {
        const config = loadConfig({ WEB_DIST: '/somewhere/else' });
        expect(config.webDist).toBe(defaultWebDist());
        expect(config.webDist).toBe(resolve(__dirname, '../web'));
        expect(config.webDist).not.toContain('/somewhere/else');
    });

    it('defaults webDevServer to false', () => {
        expect(loadConfig({}).webDevServer).toBe(false);
    });

    it('enables webDevServer when WEB_DEV_SERVER=true', () => {
        expect(loadConfig({ WEB_DEV_SERVER: 'true' }).webDevServer).toBe(true);
    });

    it('keeps webDevServer off for any other WEB_DEV_SERVER value', () => {
        expect(loadConfig({ WEB_DEV_SERVER: '1' }).webDevServer).toBe(false);
    });
});

describe('joinAddress', () => {
    it('uses PUBLIC_URL when set', () => {
        expect(joinAddress({ publicUrl: 'https://arcade.example.com', port: 3000 }, '192.168.1.20')).toBe(
            'https://arcade.example.com',
        );
    });

    it('derives http://<detected address>:<port> when PUBLIC_URL is unset', () => {
        expect(joinAddress({ publicUrl: null, port: 3000 }, '192.168.1.20')).toBe('http://192.168.1.20:3000');
    });

    it('falls back to loopback when no network address is detected', () => {
        expect(joinAddress({ publicUrl: null, port: 8080 }, null)).toBe('http://127.0.0.1:8080');
    });
});
