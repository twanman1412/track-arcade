import { useEffect, useRef, useState } from 'react';
import { loadConfig } from '../lib/config';
import { navigate } from '../lib/router';
import { completeLogin } from '../spotify/auth';
import { Button } from '../ui/Button';
import { Centered } from '../ui/common';
import ui from '../ui/ui.module.css';

/** Spotify redirects here after login; finish the token exchange and return to /host. */
export function CallbackPage() {
    const [error, setError] = useState<string | null>(null);
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (!code) {
            setError(
                params.get('error') === 'access_denied' ? 'Spotify login was cancelled.' : 'Spotify login failed.',
            );
            return;
        }
        loadConfig()
            .then((config) => completeLogin(config.spotifyClientId, code))
            .then(
                () => navigate('/host', { replace: true }),
                (err: Error) => setError(err.message),
            );
    }, []);

    return (
        <main className={ui.page}>
            <Centered>
                {error ? (
                    <>
                        <p className={ui.error}>{error}</p>
                        <Button onClick={() => navigate('/host', { replace: true })}>Back</Button>
                    </>
                ) : (
                    <p className={ui.muted}>Logging in to Spotify…</p>
                )}
            </Centered>
        </main>
    );
}
