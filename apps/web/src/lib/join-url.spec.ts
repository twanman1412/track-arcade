import { joinBaseUrl, joinUrl } from './join-url';

const loc = (url: string) => {
  const u = new URL(url);
  return { protocol: u.protocol, hostname: u.hostname, port: u.port, origin: u.origin };
};

describe('joinBaseUrl', () => {
  it('uses PUBLIC_URL when hosted', () => {
    expect(joinBaseUrl({ publicUrl: 'https://arcade.example.com', lanAddress: '10.0.0.2' }, loc('https://arcade.example.com/host'))).toBe(
      'https://arcade.example.com'
    );
  });

  it('swaps the loopback address for the LAN address in local play', () => {
    expect(joinBaseUrl({ publicUrl: null, lanAddress: '192.168.1.20' }, loc('http://127.0.0.1:3000/host'))).toBe(
      'http://192.168.1.20:3000'
    );
  });

  it('keeps the current origin when it is already reachable', () => {
    expect(joinBaseUrl({ publicUrl: null, lanAddress: '192.168.1.20' }, loc('http://192.168.1.20:4200/host'))).toBe(
      'http://192.168.1.20:4200'
    );
  });

  it('falls back to the origin when no LAN address is known', () => {
    expect(joinBaseUrl({ publicUrl: null, lanAddress: null }, loc('http://127.0.0.1:3000/host'))).toBe('http://127.0.0.1:3000');
  });

  it('builds the join link with the room code', () => {
    expect(joinUrl('http://192.168.1.20:3000', 'ABCD')).toBe('http://192.168.1.20:3000/join/ABCD');
  });
});
