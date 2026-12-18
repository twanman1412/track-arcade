import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DEFAULT_GAME_SETTINGS, GameSettings } from '@track-arcade/contracts';
import { randomInt } from 'node:crypto';
import { GameError, Playlist } from '../game/game-mode';
import { Player, Room } from '../game/room';

export const RECONNECT_GRACE_MS = 60_000;
export const ROOM_IDLE_TIMEOUT_MS = 30 * 60_000;
const PRUNE_INTERVAL_MS = 60_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;

type Session = { code: string; role: 'host' } | { code: string; role: 'player'; playerId: string };

interface Entry {
    room: Room;
    hostSocketId: string | null;
    lastActivity: number;
}

export interface RoomsListener {
    changed(code: string): void;
    closed(code: string, reason: string): void;
}

/**
 * Keeps rooms in memory and maps socket connections to hosts and players.
 * Identity comes from the connection, never from what a client claims.
 */
@Injectable()
export class RoomsService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(RoomsService.name);
    private readonly rooms = new Map<string, Entry>();
    private readonly sessions = new Map<string, Session>();
    private readonly graceTimers = new Map<string, NodeJS.Timeout>();
    private pruneTimer: NodeJS.Timeout | null = null;
    private listener: RoomsListener | null = null;

    onModuleInit(): void {
        this.pruneTimer = setInterval(() => this.pruneIdleRooms(), PRUNE_INTERVAL_MS);
        this.pruneTimer.unref();
    }

    onModuleDestroy(): void {
        if (this.pruneTimer) clearInterval(this.pruneTimer);
        for (const timer of this.graceTimers.values()) clearTimeout(timer);
        this.graceTimers.clear();
    }

    setListener(listener: RoomsListener): void {
        this.listener = listener;
    }

    sessionOf(socketId: string): Session | undefined {
        return this.sessions.get(socketId);
    }

    getRoom(code: string): Room | undefined {
        return this.rooms.get(normalizeCode(code))?.room;
    }

    /**
     * Creates a room hosted by the socket. Throws PLAYLIST_TOO_SHORT, registering nothing, when the playlist has
     * fewer than `MINIMUM_PLAYLIST_TRACKS` songs, or fewer than the mode needs.
     */
    createRoom(playlist: Playlist, hostSocketId: string, settings: GameSettings = DEFAULT_GAME_SETTINGS): Room {
        const room = new Room(this.generateCode(), playlist, settings);
        this.rooms.set(room.code, { room, hostSocketId: null, lastActivity: Date.now() });
        this.bindHost(room.code, hostSocketId);
        this.logger.log(`Room ${room.code} created with ${playlist.tracks.length} songs`);
        return room;
    }

    resumeHost(code: string, hostToken: string, socketId: string): Room {
        const entry = this.requireEntry(code);
        if (entry.room.hostToken !== hostToken) {
            throw new GameError('INVALID_SESSION', 'This host session is no longer valid.');
        }
        this.bindHost(entry.room.code, socketId);
        return entry.room;
    }

    joinPlayer(code: string, nickname: unknown, socketId: string): { room: Room; player: Player } {
        const entry = this.requireEntry(code);
        const player = entry.room.addPlayer(nickname);
        this.bindPlayer(entry.room.code, player.id, socketId);
        this.logger.log(`${player.nickname} joined room ${entry.room.code}`);
        return { room: entry.room, player };
    }

    resumePlayer(code: string, playerToken: string, socketId: string): { room: Room; player: Player } {
        const entry = this.requireEntry(code);
        const player = entry.room.findPlayerByToken(playerToken);
        if (!player) {
            throw new GameError('INVALID_SESSION', 'Your seat in this room has expired. Join again.');
        }
        this.bindPlayer(entry.room.code, player.id, socketId);
        return { room: entry.room, player };
    }

    /**
     * Removes a player from the host's room on the host's request. Returns the room and the
     * socket ids that were seated as that player, so the caller can tell them and broadcast.
     */
    removePlayerByHost(hostSocketId: string, playerId: string): { room: Room; socketIds: string[] } {
        const room = this.requireHost(hostSocketId);
        if (!room.getPlayer(playerId)) throw new GameError('PLAYER_NOT_FOUND', 'That player is no longer in the room.');

        const socketIds = [...this.sessions]
            .filter(([, session]) => session.role === 'player' && session.playerId === playerId)
            .map(([socketId]) => socketId);
        this.removePlayer(room.code, playerId, 'was removed by the host from');
        return { room, socketIds };
    }

    leave(socketId: string): void {
        const session = this.sessions.get(socketId);
        if (session?.role !== 'player') return;
        this.sessions.delete(socketId);
        this.removePlayer(session.code, session.playerId);
    }

    requireHost(socketId: string): Room {
        const session = this.sessions.get(socketId);
        if (session?.role !== 'host') {
            throw new GameError('NOT_HOST', 'Only the host screen can do that.');
        }
        return this.touch(session.code);
    }

    requirePlayer(socketId: string): { room: Room; player: Player } {
        const session = this.sessions.get(socketId);
        const room = session?.role === 'player' ? this.rooms.get(session.code)?.room : undefined;
        const player = session?.role === 'player' ? room?.getPlayer(session.playerId) : undefined;
        if (!room || !player) {
            throw new GameError('NOT_A_PLAYER', 'Join a room first.');
        }
        this.touch(room.code);
        return { room, player };
    }

    /** Marks the socket's host or player as disconnected. Players are removed after the grace period. */
    disconnect(socketId: string): string | null {
        const session = this.sessions.get(socketId);
        if (!session) return null;
        this.sessions.delete(socketId);
        const entry = this.rooms.get(session.code);
        if (!entry) return null;

        if (session.role === 'host') {
            if (entry.hostSocketId === socketId) {
                entry.hostSocketId = null;
                entry.room.hostConnected = false;
            }
            return session.code;
        }

        entry.room.setConnected(session.playerId, false);
        this.clearGraceTimer(session.playerId);
        const timer = setTimeout(() => {
            this.graceTimers.delete(session.playerId);
            this.removePlayer(session.code, session.playerId);
            this.listener?.changed(session.code);
        }, RECONNECT_GRACE_MS);
        timer.unref();
        this.graceTimers.set(session.playerId, timer);
        return session.code;
    }

    pruneIdleRooms(now = Date.now()): void {
        for (const [code, entry] of this.rooms) {
            if (now - entry.lastActivity < ROOM_IDLE_TIMEOUT_MS) continue;
            this.closeRoom(code, 'The room was closed after 30 minutes without activity.');
        }
    }

    private closeRoom(code: string, reason: string): void {
        this.rooms.delete(code);
        for (const [socketId, session] of this.sessions) {
            if (session.code !== code) continue;
            this.sessions.delete(socketId);
            if (session.role === 'player') this.clearGraceTimer(session.playerId);
        }
        this.logger.log(`Room ${code} closed: ${reason}`);
        this.listener?.closed(code, reason);
    }

    private removePlayer(code: string, playerId: string, outcome = 'left'): void {
        this.clearGraceTimer(playerId);
        const entry = this.rooms.get(code);
        if (!entry) return;
        const nickname = entry.room.getPlayer(playerId)?.nickname;
        entry.room.removePlayer(playerId);
        for (const [socketId, session] of this.sessions) {
            if (session.role === 'player' && session.playerId === playerId) this.sessions.delete(socketId);
        }
        if (nickname) this.logger.log(`${nickname} ${outcome} room ${code}`);
    }

    private bindHost(code: string, socketId: string): void {
        const entry = this.rooms.get(code);
        if (!entry) return;
        this.unbindSocket(socketId, { code, role: 'host' });
        if (entry.hostSocketId && entry.hostSocketId !== socketId) this.sessions.delete(entry.hostSocketId);
        entry.hostSocketId = socketId;
        entry.room.hostConnected = true;
        entry.lastActivity = Date.now();
        this.sessions.set(socketId, { code, role: 'host' });
    }

    private bindPlayer(code: string, playerId: string, socketId: string): void {
        const entry = this.rooms.get(code);
        if (!entry) return;
        this.unbindSocket(socketId, { code, role: 'player', playerId });
        for (const [otherSocket, session] of this.sessions) {
            if (session.role === 'player' && session.playerId === playerId) this.sessions.delete(otherSocket);
        }
        this.clearGraceTimer(playerId);
        entry.room.setConnected(playerId, true);
        entry.lastActivity = Date.now();
        this.sessions.set(socketId, { code, role: 'player', playerId });
    }

    /** A socket belongs to one seat at a time; switching seats releases the old one. */
    private unbindSocket(socketId: string, keep?: Session): void {
        const previous = this.sessions.get(socketId);
        if (!previous || sameSeat(previous, keep)) return;
        if (previous.role === 'player') {
            this.sessions.delete(socketId);
            this.removePlayer(previous.code, previous.playerId);
            this.listener?.changed(previous.code);
        } else {
            this.disconnect(socketId);
            this.listener?.changed(previous.code);
        }
    }

    private touch(code: string): Room {
        const entry = this.requireEntry(code);
        entry.lastActivity = Date.now();
        return entry.room;
    }

    private requireEntry(code: unknown): Entry {
        const entry = typeof code === 'string' ? this.rooms.get(normalizeCode(code)) : undefined;
        if (!entry) {
            throw new GameError('ROOM_NOT_FOUND', 'No room with that code. Check the code on the TV.');
        }
        return entry;
    }

    private clearGraceTimer(playerId: string): void {
        const timer = this.graceTimers.get(playerId);
        if (timer) clearTimeout(timer);
        this.graceTimers.delete(playerId);
    }

    private generateCode(): string {
        for (;;) {
            let code = '';
            for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
            if (!this.rooms.has(code)) return code;
        }
    }
}

function sameSeat(a: Session, b: Session | undefined): boolean {
    if (!b || a.code !== b.code || a.role !== b.role) return false;
    return a.role === 'host' || (b.role === 'player' && a.playerId === b.playerId);
}

function normalizeCode(code: string): string {
    return code.trim().toUpperCase();
}
