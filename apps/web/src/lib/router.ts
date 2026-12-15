import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    window.addEventListener('popstate', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('popstate', listener);
    };
}

export function navigate(path: string, { replace = false } = {}): void {
    if (replace) window.history.replaceState(null, '', path);
    else window.history.pushState(null, '', path);
    listeners.forEach((listener) => listener());
}

export function usePath(): string {
    return useSyncExternalStore(subscribe, () => window.location.pathname);
}
