import { GIFEncoder, quantize, applyPalette } from 'gifenc/dist/gifenc.esm.js';

let gif;
let options;
let completed = 0;

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'start') {
      gif = GIFEncoder();
      options = data;
      completed = 0;
      self.postMessage({ type: 'ready' });
      return;
    }
    if (data.type !== 'frame') return;
    const rgba = new Uint8Array(data.rgba);
    const palette = quantize(rgba, 256);
    const pixels = applyPalette(rgba, palette);
    const { width, height, delay, repeat, total } = options;
    gif.writeFrame(pixels, width, height, { palette, delay, repeat: repeat ? 0 : -1 });
    completed++;
    self.postMessage({ type: 'progress', value: Math.round(completed / total * 100) });
    if (completed === total) {
      gif.finish();
      const bytes = gif.bytes();
      self.postMessage({ type: 'done', bytes }, [bytes.buffer]);
      gif = null;
    } else self.postMessage({ type: 'ready' });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  }
};
