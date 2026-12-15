import { ClientConfig } from '@track-arcade/contracts';
import { useEffect, useState } from 'react';

let pending: Promise<ClientConfig> | null = null;

export function loadConfig(): Promise<ClientConfig> {
    pending ??= fetch('/api/config').then((res) => {
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        return res.json() as Promise<ClientConfig>;
    });
    pending.catch(() => (pending = null));
    return pending;
}

export type ConfigState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; config: ClientConfig };

export function useClientConfig(): ConfigState {
    const [state, setState] = useState<ConfigState>({ status: 'loading' });
    useEffect(() => {
        let active = true;
        loadConfig().then(
            (config) => active && setState({ status: 'ready', config }),
            () => active && setState({ status: 'error' }),
        );
        return () => {
            active = false;
        };
    }, []);
    return state;
}
