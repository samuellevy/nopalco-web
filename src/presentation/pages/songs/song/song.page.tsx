import React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Song } from '@/domain/models';
import { SetlistItem } from '@/domain/models/setlist';
import { LoadAllSongsRequest } from '@/domain/usecases';
import { LoadSongRequest } from '@/domain/usecases/songs/load-song-request';
import { LoadSetlistRequest } from '@/domain/usecases/setlists/load-setlist-request';
import { UpdateSongRequest } from '@/domain/usecases/songs/update-song-request';
import { SongComponent } from '@/presentation/components/song-component/song.component';
import { saveSetlistObservations } from '@/data/services/setlist-observations-service';

type Props = {
  loadSongRequest: LoadSongRequest;
  loadAllSongsRequest: LoadAllSongsRequest;
  loadSetlistRequest: LoadSetlistRequest;
  updateSongRequest: UpdateSongRequest;
};

export const SongPage: React.FC<Props> = ({
  loadSongRequest,
  loadAllSongsRequest,
  loadSetlistRequest,
  updateSongRequest,
}) => {
  const navigate = useNavigate();
  const { songId } = useParams<{ songId: string }>();
  const [searchParams] = useSearchParams();
  const setlistId = searchParams.get('setlist');
  const setlistItemId = searchParams.get('setlistItem');
  const mode = searchParams.get('mode');
  const dataKey = searchParams.get('key') || null;
  const [song, setSong] = React.useState<Song | null>(null);
  const [setlistItems, setSetlistItems] = React.useState<SetlistItem[]>([]);
  const [conversationGroup, setConversationGroup] = React.useState<{ id: string; name?: string } | null>(null);
  const [error, setError] = React.useState(false);
  const [observationsMode, setObservationsMode] = React.useState(() => mode === 'obs');

  React.useEffect(() => {
    setObservationsMode(mode === 'obs');
  }, [mode]);

  React.useEffect(() => {
    let active = true;
    setSong(null);
    setError(false);

    if (songId) {
      loadSongRequest.execute(songId).then(
        (loadedSong) => {
          if (active) setSong(loadedSong);
        },
        () => {
          if (active) setError(true);
        },
      );
    }

    return () => {
      active = false;
    };
  }, [loadSongRequest, songId]);

  React.useEffect(() => {
    let active = true;
    setSetlistItems([]);
    setConversationGroup(null);

    if (setlistId) {
      loadSetlistRequest.execute(setlistId).then(
        (setlist) => {
          if (active) {
            setSetlistItems(setlist.items);
            const groupId = setlist.groupId || setlist.group?.id;
            setConversationGroup(groupId ? { id: groupId, name: setlist.group?.name } : null);
          }
        },
        (loadError) => console.error('Error loading setlist:', loadError),
      );
    }

    return () => {
      active = false;
    };
  }, [loadSetlistRequest, setlistId]);

  const handleSetlistButton = () => {
    const query = mode ? `?${new URLSearchParams({ mode }).toString()}` : '';
    navigate(setlistId ? `/setlists/${setlistId}${query}` : '/');
  };

  const currentItem =
    setlistItems.find((item) => item.id === setlistItemId && item.song?.id === songId) ||
    setlistItems.find((item) => item.song?.id === songId);

  const handleAdjacentSong = (offset: number) => {
    const currentIndex = setlistItems.findIndex((item) => item.id === currentItem?.id);
    const item = currentIndex >= 0 ? setlistItems[currentIndex + offset] : undefined;

    if (item?.song && setlistId) {
      const params = new URLSearchParams({ setlist: setlistId, setlistItem: item.id, key: item.key || '' });
      if (mode) params.set('mode', mode);
      navigate(`/songs/${item.song.id}?${params.toString()}`);
    } else {
      handleSetlistButton();
    }
  };

  if (error) return <p role="alert">Erro ao carregar a m&uacute;sica.</p>;
  if (!song || song.id !== songId) return null;

  return (
    <div style={{ width: '100%', overflow: 'auto', paddingBottom: '140px' }}>
      <SongComponent
        key={`${songId}:${dataKey || ''}`}
        data={song}
        dataKey={dataKey}
        loadAllSongsRequest={loadAllSongsRequest}
        loadSetlistRequest={loadSetlistRequest}
        updateSongRequest={updateSongRequest}
        setlistSongList={setlistItems}
        conversationGroupId={conversationGroup?.id}
        conversationGroupName={conversationGroup?.name}
        observationsMode={Boolean(currentItem && observationsMode)}
        onObservationsModeChange={setObservationsMode}
        observations={currentItem?.observations}
        onSaveObservations={
          setlistId && currentItem
            ? async (value) => {
                const saved = await saveSetlistObservations(setlistId, currentItem.id, value);
                setSetlistItems((items) =>
                  items.map((item) => (item.id === currentItem.id ? { ...item, observations: saved } : item)),
                );
              }
            : undefined
        }
        showPageNavigation
        handleSetlistButton={handleSetlistButton}
        handleNextSongButton={() => handleAdjacentSong(1)}
        handlePreviousSongButton={() => handleAdjacentSong(-1)}
      />
    </div>
  );
};
