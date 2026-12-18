import { GameSettings, GameState, PlaylistInfo, PublicTrack } from '@track-arcade/contracts';
import { GameModeEntry } from '../types';
import { TimelineLobby } from './TimelineLobby';
import { TimelinePhone } from './TimelinePhone';
import { TimelineStage } from './TimelineStage';

const NAME = 'Timeline';

/** How the web app shows and sets up Timeline. */
export const TIMELINE_ENTRY: GameModeEntry = Object.freeze({
    id: 'timeline',
    name: NAME,
    description: 'Take turns placing each song in a shared row, in release order.',
    fields: Object.freeze([]),
    minimumTracks: 2,
    lobbyLine(settings: GameSettings): string {
        const points = settings.targetScore === 1 ? 'point' : 'points';

        return `${NAME} · First to ${settings.targetScore} ${points}`;
    },
    // The starting song is not played as a turn.
    turnCount: ({ trackCount }: PlaylistInfo): number => trackCount - 1,
    lobbyTrack: (game: GameState): PublicTrack | null => (game.mode === 'timeline' ? game.startingSong : null),
    LobbyView: TimelineLobby,
    StageView: TimelineStage,
    PhoneView: TimelinePhone,
});
