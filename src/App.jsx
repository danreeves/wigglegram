import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowLeftRight, ArrowRight, Check, CheckCheck, ChevronDown, CircleHelp, Crop, Focus, Grid2X2, GripVertical, ImagePlus, Layers2, Move, Pause, Play, Plus, Redo2, RotateCcw, RotateCw, Settings2, Undo2, Upload, X } from 'lucide-react';
import { canvasSize, croppedSize, drawFrame, exportSize, frameSequence, fullCrop, renderCroppedFrame, renderFrame } from './frames.js';
import { createHistory } from './history.js';
import CropOverlay from './CropOverlay.jsx';

const initialProject = { frames: [], isDemo: true, aspect: 'original', crop: fullCrop, delay: 140, pingPong: true, loop: true, resolution: 800 };

const uid = () => crypto.randomUUID();
const loadImage = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('This image could not be opened. Try a JPG, PNG, WebP, or AVIF file.'));
  image.src = url;
});
const makeFrame = (image, name, source, extra = {}) => ({ id: uid(), image, name, source, rotation: 0, scale: 1, x: 0, y: 0, ...extra });
const pad = (value) => String(value).padStart(2, '0');

function IconButton({ label, children, active = false, ...props }) {
  return <button type="button" className={`icon-button ${active ? 'active' : ''}`} title={label} aria-label={label} {...props}>{children}</button>;
}

function Toggle({ checked, onChange, label }) {
  return <button type="button" className={`toggle ${checked ? 'on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>;
}

function NumberInput({ value, onChange, min, max, step = 1, ...props }) {
  const [draft, setDraft] = useState(String(value));
  const emitted = useRef(value);
  useEffect(() => {
    if (value !== emitted.current) { emitted.current = value; setDraft(String(value)); }
  }, [value]);
  const normalize = (number) => Math.max(min, Math.min(max, Math.round(number / step) * step));
  const commit = (number) => { emitted.current = number; onChange(number); };
  return <input {...props} type="number" value={draft} min={min} max={max} step={step} onChange={(event) => {
    const text = event.target.value;
    setDraft(text);
    const number = Number(text);
    if (text !== '' && Number.isFinite(number) && number >= min && number <= max) commit(normalize(number));
  }} onBlur={() => {
    const number = draft.trim() !== '' && Number.isFinite(Number(draft)) ? Number(draft) : value;
    const normalized = normalize(number);
    setDraft(String(normalized));
    commit(normalized);
  }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

function App() {
  const [history] = useState(() => createHistory(initialProject));
  const { value: project, canUndo, canRedo } = useSyncExternalStore(history.subscribe, history.getSnapshot);
  const { frames, isDemo, aspect, crop, delay, pingPong, loop, resolution } = project;
  const setFrames = (value) => history.update((state) => ({ frames: typeof value === 'function' ? value(state.frames) : value }));
  const setDelay = (value) => history.update({ delay: value }, 'timing');
  const setPingPong = (value) => history.update({ pingPong: value });
  const setLoop = (value) => history.update({ loop: value });
  const setResolution = (value) => history.update({ resolution: value });
  const setCrop = (value) => history.update({ crop: value });
  const hasCrop = crop.x !== 0 || crop.y !== 0 || crop.width !== 1 || crop.height !== 1;
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('align');
  const [onion, setOnion] = useState(true);
  const [opacity, setOpacity] = useState(35);
  const [grid, setGrid] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [playIndex, setPlayIndex] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState(null);
  const [help, setHelp] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [draggedId, setDraggedId] = useState(null);
  const inputRef = useRef(null);
  const canvasRef = useRef(null);
  const workerRef = useRef(null);
  const photoUrls = useRef(new Set());
  const drag = useRef(null);
  const importGeneration = useRef(0);
  const selected = frames.find((frame) => frame.id === selectedId) || frames[0];
  const selectedIndex = Math.max(0, frames.findIndex((frame) => frame.id === selected?.id));
  const sequence = frameSequence(frames.length, pingPong);
  const currentIndex = sequence[playIndex % Math.max(1, sequence.length)] || 0;
  const size = canvasSize(frames[0], aspect);
  const cropSize = croppedSize(size, crop);
  const output = exportSize(cropSize, resolution);
  const stageSize = tab === 'preview' ? cropSize : size;

  useEffect(() => {
    let active = true;
    const source = `${import.meta.env.BASE_URL}alpine.jpg`;
    loadImage(source).then((image) => {
      if (!active) return;
      const sample = [-9, -3, 3, 9].map((x, index) => makeFrame(image, `Lakeside_${pad(index + 1)}.jpg`, source, { x, y: index % 2 ? 1 : -1, scale: 1.04 }));
      // Never replace an upload that finishes while the sample is loading.
      if (history.getSnapshot().value.frames.length) return;
      history.reset({ ...initialProject, frames: sample });
      setSelectedId(sample[0].id);
    }).catch(() => { if (active) history.reset({ ...initialProject, isDemo: false }); });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    for (const url of photoUrls.current) URL.revokeObjectURL(url);
    workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timeout);
  }, [notice]);

  useEffect(() => { setPlayIndex(0); }, [frames.length, pingPong]);

  useEffect(() => {
    const endGesture = () => history.endGesture();
    window.addEventListener('pointerup', endGesture);
    window.addEventListener('pointercancel', endGesture);
    return () => { window.removeEventListener('pointerup', endGesture); window.removeEventListener('pointercancel', endGesture); };
  }, [history]);

  useEffect(() => {
    const card = document.querySelector('.frame-card.selected');
    const strip = document.querySelector('.filmstrip');
    if (!card || !strip) return;
    const cardBox = card.getBoundingClientRect();
    const stripBox = strip.getBoundingClientRect();
    if (cardBox.left < stripBox.left) strip.scrollLeft -= stripBox.left - cardBox.left;
    else if (cardBox.right > stripBox.right) strip.scrollLeft += cardBox.right - stripBox.right;
  }, [selected?.id]);

  useEffect(() => {
    if (!playing || sequence.length < 2) return;
    const timer = setTimeout(() => {
      if (playIndex >= sequence.length - 1 && !loop) setPlaying(false);
      else setPlayIndex((playIndex + 1) % sequence.length);
    }, delay);
    return () => clearTimeout(timer);
  }, [playing, delay, sequence.length, loop, playIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = stageSize.width;
    canvas.height = stageSize.height;
    const context = canvas.getContext('2d');
    if (tab === 'preview') {
      renderCroppedFrame(context, frames[currentIndex], stageSize.width, stageSize.height, size, crop);
      return;
    }
    if (tab === 'crop') {
      renderFrame(context, frames[currentIndex], size.width, size.height);
      return;
    }
    renderFrame(context, selected, size.width, size.height);
    if (onion && frames.length > 1 && selectedIndex !== 0) {
      drawFrame(context, frames[0], size.width, size.height, opacity / 100);
    }
  }, [frames, selected, selectedIndex, size.width, size.height, stageSize.width, stageSize.height, crop, tab, onion, opacity, currentIndex]);

  const updateSelected = useCallback((changes, group = null) => {
    history.update((state) => ({ frames: state.frames.map((frame) => frame.id === selected?.id ? { ...frame, ...(typeof changes === 'function' ? changes(frame) : changes) } : frame) }), group);
  }, [selected?.id, history]);

  useEffect(() => {
    const onKey = (event) => {
      const editingText = event.target.isContentEditable || event.target.tagName === 'TEXTAREA' || (event.target.tagName === 'INPUT' && ['text', 'search', 'url', 'email', 'password'].includes(event.target.type));
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !editingText && !help) {
        if (event.key.toLowerCase() === 'z') {
          event.preventDefault();
          if (event.shiftKey) history.redo(); else history.undo();
          return;
        }
        if (event.ctrlKey && event.key.toLowerCase() === 'y') { event.preventDefault(); history.redo(); return; }
      }
      if (help) { if (event.key === 'Escape') setHelp(false); return; }
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === 'Space' && event.target.tagName !== 'BUTTON') { event.preventDefault(); setPlaying((value) => !value); }
      const step = event.shiftKey ? 10 : 1;
      const offsets = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (offsets[event.key] && selected && tab === 'align') {
        event.preventDefault();
        const [x, y] = offsets[event.key];
        updateSelected((frame) => ({ x: frame.x + x, y: frame.y + y }), `nudge-${selected.id}`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, tab, updateSelected, help, history]);

  const importFiles = async (fileList) => {
    const files = [...fileList].filter((file) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name));
    if (!files.length) { setNotice({ type: 'error', text: 'Choose a JPG, PNG, WebP, or AVIF photograph.' }); return; }
    const generation = ++importGeneration.current;
    setLoading(true);
    const loaded = await Promise.allSettled(files.map(async (file) => {
      const source = URL.createObjectURL(file);
      photoUrls.current.add(source);
      try { return makeFrame(await loadImage(source), file.name, source); }
      catch (error) { URL.revokeObjectURL(source); photoUrls.current.delete(source); throw error; }
    }));
    if (generation !== importGeneration.current) return;
    const added = loaded.filter((item) => item.status === 'fulfilled').map((item) => item.value);
    if (added.length) {
      history.update((state) => ({ frames: state.isDemo ? added : [...state.frames, ...added], isDemo: false, ...(state.isDemo ? { crop: fullCrop } : {}) }));
      setSelectedId(added[0].id);
      setTab('align');
      setPlayIndex(0);
      setPlaying(true);
    }
    const failed = loaded.length - added.length;
    if (failed) setNotice({ type: 'error', text: `${failed} ${failed === 1 ? 'photo could' : 'photos could'} not be opened. Use JPG, PNG, WebP, or AVIF files.` });
    else setNotice({ text: `${added.length} ${added.length === 1 ? 'photo' : 'photos'} added. Select a frame and drag to align.` });
    setLoading(false);
  };

  const removeFrame = (id) => {
    const remaining = frames.filter((frame) => frame.id !== id);
    // Retain object URLs until unmount so undo can restore removed photographs.
    setFrames(remaining);
    if (selectedId === id) setSelectedId(remaining[Math.min(selectedIndex, remaining.length - 1)]?.id || null);
  };

  const reorder = (targetId) => {
    if (!draggedId || draggedId === targetId) return;
    setFrames((previous) => {
      const next = [...previous];
      const from = next.findIndex((frame) => frame.id === draggedId);
      const to = next.findIndex((frame) => frame.id === targetId);
      if (from === -1 || to === -1) return previous;
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
    setDraggedId(null);
  };

  const moveSelected = (direction) => {
    const next = [...frames];
    const target = selectedIndex + direction;
    if (target < 0 || target >= next.length) return;
    [next[selectedIndex], next[target]] = [next[target], next[selectedIndex]];
    setFrames(next);
  };

  const startDrag = (event) => {
    if (tab !== 'align' || !selected) return;
    event.preventDefault();
    history.beginGesture();
    event.currentTarget.setPointerCapture(event.pointerId);
    const width = event.currentTarget.getBoundingClientRect().width;
    drag.current = { clientX: event.clientX, clientY: event.clientY, x: selected.x, y: selected.y, ratio: 1200 / width };
  };

  const moveDrag = (event) => {
    if (!drag.current) return;
    const start = drag.current;
    updateSelected({ x: Math.round(start.x + (event.clientX - start.clientX) * start.ratio), y: Math.round(start.y + (event.clientY - start.clientY) * start.ratio) });
  };

  const togglePlaying = () => {
    if (!playing && playIndex >= sequence.length - 1) setPlayIndex(0);
    setPlaying(!playing);
  };

  const exportGif = async () => {
    if (frames.length < 2 || exporting) return;
    setExporting(true);
    setProgress(0);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = output.width;
      canvas.height = output.height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const worker = new Worker(new URL('./gif.worker.js', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      let index = 0;
      worker.onmessage = ({ data }) => {
        if (data.type === 'ready') {
          try {
            renderCroppedFrame(context, frames[sequence[index++]], output.width, output.height, size, crop);
            const rgba = context.getImageData(0, 0, output.width, output.height).data.buffer;
            worker.postMessage({ type: 'frame', rgba }, [rgba]);
          } catch {
            worker.terminate();
            workerRef.current = null;
            setExporting(false);
            setNotice({ type: 'error', text: 'A frame could not be processed. Try a smaller export size.' });
          }
        }
        if (data.type === 'progress') setProgress(data.value);
        if (data.type === 'done') {
          const blob = new Blob([data.bytes], { type: 'image/gif' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `wigglegram-${output.width}x${output.height}.gif`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          setNotice({ text: `Your wigglegram is ready. ${(blob.size / 1024 / 1024).toFixed(1)} MB of little movements.` });
          worker.terminate();
          workerRef.current = null;
          setExporting(false);
        }
        if (data.type === 'error') {
          console.error('GIF encoding failed:', data.message);
          worker.terminate();
          workerRef.current = null;
          setExporting(false);
          setNotice({ type: 'error', text: 'The GIF could not be exported. Try a smaller export size.' });
        }
      };
      worker.onerror = (error) => {
        console.error('GIF worker failed:', error.message);
        worker.terminate();
        workerRef.current = null;
        setExporting(false);
        setNotice({ type: 'error', text: 'The GIF could not be exported. Please try again.' });
      };
      worker.postMessage({ type: 'start', width: output.width, height: output.height, delay, repeat: loop, total: sequence.length });
    } catch {
      setExporting(false);
      setNotice({ type: 'error', text: 'The GIF could not be exported. Try fewer frames or a smaller export size.' });
    }
  };

  return (
    <div className="app">
      <input ref={inputRef} type="file" accept="image/*" multiple className="file-input" aria-label="Upload photographs" onChange={(event) => { importFiles(event.target.files); event.target.value = ''; }} />
      <main className="editor-column" aria-label="Wigglegram studio">
            <section className="editor" aria-label="Photo alignment editor">
              <div className="editor-header">
                <div className="editor-tabs" role="tablist" aria-label="Editor mode">
                  <button role="tab" aria-selected={tab === 'align'} className={tab === 'align' ? 'selected' : ''} onClick={() => setTab('align')}><Layers2 size={15} /> Align frames</button>
                  <button role="tab" aria-selected={tab === 'crop'} className={tab === 'crop' ? 'selected' : ''} onClick={() => { setTab('crop'); setPlaying(true); }} disabled={!frames.length}><Crop size={14} /> Crop{hasCrop && <span className="crop-active-dot" />}</button>
                  <button role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'selected' : ''} onClick={() => { setTab('preview'); setPlaying(true); }}><Play size={14} /> Preview</button>
                </div>
                <div className="editor-header-actions">
                  <div className="history-buttons"><IconButton label="Undo (⌘Z / Ctrl+Z)" disabled={!canUndo} onClick={() => history.undo()}><Undo2 size={15} /></IconButton><IconButton label="Redo (⌘⇧Z / Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => history.redo()}><Redo2 size={15} /></IconButton></div>
                  <span className="canvas-dimensions">{cropSize.width} × {cropSize.height}</span>
                  <IconButton label="Toggle alignment grid" active={grid} onClick={() => setGrid(!grid)}><Grid2X2 size={16} /></IconButton>
                  <IconButton label="How it works" onClick={() => setHelp(true)}><CircleHelp size={16} /></IconButton>
                </div>
              </div>

              <div className={`editor-body ${tab === 'preview' ? 'show-preview-settings' : ''}`} role="tabpanel" aria-label={tab === 'align' ? 'Align frames' : tab === 'crop' ? 'Crop' : 'Preview'}>
              <div className={`stage ${dragOver ? 'drag-over' : ''}`} onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragOver(true); } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false); }} onDrop={(event) => { event.preventDefault(); setDragOver(false); if (event.dataTransfer.files.length) importFiles(event.dataTransfer.files); }}>
                {frames.length ? <>
                  <div className="stage-topline"><span className="stage-label"><span className="status-dot" />{tab === 'align' ? `FRAME ${pad(selectedIndex + 1)}` : 'LIVE PREVIEW'}</span>{isDemo && <span className="sample-label">SAMPLE PROJECT</span>}</div>
                  <div className={`canvas-wrap ${tab === 'align' ? 'aligning' : ''} ${tab === 'crop' ? 'cropping' : ''}`} style={{ aspectRatio: `${stageSize.width}/${stageSize.height}`, '--canvas-ratio': stageSize.width / stageSize.height }}>
                    <canvas ref={canvasRef} aria-label={tab === 'align' ? `Alignment canvas, frame ${selectedIndex + 1}. Drag to move the photograph.` : 'Animated wigglegram preview'} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; history.endGesture(); }} onPointerCancel={() => { drag.current = null; history.endGesture(); }} />
                    {grid && <div className="alignment-grid"><i /><i /><i /><i /></div>}
                    {tab === 'align' && <div className="canvas-corners"><i /><i /><i /><i /></div>}
                    {tab === 'crop' && <CropOverlay crop={crop} onChange={setCrop} onStart={() => history.beginGesture()} onEnd={() => history.endGesture()} />}
                    {tab === 'align' && hasCrop && <div className="alignment-crop-outline" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` }} />}
                  </div>
                  {tab !== 'align' && <div className="stage-playback"><button aria-label={playing ? 'Pause live preview' : 'Play live preview'} onClick={togglePlaying}>{playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}</button><span>{pad(currentIndex + 1)} <i>/ {pad(frames.length)}</i></span></div>}
                  <div className="stage-hint">{tab === 'align' ? <><Move size={13} /><span>Drag to align <b>·</b> Arrow keys to nudge <b>·</b> Shift for 10px</span></> : tab === 'crop' ? <><Crop size={13} /><span>Drag the edges to crop <b>·</b> Drag inside to reposition <b>·</b> Applied to every frame</span></> : <><span className="live-dot" />{pingPong ? 'Back and forth. Just like that.' : 'One frame after another.'}</>}</div>
                </> : <button className="empty-state" onClick={() => inputRef.current?.click()}><span className="empty-icon"><ImagePlus size={30} /></span><h2>Every wiggle starts with a few photos.</h2><p>Drop your shots here, or click to browse.</p><span className="empty-formats">JPG, PNG, WEBP, AVIF</span></button>}
                {dragOver && <div className="drop-overlay"><Upload size={34} /><strong>Drop your photos here</strong></div>}
              </div>

              {tab === 'preview' && <aside className="preview-settings" aria-label="GIF settings and download">
            <div className="settings-section timing-section">
              <div className="field-heading"><label htmlFor="frame-time">Frame duration</label><div className="number-with-unit"><NumberInput id="frame-time" min={20} max={2000} step={10} value={delay} onChange={setDelay} /><span>ms</span></div></div>
              <input className="timing-slider" aria-label="Frame duration slider" type="range" min="40" max="500" step="10" value={Math.min(delay, 500)} onPointerDown={() => history.beginGesture()} onChange={(event) => setDelay(Number(event.target.value))} style={{ '--range-progress': `${Math.max(0, (delay - 40) / 460 * 100)}%` }} />
              <div className="range-labels"><span>Faster</span><span>Slower</span></div>
            </div>

            <div className="settings-section playback-section">
              <label className="section-label">Playback</label>
              <div className="segmented-control"><button className={pingPong ? 'selected' : ''} onClick={() => setPingPong(true)}><ArrowLeftRight size={14} />Ping-pong</button><button className={!pingPong ? 'selected' : ''} onClick={() => setPingPong(false)}><ArrowRight size={14} />Forward</button></div>
              <div className="sequence" aria-label="Playback sequence">{sequence.slice(0, 12).map((value, index) => <span className={index === playIndex % Math.max(1, sequence.length) ? 'current' : ''} key={index}>{value + 1}{index < Math.min(sequence.length, 12) - 1 && <i>›</i>}</span>)}{sequence.length > 12 && <span>…</span>}{!frames.length && <span>Add photos to build your sequence</span>}</div>
              <div className="loop-row"><div><label>Loop forever</label></div><Toggle checked={loop} onChange={(value) => { setLoop(value); if (value) setPlaying(true); }} label="Loop animation forever" /></div>
            </div>

            <div className="settings-section export-section">
              <div className="export-heading"><h2>Export GIF</h2><Settings2 size={14} /></div>
              <div className="select-row"><label htmlFor="aspect">Canvas ratio</label><div className="select-wrap"><select id="aspect" value={aspect} onChange={(event) => history.update({ aspect: event.target.value, crop: fullCrop })}><option value="original">Original</option><option value="1">Square · 1:1</option><option value="1.3333333333">Classic · 4:3</option><option value="1.7777777778">Wide · 16:9</option><option value="0.8">Portrait · 4:5</option><option value="0.5625">Story · 9:16</option></select><ChevronDown size={12} /></div></div>
              <div className="select-row"><label htmlFor="resolution">Export size</label><div className="select-wrap"><select id="resolution" value={resolution} onChange={(event) => setResolution(Number(event.target.value))}><option value="480">Small · 480px</option><option value="800">Medium · 800px</option><option value="1200">Large · 1200px</option></select><ChevronDown size={12} /></div></div>
              <button className="button export-button" disabled={frames.length < 2 || exporting} onClick={exportGif}>{exporting ? <span className="spinner" /> : <ArrowDownToLine size={17} />}{exporting ? `Making your GIF… ${progress}%` : 'Export wigglegram'}{!exporting && <span>GIF</span>}</button>
              <div className="export-details">{frames.length < 2 ? 'Add at least 2 photos to make a wigglegram.' : `${output.width} × ${output.height} px`} {frames.length >= 2 && <><i>·</i>{(sequence.length * delay / 1000).toFixed(2).replace(/0$/, '')}s {loop ? 'loop' : 'animation'}<i>·</i>No watermark</>}</div>
            </div>
              </aside>}
              </div>

              {tab === 'crop' ? <div className="alignment-toolbar crop-toolbar"><Crop size={16} /><span className="crop-toolbar-label">Crop your moving preview</span><button className="reset-button" onClick={() => setCrop(fullCrop)} disabled={!hasCrop}><RotateCcw size={14} /> Reset crop</button><button className="crop-done" onClick={() => setTab('preview')}><Check size={14} />Done</button></div> : tab === 'align' ? <div className="alignment-toolbar">
                <div className="rotation-tools"><IconButton label="Rotate selected frame 90 degrees counterclockwise" disabled={!selected || tab !== 'align'} onClick={() => updateSelected((frame) => ({ rotation: (frame.rotation + 270) % 360 }))}><RotateCcw size={16} /></IconButton><IconButton label="Rotate selected frame 90 degrees clockwise" disabled={!selected || tab !== 'align'} onClick={() => updateSelected((frame) => ({ rotation: (frame.rotation + 90) % 360 }))}><RotateCw size={16} /></IconButton><span className="rotation-value">{selected?.rotation || 0}°</span></div>
                <div className="toolbar-divider" />
                <div className="scale-control"><label htmlFor="scale">Scale</label><input id="scale" type="range" min="50" max="200" value={Math.round((selected?.scale || 1) * 100)} disabled={!selected || tab !== 'align'} onPointerDown={() => history.beginGesture()} onChange={(event) => updateSelected({ scale: Number(event.target.value) / 100 }, 'scale')} /><span>{Math.round((selected?.scale || 1) * 100)}<small>%</small></span></div>
                <button className="reset-button" aria-label="Reset frame" disabled={!selected || tab !== 'align'} onClick={() => updateSelected({ rotation: 0, scale: 1, x: 0, y: 0 })}><Focus size={15} /><span>Reset frame</span></button>
              </div> : null}
              {tab === 'crop' ? <div className="alignment-options crop-options"><span>Selected area</span><label>Width <NumberInput aria-label="Crop width percent" min={5} max={100} value={Math.round(crop.width * 100)} onChange={(value) => { const width = value / 100; history.update({ crop: { ...crop, x: Math.min(crop.x, 1 - width), width } }, 'crop-width'); }} />%</label><label>Height <NumberInput aria-label="Crop height percent" min={5} max={100} value={Math.round(crop.height * 100)} onChange={(value) => { const height = value / 100; history.update({ crop: { ...crop, y: Math.min(crop.y, 1 - height), height } }, 'crop-height'); }} />%</label><span className="crop-output">{output.width} × {output.height} px</span></div> : tab === 'align' ? <div className="alignment-options"><div className="onion-control"><Layers2 size={14} /><span>Onion skin</span><Toggle label="Show first frame as onion skin reference" checked={onion} onChange={setOnion} /><input type="range" aria-label="Onion skin opacity" min="0" max="100" value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} disabled={!onion} /><span className="opacity-value">{opacity}%</span></div><span className="position-readout">X <b>{selected?.x || 0}</b><i />Y <b>{selected?.y || 0}</b></span></div> : null}
            </section>

            <section className="frames-panel" aria-label="Photograph frames">
              <div className="frames-heading"><h2>Your frames <span>{frames.length}</span></h2><div className="frame-order-controls"><button className="add-photos-button" onClick={() => inputRef.current?.click()} disabled={loading}><Plus size={14} />{loading ? 'Opening…' : 'Add photos'}</button><span><GripVertical size={13} /> Drag to reorder</span><IconButton label="Move selected frame earlier" disabled={selectedIndex === 0 || !selected} onClick={() => moveSelected(-1)}><ArrowLeft size={14} /></IconButton><IconButton label="Move selected frame later" disabled={selectedIndex >= frames.length - 1 || !selected} onClick={() => moveSelected(1)}><ArrowRight size={14} /></IconButton></div></div>
              <div className="filmstrip">
                {frames.map((frame, index) => <div key={frame.id} className={`frame-card ${selected?.id === frame.id ? 'selected' : ''} ${draggedId === frame.id ? 'dragging' : ''}`} draggable onDragStart={(event) => { setDraggedId(frame.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', frame.id); }} onDragEnd={() => setDraggedId(null)} onDragOver={(event) => { if (draggedId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }} onDrop={(event) => { event.preventDefault(); reorder(frame.id); }}>
                  <button className="frame-select" aria-label={`Select frame ${index + 1}: ${frame.name}`} aria-pressed={selected?.id === frame.id} onClick={() => { setSelectedId(frame.id); setTab('align'); }}><span className="frame-image"><img src={frame.source} alt="" style={{ transform: `rotate(${frame.rotation}deg) scale(${frame.scale})` }} draggable="false" /><span className="frame-number">{pad(index + 1)}</span>{selected?.id === frame.id && <span className="frame-check"><Check size={11} strokeWidth={3} /></span>}</span><span className="frame-filename">{frame.name}</span></button>
                  <button className="remove-frame" title={`Remove frame ${index + 1}`} aria-label={`Remove frame ${index + 1}`} onClick={() => removeFrame(frame.id)}><X size={11} /></button>
                </div>)}
                <button className="add-frame" onClick={() => inputRef.current?.click()} disabled={loading}><Plus size={21} /><span>Add photos</span></button>
              </div>
            </section>

      </main>

      {notice && <div className={`toast ${notice.type === 'error' ? 'error' : ''}`} role="status">{notice.type === 'error' ? <CircleHelp size={18} /> : <CheckCheck size={18} />}<span>{notice.text}</span><button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={15} /></button></div>}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}

function HelpDialog({ onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  return <dialog ref={dialog} className="help-dialog" onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="help-content"><button className="help-close icon-button" aria-label="Close help" onClick={onClose}><X size={20} /></button><span className="eyebrow">A SMALL GUIDE TO SMALL MOVEMENTS</span><h2>Find the wiggle.</h2><p>A wigglegram flips between nearby views of the same scene. Your brain fills in a little depth.</p><div className="help-steps"><div><span>01</span><section><h3>Start with a few photos</h3><p>Move your camera sideways between shots and keep your subject still. Add as many frames as you like, then drag the thumbnails to reorder them. Uploading your photos replaces the sample project.</p></section></div><div><span>02</span><section><h3>Pick a point. Line it up.</h3><p>Select each frame and drag the photo until your subject lines up. Onion skin shows the first frame as a reference. Rotate in 90° steps, scale, or use the arrow keys to nudge. Hold Shift to move 10 pixels.</p></section></div><div><span>03</span><section><h3>Give it a little back and forth</h3><p>Open Preview to adjust the frame duration and looping. Ping-pong plays 1, 2, 3, 4, 3, 2, then starts over without repeating the endpoints. Export your GIF when it looks right.</p></section></div></div><div className="help-tip"><Crop size={18} /><p>Open Crop to resize and move the crop rectangle while the animation plays. Use Command+Z to undo, and Command+Shift+Z to redo. GIF timing, looping, and download are in the Preview tab.</p></div><button className="button button-dark" onClick={onClose}>Let's make a wigglegram <ArrowRight size={16} /></button><p className="photo-credit">Sample photo by Luca Bravo on <a href="https://unsplash.com/photos/body-of-water-near-mountain-during-daytime-zAjdgNXsMeg" target="_blank" rel="noreferrer">Unsplash ↗</a>. Sample frames demonstrate movement using a single photograph.</p></div></dialog>;
}

export default App;
