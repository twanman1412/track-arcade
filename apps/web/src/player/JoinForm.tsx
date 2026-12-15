import { NICKNAME_MAX_LENGTH } from '@track-arcade/contracts';
import { FormEvent, useState } from 'react';
import { Button } from '../ui/Button';
import ui from '../ui/ui.module.css';
import styles from './player.module.css';

interface JoinFormProps {
    initialCode: string;
    notice: string | null;
    onJoin: (code: string, nickname: string) => Promise<void>;
}

export function JoinForm({ initialCode, notice, onJoin }: JoinFormProps) {
    const [code, setCode] = useState(initialCode);
    const [nickname, setNickname] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [joining, setJoining] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        setJoining(true);
        setError(null);
        try {
            await onJoin(code.trim().toUpperCase(), nickname);
        } catch (err) {
            setError((err as Error).message);
            setJoining(false);
        }
    }

    return (
        <form className={styles.joinForm} onSubmit={submit}>
            <h1>Join a game</h1>
            {notice && (
                <p className={ui.error} role="alert">
                    {notice}
                </p>
            )}
            <label className={ui.field}>
                <span className={ui.label}>Room code</span>
                <input
                    className={`${ui.input} ${styles.codeInput}`}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="ABCD"
                    maxLength={8}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    required
                />
            </label>
            <label className={ui.field}>
                <span className={ui.label}>Nickname</span>
                <input
                    className={ui.input}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Your name"
                    maxLength={NICKNAME_MAX_LENGTH}
                    autoComplete="nickname"
                    autoFocus={!!initialCode}
                    required
                />
            </label>
            {error && (
                <p className={ui.error} role="alert">
                    {error}
                </p>
            )}
            <Button type="submit" size="large" block disabled={joining || !code.trim() || !nickname.trim()}>
                {joining ? 'Joining…' : 'Join'}
            </Button>
        </form>
    );
}
