// Store image references in snapshots, so undo never copies photo pixel data.
export function createHistory(initialValue) {
  let value = initialValue;
  let past = [];
  let future = [];
  let gesture = null;
  let lastGroup = null;
  let lastTime = 0;
  const listeners = new Set();
  let snapshot = { value, canUndo: false, canRedo: false };
  const publish = () => {
    snapshot = { value, canUndo: past.length > 0, canRedo: future.length > 0 };
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    beginGesture() { gesture = { recorded: false }; lastGroup = null; },
    endGesture() { gesture = null; lastGroup = null; },
    update(patch, group = null) {
      const changes = typeof patch === 'function' ? patch(value) : patch;
      if (Object.keys(changes).every((key) => Object.is(changes[key], value[key]))) return;
      const now = Date.now();
      const grouped = group && group === lastGroup && now - lastTime < 650;
      if (gesture ? !gesture.recorded : !grouped) past.push(value);
      if (gesture) gesture.recorded = true;
      lastGroup = group;
      lastTime = now;
      future = [];
      value = { ...value, ...changes };
      publish();
    },
    reset(next) { value = next; past = []; future = []; gesture = null; lastGroup = null; publish(); },
    undo() {
      if (!past.length) return;
      gesture = null; lastGroup = null;
      future.push(value);
      value = past.pop();
      publish();
    },
    redo() {
      if (!future.length) return;
      gesture = null; lastGroup = null;
      past.push(value);
      value = future.pop();
      publish();
    },
  };
}
