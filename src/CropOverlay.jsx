import { useRef } from 'react';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export default function CropOverlay({ crop, onChange, onStart, onEnd }) {
  const overlay = useRef(null);
  const drag = useRef(null);
  const start = (event, handle) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = overlay.current.getBoundingClientRect();
    drag.current = { crop, handle, clientX: event.clientX, clientY: event.clientY, width: box.width, height: box.height };
    onStart();
  };
  const move = (event) => {
    if (!drag.current) return;
    const { crop: original, handle, clientX, clientY, width, height } = drag.current;
    const dx = (event.clientX - clientX) / width;
    const dy = (event.clientY - clientY) / height;
    if (handle === 'move') {
      onChange({ ...original, x: clamp(original.x + dx, 0, 1 - original.width), y: clamp(original.y + dy, 0, 1 - original.height) });
      return;
    }
    let left = original.x;
    let top = original.y;
    let right = original.x + original.width;
    let bottom = original.y + original.height;
    if (handle.includes('w')) left = clamp(original.x + dx, 0, right - .05);
    if (handle.includes('e')) right = clamp(right + dx, left + .05, 1);
    if (handle.includes('n')) top = clamp(original.y + dy, 0, bottom - .05);
    if (handle.includes('s')) bottom = clamp(bottom + dy, top + .05, 1);
    onChange({ x: left, y: top, width: right - left, height: bottom - top });
  };
  const end = () => { if (drag.current) onEnd(); drag.current = null; };
  return <div className="crop-overlay" ref={overlay} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
    <div className="crop-rectangle" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` }} onPointerDown={(event) => start(event, 'move')} aria-label="Move crop selection" role="group">
      <div className="crop-thirds"><i /><i /><i /><i /></div>
      {handles.map((handle) => <button key={handle} className={`crop-handle crop-${handle}`} aria-label={`Resize crop ${handle}`} onPointerDown={(event) => start(event, handle)} />)}
      <span className="crop-size-label">{Math.round(crop.width * 100)}% × {Math.round(crop.height * 100)}%</span>
    </div>
  </div>;
}
