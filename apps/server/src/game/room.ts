import { randomInt, randomUUID } from 'node:crypto';
import {
    DEFAULT_GAME_SETTINGS,
    GameSettings,
    Guess,
    isGuessCorrect,
    isValidNickname,
    normalizeNickname,
    pickGameSettings,
    PlayerView,
    PlaylistInfo,
    RevealedTrack,
    RoomPhase,
    RoomState,
    TurnResult,
} from '@track-arcade/contracts';
import { GameError, Playlist, Shuffle } from './game-mode';

export interface Player {
    id: string;
    /** Secret the player's device uses to resume its seat after a reconnect. */
    token: string;
    nickname: string;
    score: number;
    connected: boolean;
}

export const fisherYatesShuffle: Shuffle = (items) => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
};

/**
 * One game room: players, turn order and the game itself. Pure state, no I/O.
 * Turn order is the order in which players joined.
 */
export class Room {
    readonly hostToken = randomUUID();
    private _phase: RoomPhase = 'lobby';
    private players: Player[] = [];
    private tracks: RevealedTrack[] = [];
    private trackIndex = 0;
    private activeIndex = 0;
    #settings: GameSettings;
    private comparisonYear: number;
    private lastResult: TurnResult | null = null;
    private winnerIds: string[] = [];
    hostConnected = true;

    constructor(
        readonly code: string,
        private readonly playlist: Playlist,
        settings: GameSettings = DEFAULT_GAME_SETTINGS,
        private readonly shuffle: Shuffle = fisherYatesShuffle,
    ) {
        this.#settings = pickGameSettings(settings);
        this.comparisonYear = startingYearOf(this.#settings);
    }

    get phase(): RoomPhase {
        return this._phase;
    }

    /** The settings of the game in progress, or of the next game in the lobby and on game over. */
    get settings(): GameSettings {
        return { ...this.#settings };
    }

    /**
     * Replaces the game settings for the next game. Allowed in the lobby and on game over;
     * the caller validates them. On game over the result stays as it is until the restart.
     */
    changeSettings(settings: GameSettings): void {
        if (this._phase !== 'lobby' && this._phase !== 'ended') {
            throw new GameError('WRONG_PHASE', 'Settings can only change between games.');
        }

        this.#settings = pickGameSettings(settings);
        if (this._phase === 'lobby') {
            this.comparisonYear = startingYearOf(this.#settings);
        }
    }

    get activePlayer(): Player | null {
        return this._phase === 'guessing' ? (this.players[this.activeIndex] ?? null) : null;
    }

    get nextPlayer(): Player | null {
        if (this._phase !== 'reveal' || this.players.length === 0) return null;
        return this.players[(this.activeIndex + 1) % this.players.length];
    }

    get playerCount(): number {
        return this.players.length;
    }

    getPlayer(id: string): Player | undefined {
        return this.players.find((p) => p.id === id);
    }

    findPlayerByToken(token: string): Player | undefined {
        return this.players.find((p) => p.token === token);
    }

    addPlayer(rawNickname: unknown): Player {
        if (!isValidNickname(rawNickname)) {
            throw new GameError('INVALID_NICKNAME', 'Nicknames must be 1 to 20 characters.');
        }
        const nickname = normalizeNickname(rawNickname);
        const taken = this.players.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase());
        if (taken) {
            throw new GameError('NICKNAME_TAKEN', `"${nickname}" is already taken in this room.`);
        }
        const player: Player = {
            id: randomUUID(),
            token: randomUUID(),
            nickname,
            score: 0,
            connected: true,
        };
        this.players.push(player);
        return player;
    }

    setConnected(playerId: string, connected: boolean): void {
        const player = this.getPlayer(playerId);
        if (player) player.connected = connected;
    }

    /**
     * Removes a player. If it was their turn, the turn passes to the next player
     * with the same song. A game with no players left ends without a winner.
     */
    removePlayer(playerId: string): void {
        const index = this.players.findIndex((p) => p.id === playerId);
        if (index === -1) return;
        this.players.splice(index, 1);

        if (this.players.length === 0) {
            this.activeIndex = 0;
            if (this._phase === 'guessing' || this._phase === 'reveal') {
                this._phase = 'ended';
                this.winnerIds = [];
            }
            return;
        }
        if (index < this.activeIndex) {
            this.activeIndex -= 1;
        } else if (index === this.activeIndex && this._phase === 'reveal') {
            // The player who just guessed left; the one after them is still next.
            this.activeIndex -= 1;
        }
        this.activeIndex = (this.activeIndex + this.players.length) % this.players.length;
        this.winnerIds = this.winnerIds.filter((id) => id !== playerId);
    }

    start(): void {
        if (this._phase !== 'lobby') {
            throw new GameError('WRONG_PHASE', 'The game has already started.');
        }
        this.beginGame();
    }

    restart(): void {
        if (this._phase !== 'ended') {
            throw new GameError('WRONG_PHASE', 'The game is still running.');
        }
        this.beginGame();
    }

    guess(playerId: string, guess: Guess): void {
        if (this._phase !== 'guessing') {
            throw new GameError('WRONG_PHASE', 'There is nothing to guess right now.');
        }
        const player = this.players[this.activeIndex];
        if (player.id !== playerId) {
            throw new GameError('NOT_YOUR_TURN', "It's not your turn.");
        }
        if (guess.mode !== 'higher-or-lower') {
            throw new GameError('INVALID_INPUT', 'This guess is for another game mode.');
        }
        if (guess.side !== 'before' && guess.side !== 'after') {
            throw new GameError('INVALID_INPUT', 'Guess must be "before" or "after".');
        }
        const track = this.tracks[this.trackIndex];
        const correct = isGuessCorrect(guess.side, this.comparisonYear, track.releaseYear);
        if (correct) player.score += 1;

        this.lastResult = {
            mode: 'higher-or-lower',
            playerId,
            guess: { mode: guess.mode, side: guess.side },
            correct,
            previousYear: this.comparisonYear,
            track,
        };
        this.comparisonYear = track.releaseYear;

        if (player.score >= this.#settings.targetScore) {
            this._phase = 'ended';
            this.winnerIds = [player.id];
        } else {
            this._phase = 'reveal';
        }
    }

    /** Moves from reveal to the next turn, or ends the game when the playlist is used up. */
    next(): void {
        if (this._phase !== 'reveal') {
            throw new GameError('WRONG_PHASE', 'There is no turn to advance.');
        }
        if (this.trackIndex + 1 >= this.tracks.length) {
            this._phase = 'ended';
            const best = Math.max(...this.players.map((p) => p.score));
            this.winnerIds = this.players.filter((p) => p.score === best).map((p) => p.id);
            return;
        }
        this.trackIndex += 1;
        this.activeIndex = (this.activeIndex + 1) % this.players.length;
        this.lastResult = null;
        this._phase = 'guessing';
    }

    toState(): RoomState {
        const playing = this._phase === 'guessing' || this._phase === 'reveal';
        const track = playing ? this.tracks[this.trackIndex] : null;
        return {
            code: this.code,
            phase: this._phase,
            playlist: this.playlistInfo(),
            players: this.players.map(toPlayerView),
            hostConnected: this.hostConnected,
            settings: { ...this.#settings },
            game: { mode: 'higher-or-lower', comparisonYear: this.comparisonYear },
            turnNumber: this._phase === 'lobby' ? 0 : this.trackIndex + 1,
            activePlayerId: this.activePlayer?.id ?? null,
            nextPlayerId: this.nextPlayer?.id ?? null,
            currentTrack: track
                ? {
                      uri: track.uri,
                      name: track.name,
                      artists: track.artists,
                      album: track.album,
                      imageUrl: track.imageUrl,
                  }
                : null,
            lastResult: this._phase === 'reveal' || this._phase === 'ended' ? this.lastResult : null,
            winnerIds: this._phase === 'ended' ? [...this.winnerIds] : [],
        };
    }

    private beginGame(): void {
        if (this.players.length === 0) {
            throw new GameError('NO_PLAYERS', 'At least one player has to join first.');
        }
        this.tracks = this.shuffle(this.playlist.tracks);
        this.trackIndex = 0;
        this.activeIndex = 0;
        this.comparisonYear = startingYearOf(this.#settings);
        this.lastResult = null;
        this.winnerIds = [];
        for (const player of this.players) player.score = 0;
        this._phase = 'guessing';
    }

    private playlistInfo(): PlaylistInfo {
        return {
            name: this.playlist.name,
            imageUrl: this.playlist.imageUrl,
            trackCount: this.playlist.tracks.length,
        };
    }
}

/** Shim until Room runs on rules modules: a room plays Higher or Lower whatever mode it is set to. */
function startingYearOf(settings: GameSettings): number {
    return settings.mode === 'higher-or-lower' ? settings.startingYear : DEFAULT_GAME_SETTINGS.startingYear;
}

function toPlayerView(player: Player): PlayerView {
    return {
        id: player.id,
        nickname: player.nickname,
        score: player.score,
        connected: player.connected,
    };
}
