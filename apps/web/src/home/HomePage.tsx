import { DEFAULT_GAME_SETTINGS, DEFAULT_SETTINGS_BY_MODE } from '@track-arcade/contracts';
import { navigate } from '../lib/router';
import { Button } from '../ui/Button';
import { PoweredBySpotify } from '../ui/common';
import ui from '../ui/ui.module.css';
import styles from './HomePage.module.css';

export function HomePage() {
    return (
        <main className={ui.page}>
            <section className={styles.hero}>
                <img className={styles.logo} src="/logo.svg" alt="" width={160} height={160} />
                <h1 className={styles.title}>
                    Track <span className={styles.accent}>Arcade</span>
                </h1>
                <p className={styles.tagline}>
                    The music party game for your Spotify playlists. Was this song released before or after?
                </p>
                <div className={styles.actions}>
                    <Button size="large" onClick={() => navigate('/host')}>
                        Host a game
                    </Button>
                    <Button size="large" variant="ghost" onClick={() => navigate('/join')}>
                        Join a game
                    </Button>
                </div>
                <PoweredBySpotify />
            </section>

            <section className={`${ui.card} ${styles.howTo}`} aria-labelledby="how-to-play">
                <h2 id="how-to-play">How to play</h2>
                <ol className={styles.steps}>
                    <li>
                        <span>
                            <strong>Host on the big screen.</strong> Open Track Arcade on the TV or laptop, log in with
                            Spotify and pick one of your playlists. The music plays there.
                        </span>
                    </li>
                    <li>
                        <span>
                            <strong>Join on your phone.</strong> Scan the QR code or enter the room code, pick a
                            nickname. No app or Spotify account needed.
                        </span>
                    </li>
                    <li>
                        <span>
                            <strong>Take turns guessing.</strong> A song plays. On your turn, guess whether it came out{' '}
                            <strong>before</strong> or <strong>after</strong> the year on screen. The host picks the
                            first year; it is {DEFAULT_SETTINGS_BY_MODE['higher-or-lower'].startingYear} unless they
                            change it.
                        </span>
                    </li>
                    <li>
                        <span>
                            <strong>Score and move on.</strong> A right guess earns a point; a song from that exact year
                            counts either way. The song&apos;s year becomes the next year to beat.
                        </span>
                    </li>
                    <li>
                        <span>
                            <strong>Win.</strong> First to the host&apos;s target score wins:{' '}
                            {DEFAULT_GAME_SETTINGS.targetScore} points unless they change it. If the playlist runs out,
                            the highest score wins.
                        </span>
                    </li>
                </ol>
            </section>
        </main>
    );
}
