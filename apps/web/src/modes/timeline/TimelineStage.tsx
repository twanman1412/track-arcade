import { RevealedTrack, TimelineResult } from '@track-arcade/contracts';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SongCard } from '../../host/SongCard';
import host from '../../host/host.module.css';
import { StageViewProps } from '../types';
import { prefersReducedMotion } from './reduced-motion';
import { rowWithout } from './row';
import styles from './timeline.module.css';

/** How long the placed song stays half inserted at the chosen Gap before it slides to its place. */
const SETTLE_DELAY_MS = 1500;
const SLIDE_MS = 600;
const PLACED_KEY = 'placed';

/** A song already in the Row, the song just placed (half inserted until it settles), or the marked chosen Gap. */
type Tile =
    { kind: 'song'; key: string; song: RevealedTrack; placing?: 'half' | 'settled' } | { kind: 'gap'; key: string };

/** Big screen, guessing and reveal: the turn title, the Row and the song being played. */
export function TimelineStage({ state, nameOf }: StageViewProps) {
    const result = state.phase === 'reveal' && state.lastResult?.mode === 'timeline' ? state.lastResult : null;
    const reducedMotion = prefersReducedMotion();
    const [settledTurn, setSettledTurn] = useState<number | null>(null);
    const settled = reducedMotion || settledTurn === state.turnNumber;

    const revealing = result !== null;

    // Depends on the turn, not on the result object, so a new state of the same reveal keeps the hold.
    useEffect(() => {
        if (!revealing || reducedMotion) return;

        const turnNumber = state.turnNumber;
        const timer = setTimeout(() => setSettledTurn(turnNumber), SETTLE_DELAY_MS);

        return () => clearTimeout(timer);
    }, [revealing, reducedMotion, state.turnNumber]);

    if (state.game.mode !== 'timeline') return null;

    const tiles = result ? revealTiles(state.game.row, result, settled, reducedMotion) : songTiles(state.game.row);

    return (
        <>
            <h2 className={host.turnTitle}>
                {result ? (
                    <>{nameOf(result.playerId)} placed the song</>
                ) : (
                    <>
                        <span className={host.activeName}>{nameOf(state.activePlayerId)}</span>, your turn
                    </>
                )}
            </h2>

            <RowTiles tiles={tiles} animate={!reducedMotion} />

            {state.currentTrack && (
                <SongCard track={state.currentTrack} revealedYear={result?.track.releaseYear ?? null} />
            )}
        </>
    );
}

/** Keys each song by its URI and how often that URI came before, so a song keeps its key as the Row grows. */
function songTiles(songs: readonly RevealedTrack[]): Tile[] {
    const seen = new Map<string, number>();

    return songs.map((song) => {
        const occurrence = seen.get(song.uri) ?? 0;
        seen.set(song.uri, occurrence + 1);

        return { kind: 'song', key: `${song.uri}#${occurrence}`, song };
    });
}

/**
 * The Row at the reveal: before it settles, the placed song sits half inserted at the chosen Gap of the Row
 * the player saw; once settled, at its final place. With reduced motion, the chosen Gap is marked instead.
 */
function revealTiles(
    row: readonly RevealedTrack[],
    result: TimelineResult,
    settled: boolean,
    reducedMotion: boolean,
): Tile[] {
    const placed: Tile = {
        kind: 'song',
        key: PLACED_KEY,
        song: row[result.index],
        placing: settled ? 'settled' : 'half',
    };
    const others = songTiles(rowWithout(row, result.index));
    const { gap } = result.guess;

    if (!settled) return [...others.slice(0, gap), placed, ...others.slice(gap)];

    const tiles = [...others.slice(0, result.index), placed, ...others.slice(result.index)];
    if (!reducedMotion) return tiles;

    // Gap `gap` of the Row the player saw, counted in the final Row.
    const markerAt = gap <= result.index ? gap : gap + 1;

    return [...tiles.slice(0, markerAt), { kind: 'gap', key: 'chosen-gap' }, ...tiles.slice(markerAt)];
}

interface RowTilesProps {
    tiles: readonly Tile[];
    /** Slides each tile from where it was to where it is now. */
    animate: boolean;
}

/** The Row as compact tiles that wrap onto lines. Keeps the placed song in view. */
function RowTiles({ tiles, animate }: RowTilesProps) {
    const elements = useRef(new Map<string, HTMLLIElement>());
    const lastRects = useRef(new Map<string, DOMRect>());

    // FLIP: measure each tile, and animate it from its last position to its new one.
    useLayoutEffect(() => {
        const rects = new Map<string, DOMRect>();

        elements.current.forEach((element, key) => {
            const rect = element.getBoundingClientRect();
            const before = lastRects.current.get(key);
            rects.set(key, rect);
            if (!animate || !before) return;

            const dx = before.left - rect.left;
            const dy = before.top - rect.top;
            if (dx === 0 && dy === 0) return;

            element.animate?.([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
                duration: SLIDE_MS,
                easing: 'ease-in-out',
            });
        });

        lastRects.current = rects;
    });

    const placedIndex = tiles.findIndex((tile) => tile.key === PLACED_KEY);

    useEffect(() => {
        if (placedIndex < 0) return;

        elements.current.get(PLACED_KEY)?.scrollIntoView?.({ block: 'nearest', behavior: animate ? 'smooth' : 'auto' });
    }, [placedIndex, animate]);

    const register = (key: string) => (element: HTMLLIElement | null) => {
        if (element) {
            elements.current.set(key, element);
        } else {
            elements.current.delete(key);
        }
    };

    return (
        <ol className={styles.row} aria-label="Row">
            {tiles.map((tile) =>
                tile.kind === 'gap' ? (
                    <li key={tile.key} ref={register(tile.key)} className={styles.chosenGap}>
                        Chosen gap
                    </li>
                ) : (
                    <li
                        key={tile.key}
                        ref={register(tile.key)}
                        className={[
                            styles.tile,
                            tile.placing && styles.tilePlaced,
                            tile.placing === 'half' && styles.tileHalf,
                        ]
                            .filter(Boolean)
                            .join(' ')}
                    >
                        <span className={styles.tileYear}>{tile.song.releaseYear}</span>
                        <span className={styles.tileName}>{tile.song.name}</span>
                        <span className={styles.tileArtist}>{tile.song.artists}</span>
                    </li>
                ),
            )}
        </ol>
    );
}
