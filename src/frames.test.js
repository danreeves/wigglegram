import test from 'node:test';
import assert from 'node:assert/strict';
import { frameSequence, canvasSize, croppedSize, exportSize } from './frames.js';

test('ping-pong returns without repeating either endpoint', () => {
  assert.deepEqual(frameSequence(4), [0, 1, 2, 3, 2, 1]);
  assert.deepEqual(frameSequence(3), [0, 1, 2, 1]);
  assert.deepEqual(frameSequence(2), [0, 1]);
  assert.deepEqual(frameSequence(1), [0]);
  assert.deepEqual(frameSequence(0), []);
});

test('forward playback contains each frame once', () => {
  assert.deepEqual(frameSequence(4, false), [0, 1, 2, 3]);
});

test('large frame collections have no fixed sequence limit', () => {
  const sequence = frameSequence(1024);
  assert.equal(sequence.length, 2046);
  assert.equal(sequence[1023], 1023);
  assert.equal(sequence[1024], 1022);
  assert.equal(sequence.at(-1), 1);
});

test('crop dimensions determine the exported shape and do not upscale small crops', () => {
  const size = croppedSize({ width: 1200, height: 800 }, { x: .1, y: .1, width: .8, height: .7 });
  assert.deepEqual(size, { width: 960, height: 560 });
  assert.deepEqual(exportSize(size, 480), { width: 480, height: 280 });
  assert.deepEqual(exportSize({ width: 200, height: 100 }, 800), { width: 200, height: 100 });
});

test('canvas sizing follows the first frame rotation or chosen aspect ratio', () => {
  const frame = { image: { width: 1800, height: 1200 }, rotation: 0 };
  assert.deepEqual(canvasSize(frame, 'original'), { width: 1200, height: 800 });
  assert.deepEqual(canvasSize({ ...frame, rotation: 90 }, 'original'), { width: 800, height: 1200 });
  assert.deepEqual(canvasSize(frame, '1'), { width: 1200, height: 1200 });
  assert.deepEqual(exportSize({ width: 800, height: 1200 }, 600), { width: 400, height: 600 });
});
