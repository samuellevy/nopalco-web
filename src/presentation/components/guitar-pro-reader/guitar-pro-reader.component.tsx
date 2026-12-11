import { useEffect, useId, useRef, useState } from 'react';
import type { AlphaTabApi, model } from '@coderline/alphatab';
import bravuraFont from '@coderline/alphatab/font/Bravura.woff2?url';
import soundFont from '@coderline/alphatab/soundfont/sonivox.sf2?url';
import { ChevronDown, ChevronUp, Headphones, ListMusic, Moon, Pause, Play, Square, Sun } from 'lucide-react';
import styled from 'styled-components';

const Reader = styled.section`
  min-width: 0;
  padding: 0 1rem 5rem;
  color: #f8fafc;

  select {
    max-width: 100%;
    margin-bottom: 1rem;
    padding: 0.5rem;
    color: #f8fafc;
    background: #171b26;
    border: 1px solid #667085;
    border-radius: 4px;
  }
`;

const ThemeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  border: 1px solid #667085;
  border-radius: 4px;
  color: #f8fafc;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid #a78bfa;
    outline-offset: 2px;
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 1rem;

  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  select {
    margin-bottom: 0;
  }
`;

const TracksToggle = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 10px;
  border: 1px solid #667085;
  border-radius: 4px;
  color: #f8fafc;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid #a78bfa;
    outline-offset: 2px;
  }
`;

const ReaderLayout = styled.div<{ $expanded: boolean }>`
  display: grid;
  grid-template-columns: ${({ $expanded }) => ($expanded ? 'minmax(180px, 232px) minmax(0, 1fr)' : 'minmax(0, 1fr)')};
  align-items: start;
  gap: 12px;
  min-width: 0;

  @media (max-width: 768px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const TracksPanel = styled.aside`
  min-width: 0;
  max-height: min(60vh, 560px);
  overflow-y: auto;
  border: 1px solid #343b4f;
  border-radius: 4px;
  background: #171b26;

  &[hidden] {
    display: none;
  }

  @media (max-width: 768px) {
    max-height: 220px;
  }
`;

const TrackRow = styled.div<{ $selected: boolean }>`
  display: flex;
  align-items: stretch;
  min-width: 0;
  min-height: 48px;
  border-bottom: 1px solid #343b4f;
  border-left: 3px solid ${({ $selected }) => ($selected ? '#70c1b3' : 'transparent')};
  background: ${({ $selected }) => ($selected ? '#263c40' : 'transparent')};

  &:last-child {
    border-bottom: 0;
  }
`;

const TrackSelect = styled.button`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex: 1;
  min-width: 0;
  padding: 10px;
  color: #f8fafc;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
  }

  &:focus-visible {
    outline: 2px solid #a78bfa;
    outline-offset: -2px;
  }

  span:first-child {
    flex: 0 0 20px;
    color: #a4adbc;
    font-variant-numeric: tabular-nums;
  }

  span:last-child {
    min-width: 0;
    font-weight: inherit;
  }
`;

const SoloButton = styled(ThemeButton)<{ $active: boolean }>`
  align-self: center;
  margin: 0 6px;
  border-color: ${({ $active }) => ($active ? '#f0b857' : '#667085')};
  background: ${({ $active }) => ($active ? '#f0b857' : 'transparent')};
  color: ${({ $active }) => ($active ? '#171b26' : '#f8fafc')};
`;

const Score = styled.div<{ $dark: boolean }>`
  min-width: 0;
  overflow-x: auto;
  background: ${({ $dark }) => ($dark ? 'transparent' : 'white')};
  color: #111;
  filter: ${({ $dark }) => ($dark ? 'invert(0.9) hue-rotate(180deg)' : 'none')};

  .at-surface .at text {
    font-family: inherit;
    font-weight: inherit;
    font-style: inherit;
  }

  .at-cursor-bar {
    background: rgba(32, 111, 190, 0.16);
  }

  .at-cursor-beat {
    background: #176fbe;
  }
`;

type Props = { filename?: string };

const GuitarProReader: React.FC<Props> = ({ filename }) => {
  const container = useRef<HTMLDivElement>(null);
  const api = useRef<AlphaTabApi | null>(null);
  const soloTracks = useRef<Set<number>>(new Set());
  const pendingPlayback = useRef<{ tick: number; playing: boolean } | null>(null);
  const tracksPanelId = useId();
  const [tracks, setTracks] = useState<model.Track[]>([]);
  const [selectedTrack, setSelectedTrack] = useState(0);
  const [message, setMessage] = useState('');
  const [dark, setDark] = useState(true);
  const [playerReady, setPlayerReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [solo, setSolo] = useState<Set<number>>(() => new Set());
  const [metronome, setMetronome] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(
    () => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 769px)').matches,
  );

  useEffect(() => {
    let cancelled = false;
    let scoreLoaded = false;
    let instance: AlphaTabApi | null = null;
    setTracks([]);
    setSelectedTrack(0);
    setPlayerReady(false);
    setPlaying(false);
    setSpeed(1);
    setSolo(new Set());
    setMetronome(false);
    soloTracks.current = new Set();
    pendingPlayback.current = null;
    if (!filename) {
      setMessage('Nenhum arquivo Guitar Pro foi adicionado a esta música.');
      return;
    }
    setMessage('Carregando Guitar Pro...');
    const load = async () => {
      try {
        const [response, alphaTab] = await Promise.all([
          fetch(`${window.env.API}/scores/${encodeURIComponent(filename)}`),
          import('@coderline/alphatab'),
        ]);
        if (!response.ok) throw new Error('Arquivo indisponível');
        const data = new Uint8Array(await response.arrayBuffer());
        if (cancelled || !container.current) return;
        instance = new alphaTab.AlphaTabApi(container.current, {
          core: { useWorkers: false, smuflFontSources: new Map([['woff2', bravuraFont]]) },
          player: {
            playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
            outputMode: alphaTab.PlayerOutputMode.WebAudioScriptProcessor,
            soundFont,
          },
        });
        api.current = instance;
        instance.playerReady.on(() => {
          if (cancelled || !instance) return;
          const pending = pendingPlayback.current;
          pendingPlayback.current = null;
          if (pending) {
            instance.tickPosition = pending.tick;
            if (pending.playing) instance.play();
          }
          setPlayerReady(true);
        });
        instance.playerStateChanged.on((event) => {
          if (!cancelled) setPlaying(event.state === alphaTab.synth.PlayerState.Playing);
        });
        instance.scoreLoaded.on((score) => {
          if (cancelled) return;
          scoreLoaded = true;
          setTracks(score.tracks);
          setMessage('');
        });
        instance.midiLoad.on((midiFile) => {
          if (soloTracks.current.size === 0) return;
          for (const track of midiFile.tracks) {
            for (let index = track.events.length - 1; index >= 0; index--) {
              const event = track.events[index];
              if (
                !soloTracks.current.has(event.track) &&
                (event.type === alphaTab.midi.MidiEventType.NoteOn ||
                  event.type === alphaTab.midi.MidiEventType.NoteOff)
              ) {
                track.events.splice(index, 1);
              }
            }
          }
        });
        instance.error.on(() => {
          if (!cancelled) {
            setMessage(
              scoreLoaded
                ? 'Não foi possível inicializar a reprodução de áudio.'
                : 'Não foi possível ler o arquivo Guitar Pro ou inicializar o áudio.',
            );
          }
        });
        instance.load(data);
      } catch {
        if (!cancelled) setMessage('Não foi possível carregar o arquivo Guitar Pro.');
      }
    };
    void load();
    return () => {
      cancelled = true;
      instance?.destroy();
      api.current = null;
    };
  }, [filename]);

  const updateSoloTracks = (trackIndices: Set<number>) => {
    const player = api.current;
    if (!player || !playerReady) return;
    pendingPlayback.current = { tick: player.tickPosition, playing };
    soloTracks.current = trackIndices;
    setPlayerReady(false);
    player.loadMidiForScore();
  };

  return (
    <Reader aria-label="Leitor Guitar Pro">
      {message && <p role="status">{message}</p>}
      {filename && (
        <Toolbar>
          <ThemeButton
            type="button"
            aria-label={playing ? 'Pausar' : 'Reproduzir'}
            title={playing ? 'Pausar' : 'Reproduzir'}
            disabled={!playerReady}
            onClick={() => api.current?.playPause()}
          >
            {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          </ThemeButton>
          <ThemeButton
            type="button"
            aria-label="Parar"
            title="Parar"
            disabled={!playerReady}
            onClick={() => api.current?.stop()}
          >
            <Square size={18} aria-hidden="true" />
          </ThemeButton>
          <label>
            <input
              type="checkbox"
              checked={metronome}
              disabled={!playerReady}
              onChange={(event) => {
                const enabled = event.target.checked;
                setMetronome(enabled);
                if (api.current) api.current.metronomeVolume = enabled ? 1 : 0;
              }}
            />
            Click
          </label>
          <label>
            Velocidade
            <select
              aria-label="Velocidade de reprodução"
              value={speed}
              disabled={!playerReady}
              onChange={(event) => {
                const value = Number(event.target.value);
                setSpeed(value);
                if (api.current) api.current.playbackSpeed = value;
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                <option key={value} value={value}>
                  {value}x
                </option>
              ))}
            </select>
          </label>
          {tracks.length > 1 && (
            <TracksToggle
              type="button"
              aria-expanded={tracksOpen}
              aria-controls={tracksPanelId}
              onClick={() => setTracksOpen((current) => !current)}
            >
              <ListMusic size={17} aria-hidden="true" />
              Faixas ({tracks.length})
              {tracksOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            </TracksToggle>
          )}
          <ThemeButton
            type="button"
            aria-label={dark ? 'Usar partitura clara' : 'Usar partitura escura'}
            title={dark ? 'Usar partitura clara' : 'Usar partitura escura'}
            onClick={() => setDark((current) => !current)}
          >
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </ThemeButton>
        </Toolbar>
      )}
      {filename && tracks.length > 0 && !playerReady && !message && <p role="status">Carregando áudio...</p>}
      <ReaderLayout $expanded={tracks.length > 1 && tracksOpen}>
        {tracks.length > 1 && (
          <TracksPanel id={tracksPanelId} aria-label="Faixas Guitar Pro" hidden={!tracksOpen}>
            {tracks.map((track, index) => {
              const name = track.name || `Pista ${index + 1}`;
              const isSolo = solo.has(track.index);
              const trackLabel = `${name} (${index + 1})`;
              const soloLabel = isSolo
                ? `Remover ${trackLabel} da seleção de áudio`
                : `Selecionar ${trackLabel} para áudio`;
              return (
                <TrackRow key={track.index} $selected={selectedTrack === index}>
                  <TrackSelect
                    type="button"
                    aria-label={`Partitura: ${trackLabel}`}
                    aria-pressed={selectedTrack === index}
                    onClick={() => {
                      setSelectedTrack(index);
                      api.current?.renderTracks([track]);
                    }}
                  >
                    <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <span>{name}</span>
                  </TrackSelect>
                  <SoloButton
                    type="button"
                    $active={isSolo}
                    aria-label={soloLabel}
                    aria-pressed={isSolo}
                    title={soloLabel}
                    disabled={!playerReady}
                    onClick={() => {
                      const nextSolo = new Set(solo);
                      if (isSolo) nextSolo.delete(track.index);
                      else nextSolo.add(track.index);
                      setSolo(nextSolo);
                      updateSoloTracks(nextSolo);
                    }}
                  >
                    <Headphones size={17} aria-hidden="true" />
                  </SoloButton>
                </TrackRow>
              );
            })}
          </TracksPanel>
        )}
        <Score ref={container} $dark={dark} aria-label="Partitura Guitar Pro" />
      </ReaderLayout>
    </Reader>
  );
};

export default GuitarProReader;
