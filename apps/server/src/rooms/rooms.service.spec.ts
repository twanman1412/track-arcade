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
});
