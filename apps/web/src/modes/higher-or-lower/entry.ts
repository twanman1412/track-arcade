import { GAME_SETTINGS_LIMITS, GameSettings, PlaylistInfo, PublicTrack } from '@track-arcade/contracts';
import { GameModeEntry } from '../types';
import { HigherOrLowerPhone } from './HigherOrLowerPhone';
import { HigherOrLowerStage } from './HigherOrLowerStage';

const NAME = 'Higher or Lower';

/** How the web app shows and sets up Higher or Lower. */
export const HIGHER_OR_LOWER_ENTRY: GameModeEntry = Object.freeze({
    id: 'higher-or-lower',
    name: NAME,
    description: 'Guess whether each song came out before or after the year on screen.',
    fields: Object.freeze([
        {
            key: 'startingYear',
            label: 'Starting year',
            min: GAME_SETTINGS_LIMITS.startingYear.min,
            max: (now: Date): number => now.getFullYear(),
        },
    ]),
    minimumTracks: 1,
    lobbyLine(settings: GameSettings): string {
        const points = settings.targetScore === 1 ? 'point' : 'points';
        const line = `${NAME} · First to ${settings.targetScore} ${points}`;

        return settings.mode === 'higher-or-lower' ? `${line} · starts at ${settings.startingYear}` : line;
    },
    turnCount: ({ trackCount }: PlaylistInfo): number => trackCount,
    lobbyTrack: (): PublicTrack | null => null,
    LobbyView: null,
    StageView: HigherOrLowerStage,
    PhoneView: HigherOrLowerPhone,
});
