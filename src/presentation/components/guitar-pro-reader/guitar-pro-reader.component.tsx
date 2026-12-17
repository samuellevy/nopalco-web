import { useEffect, useId, useRef, useState } from 'react';
import type { AlphaTabApi, model } from '@coderline/alphatab';
import bravuraFont from '@coderline/alphatab/font/Bravura.woff2?url';
import soundFont from '@coderline/alphatab/soundfont/sonivox.sf2?url';
import { ChevronDown, ChevronUp, Headphones, ListMusic, Moon, Pause, Play, Square, Sun, Volume2 } from 'lucide-react';
import styled from 'styled-components';
import { assignTrackChannels, prepareTrackMidi } from './guitar-pro-reader.midi';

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

const TrackPlaybackControls = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px;
  border-bottom: 1px solid #343b4f;

  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
`;

const ReaderLayout = styled.div<{ $expanded: boolean }>`
  display: grid;
  grid-template-columns: ${({ $expanded }) => ($expanded ? 'minmax(180px, 232px) minmax(0, 1fr)' : 'minmax(0, 1fr)')};
  align-items: start;
  gap: 12px;
  min-width: 0;

  @media (max-width: 768px) {
    display: block;
  }
`;

const TracksPanel = styled.aside<{ $fitsViewport: boolean }>`
  position: ${({ $fitsViewport }) => ($fitsViewport ? 'sticky' : 'static')};
  top: 12px;
  z-index: 20;
  min-width: 0;
  border: 1px solid #343b4f;
  border-radius: 4px;
  background: #171b26;

  &[hidden] {
    display: none;
  }

  @media (max-width: 768px) {
    top: 60px;
    margin-bottom: 12px;
  }
`;

const TrackRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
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

const TrackVolume = styled.label`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 10px 10px;
  color: #a4adbc;

  input {
    flex: 1;
    min-width: 0;
    accent-color: #70c1b3;

    &:focus-visible {
      outline: 2px solid #a78bfa;
      outline-offset: 2px;
    }
  }

  output {
    width: 38px;
    text-align: right;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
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

type Props = { filename?: string; editing?: boolean };
const DEFAULT_TRACK_VOLUME = 50;
const PERCUSSION_GAIN = 3;

const trackGain = (track: model.Track, volume: number) =>
  (volume / DEFAULT_TRACK_VOLUME) * (track.isPercussion ? PERCUSSION_GAIN : 1);

const GuitarProReader: React.FC<Props> = ({ filename, editing = false }) => {
  const reader = useRef<HTMLElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const tracksPanel = useRef<HTMLElement>(null);
  const api = useRef<AlphaTabApi | null>(null);
  const soloTracks = useRef<Set<number>>(new Set());
  const trackVolumes = useRef<Map<number, number>>(new Map());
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
  const [volumes, setVolumes] = useState<Map<number, number>>(() => new Map());
  const [metronome, setMetronome] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(
    () => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 769px)').matches,
  );
  const [tracksFitViewport, setTracksFitViewport] = useState(true);

  useEffect(() => {
    if (!editing) reader.current?.focus({ preventScroll: true });
  }, [editing]);

  useEffect(() => {
    if (!filename || editing) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.code !== 'Space' && event.key !== ' ') ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof Element &&
        (target.isContentEditable || target.closest('input, textarea, select, button, a, [role="textbox"]'))
      ) {
        return;
      }
      if (!playerReady || !api.current) return;
      event.preventDefault();
      api.current.playPause();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [editing, filename, playerReady]);

  useEffect(() => {
    const panel = tracksPanel.current;
    if (!panel || !tracksOpen) return;
    const update = () => {
      const topOffset = window.innerWidth <= 768 ? 60 : 12;
      setTracksFitViewport(panel.getBoundingClientRect().height <= window.innerHeight - topOffset - 80);
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(panel);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [tracksOpen, tracks.length]);

  useEffect(() => {
    let cancelled = false;
    let scoreLoaded = false;
    let loadedTracks: model.Track[] = [];
    let percussionTracks = new Set<number>();
    let instance: AlphaTabApi | null = null;
    setTracks([]);
    setSelectedTrack(0);
    setPlayerReady(false);
    setPlaying(false);
    setSpeed(1);
    setSolo(new Set());
    setVolumes(new Map());
    setMetronome(false);
    soloTracks.current = new Set();
    trackVolumes.current = new Map();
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
          queueMicrotask(() => {
            if (cancelled || !instance) return;
            for (const track of loadedTracks) {
              const volume = trackVolumes.current.get(track.index);
              if (track.isPercussion || volume !== undefined) {
                instance.changeTrackVolume([track], trackGain(track, volume ?? DEFAULT_TRACK_VOLUME));
              }
            }
          });
        });
        instance.playerStateChanged.on((event) => {
          if (!cancelled) setPlaying(event.state === alphaTab.synth.PlayerState.Playing);
        });
        instance.scoreLoaded.on((score) => {
          if (cancelled) return;
          scoreLoaded = true;
          percussionTracks = assignTrackChannels(score.tracks);
          loadedTracks = score.tracks;
          setTracks(score.tracks);
          setMessage('');
        });
        instance.midiLoad.on((midiFile) => {
          prepareTrackMidi(midiFile, soloTracks.current, percussionTracks, alphaTab.midi);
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

  const reloadMidi = () => {
    const player = api.current;
    if (!player || !playerReady) return;
    pendingPlayback.current = { tick: player.tickPosition, playing };
    setPlayerReady(false);
    player.loadMidiForScore();
  };

  return (
    <Reader ref={reader} tabIndex={-1} aria-label="Leitor Guitar Pro">
      {message && <p role="status">{message}</p>}
      {filename && (
        <Toolbar>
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
          {tracks.length > 0 && (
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
      <ReaderLayout $expanded={tracks.length > 0 && tracksOpen}>
        {tracks.length > 0 && (
          <TracksPanel
            ref={tracksPanel}
            id={tracksPanelId}
            aria-label="Faixas Guitar Pro"
            hidden={!tracksOpen}
            $fitsViewport={tracksFitViewport}
          >
            <TrackPlaybackControls aria-label="Controles de reprodução">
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
            </TrackPlaybackControls>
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
                      soloTracks.current = nextSolo;
                      reloadMidi();
                    }}
                  >
                    <Headphones size={17} aria-hidden="true" />
                  </SoloButton>
                  <TrackVolume>
                    <Volume2 size={15} aria-hidden="true" />
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      aria-label={`Volume de ${trackLabel}`}
                      aria-valuetext={`${volumes.get(track.index) ?? DEFAULT_TRACK_VOLUME}%`}
                      value={volumes.get(track.index) ?? DEFAULT_TRACK_VOLUME}
                      disabled={!playerReady}
                      onChange={(event) => {
                        const nextVolumes = new Map(trackVolumes.current);
                        nextVolumes.set(track.index, Number(event.target.value));
                        trackVolumes.current = nextVolumes;
                        setVolumes(nextVolumes);
                        api.current?.changeTrackVolume([track], trackGain(track, Number(event.target.value)));
                      }}
                    />
                    <output aria-hidden="true">{volumes.get(track.index) ?? DEFAULT_TRACK_VOLUME}%</output>
                  </TrackVolume>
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
