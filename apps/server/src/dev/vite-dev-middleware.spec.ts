import { isViteManagedPath } from './vite-dev-middleware';

describe('isViteManagedPath', () => {
    it('delegates client app routes to Vite', () => {
        expect(isViteManagedPath('/host')).toBe(true);
        expect(isViteManagedPath('/callback')).toBe(true);
        expect(isViteManagedPath('/join/ABCD')).toBe(true);
    });

    it('delegates Vite internals and assets to Vite', () => {
        expect(isViteManagedPath('/@vite/client')).toBe(true);
        expect(isViteManagedPath('/src/main.tsx')).toBe(true);
    });

    it('excludes the API and sockets so Nest handles them', () => {
        expect(isViteManagedPath('/api/config')).toBe(false);
        expect(isViteManagedPath('/socket.io/')).toBe(false);
    });
});
