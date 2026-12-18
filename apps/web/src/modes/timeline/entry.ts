import { GameSettings } from '@track-arcade/contracts';
import { GameModeEntry } from '../types';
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
    LobbyView: null,
    StageView: TimelineStage,
    PhoneView: TimelinePhone,
});
