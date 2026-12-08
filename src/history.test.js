import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from './history.js';

test('one drag is one edit, even with many pointer movements', () => {
  const history = createHistory({ x: 0, crop: null });
  history.beginGesture();
  for (let x = 1; x <= 50; x++) history.update({ x });
  history.endGesture();
  history.undo();
  assert.equal(history.getSnapshot().value.x, 0);
  assert.equal(history.getSnapshot().canUndo, false);
  history.redo();
  assert.equal(history.getSnapshot().value.x, 50);
});

test('undo restores removed frames and a new edit clears redo', () => {
  const photo = { id: 'photo', image: {} };
  const history = createHistory({ frames: [photo], crop: null });
  history.update({ frames: [] });
  history.undo();
  assert.equal(history.getSnapshot().value.frames[0], photo);
  assert.equal(history.getSnapshot().canRedo, true);
  history.update({ crop: { x: .1, y: .1, width: .8, height: .8 } });
  assert.equal(history.getSnapshot().canRedo, false);
  history.undo();
  assert.equal(history.getSnapshot().value.crop, null);
});
