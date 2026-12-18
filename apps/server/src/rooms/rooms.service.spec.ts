import { GameSettings } from '@track-arcade/contracts';
import { playlistOf } from '../game/testing';
import { RECONNECT_GRACE_MS, ROOM_IDLE_TIMEOUT_MS, RoomsService } from './rooms.service';

const playlist = {
    name: 'Mix',
    imageUrl: null,
    tracks: [1990, 2010].map((releaseYear) => ({
        uri: `spotify:track:${releaseYear}`,
        name: String(releaseYear),
        artists: 'A',
        album: 'B',
        imageUrl: null,
        releaseYear,
    })),
};

describe('RoomsService', () => {
    let service: RoomsService;
    let listener: { changed: jest.Mock; closed: jest.Mock };

    beforeEach(() => {
        jest.useFakeTimers();
        service = new RoomsService();
        listener = { changed: jest.fn(), closed: jest.fn() };
        service.setListener(listener);
    });

    afterEach(() => {
        service.onModuleDestroy();
        jest.useRealTimers();
    });

    it('creates rooms with 4-character codes and finds them case-insensitively', () => {
        const room = service.createRoom(playlist, 'host-socket');
        expect(room.code).toMatch(/^[A-Z2-9]{4}$/);
        expect(service.getRoom(` ${room.code.toLowerCase()} `)).toBe(room);
    });

    it('removes a disconnected player after the grace period', () => {
        const room = service.createRoom(playlist, 'host');
        const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
        service.disconnect('phone');
        expect(room.getPlayer(player.id)?.connected).toBe(false);

        jest.advanceTimersByTime(RECONNECT_GRACE_MS);
        expect(room.getPlayer(player.id)).toBeUndefined();
        expect(listener.changed).toHaveBeenCalledWith(room.code);
    });

    it('keeps the player when they come back within the grace period', () => {
        const room = service.createRoom(playlist, 'host');
        const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
        service.disconnect('phone');
        jest.advanceTimersByTime(RECONNECT_GRACE_MS - 1);
        service.resumePlayer(room.code, player.token, 'phone-2');
        jest.advanceTimersByTime(RECONNECT_GRACE_MS);
        expect(room.getPlayer(player.id)?.connected).toBe(true);
    });

    it('resuming the same seat twice on one socket keeps the player', () => {
        const room = service.createRoom(playlist, 'host');
        const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
        service.resumePlayer(room.code, player.token, 'phone');
        expect(room.getPlayer(player.id)).toBeDefined();
    });

    it('marks the host disconnected but keeps the room', () => {
        const room = service.createRoom(playlist, 'host');
        service.disconnect('host');
        expect(room.hostConnected).toBe(false);
        expect(() => service.requireHost('host')).toThrow(expect.objectContaining({ code: 'NOT_HOST' }));
        service.resumeHost(room.code, room.hostToken, 'host-2');
        expect(room.hostConnected).toBe(true);
        expect(service.requireHost('host-2')).toBe(room);
    });

    it('closes rooms idle for 30 minutes', () => {
        const room = service.createRoom(playlist, 'host');
        service.pruneIdleRooms(Date.now() + ROOM_IDLE_TIMEOUT_MS - 1);
        expect(service.getRoom(room.code)).toBe(room);
        service.pruneIdleRooms(Date.now() + ROOM_IDLE_TIMEOUT_MS);
        expect(service.getRoom(room.code)).toBeUndefined();
        expect(listener.closed).toHaveBeenCalledWith(room.code, expect.any(String));
    });

    it('frees the seat when a phone joins another room', () => {
        const first = service.createRoom(playlist, 'host-1');
        const second = service.createRoom(playlist, 'host-2');
        service.joinPlayer(first.code, 'Alice', 'phone');
        service.joinPlayer(second.code, 'Alice', 'phone');
        expect(first.playerCount).toBe(0);
        expect(second.playerCount).toBe(1);
    });

    describe('removePlayerByHost', () => {
        it('removes the player and returns the room and the sockets seated as that player', () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');

            const result = service.removePlayerByHost('host', player.id);

            expect(result).toEqual({ room, socketIds: ['phone'] });
            expect(room.getPlayer(player.id)).toBeUndefined();
        });

        it("ends the removed player's sessions", () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');

            service.removePlayerByHost('host', player.id);

            expect(service.sessionOf('phone')).toBeUndefined();
            expect(() => service.requirePlayer('phone')).toThrow(expect.objectContaining({ code: 'NOT_A_PLAYER' }));
        });

        it("makes the removed player's token invalid for resuming", () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');

            service.removePlayerByHost('host', player.id);

            expect(() => service.resumePlayer(room.code, player.token, 'phone')).toThrow(
                expect.objectContaining({ code: 'INVALID_SESSION' }),
            );
        });

        it('lets the removed player join again with the same nickname as a new player', () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
            service.removePlayerByHost('host', player.id);

            const { player: rejoined } = service.joinPlayer(room.code, 'Alice', 'phone');

            expect(rejoined.id).not.toBe(player.id);
            expect(rejoined.nickname).toBe('Alice');
            expect(rejoined.score).toBe(0);
        });

        it('clears the grace timer of a disconnected player', () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
            service.disconnect('phone');

            const result = service.removePlayerByHost('host', player.id);
            jest.advanceTimersByTime(RECONNECT_GRACE_MS);

            expect(result.socketIds).toEqual([]);
            expect(listener.changed).not.toHaveBeenCalled();
        });

        it('refuses a player socket with NOT_HOST', () => {
            const room = service.createRoom(playlist, 'host');
            const { player } = service.joinPlayer(room.code, 'Alice', 'phone');
            service.joinPlayer(room.code, 'Bob', 'phone-2');

            expect(() => service.removePlayerByHost('phone-2', player.id)).toThrow(
                expect.objectContaining({ code: 'NOT_HOST' }),
            );
            expect(room.getPlayer(player.id)).toBeDefined();
        });

        it('refuses an unknown player id with PLAYER_NOT_FOUND and leaves the room unchanged', () => {
            const room = service.createRoom(playlist, 'host');
            service.joinPlayer(room.code, 'Alice', 'phone');
            const before = room.toState();

            expect(() => service.removePlayerByHost('host', 'nobody')).toThrow(
                expect.objectContaining({ code: 'PLAYER_NOT_FOUND', message: 'That player is no longer in the room.' }),
            );
            expect(room.toState()).toEqual(before);
        });

        it('refuses a player of another room with PLAYER_NOT_FOUND and leaves both rooms unchanged', () => {
            const first = service.createRoom(playlist, 'host-1');
            const second = service.createRoom(playlist, 'host-2');
            service.joinPlayer(first.code, 'Alice', 'phone-1');
            const { player: other } = service.joinPlayer(second.code, 'Bob', 'phone-2');
            const firstBefore = first.toState();
            const secondBefore = second.toState();

            expect(() => service.removePlayerByHost('host-1', other.id)).toThrow(
                expect.objectContaining({ code: 'PLAYER_NOT_FOUND' }),
            );
            expect(first.toState()).toEqual(firstBefore);
            expect(second.toState()).toEqual(secondBefore);
            expect(service.sessionOf('phone-2')).toBeDefined();
        });
    });

    it('creates a room with the given settings', () => {
        const room = service.createRoom(playlist, 'host', {
            mode: 'higher-or-lower',
            targetScore: 5,
        });

        expect(room.settings).toStrictEqual({ mode: 'higher-or-lower', targetScore: 5 });
    });

    it('creates a Timeline room', () => {
        const room = service.createRoom(playlist, 'host', { mode: 'timeline', targetScore: 5 });

        expect(room.toState()).toMatchObject({
            settings: { mode: 'timeline', targetScore: 5 },
            game: { mode: 'timeline' },
        });
    });

    it.each([
        ['Higher or Lower', { mode: 'higher-or-lower', targetScore: 10 } as GameSettings],
        ['Timeline', { mode: 'timeline', targetScore: 10 } as GameSettings],
        ['the default settings', undefined],
    ])('refuses a room with a 1-song playlist for %s and registers nothing', (_name, settings) => {
        expect(() => service.createRoom(playlistOf([1990]), 'host', settings)).toThrow(
            expect.objectContaining({ code: 'PLAYLIST_TOO_SHORT' }),
        );

        expect(service.sessionOf('host')).toBeUndefined();
        expect(() => service.requireHost('host')).toThrow(expect.objectContaining({ code: 'NOT_HOST' }));
    });

    it('creates a room with a 2-song playlist', () => {
        const room = service.createRoom(playlistOf([1990, 2010]), 'host');

        expect(service.getRoom(room.code)).toBe(room);
    });
});
