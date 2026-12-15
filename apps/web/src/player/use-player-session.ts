import { PlayerSession } from '@track-arcade/contracts';
import { useCallback, useState } from 'react';
import { request, RequestError, useOnConnect } from '../lib/socket';
import { readJson, writeJson } from '../lib/storage';

const KEY = 'track-arcade:player';

/**
 * The player's seat. Kept in localStorage so refreshing or a phone waking from
 * sleep resumes the seat without typing anything.
 */
export function usePlayerSession() {
    const [session, setSession] = useState<PlayerSession | null>(() => readJson(localStorage, KEY));
    const [notice, setNotice] = useState<string | null>(null);

    const save = useCallback((next: PlayerSession | null) => {
        writeJson(localStorage, KEY, next);
        setSession(next);
    }, []);

    const resume = useCallback(() => {
        const current = readJson<PlayerSession>(localStorage, KEY);
        if (!current) return;
        request('player:resume', { code: current.code, playerToken: current.playerToken }).catch(
            (error: RequestError) => {
                if (error.code === 'TIMEOUT') return;
                save(null);
                setNotice(error.message);
            },
        );
    }, [save]);
    useOnConnect(resume);

    const join = useCallback(
        async (code: string, nickname: string) => {
            const created = await request('player:join', { code, nickname });
            setNotice(null);
            save(created);
        },
        [save],
    );

    const leave = useCallback(() => {
        request('player:leave').catch(() => undefined);
        save(null);
    }, [save]);

    /** Forget the seat locally, e.g. when the server removed the player. */
    const drop = useCallback(
        (message: string) => {
            save(null);
            setNotice(message);
        },
        [save],
    );

    return { session, notice, join, leave, drop };
}
