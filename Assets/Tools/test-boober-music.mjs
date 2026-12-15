import test from 'node:test';
import assert from 'node:assert/strict';
import { createBooberMusicVoice } from '../../Web/js/boober-music.js';

test('renders a non-silent looping buffer and disposes its source', () => {
  const output = {};
  let buffer;
  const calls = { sourcesCreated: 0, connected: null, startedAt: null, stopped: 0, disconnected: 0 };
  const source = {
    loop: false,
    connect(node) { calls.connected = node; },
    start(at) { calls.startedAt = at; },
    stop() { calls.stopped++; },
    disconnect() { calls.disconnected++; }
  };
  const context = {
    currentTime: 12.5,
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      assert.ok(length > 0);
      assert.equal(sampleRate, 22050);
      const rendered = new Float32Array(length);
      buffer = {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData(channel) {
          assert.equal(channel, 0);
          return rendered;
        }
      };
      return buffer;
    },
    createBufferSource() { calls.sourcesCreated++; return source; }
  };

  const voice = createBooberMusicVoice(context, output);

  const rendered = buffer.getChannelData(0);
  assert.ok(rendered.some((sample) => sample !== 0), 'music buffer should contain audible samples');
  assert.ok(rendered.every(Number.isFinite), 'music buffer should contain only finite samples');
  const peak = rendered.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
  assert.ok(peak > 0.1, 'music buffer should not be near silence');
  assert.ok(peak <= 0.72, 'music buffer should stay within its output ceiling');
  assert.equal(source.buffer, buffer);
  assert.equal(calls.sourcesCreated, 1, 'music voice should allocate one buffer source');
  assert.equal(source.loop, true);
  assert.equal(calls.connected, output);
  assert.equal(calls.startedAt, context.currentTime);

  voice.dispose();
  voice.dispose();
  assert.equal(calls.stopped, 1);
  assert.equal(calls.disconnected, 1);
});
