import { GameSettings } from '@track-arcade/contracts';
import { GameModeEntry } from '../types';
import { HigherOrLowerPhone } from './HigherOrLowerPhone';
import { HigherOrLowerStage } from './HigherOrLowerStage';

const NAME = 'Higher or Lower';

/** How the web app shows and sets up Higher or Lower. */
export const HIGHER_OR_LOWER_ENTRY: GameModeEntry = Object.freeze({
    id: 'higher-or-lower',
    name: NAME,
    description: 'Guess whether each song came out before or after the year on screen.',
    fields: Object.freeze([]),
    minimumTracks: 2,
    lobbyLine(settings: GameSettings): string {
        const points = settings.targetScore === 1 ? 'point' : 'points';

        return `${NAME} · First to ${settings.targetScore} ${points}`;
    },
    LobbyView: null,
    StageView: HigherOrLowerStage,
    PhoneView: HigherOrLowerPhone,
});
