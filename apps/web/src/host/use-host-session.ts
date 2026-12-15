import { HostSession } from '@track-arcade/contracts';
import { useCallback, useState } from 'react';
import { readJson, writeJson } from '../lib/storage';
import { request, RequestError, useOnConnect } from '../lib/socket';

const KEY = 'track-arcade:host';

/**
 * The host seat for this tab. Kept in sessionStorage so a refresh resumes the
 * room, and re-claimed on every reconnect.
 */
export function useHostSession() {
    const [session, setSession] = useState<HostSession | null>(() => readJson(sessionStorage, KEY));
    const [lostReason, setLostReason] = useState<string | null>(null);

    const save = useCallback((next: HostSession | null) => {
        writeJson(sessionStorage, KEY, next);
        setSession(next);
    }, []);

    const resume = useCallback(() => {
        const current = readJson<HostSession>(sessionStorage, KEY);
        if (!current) return;
        request('host:resume', current).catch((error: RequestError) => {
            if (error.code === 'TIMEOUT') return;
            save(null);
            setLostReason('That room no longer exists.');
        });
    }, [save]);
    useOnConnect(resume);

    return { session, save, lostReason, clearLostReason: () => setLostReason(null) };
}
