import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlphaTabApi } from '@coderline/alphatab';
import { ServerStyleSheet } from 'styled-components';
import GuitarProReader from './guitar-pro-reader.component';

const mockLoad = jest.fn();
const mockDestroy = jest.fn();
const mockRenderTracks = jest.fn();
const mockPlayPause = jest.fn();
const mockStop = jest.fn();
const mockLoadMidiForScore = jest.fn();
const mockPlay = jest.fn();
const mockChangeTrackVolume = jest.fn();
const makeTrack = (name: string, index: number) => ({
  name,
  index,
  isPercussion: false,
  playbackInfo: { primaryChannel: index * 2, secondaryChannel: index * 2 + 1, bank: 0, volume: 16 },
});
let onScoreLoaded: (score: { tracks: ReturnType<typeof makeTrack>[] }) => void;
let onError: () => void;
let onPlayerReady: () => void;
let onPlayerStateChanged: (event: { state: number }) => void;
let onMidiLoad: (file: { tracks: { events: { track: number; type: number; noteVelocity?: number }[] }[] }) => void;

jest.mock('@coderline/alphatab/font/Bravura.woff2?url', () => 'font.woff2', { virtual: true });
jest.mock('@coderline/alphatab/soundfont/sonivox.sf2?url', () => 'sound.sf2', { virtual: true });
jest.mock('@coderline/alphatab', () => ({
  PlayerMode: { EnabledSynthesizer: 2 },
  PlayerOutputMode: { WebAudioScriptProcessor: 1 },
  synth: { PlayerState: { Playing: 1 } },
  midi: { MidiEventType: { NoteOn: 128, NoteOff: 144, ControlChange: 176 } },
  AlphaTabApi: jest.fn().mockImplementation(() => ({
    load: mockLoad,
    destroy: mockDestroy,
    renderTracks: mockRenderTracks,
    playPause: mockPlayPause,
    stop: mockStop,
    loadMidiForScore: mockLoadMidiForScore,
    changeTrackVolume: mockChangeTrackVolume,
    play: mockPlay,
    tickPosition: 123,
    midiLoad: {
      on: (callback: typeof onMidiLoad) => {
        onMidiLoad = callback;
      },
    },
    playerReady: {
      on: (callback: typeof onPlayerReady) => {
        onPlayerReady = callback;
      },
    },
    playerStateChanged: {
      on: (callback: typeof onPlayerStateChanged) => {
        onPlayerStateChanged = callback;
      },
    },
    scoreLoaded: {
      on: (callback: typeof onScoreLoaded) => {
        onScoreLoaded = callback;
      },
    },
    error: {
      on: (callback: typeof onError) => {
        onError = callback;
      },
    },
  })),
}));

describe('GuitarProReader', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockLoad.mockReset();
    window.env = { API: 'http://api.test' };
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('shows an empty state without fetching', () => {
    global.fetch = jest.fn();
    render(<GuitarProReader />);
    expect(screen.getByText('Nenhum arquivo Guitar Pro foi adicionado a esta música.')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('lets musical symbols inherit the alphaTab font despite the global reset', () => {
    const sheet = new ServerStyleSheet();
    render(sheet.collectStyles(<GuitarProReader />));
    expect(sheet.getStyleTags()).toMatch(
      /\.at-surface \.at text\{font-family:inherit;font-weight:inherit;font-style:inherit;/,
    );
    sheet.seal();
  });

  test('styles the playback cursors so they remain visible over the score', () => {
    const sheet = new ServerStyleSheet();
    render(sheet.collectStyles(<GuitarProReader />));
    expect(sheet.getStyleTags()).toMatch(/\.at-cursor-bar\{background:rgba\(32,\s*111,\s*190,\s*0\.16\);/);
    expect(sheet.getStyleTags()).toMatch(/\.at-cursor-beat\{background:#176fbe;/);
    sheet.seal();
  });

  test('toggles playback with space outside editable controls', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks: [makeTrack('Surdo', 0)] }));
    render(<GuitarProReader filename="song.gp" />);
    act(() => onPlayerReady());

    const space = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    document.dispatchEvent(space);
    expect(mockPlayPause).toHaveBeenCalledTimes(1);
    expect(space.defaultPrevented).toBe(true);

    const input = document.createElement('input');
    document.body.append(input);
    const inputSpace = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    input.dispatchEvent(inputSpace);
    expect(mockPlayPause).toHaveBeenCalledTimes(1);
    expect(inputSpace.defaultPrevented).toBe(false);
    input.remove();
  });

  test('does not use space for playback while editing', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks: [makeTrack('Surdo', 0)] }));
    render(<GuitarProReader filename="song.gp" editing />);
    act(() => onPlayerReady());

    const space = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    document.dispatchEvent(space);
    expect(mockPlayPause).not.toHaveBeenCalled();
    expect(space.defaultPrevented).toBe(false);
  });

  test('keeps the track panel sticky while the score remains in the page flow', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() =>
      onScoreLoaded({
        tracks: [makeTrack('Surdo', 0), makeTrack('Caixa', 1)],
      }),
    );
    const sheet = new ServerStyleSheet();
    render(sheet.collectStyles(<GuitarProReader filename="song.gp" />));
    const panel = await screen.findByRole('complementary', { name: 'Faixas Guitar Pro' });
    const panelClass = panel.className.split(' ').pop();
    const styles = sheet.getStyleTags();
    expect(styles).toContain(`.${panelClass}{position:sticky;top:12px;z-index:20;`);
    expect(styles).toContain(`.${panelClass}{top:60px;margin-bottom:12px;}`);
    expect(styles).not.toContain(`.${panelClass}{position:sticky;top:12px;z-index:20;min-width:0;max-height:`);
    expect(styles).toMatch(/@media \(max-width: 768px\)\{\.[\w]+\{display:block;\}/);
    sheet.seal();
  });

  test('lets a tall track panel scroll with the page without an internal scrollbar', async () => {
    const rect = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 10000,
    } as DOMRect);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() =>
      onScoreLoaded({
        tracks: [makeTrack('Surdo', 0), makeTrack('Caixa', 1)],
      }),
    );
    try {
      const sheet = new ServerStyleSheet();
      render(sheet.collectStyles(<GuitarProReader filename="song.gp" />));
      const panel = await screen.findByRole('complementary', { name: 'Faixas Guitar Pro' });
      const panelClass = panel.className.split(' ').pop();
      const styles = sheet.getStyleTags();
      expect(styles).toContain(`.${panelClass}{position:static;top:12px;z-index:20;`);
      expect(styles).not.toMatch(new RegExp(`\\.${panelClass}\\{[^}]*overflow`));
      expect(screen.getByRole('button', { name: 'Partitura: Caixa (2)' })).toBeVisible();
      sheet.seal();
    } finally {
      rect.mockRestore();
    }
  });

  test('defaults to a dark score and toggles only the score appearance', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    const sheet = new ServerStyleSheet();
    const { container } = render(sheet.collectStyles(<GuitarProReader filename="song.gp" />));
    await screen.findByText('Não foi possível carregar o arquivo Guitar Pro.');
    const score = container.querySelector('[aria-label="Partitura Guitar Pro"]')!;
    const darkClass = score.className.split(' ').pop();
    expect(sheet.getStyleTags()).toContain(
      `.${darkClass}{min-width:0;overflow-x:auto;background:transparent;color:#111;filter:invert(0.9) hue-rotate(180deg);}`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Usar partitura clara' }));
    const lightClass = score.className.split(' ').pop();
    expect(sheet.getStyleTags()).toContain(
      `.${lightClass}{min-width:0;overflow-x:auto;background:white;color:#111;filter:none;}`,
    );
    expect(screen.getByRole('button', { name: 'Usar partitura escura' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Usar partitura escura' }));
    expect(score.className.split(' ').pop()).toBe(darkClass);
    sheet.seal();
  });

  test('loads binary data, selects tracks and cleans up', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2]).buffer });
    const { unmount } = render(<GuitarProReader filename="song name.gp5" />);
    await waitFor(() => expect(mockLoad).toHaveBeenCalledWith(new Uint8Array([1, 2])));
    expect(global.fetch).toHaveBeenCalledWith('http://api.test/scores/song%20name.gp5');
    const tracks = [makeTrack('Surdo', 0), makeTrack('Caixa', 1), makeTrack('Tamborim', 2)];
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks }));
    unmount();
    expect(mockDestroy).toHaveBeenCalled();
    render(<GuitarProReader filename="song.gp5" />);
    await screen.findByRole('button', { name: 'Partitura: Caixa (2)' });
    expect(screen.getByRole('button', { name: 'Faixas (3)' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Partitura: Caixa (2)' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Selecionar Caixa (2) para áudio' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Partitura: Caixa (2)' }));
    expect(mockRenderTracks).toHaveBeenCalledWith([tracks[1]]);
    act(() => onPlayerReady());
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar Caixa (2) para áudio' }));
    expect(mockLoadMidiForScore).toHaveBeenCalledTimes(1);
    const events = [
      { track: 0, type: 128 },
      { track: 0, type: 144 },
      { track: 1, type: 128 },
      { track: 1, type: 144 },
      { track: 2, type: 128 },
      { track: 2, type: 144 },
      { track: 0, type: 242 },
      { track: 0, type: 81 },
    ];
    const midi = { tracks: [{ events }] };
    onMidiLoad(midi);
    expect(events).toEqual([
      { track: 1, type: 128 },
      { track: 1, type: 144 },
      { track: 0, type: 242 },
      { track: 0, type: 81 },
    ]);
    act(() => onPlayerReady());
    fireEvent.click(screen.getByRole('button', { name: 'Partitura: Surdo (1)' }));
    expect(mockRenderTracks).toHaveBeenCalledWith([tracks[0]]);
    expect(mockLoadMidiForScore).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Remover Caixa (2) da seleção de áudio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar Surdo (1) para áudio' }));
    expect(mockLoadMidiForScore).toHaveBeenCalledTimes(2);
    const updatedEvents = [
      { track: 0, type: 128 },
      { track: 1, type: 128 },
      { track: 2, type: 128 },
    ];
    onMidiLoad({ tracks: [{ events: updatedEvents }] });
    expect(updatedEvents).toEqual([
      { track: 0, type: 128 },
      { track: 1, type: 128 },
    ]);
    act(() => onPlayerReady());
    expect(screen.getByRole('button', { name: 'Remover Caixa (2) da seleção de áudio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remover Caixa (2) da seleção de áudio' }));
    const remainingEvents = [
      { track: 0, type: 128 },
      { track: 1, type: 128 },
    ];
    onMidiLoad({ tracks: [{ events: remainingEvents }] });
    expect(remainingEvents).toEqual([{ track: 0, type: 128 }]);
    act(() => onPlayerReady());
    fireEvent.click(screen.getByRole('button', { name: 'Remover Surdo (1) da seleção de áudio' }));
    const allEvents = [
      { track: 0, type: 128 },
      { track: 1, type: 128 },
      { track: 2, type: 128 },
    ];
    onMidiLoad({ tracks: [{ events: allEvents }] });
    expect(allEvents).toHaveLength(3);
  });

  test('starts the track panel collapsed on mobile and distinguishes duplicate names', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() =>
      onScoreLoaded({
        tracks: [makeTrack('Caixa', 0), makeTrack('Caixa', 1)],
      }),
    );
    try {
      render(<GuitarProReader filename="song.gp" />);
      const toggle = await screen.findByRole('button', { name: 'Faixas (2)' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('button', { name: 'Partitura: Caixa (1)' })).not.toBeInTheDocument();
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Partitura: Caixa (1)' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Partitura: Caixa (2)' })).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(screen.getByRole('button', { name: 'Partitura: Caixa (2)' }));
      fireEvent.click(toggle);
      fireEvent.click(toggle);
      expect(screen.getByRole('button', { name: 'Partitura: Caixa (2)' })).toHaveAttribute('aria-pressed', 'true');
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  test('enables playback when ready and controls play, pause, stop and speed', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    render(<GuitarProReader filename="song.gp" />);
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Reproduzir' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Click' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Click' })).not.toBeChecked();
    act(() => onPlayerReady());
    fireEvent.click(screen.getByRole('checkbox', { name: 'Click' }));
    expect(screen.getByRole('checkbox', { name: 'Click' })).toBeChecked();
    expect(jest.mocked(AlphaTabApi).mock.results[0].value.metronomeVolume).toBe(1);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Click' }));
    expect(jest.mocked(AlphaTabApi).mock.results[0].value.metronomeVolume).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir' }));
    expect(mockPlayPause).toHaveBeenCalledTimes(1);
    act(() => onPlayerStateChanged({ state: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(mockPlayPause).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(mockStop).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Velocidade de reprodução'), { target: { value: '0.75' } });
    expect(screen.getByLabelText('Velocidade de reprodução')).toHaveValue('0.75');
    expect(jest.mocked(AlphaTabApi).mock.results[0].value.playbackSpeed).toBe(0.75);
  });

  test('restores the playback position and resumes after changing solo while playing', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() =>
      onScoreLoaded({
        tracks: [makeTrack('Surdo', 0), makeTrack('Caixa', 1)],
      }),
    );
    render(<GuitarProReader filename="song.gp" />);
    await screen.findByRole('button', { name: 'Selecionar Surdo (1) para áudio' });
    act(() => onPlayerReady());
    act(() => onPlayerStateChanged({ state: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar Surdo (1) para áudio' }));
    const player = jest.mocked(AlphaTabApi).mock.results[0].value;
    player.tickPosition = 0;
    expect(screen.getByRole('button', { name: 'Remover Surdo (1) da seleção de áudio' })).toBeDisabled();
    act(() => onPlayerReady());
    expect(player.tickPosition).toBe(123);
    expect(mockPlay).toHaveBeenCalledTimes(1);
  });

  test('adjusts track gain during playback without reloading MIDI', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    const tracks = [makeTrack('Surdo', 0), makeTrack('Caixa', 1)];
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks }));
    render(<GuitarProReader filename="song.gp" />);
    const slider = await screen.findByRole('slider', { name: 'Volume de Surdo (1)' });
    expect(slider).toBeDisabled();
    expect(slider).toHaveValue('50');
    act(() => onPlayerReady());
    act(() => onPlayerStateChanged({ state: 1 }));
    fireEvent.change(slider, { target: { value: '25' } });
    expect(slider).toHaveAttribute('aria-valuetext', '25%');
    expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([tracks[0]], 0.5);
    fireEvent.change(slider, { target: { value: '75' } });
    expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([tracks[0]], 1.5);
    expect(mockLoadMidiForScore).not.toHaveBeenCalled();
    expect(mockPlay).not.toHaveBeenCalled();
    expect(slider).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar Surdo (1) para áudio' }));
    const soloEvents = [
      { track: 0, type: 128, noteVelocity: 100 },
      { track: 1, type: 128, noteVelocity: 100 },
    ];
    onMidiLoad({ tracks: [{ events: soloEvents }] });
    expect(soloEvents).toEqual([{ track: 0, type: 128, noteVelocity: 100 }]);
    act(() => onPlayerReady());
    await waitFor(() => expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([tracks[0]], 1.5));
    fireEvent.change(slider, { target: { value: '0' } });
    expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([tracks[0]], 0);
    expect(mockLoadMidiForScore).toHaveBeenCalledTimes(1);
  });

  test('boosts percussion by default without changing the displayed volume', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    const drums = { ...makeTrack('Surdo', 0), isPercussion: true };
    const guitar = makeTrack('Guitarra', 1);
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks: [drums, guitar] }));
    render(<GuitarProReader filename="song.gp" />);
    const slider = await screen.findByRole('slider', { name: 'Volume de Surdo (1)' });
    expect(slider).toHaveValue('50');
    act(() => onPlayerReady());
    await waitFor(() => expect(mockChangeTrackVolume).toHaveBeenCalledWith([drums], 3));
    expect(mockChangeTrackVolume).not.toHaveBeenCalledWith([guitar], expect.anything());
    fireEvent.change(slider, { target: { value: '25' } });
    expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([drums], 1.5);
    expect(mockLoadMidiForScore).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar Surdo (1) para áudio' }));
    act(() => onPlayerReady());
    await waitFor(() => expect(mockChangeTrackVolume).toHaveBeenLastCalledWith([drums], 1.5));
    expect(slider).toHaveValue('25');
  });

  test('shows a slider for a single track and resets its volume when the file changes', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer });
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks: [makeTrack('Surdo', 0)] }));
    const { rerender } = render(<GuitarProReader filename="first.gp" />);
    const slider = await screen.findByRole('slider', { name: 'Volume de Surdo (1)' });
    act(() => onPlayerReady());
    fireEvent.change(slider, { target: { value: '35' } });
    fireEvent.blur(slider);
    act(() => onPlayerReady());
    rerender(<GuitarProReader filename="second.gp" />);
    await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('slider', { name: 'Volume de Surdo (1)' })).toHaveValue('50');
  });

  test('reports failed downloads and invalid Guitar Pro files', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    const { rerender } = render(<GuitarProReader filename="missing.gp" />);
    expect(await screen.findByText('Não foi possível carregar o arquivo Guitar Pro.')).toBeInTheDocument();
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
    mockLoad.mockImplementation(() => onError());
    rerender(<GuitarProReader filename="invalid.gp" />);
    expect(
      await screen.findByText('Não foi possível ler o arquivo Guitar Pro ou inicializar o áudio.'),
    ).toBeInTheDocument();
  });
});
