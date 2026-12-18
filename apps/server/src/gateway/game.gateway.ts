import { Inject, Logger } from '@nestjs/common';
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayDisconnect,
    OnGatewayInit,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import {
    Ack,
    ClientToServerEvents,
    DEMO_PLAYLIST_ID,
    GAME_MODES,
    GameSettings,
    Guess,
    HostSession,
    isValidGameSettings,
    PlayerSession,
    ServerToClientEvents,
} from '@track-arcade/contracts';
import { Server, Socket } from 'socket.io';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { GameError, Playlist } from '../game/game-mode';
import { RoomsService } from '../rooms/rooms.service';
import { DEMO_PLAYLIST } from '../spotify/demo-playlist';
import { SpotifyService } from '../spotify/spotify.service';

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

/** Sent with `player:removed` to a player the host removed. */
const PLAYER_REMOVED_REASON = 'The host removed you from the game.';

/**
 * Thin socket layer: validates input, delegates to RoomsService/Room and
 * broadcasts the new room state. Every handler's return value is the ack.
 */
@WebSocketGateway()
export class GameGateway implements OnGatewayInit, OnGatewayDisconnect {
    private readonly logger = new Logger(GameGateway.name);

    @WebSocketServer()
    server!: Server<ClientToServerEvents, ServerToClientEvents>;

    constructor(
        private readonly rooms: RoomsService,
        private readonly spotify: SpotifyService,
        @Inject(APP_CONFIG) private readonly config: AppConfig,
    ) {}

    afterInit(): void {
        this.rooms.setListener({
            changed: (code) => this.broadcast(code),
            closed: (code, reason) => {
                this.server.to(code).emit('room:closed', { reason });
                this.server.in(code).socketsLeave(code);
            },
        });
    }

    handleDisconnect(client: GameSocket): void {
        const code = this.rooms.disconnect(client.id);
        if (code) this.broadcast(code);
    }

    @SubscribeMessage('host:create')
    async createRoom(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack<HostSession>> {
        return this.handle(async () => {
            const playlistId = stringField(body, 'playlistId');
            const accessToken = stringField(body, 'accessToken');
            const requested = fieldOf(body, 'settings');
            const settings = requested === undefined ? undefined : settingsOf(requested);

            const playlist = await this.loadPlaylist(playlistId, accessToken);
            const room = this.rooms.createRoom(playlist, client.id, settings);
            this.enter(client, room.code);
            return { code: room.code, hostToken: room.hostToken };
        });
    }

    @SubscribeMessage('host:resume')
    resumeHost(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack> {
        return this.handle(() => {
            const room = this.rooms.resumeHost(stringField(body, 'code'), stringField(body, 'hostToken'), client.id);
            this.enter(client, room.code);
        });
    }

    @SubscribeMessage('host:start')
    start(@ConnectedSocket() client: GameSocket): Promise<Ack> {
        return this.handle(() => {
            const room = this.rooms.requireHost(client.id);
            room.start();
            this.broadcast(room.code);
        });
    }

    @SubscribeMessage('host:restart')
    restart(@ConnectedSocket() client: GameSocket): Promise<Ack> {
        return this.handle(() => {
            const room = this.rooms.requireHost(client.id);
            room.restart();
            this.broadcast(room.code);
        });
    }

    /** Replaces the room's game settings between games and sends everyone the new state. */
    @SubscribeMessage('host:settings')
    changeSettings(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack> {
        return this.handle(() => {
            const room = this.rooms.requireHost(client.id);
            room.changeSettings(settingsOf(body));
            this.broadcast(room.code);
        });
    }

    /** Removes a player for good: only their sockets hear `player:removed`, then they leave the room. */
    @SubscribeMessage('host:remove-player')
    removePlayer(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack> {
        return this.handle(() => {
            const playerId = stringField(body, 'playerId');
            const { room, socketIds } = this.rooms.removePlayerByHost(client.id, playerId);

            if (socketIds.length > 0) {
                this.server.to(socketIds).emit('player:removed', { reason: PLAYER_REMOVED_REASON });
                this.server.in(socketIds).socketsLeave(room.code);
            }

            this.broadcast(room.code);
        });
    }

    @SubscribeMessage('player:join')
    join(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack<PlayerSession>> {
        return this.handle(() => {
            const { room, player } = this.rooms.joinPlayer(
                stringField(body, 'code'),
                stringField(body, 'nickname'),
                client.id,
            );
            this.enter(client, room.code);
            return { code: room.code, playerId: player.id, playerToken: player.token };
        });
    }

    @SubscribeMessage('player:resume')
    resumePlayer(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack<PlayerSession>> {
        return this.handle(() => {
            const { room, player } = this.rooms.resumePlayer(
                stringField(body, 'code'),
                stringField(body, 'playerToken'),
                client.id,
            );
            this.enter(client, room.code);
            return { code: room.code, playerId: player.id, playerToken: player.token };
        });
    }

    @SubscribeMessage('player:leave')
    leave(@ConnectedSocket() client: GameSocket): Promise<Ack> {
        return this.handle(() => {
            const session = this.rooms.sessionOf(client.id);
            this.rooms.leave(client.id);
            if (session) {
                void client.leave(session.code);
                this.broadcast(session.code);
            }
        });
    }

    /** Checks only that the guess names a known mode; Room checks seat, phase and turn, then the guess itself. */
    @SubscribeMessage('player:guess')
    guess(@ConnectedSocket() client: GameSocket, @MessageBody() body: unknown): Promise<Ack> {
        return this.handle(() => {
            const guess = guessOf(body);
            const { room, player } = this.rooms.requirePlayer(client.id);
            room.guess(player.id, guess);
            this.broadcast(room.code);
        });
    }

    @SubscribeMessage('turn:next')
    next(@ConnectedSocket() client: GameSocket): Promise<Ack> {
        return this.handle(() => {
            const session = this.rooms.sessionOf(client.id);
            const room =
                session?.role === 'host' ? this.rooms.requireHost(client.id) : this.rooms.requirePlayer(client.id).room;
            if (session?.role === 'player' && room.nextPlayer?.id !== session.playerId) {
                throw new GameError('NOT_YOUR_TURN', 'The next player or the host moves the game on.');
            }
            room.next();
            this.broadcast(room.code);
        });
    }

    private async loadPlaylist(playlistId: string, accessToken: string): Promise<Playlist> {
        if (this.config.demoMode && playlistId === DEMO_PLAYLIST_ID) return DEMO_PLAYLIST;
        return this.spotify.fetchPlaylist(playlistId, accessToken);
    }

    /** Puts the socket in exactly one socket.io room and sends it the current state. */
    private enter(client: GameSocket, code: string): void {
        for (const joined of client.rooms) {
            if (joined !== client.id && joined !== code) void client.leave(joined);
        }
        void client.join(code);
        this.broadcast(code);
    }

    private broadcast(code: string): void {
        const room = this.rooms.getRoom(code);
        if (room) this.server.to(code).emit('room:state', room.toState());
    }

    private async handle<T>(fn: () => T | Promise<T>): Promise<Ack<T>> {
        try {
            return { ok: true, data: await fn() };
        } catch (error) {
            if (error instanceof GameError) {
                return { ok: false, error: error.code, message: error.message };
            }
            this.logger.error(error);
            return { ok: false, error: 'INVALID_INPUT', message: 'Something went wrong.' };
        }
    }
}

function fieldOf(body: unknown, key: string): unknown {
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}

function stringField(body: unknown, key: string): string {
    const value = fieldOf(body, key);
    if (typeof value !== 'string' || value.length === 0 || value.length > 2000) {
        throw new GameError('INVALID_INPUT', `Missing or invalid "${key}".`);
    }
    return value;
}

function settingsOf(value: unknown): GameSettings {
    if (!isValidGameSettings(value, new Date())) {
        throw new GameError('INVALID_SETTINGS', 'Unknown game mode, or a setting is missing or out of range.');
    }
    return value;
}

/** The body's guess, when it is an object with a known mode. Its own fields are checked by the game's rules. */
function guessOf(body: unknown): Guess {
    const guess = fieldOf(body, 'guess');
    const mode = fieldOf(guess, 'mode');
    if (!GAME_MODES.some((known) => known === mode)) {
        throw new GameError('INVALID_INPUT', 'Missing or invalid "guess".');
    }

    return guess as Guess;
}
