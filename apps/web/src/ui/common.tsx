import { ReactNode } from 'react';
import { useConnected } from '../lib/socket';
import ui from './ui.module.css';

/** Shown on every game screen while the live connection is down. */
export function ConnectionStatus() {
    const connected = useConnected();
    if (connected) return null;
    return (
        <div className={ui.statusPill} role="status">
            Reconnecting…
        </div>
    );
}

export function Centered({ children }: { children: ReactNode }) {
    return <div className={ui.center}>{children}</div>;
}

export function PoweredBySpotify() {
    return <p className={ui.label}>Music powered by Spotify</p>;
}
