import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { midi, model, synth } from '@coderline/alphatab';
import { assignTrackChannels, prepareTrackMidi } from './guitar-pro-reader.midi';

test('assigns independent channels and keeps percussion in the drum bank', () => {
  const tracks = [
    { index: 0, isPercussion: false, playbackInfo: { primaryChannel: 0, secondaryChannel: 1, bank: 0 } },
    { index: 1, isPercussion: true, playbackInfo: { primaryChannel: 9, secondaryChannel: 9, bank: 0 } },
    { index: 2, isPercussion: true, playbackInfo: { primaryChannel: 9, secondaryChannel: 9, bank: 0 } },
  ] as model.Track[];
  expect(assignTrackChannels(tracks)).toEqual(new Set([1, 2]));
  expect(tracks.map((track) => track.playbackInfo.primaryChannel)).toEqual([0, 2, 3]);
  expect(tracks[1].playbackInfo.bank).toBe(128);
  expect(tracks[2].playbackInfo.bank).toBe(128);
});

test('preserves percussion samples and timing while filtering selected tracks', () => {
  const file = new midi.MidiFile();
  file.addEvent(new midi.NoteOnEvent(1, 0, 2, 36, 100));
  file.addEvent(new midi.NoteOnEvent(2, 0, 3, 38, 90));
  file.addEvent(new midi.ControlChangeEvent(1, 0, 2, 0, 0));
  file.addEvent(new midi.NoteOffEvent(1, 100, 2, 36, 0));
  prepareTrackMidi(file, new Set([1]), new Set([1, 2]), midi);
  const notes = file.events.filter((event) => event.type === midi.MidiEventType.NoteOn) as midi.NoteOnEvent[];
  expect(notes.filter((note) => note.noteVelocity > 0).map((note) => note.track)).toEqual([1]);
  expect(
    notes
      .filter((note) => note.noteVelocity === 0)
      .map((note) => note.noteKey)
      .sort(),
  ).toEqual([36, 38]);
  expect(
    (file.events.find((event) => event.type === midi.MidiEventType.ControlChange) as midi.ControlChangeEvent).value,
  ).toBe(1);
});

test('plays independent percussion channels and changes gain without pausing', () => {
  const readyListeners: (() => void)[] = [];
  const output = {
    sampleRate: 44100,
    ready: { on: (callback: () => void) => readyListeners.push(callback) },
    sampleRequest: { on: () => {} },
    samplesPlayed: { on: () => {} },
    open: () => readyListeners.forEach((callback) => callback()),
    play: () => {},
    pause: () => {},
    activate: () => {},
    resetSamples: () => {},
    addSamples: () => {},
    destroy: () => {},
  } as unknown as synth.ISynthOutput;
  const player = new synth.AlphaSynth(output, 500);
  const font = readFileSync(join(dirname(require.resolve('@coderline/alphatab')), 'soundfont', 'sonivox.sf2'));
  const createMidi = (selected: Set<number>) => {
    const file = new midi.MidiFile();
    for (const [track, channel, key] of [
      [0, 0, 36],
      [1, 1, 38],
    ]) {
      file.addEvent(new midi.ControlChangeEvent(track, 0, channel, 0, 1));
      file.addEvent(new midi.ControlChangeEvent(track, 0, channel, 32, 0));
      file.addEvent(new midi.ProgramChangeEvent(track, 0, channel, 0));
      file.addEvent(new midi.NoteOnEvent(track, 0, channel, key, 100));
      file.addEvent(new midi.NoteOffEvent(track, 480, channel, key, 0));
    }
    file.addEvent(new midi.EndOfTrackEvent(0, 960));
    prepareTrackMidi(file, selected, new Set([0, 1]), midi);
    return file;
  };
  const file = createMidi(new Set());
  player.loadSoundFont(font, false);
  player.loadMidiFile(file);
  expect(player.isReadyForPlayback).toBe(true);
  player.play();
  player.setChannelVolume(0, 0.5);
  expect(player.state).toBe(synth.PlayerState.Playing);

  const renderEnergy = (selected: Set<number>, volumes: Map<number, number>) => {
    const options = new synth.AudioExportOptions();
    options.soundFonts = [font];
    options.trackVolume = volumes;
    const exporter = player.exportAudio(options, createMidi(selected), [], new Map());
    const samples = exporter.render(1000)?.samples || [];
    return Array.from(samples).reduce((sum, sample) => sum + sample * sample, 0);
  };
  const secondOnly = renderEnergy(new Set([1]), new Map());
  const firstMuted = renderEnergy(new Set(), new Map([[0, 0]]));
  expect(secondOnly).toBeGreaterThan(0);
  expect(firstMuted).toBeCloseTo(secondOnly, 4);
  player.destroy();
});
