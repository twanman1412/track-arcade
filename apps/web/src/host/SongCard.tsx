import { PublicTrack } from '@track-arcade/contracts';
import styles from './host.module.css';

interface SongCardProps {
    track: PublicTrack;
    /** Release year once revealed; a "?" badge until then. */
    revealedYear: number | null;
}

export function SongCard({ track, revealedYear }: SongCardProps) {
    return (
        <article className={styles.songCard}>
            {track.imageUrl ? (
                <img className={styles.artwork} src={track.imageUrl} alt={`Album cover of ${track.album}`} />
            ) : (
                <div className={styles.artwork} aria-hidden="true">
                    ♪
                </div>
            )}
            <div className={styles.songInfo}>
                <h3 className={styles.songName}>{track.name}</h3>
                <p className={styles.songArtist}>{track.artists}</p>
            </div>
            <div className={`${styles.yearBadge} ${revealedYear !== null ? styles.yearBadgeRevealed : ''}`}>
                <span className={styles.yearFront} aria-hidden={revealedYear !== null}>
                    ?
                </span>
                <span className={styles.yearBack} aria-hidden={revealedYear === null}>
                    {revealedYear ?? ''}
                </span>
            </div>
        </article>
    );
}
