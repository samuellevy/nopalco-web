import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SongPage } from './song.page';
import { saveSetlistObservations } from '@/data/services/setlist-observations-service';
import type { SongComponent } from '@/presentation/components/song-component/song.component';

jest.mock('@/data/services/setlist-observations-service', () => ({
  saveSetlistObservations: jest.fn().mockResolvedValue('Salvo'),
}));

jest.mock('@/presentation/components/song-component/song.component', () => ({
  SongComponent: ({
    observationsMode,
    observations,
    onSaveObservations,
    handleSetlistButton,
  }: ComponentProps<typeof SongComponent>) => (
    <div>
      <div>{observationsMode ? `Obs: ${observations}` : 'Música'}</div>
      {onSaveObservations && <button onClick={() => void onSaveObservations('Nova observação')}>Salvar</button>}
      <button onClick={handleSetlistButton}>Setlist</button>
    </div>
  ),
}));

test('opens and saves observations for the selected setlist item', async () => {
  const song = { id: 'song-1', name: 'Song' };
  render(
    <MemoryRouter initialEntries={['/songs/song-1?setlist=setlist-1&setlistItem=item-2&mode=obs']}>
      <Routes>
        <Route
          path="/songs/:songId"
          element={
            <SongPage
              loadSongRequest={{ execute: jest.fn().mockResolvedValue(song) }}
              loadAllSongsRequest={{ execute: jest.fn() }}
              loadSetlistRequest={{
                execute: jest.fn().mockResolvedValue({
                  items: [
                    { id: 'item-1', song, observations: 'Primeira' },
                    { id: 'item-2', song, observations: 'Segunda' },
                  ],
                }),
              }}
              updateSongRequest={{ execute: jest.fn() }}
            />
          }
        />
        <Route path="/setlists/:setlistId" element={<div>Setlist</div>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText('Obs: Segunda')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(saveSetlistObservations).toHaveBeenCalledWith('setlist-1', 'item-2', 'Nova observação'));
  expect(await screen.findByText('Obs: Salvo')).toBeInTheDocument();
});
