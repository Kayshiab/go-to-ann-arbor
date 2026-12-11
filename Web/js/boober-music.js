// A small, original celesta-like loop for the ambient downtown Boober. Rendered once
// per audio context into one mono buffer, then played by one looping buffer source.
function createBooberMusicVoice(context, output) {
  const bpm = 112;
  const beat = 60 / bpm;
  const duration = beat * 16 + 0.08;
  const sampleRate = 22050;
  const buffer = context.createBuffer(1, Math.ceil(duration * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const melody = [72, 76, 79, 84, 79, 76, 74, 76, 72, 76, 79, 81, 79, 76, 74, 72];
  const bass = [[0, 48], [4, 55], [8, 53], [12, 55]];

  const renderNote = (midi, start, length, level, damping) => {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const first = Math.floor(start * sampleRate);
    const last = Math.min(samples.length, Math.ceil((start + length) * sampleRate));
    const release = 0.08;
    for (let i = first; i < last; i++) {
      const t = i / sampleRate - start;
      const attack = Math.min(1, t / 0.012);
      const tail = t > length - release ? Math.max(0, (length - t) / release) : 1;
      const envelope = attack * Math.exp(-damping * t) * tail;
      const phase = 2 * Math.PI * frequency * t;
      const tone = Math.sin(phase) + 0.28 * Math.sin(phase * 2.01) + 0.1 * Math.sin(phase * 3.97);
      samples[i] += tone * envelope * level;
    }
  };

  melody.forEach((note, i) => renderNote(note, i * beat, 0.44, 0.42, 5.2));
  bass.forEach(([i, note]) => renderNote(note, i * beat, 1.65, 0.21, 1.8));
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak > 0.72) {
    const scale = 0.72 / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= scale;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(output);
  source.start(context.currentTime);
  let disposed = false;
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      try { source.stop(); } catch { /* already stopped */ }
      source.disconnect();
    }
  };
}

export { createBooberMusicVoice };
