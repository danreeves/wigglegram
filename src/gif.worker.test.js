import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { parseGIF, decompressFrames } from 'gifuct-js';
import { frameSequence } from './frames.js';

function encode(sequence, repeat) {
  const colors = [[220, 45, 45], [35, 180, 65], [35, 70, 220], [225, 190, 30]];
  return new Promise((resolve, reject) => {
    // Run the actual browser worker with a Node message transport.
    const worker = new Worker(`
      const { parentPort, workerData } = require('node:worker_threads');
      globalThis.self = { postMessage: (data) => parentPort.postMessage(data) };
      import(workerData).then(() => parentPort.on('message', (data) => self.onmessage({ data })));
    `, { eval: true, workerData: new URL('./gif.worker.js', import.meta.url).href });
    let index = 0;
    worker.on('error', reject);
    worker.on('message', (data) => {
      if (data.type === 'ready') {
        const color = colors[sequence[index++]];
        const rgba = new Uint8Array(4 * 4 * 4);
        for (let offset = 0; offset < rgba.length; offset += 4) rgba.set([...color, 255], offset);
        worker.postMessage({ type: 'frame', rgba: rgba.buffer }, [rgba.buffer]);
      }
      if (data.type === 'done') { worker.terminate(); resolve(parseGIF(data.bytes.buffer)); }
      if (data.type === 'error') { worker.terminate(); reject(new Error(data.message)); }
    });
    worker.postMessage({ type: 'start', total: sequence.length, width: 4, height: 4, delay: 170, repeat });
  });
}

test('exported GIF has ping-pong frame order, configured timing, and infinite looping', { timeout: 10000 }, async () => {
  const sequence = frameSequence(4);
  const gif = await encode(sequence, true);
  const decoded = decompressFrames(gif, true);
  assert.equal(decoded.length, 6);
  assert.deepEqual(decoded.map((frame) => frame.delay), Array(6).fill(170));
  const redValues = decoded.map((frame) => frame.patch[0]);
  assert.deepEqual(redValues, [220, 35, 35, 225, 35, 35]);
  assert.deepEqual(decoded.map((frame) => frame.patch[1]), [45, 180, 70, 190, 70, 180]);
  const application = gif.frames.find((frame) => frame.application)?.application;
  assert.equal(application.id, 'NETSCAPE2.0');
  assert.deepEqual([...application.blocks], [1, 0, 0]);
});

test('play-once export omits the looping extension', { timeout: 10000 }, async () => {
  const gif = await encode(frameSequence(4, false), false);
  assert.equal(decompressFrames(gif, true).length, 4);
  assert.equal(gif.frames.some((frame) => frame.application), false);
});
