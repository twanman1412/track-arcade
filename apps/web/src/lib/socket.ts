import { Ack, ClientToServerEvents, ErrorCode, RoomState, ServerToClientEvents } from '@track-arcade/contracts';
import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

/** One connection per tab, to the same origin that served the page. */
export function getSocket(): GameSocket {
    socket ??= io({ transports: ['websocket', 'polling'] });
    return socket;
}

export class RequestError extends Error {
    constructor(
        readonly code: ErrorCode | 'TIMEOUT',
        message: string,
    ) {
        super(message);
    }
}

type AckData<E extends keyof ClientToServerEvents> =
    Parameters<ClientToServerEvents[E]> extends [...unknown[], (res: Ack<infer T>) => void] ? T : never;

type RequestArgs<E extends keyof ClientToServerEvents> =
    Parameters<ClientToServerEvents[E]> extends [infer Req, (...args: never[]) => void] ? [Req] : [];

/** Emits an event and resolves with the ack data, or rejects with a RequestError. */
export function request<E extends keyof ClientToServerEvents>(event: E, ...args: RequestArgs<E>): Promise<AckData<E>> {
    return new Promise((resolve, reject) => {
        getSocket()
            .timeout(15_000)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .emit(event as any, ...(args as any[]), (err: Error | null, res: Ack<AckData<E>>) => {
                if (err) reject(new RequestError('TIMEOUT', 'The server did not respond. Check your connection.'));
                else if (res.ok) resolve(res.data);
                else reject(new RequestError(res.error, res.message));
            });
    });
}

export function useConnected(): boolean {
    const [connected, setConnected] = useState(() => getSocket().connected);
    useEffect(() => {
        const s = getSocket();
        const on = () => setConnected(true);
        const off = () => setConnected(false);
        s.on('connect', on);
        s.on('disconnect', off);
        setConnected(s.connected);
        return () => {
            s.off('connect', on);
            s.off('disconnect', off);
        };
    }, []);
    return connected;
}

/**
 * Runs `onConnect` on every (re)connect, so a page can resume its host or
 * player seat after a refresh, sleep or network drop.
 */
export function useOnConnect(onConnect: () => void): void {
    useEffect(() => {
        const s = getSocket();
        s.on('connect', onConnect);
        if (s.connected) onConnect();
        return () => {
            s.off('connect', onConnect);
        };
    }, [onConnect]);
}

/**
 * The latest room state of this tab. `room:closed` (the room was closed) and
 * `player:removed` (the host removed this player) both clear the state and
 * set `closedReason` to the reason the server gave.
 */
export function useRoomState(): {
    state: RoomState | null;
    closedReason: string | null;
    reset: () => void;
    clearClosed: () => void;
} {
    const [state, setState] = useState<RoomState | null>(null);
    const [closedReason, setClosedReason] = useState<string | null>(null);
    useEffect(() => {
        const s = getSocket();
        const onState = (next: RoomState) => setState(next);
        const onClosed = ({ reason }: { reason: string }) => {
            setState(null);
            setClosedReason(reason);
        };
        s.on('room:state', onState);
        s.on('room:closed', onClosed);
        s.on('player:removed', onClosed);
        return () => {
            s.off('room:state', onState);
            s.off('room:closed', onClosed);
            s.off('player:removed', onClosed);
        };
    }, []);
    return {
        state,
        closedReason,
        reset: () => {
            setState(null);
            setClosedReason(null);
        },
        clearClosed: () => setClosedReason(null),
    };
}
