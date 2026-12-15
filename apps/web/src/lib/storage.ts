/** JSON storage that never throws (private mode, blocked storage). */
export function readJson<T>(storage: Storage, key: string): T | null {
    try {
        const raw = storage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch {
        return null;
    }
}

export function writeJson(storage: Storage, key: string, value: unknown): void {
    try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage unavailable: the session just won't survive a refresh.
    }
}
