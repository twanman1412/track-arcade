import { joinBaseUrl, joinUrl } from './join-url';

describe('joinBaseUrl', () => {
    it('uses the resolved public URL from the server config', () => {
        expect(joinBaseUrl({ publicUrl: 'https://arcade.example.com' })).toBe('https://arcade.example.com');
    });

    it('uses the detected network address the server resolved when PUBLIC_URL is unset', () => {
        expect(joinBaseUrl({ publicUrl: 'http://192.168.1.20:3000' })).toBe('http://192.168.1.20:3000');
    });
});

describe('joinUrl', () => {
    it('builds the join link with the room code', () => {
        expect(joinUrl('http://192.168.1.20:3000', 'ABCD')).toBe('http://192.168.1.20:3000/join/ABCD');
    });
});
