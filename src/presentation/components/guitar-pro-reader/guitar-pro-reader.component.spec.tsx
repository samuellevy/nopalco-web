import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlphaTabApi } from '@coderline/alphatab';
import { ServerStyleSheet } from 'styled-components';
import GuitarProReader from './guitar-pro-reader.component';

const mockLoad = jest.fn();
const mockDestroy = jest.fn();
const mockRenderTracks = jest.fn();
const mockPlayPause = jest.fn();
const mockStop = jest.fn();
const mockChangeTrackSolo = jest.fn();
let onScoreLoaded: (score: { tracks: { name: string }[] }) => void;
let onError: () => void;
let onPlayerReady: () => void;
let onPlayerStateChanged: (event: { state: number }) => void;

jest.mock('@coderline/alphatab/font/Bravura.woff2?url', () => 'font.woff2', { virtual: true });
jest.mock('@coderline/alphatab/soundfont/sonivox.sf2?url', () => 'sound.sf2', { virtual: true });
jest.mock('@coderline/alphatab', () => ({
  PlayerMode: { EnabledSynthesizer: 2 },
  PlayerOutputMode: { WebAudioScriptProcessor: 1 },
  synth: { PlayerState: { Playing: 1 } },
  AlphaTabApi: jest.fn().mockImplementation(() => ({
    load: mockLoad,
    destroy: mockDestroy,
    renderTracks: mockRenderTracks,
    playPause: mockPlayPause,
    stop: mockStop,
    changeTrackSolo: mockChangeTrackSolo,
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

  test('defaults to a dark score and toggles only the score appearance', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    const sheet = new ServerStyleSheet();
    const { container } = render(sheet.collectStyles(<GuitarProReader filename="song.gp" />));
    await screen.findByText('Não foi possível carregar o arquivo Guitar Pro.');
    const score = container.querySelector('[aria-label="Leitor Guitar Pro"] > div:last-child')!;
    const darkClass = score.className.split(' ').pop();
    expect(sheet.getStyleTags()).toContain(
      `.${darkClass}{min-width:0;overflow-x:auto;background:white;color:#111;filter:invert(0.9) hue-rotate(180deg);}`,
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
    const tracks = [{ name: 'Guitarra' }, { name: 'Baixo' }];
    mockLoad.mockImplementation(() => onScoreLoaded({ tracks }));
    unmount();
    expect(mockDestroy).toHaveBeenCalled();
    render(<GuitarProReader filename="song.gp5" />);
    await screen.findByRole('combobox', { name: 'Pista Guitar Pro' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Pista Guitar Pro' }), { target: { value: '1' } });
    expect(mockRenderTracks).toHaveBeenCalledWith([tracks[1]]);
    act(() => onPlayerReady());
    fireEvent.click(screen.getByRole('checkbox', { name: 'Somente esta pista' }));
    expect(mockChangeTrackSolo).toHaveBeenCalledWith([tracks[1]], true);
    fireEvent.change(screen.getByRole('combobox', { name: 'Pista Guitar Pro' }), { target: { value: '0' } });
    expect(mockChangeTrackSolo).toHaveBeenCalledWith([tracks[1]], false);
    expect(mockChangeTrackSolo).toHaveBeenCalledWith([tracks[0]], true);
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
