import { useEffect, useRef, useState } from 'react';
import type { AlphaTabApi, model } from '@coderline/alphatab';
import bravuraFont from '@coderline/alphatab/font/Bravura.woff2?url';
import soundFont from '@coderline/alphatab/soundfont/sonivox.sf2?url';
import { Moon, Pause, Play, Square, Sun } from 'lucide-react';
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

const Score = styled.div<{ $dark: boolean }>`
  min-width: 0;
  overflow-x: auto;
  background: white;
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
  const soloTrack = useRef<number | null>(null);
  const pendingPlayback = useRef<{ tick: number; playing: boolean } | null>(null);
  const [tracks, setTracks] = useState<model.Track[]>([]);
  const [selectedTrack, setSelectedTrack] = useState(0);
  const [message, setMessage] = useState('');
  const [dark, setDark] = useState(true);
  const [playerReady, setPlayerReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [solo, setSolo] = useState(false);
  const [metronome, setMetronome] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let scoreLoaded = false;
    let instance: AlphaTabApi | null = null;
    setTracks([]);
    setSelectedTrack(0);
    setPlayerReady(false);
    setPlaying(false);
    setSpeed(1);
    setSolo(false);
    setMetronome(false);
    soloTrack.current = null;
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
          if (soloTrack.current === null) return;
          for (const track of midiFile.tracks) {
            for (let index = track.events.length - 1; index >= 0; index--) {
              const event = track.events[index];
              if (
                event.track !== soloTrack.current &&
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

  const updateSoloTrack = (trackIndex: number | null) => {
    const player = api.current;
    if (!player || !playerReady) return;
    pendingPlayback.current = { tick: player.tickPosition, playing };
    soloTrack.current = trackIndex;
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
            <label>
              Pista
              <select
                aria-label="Pista Guitar Pro"
                value={selectedTrack}
                disabled={!playerReady}
                onChange={(event) => {
                  const index = Number(event.target.value);
                  if (solo) updateSoloTrack(tracks[index].index);
                  setSelectedTrack(index);
                  api.current?.renderTracks([tracks[index]]);
                }}
              >
                {tracks.map((track, index) => (
                  <option key={index} value={index}>
                    {track.name || `Pista ${index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tracks.length > 1 && (
            <label>
              <input
                type="checkbox"
                checked={solo}
                disabled={!playerReady}
                onChange={(event) => {
                  setSolo(event.target.checked);
                  updateSoloTrack(event.target.checked ? tracks[selectedTrack].index : null);
                }}
              />
              Somente esta pista
            </label>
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
      <Score ref={container} $dark={dark} />
    </Reader>
  );
};

export default GuitarProReader;
