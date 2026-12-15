import { CallbackPage } from './host/CallbackPage';
import { HostPage } from './host/HostPage';
import { HomePage } from './home/HomePage';
import { usePath } from './lib/router';
import { PlayerPage } from './player/PlayerPage';

export function App() {
    const path = usePath();
    if (path === '/host') return <HostPage />;
    if (path === '/callback') return <CallbackPage />;
    const join = /^\/join(?:\/([A-Za-z0-9]{1,8}))?\/?$/.exec(path);
    if (join) return <PlayerPage initialCode={join[1]?.toUpperCase() ?? ''} />;
    return <HomePage />;
}
