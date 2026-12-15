import { createBrowserPlayer } from './player';

type Listener = (data: { device_id?: string; message?: string }) => void;

/** Fake SDK device: each connect() announces a new device ID. */
class FakeSdkPlayer {
    static instance: FakeSdkPlayer;
    listeners = new Map<string, Listener[]>();
    connects = 0;

    constructor() {
        FakeSdkPlayer.instance = this;
    }

    addListener(event: string, cb: Listener) {
        this.listeners.set(event, [...(this.listeners.get(event) ?? []), cb]);
    }

    emit(event: string, data: { device_id?: string; message?: string }) {
        for (const cb of this.listeners.get(event) ?? []) cb(data);
    }

    async connect() {
        this.connects += 1;
        const id = `device-${this.connects}`;
        setTimeout(() => this.emit('ready', { device_id: id }), 0);
        return true;
    }

    disconnect = jest.fn();
    activateElement = jest.fn(async () => undefined);
    pause = jest.fn(async () => undefined);
}

function playedDevices(fetchMock: jest.Mock): string[] {
    return fetchMock.mock.calls.map(([url]: [string]) => new URL(url).searchParams.get('device_id') ?? '');
}

describe('createBrowserPlayer', () => {
    let fetchMock: jest.Mock;

    beforeEach(() => {
        window.Spotify = { Player: FakeSdkPlayer as never };
        fetchMock = jest.fn(async () => ({ ok: true, status: 204 }));
        global.fetch = fetchMock as never;
    });

    afterEach(() => {
        delete window.Spotify;
    });

    const create = () => createBrowserPlayer(async () => 'token', jest.fn());

    it('plays on the device the SDK announced', async () => {
        const player = await create();
        await player.play('spotify:track:a');
        expect(playedDevices(fetchMock)).toEqual(['device-1']);
    });

    it('reconnects and retries when Spotify no longer knows the device', async () => {
        const player = await create();
        fetchMock.mockResolvedValueOnce({ ok: false, status: 404 });

        await player.play('spotify:track:a');

        expect(FakeSdkPlayer.instance.connects).toBe(2);
        expect(playedDevices(fetchMock)).toEqual(['device-1', 'device-2']);
    });

    it('reconnects first when the device went offline', async () => {
        const player = await create();
        FakeSdkPlayer.instance.emit('not_ready', { device_id: 'device-1' });

        await player.play('spotify:track:a');

        expect(playedDevices(fetchMock)).toEqual(['device-2']);
    });

    it('reports other failures without retrying', async () => {
        const player = await create();
        fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });

        await expect(player.play('spotify:track:a')).rejects.toThrow('Premium');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
