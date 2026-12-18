import { RoomState } from '@track-arcade/contracts';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { revealedTrack, roomStateFixture, timelineGame } from '../../../test/room-state';
import { PhoneViewProps } from '../types';
import { TimelinePhone } from './TimelinePhone';

const guessing = roomStateFixture({
    phase: 'guessing',
    players: [
        { id: 'a', nickname: 'Sam', score: 0, connected: true },
        { id: 'b', nickname: 'Lea', score: 0, connected: true },
    ],
    settings: { mode: 'timeline', targetScore: 10 },
    game: timelineGame([1979, 1985, 1991]),
    turnNumber: 3,
    activePlayerId: 'a',
    currentTrack: { uri: 'spotify:track:x', name: 'Mystery', artists: 'Artist', album: 'Album', imageUrl: null },
});

function reveal(correct: boolean): RoomState {
    return {
        ...guessing,
        phase: 'reveal',
        activePlayerId: null,
        nextPlayerId: 'b',
        game: timelineGame([1979, 1985, 1991]),
        lastResult: {
            mode: 'timeline',
            playerId: 'a',
            guess: { mode: 'timeline', gap: correct ? 1 : 2 },
            correct,
            index: 1,
            track: revealedTrack(1985, 'Take On Me'),
        },
    };
}

function renderPhone(state: RoomState, playerId: string, busy = false) {
    const onGuess = jest.fn();
    const props = (s: RoomState, b: boolean): PhoneViewProps => ({
        state: s,
        playerId,
        nameOf: (id) => s.players.find((p) => p.id === id)?.nickname ?? '…',
        busy: b,
        onGuess,
    });
    const view = render(<TimelinePhone {...props(state, busy)} />);

    return { onGuess, rerender: (s: RoomState, b = false) => view.rerender(<TimelinePhone {...props(s, b)} />) };
}

const place = () => screen.getByRole('button', { name: 'Place' }) as HTMLButtonElement;

describe('TimelinePhone', () => {
    it('showsTheActivePlayerTheRowWithAGapBeforeBetweenAndAfterItsSongs', () => {
        renderPhone(guessing, 'a');

        const songLines = within(screen.getByRole('list', { name: 'Row' }))
            .getAllByRole('listitem')
            .map((item) => item.textContent)
            .filter((text) => /^\d{4}/.test(text ?? ''));
        expect(songLines).toEqual([
            '1979 · Song 1979 · Artist',
            '1985 · Song 1985 · Artist',
            '1991 · Song 1991 · Artist',
        ]);
        expect(screen.getAllByRole('button', { name: /^Place / }).map((b) => b.getAttribute('aria-label'))).toEqual([
            'Place before 1979',
            'Place between 1979 and 1985',
            'Place between 1985 and 1991',
            'Place after 1991',
        ]);
    });

    it('keepsPlaceDisabledUntilAGapIsSelected', () => {
        renderPhone(guessing, 'a');

        expect(place().disabled).toBe(true);
    });

    it('sendsTheSelectedGapWhenPlaced', () => {
        const { onGuess } = renderPhone(guessing, 'a');

        fireEvent.click(screen.getByRole('button', { name: 'Place between 1985 and 1991' }));
        fireEvent.click(place());

        expect(onGuess).toHaveBeenCalledWith({ mode: 'timeline', gap: 2 });
    });

    it('marksTheSelectedGap', () => {
        renderPhone(guessing, 'a');

        fireEvent.click(screen.getByRole('button', { name: 'Place before 1979' }));

        expect(screen.getByRole('button', { name: 'Place before 1979' }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: 'Place after 1991' }).getAttribute('aria-pressed')).toBe('false');
    });

    it('disablesTheControlsWhileBusy', () => {
        const { rerender } = renderPhone(guessing, 'a');
        fireEvent.click(screen.getByRole('button', { name: 'Place after 1991' }));

        rerender(guessing, true);

        expect(place().disabled).toBe(true);
        expect((screen.getByRole('button', { name: 'Place after 1991' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('clearsTheSelectionOnANewTurn', () => {
        const { rerender } = renderPhone(guessing, 'a');
        fireEvent.click(screen.getByRole('button', { name: 'Place after 1991' }));

        rerender({ ...guessing, turnNumber: 4 });

        expect(place().disabled).toBe(true);
        expect(screen.getByRole('button', { name: 'Place after 1991' }).getAttribute('aria-pressed')).toBe('false');
    });

    it('tellsTheOtherPlayersWhoIsPlacingTheSong', () => {
        renderPhone(guessing, 'b');

        expect(screen.getByText('Sam is placing the song')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /^Place/ })).toBeNull();
    });

    it('showsACorrectPlacementWithTheSongsTitleAndYear', () => {
        renderPhone(reveal(true), 'b');

        expect(screen.getByText('Correct')).toBeTruthy();
        expect(screen.getByText(/Take On Me/)).toBeTruthy();
        expect(screen.getByText('1985')).toBeTruthy();
    });

    it('showsAWrongPlacementWithTheSongsTitleAndYear', () => {
        renderPhone(reveal(false), 'a');

        expect(screen.getByText('Wrong')).toBeTruthy();
        expect(screen.getByText(/Take On Me/)).toBeTruthy();
        expect(screen.getByText('1985')).toBeTruthy();
    });
});
