import { SongCard } from '../../host/SongCard';
import ui from '../../ui/ui.module.css';
import { LobbyViewProps } from '../types';
import styles from './timeline.module.css';

/** Big screen, lobby: the Starting song, face up. */
export function TimelineLobby({ state }: LobbyViewProps) {
    if (state.game.mode !== 'timeline') return null;

    const { startingSong } = state.game;

    return (
        <section className={styles.lobby}>
            <p className={ui.label}>Starting song</p>
            <SongCard track={startingSong} revealedYear={startingSong.releaseYear} />
        </section>
    );
}
