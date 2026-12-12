import { resolve } from 'node:path';
import { defaultWebDist, loadConfig } from './app-config';

describe('loadConfig', () => {
  it('reads PORT, SPOTIFY_CLIENT_ID, PUBLIC_URL and DEMO_MODE', () => {
    const config = loadConfig({
      PORT: '8080',
      SPOTIFY_CLIENT_ID: '  abc  ',
      PUBLIC_URL: 'https://arcade.example.com/',
      DEMO_MODE: 'true',
    });
    expect(config.port).toBe(8080);
    expect(config.spotifyClientId).toBe('abc');
    expect(config.publicUrl).toBe('https://arcade.example.com');
    expect(config.demoMode).toBe(true);
  });

  it('falls back to defaults when env is empty', () => {
    const config = loadConfig({});
    expect(config.port).toBe(3000);
    expect(config.spotifyClientId).toBe('');
    expect(config.publicUrl).toBeNull();
    expect(config.demoMode).toBe(false);
  });

  it('derives the web build directory from the server location, ignoring WEB_DIST', () => {
    const config = loadConfig({ WEB_DIST: '/somewhere/else' });
    expect(config.webDist).toBe(defaultWebDist());
    expect(config.webDist).toBe(resolve(__dirname, '../web'));
    expect(config.webDist).not.toContain('/somewhere/else');
  });
});
