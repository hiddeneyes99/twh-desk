import { useEffect, useRef, useState } from 'react';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string;
  aspectRatio: number; // e.g. 4 for 1600x400 banner, 1 for 256x256 icon
  outputWidth: number;
  outputHeight: number;
  title?: string;
  onCancel: () => void;
  onApply: (croppedUrl: string) => void;
}

export function ImageCropModal({
  open,
  imageSrc,
  aspectRatio,
  outputWidth,
  outputHeight,
  title = 'Crop & Frame Image',
  onCancel,
  onApply,
}: ImageCropModalProps) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draggingRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError(null);
  }, [open, imageSrc]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open || !imageSrc) return null;

  const frameWidth = aspectRatio >= 2 ? 520 : 260;
  const frameHeight = Math.round(frameWidth / aspectRatio);

  // Base scale so image covers the crop frame at zoom === 1
  const coverScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(frameWidth / naturalSize.w, frameHeight / naturalSize.h)
      : 1;
  const effectiveScale = coverScale * zoom;
  const dispW = naturalSize.w * effectiveScale;
  const dispH = naturalSize.h * effectiveScale;

  const clampOffset = (x: number, y: number, scale = effectiveScale) => {
    const w = naturalSize.w * scale;
    const h = naturalSize.h * scale;
    const maxX = Math.max(0, (w - frameWidth) / 2);
    const maxY = Math.max(0, (h - frameHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || naturalSize.w === 0 || naturalSize.h === 0) return;

    setSaving(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable.');

      // Map crop frame center/bounds back into natural image coordinates
      const imgLeftInFrame = (frameWidth - dispW) / 2 + offset.x;
      const imgTopInFrame = (frameHeight - dispH) / 2 + offset.y;

      const sx = Math.max(0, -imgLeftInFrame / effectiveScale);
      const sy = Math.max(0, -imgTopInFrame / effectiveScale);
      const sWidth = Math.min(naturalSize.w - sx, frameWidth / effectiveScale);
      const sHeight = Math.min(naturalSize.h - sy, frameHeight / effectiveScale);

      ctx.drawImage(
        img,
        sx,
        sy,
        sWidth,
        sHeight,
        0,
        0,
        outputWidth,
        outputHeight
      );

      const dataUrl = canvas.toDataURL('image/png');
      const savedUrl = await window.twhDesk?.saveCroppedProjectImage(dataUrl);
      onApply(savedUrl ?? dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not export cropped image (external CORS restriction).'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="animate-modal-enter w-full max-w-xl rounded-xl border border-outline bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-xl text-secondary"
              aria-hidden="true"
            >
              crop
            </span>
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">
                {title}
              </h3>
              <p className="font-mono text-[11px] text-on-surface-variant">
                Drag image to reposition · Output {outputWidth} × {outputHeight} px
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close cropper"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {error && (
          <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
            {error}
          </div>
        )}

        {/* Interactive Crop Viewport */}
        <div className="flex flex-col items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-4">
          <div
            ref={frameRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              draggingRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: offset.x,
                origY: offset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              const dx = e.clientX - draggingRef.current.startX;
              const dy = e.clientY - draggingRef.current.startY;
              setOffset(
                clampOffset(
                  draggingRef.current.origX + dx,
                  draggingRef.current.origY + dy
                )
              );
            }}
            onPointerUp={() => {
              draggingRef.current = null;
            }}
            onWheel={(e) => {
              e.preventDefault();
              const nextZoom = Math.max(
                1,
                Math.min(3, Number((zoom + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2)))
              );
              setZoom(nextZoom);
              setOffset((prev) =>
                clampOffset(prev.x, prev.y, coverScale * nextZoom)
              );
            }}
            className="relative overflow-hidden rounded-lg border-2 border-secondary shadow-lg cursor-grab active:cursor-grabbing select-none bg-black/40"
            style={{
              width: `${frameWidth}px`,
              maxWidth: '100%',
              height: `${frameHeight}px`,
            }}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              crossOrigin="anonymous"
              draggable={false}
              onLoad={(e) => {
                setNaturalSize({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                });
                setOffset({ x: 0, y: 0 });
              }}
              className="pointer-events-none max-w-none select-none"
              style={{
                width: dispW > 0 ? `${dispW}px` : '100%',
                height: dispH > 0 ? `${dispH}px` : '100%',
                transform: `translate(${(frameWidth - dispW) / 2 + offset.x}px, ${
                  (frameHeight - dispH) / 2 + offset.y
                }px)`,
              }}
            />

            {/* Subtle Rule-of-Thirds Grid */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/15" />
              ))}
            </div>
          </div>

          <div className="flex w-full items-center gap-3">
            <span className="material-symbols-outlined text-base text-on-surface-variant">
              zoom_out
            </span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => {
                const nextZoom = Number(e.target.value);
                setZoom(nextZoom);
                setOffset((prev) =>
                  clampOffset(prev.x, prev.y, coverScale * nextZoom)
                );
              }}
              aria-label="Zoom"
              className="flex-1 accent-primary cursor-pointer"
            />
            <span className="material-symbols-outlined text-base text-on-surface-variant">
              zoom_in
            </span>
            <span className="w-12 text-right font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {zoom.toFixed(1)}x
            </span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
            >
              Reset
            </button>
          </div>
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm border-t border-outline-variant pt-gutter-sm">
          <button
            type="button"
            onClick={onCancel}
            className="twh-btn twh-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || naturalSize.w === 0}
            onClick={() => void handleApply()}
            className="twh-btn twh-btn-primary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              check
            </span>
            <span>{saving ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
