import { useEffect, useRef, useState } from 'react';
import { fileToDataUrl, validateImage } from './ReplyModal';
import { X, Upload, Brush, Undo2, Trash2, PaintBucket, Eraser } from 'lucide-react';

const PALETTE = ['#0B0D11', '#131720', '#3B82F6', '#6366F1', '#22c55e', '#eab308', '#ef4444', '#a855f7', '#f97316', '#ffffff'];

interface Props {
  initialImage: string | null;
  initialDarken: number;
  onSave: (image: string, darken: number) => Promise<void>;
  onClose: () => void;
}

export function CoverEditor({ initialImage, initialDarken, onSave, onClose }: Props) {
  const [tab, setTab] = useState<'upload' | 'draw'>('upload');
  const [uploadImg, setUploadImg] = useState<string | null>(initialImage);
  const [darken, setDarken] = useState(initialDarken);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // canvas state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState('#3B82F6');
  const [brush, setBrush] = useState(6);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const history = useRef<ImageData[]>([]);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || tab !== 'draw') return;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#131720';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    history.current = [];
    if (initialImage) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        history.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
      };
      img.src = initialImage;
    }
  }, [tab, initialImage]);

  const pos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasRef.current!.width,
      y: ((e.clientY - rect.top) / rect.height) * canvasRef.current!.height,
    };
  };

  const startDraw = (e: React.PointerEvent) => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    history.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (history.current.length > 20) history.current.shift();
    drawing.current = true;
    last.current = pos(e);
    setHasDrawn(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const moveDraw = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = pos(e);
    ctx.strokeStyle = tool === 'eraser' ? (ctx.fillStyle = pickBg()) : color;
    if (tool === 'eraser') ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--card') || '#131720';
    ctx.lineWidth = brush;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.current!.x, last.current!.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const pickBg = () => '#131720';

  const endDraw = () => { drawing.current = false; last.current = null; };

  const fillBg = () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    history.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(true);
  };

  const undo = () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const prev = history.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
    else { ctx.fillStyle = pickBg(); ctx.fillRect(0, 0, canvas.width, canvas.height); }
  };

  const clear = () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    history.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    ctx.fillStyle = pickBg();
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const save = async () => {
    setBusy(true);
    setError('');
    let image = initialImage;
    if (tab === 'draw') {
      if (!hasDrawn && !initialImage) {
        setError('Нарисуйте что-нибудь или загрузите изображение');
        setBusy(false);
        return;
      }
      image = canvasRef.current!.toDataURL('image/png');
    } else if (uploadImg) {
      image = uploadImg;
    }
    if (!image) {
      setError('Выберите изображение или нарисуйте обложку');
      setBusy(false);
      return;
    }
    await onSave(image, darken);
    setBusy(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-md p-5 sm:rounded-[22px] rounded-b-none my-0 sm:my-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-main">Обложка профиля</h3>
          <button onClick={onClose} className="text-dim hover:text-main"><X size={18} /></button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-sm font-medium transition-all ${tab === 'upload' ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-dim'}`}
            onClick={() => setTab('upload')}
          >
            <Upload size={14} /> Загрузить
          </button>
          <button
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-sm font-medium transition-all ${tab === 'draw' ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-dim'}`}
            onClick={() => setTab('draw')}
          >
            <Brush size={14} /> Нарисовать
          </button>
        </div>

        {tab === 'upload' ? (
          <div className="space-y-3">
            <label className="block border border-dashed border-soft rounded-2xl p-6 text-center cursor-pointer hover:border-accent transition-colors">
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const err = validateImage(f, ['image/jpeg', 'image/png', 'image/webp']);
                  if (err) { setError(err); return; }
                  setError('');
                  setUploadImg(await fileToDataUrl(f));
                }} />
              {uploadImg ? (
                <img src={uploadImg} alt="" className="rounded-xl max-h-36 mx-auto" />
              ) : (
                <span className="text-sm text-dim">Нажмите, чтобы выбрать фото<br />(jpg, png, webp до 4 МБ)</span>
              )}
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <canvas
              ref={canvasRef}
              width={640}
              height={160}
              className="w-full rounded-xl touch-none cursor-crosshair border border-soft"
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              {PALETTE.map((c) => (
                <button key={c} className="w-6 h-6 rounded-full border transition-transform hover:scale-110"
                  style={{ background: c, borderColor: color === c ? 'var(--accent)' : 'var(--border)', borderWidth: 2 }}
                  onClick={() => { setColor(c); setTool('brush'); }} />
              ))}
              <input type="color" value={color} onChange={(e) => { setColor(e.target.value); setTool('brush'); }}
                className="w-6 h-6 rounded-full overflow-hidden cursor-pointer bg-transparent" title="Произвольный цвет" />
            </div>
            <div className="flex items-center gap-3">
              <Brush size={15} className="text-dim shrink-0" />
              <input type="range" min={2} max={30} value={brush} onChange={(e) => setBrush(+e.target.value)} className="flex-1 accent-blue-500" />
              <span className="text-xs text-dim w-6">{brush}</span>
            </div>
            <div className="flex gap-2">
              <button className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-medium transition-all ${tool === 'brush' ? 'border-accent text-accent' : 'border-soft text-dim'}`} onClick={() => setTool('brush')}>
                <Brush size={13} /> Кисть
              </button>
              <button className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-medium transition-all ${tool === 'eraser' ? 'border-accent text-accent' : 'border-soft text-dim'}`} onClick={() => setTool('eraser')}>
                <Eraser size={13} /> Ластик
              </button>
              <button className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-soft text-dim hover:text-main text-xs font-medium" onClick={fillBg}>
                <PaintBucket size={13} /> Заливка
              </button>
              <button className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-soft text-dim hover:text-main text-xs" onClick={undo} title="Отменить шаг">
                <Undo2 size={13} />
              </button>
              <button className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-soft text-red-400 hover:text-red-300 text-xs" onClick={clear} title="Очистить">
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 mt-4">
          <span className="text-xs text-dim shrink-0">Затемнение</span>
          <input type="range" min={0} max={70} value={darken} onChange={(e) => setDarken(+e.target.value)} className="flex-1 accent-blue-500" />
          <span className="text-xs text-dim w-8">{darken}%</span>
        </div>

        {error && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2 mt-3">{error}</div>}

        <button className="btn-accent w-full py-2.5 text-sm mt-4" disabled={busy} onClick={save}>
          {busy ? 'Сохраняем…' : 'Сохранить обложку'}
        </button>
      </div>
    </div>
  );
}
