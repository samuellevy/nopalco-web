import type { midi, model } from '@coderline/alphatab';

const PERCUSSION_CHANNEL = 9;
const PERCUSSION_BANK = 128;

export const assignTrackChannels = (tracks: model.Track[]): Set<number> => {
  const percussionTracks = new Set<number>();
  let nextChannel = 0;
  const allocateChannel = () => {
    if (nextChannel === PERCUSSION_CHANNEL) nextChannel++;
    return nextChannel++;
  };

  for (const track of tracks) {
    const sameChannel = track.playbackInfo.primaryChannel === track.playbackInfo.secondaryChannel;
    track.playbackInfo.primaryChannel = allocateChannel();
    track.playbackInfo.secondaryChannel = sameChannel ? track.playbackInfo.primaryChannel : allocateChannel();
    if (track.isPercussion) {
      percussionTracks.add(track.index);
      track.playbackInfo.bank |= PERCUSSION_BANK;
    }
  }
  return percussionTracks;
};

export const prepareTrackMidi = (
  file: midi.MidiFile,
  selectedTracks: Set<number>,
  percussionTracks: Set<number>,
  midiApi: typeof midi,
) => {
  const percussionKeys = new Set<number>();
  for (const track of file.tracks) {
    for (let index = track.events.length - 1; index >= 0; index--) {
      const event = track.events[index];
      const isNoteOn = event.type === midiApi.MidiEventType.NoteOn;
      const isNote = isNoteOn || event.type === midiApi.MidiEventType.NoteOff;
      if (isNoteOn && percussionTracks.has(event.track)) {
        percussionKeys.add((event as midi.NoteOnEvent).noteKey);
      }
      if (percussionTracks.has(event.track) && event.type === midiApi.MidiEventType.ControlChange) {
        const control = event as midi.ControlChangeEvent;
        if (control.controller === 0) control.value |= 1;
      }
      if (isNote && selectedTracks.size > 0 && !selectedTracks.has(event.track)) {
        track.events.splice(index, 1);
      }
    }
  }
  for (const key of percussionKeys) {
    file.addEvent(new midiApi.NoteOnEvent(0, 0, PERCUSSION_CHANNEL, key, 0));
  }
};
