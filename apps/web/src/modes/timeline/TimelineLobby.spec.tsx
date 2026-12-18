import { render, screen } from '@testing-library/react';
import { revealedTrack, roomStateFixture } from '../../../test/room-state';
import { TimelineLobby } from './TimelineLobby';

describe('TimelineLobby', () => {
    it('showsTheStartingSongFaceUp', () => {
        const song = {
            ...revealedTrack(1985, 'Take On Me'),
            artists: 'a-ha',
            album: 'Hunting High and Low',
            imageUrl: 'https://img/1',
        };
        const state = roomStateFixture({
            settings: { mode: 'timeline', targetScore: 10 },
            game: { mode: 'timeline', startingSong: song, row: [song] },
        });

        render(<TimelineLobby state={state} />);

        expect(screen.getByText('Starting song')).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Album cover of Hunting High and Low' })).toBeTruthy();
        expect(screen.getByText('Take On Me')).toBeTruthy();
        expect(screen.getByText('a-ha')).toBeTruthy();
        expect(screen.getByText('1985')).toBeTruthy();
    });

    it('showsNothingForAnotherMode', () => {
        const { container } = render(<TimelineLobby state={roomStateFixture()} />);

        expect(container.textContent).toBe('');
    });
});
