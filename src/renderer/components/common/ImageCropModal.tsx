import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string;
  aspectRatio: number; // e.g. 4 for 1600x400 banner, 1 for 256x256 icon
  outputWidth: number;
  outputHeight: number;
  title?: string;
  previewLabel?: string;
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
  previewLabel = 'Project Preview',
  onCancel,
  onApply,
}: ImageCropModalProps) {
  const [resolvedSrc, setResolvedSrc] = useState('');
  const [loadingImg, setLoadingImg] = useState(false);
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
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!open || !imageSrc) return;
    let cancelled = false;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ w: 0, h: 0 });
    setError(null);

    if (imageSrc.startsWith('data:') || imageSrc.startsWith('blob:')) {
      setResolvedSrc(imageSrc);
      setLoadingImg(false);
      return;
    }

    setLoadingImg(true);
    setResolvedSrc('');
    void (window.twhDesk?.loadImageForCrop(imageSrc) ?? Promise.resolve(imageSrc))
      .then((dataUrl) => {
        if (!cancelled) {
          setResolvedSrc(dataUrl);
          setLoadingImg(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to load image for cropping.'
          );
          setLoadingImg(false);
        }
      });

    return () => {
      cancelled = true;
    };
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

  const frameWidth = aspectRatio >= 2 ? 520 : 240;
  const frameHeight = Math.round(frameWidth / aspectRatio);

  const coverScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(frameWidth / naturalSize.w, frameHeight / naturalSize.h)
      : 1;
  const effectiveScale = coverScale * zoom;
  const dispW = naturalSize.w * effectiveScale;
  const dispH = naturalSize.h * effectiveScale;

  const imgX = (frameWidth - dispW) / 2 + offset.x;
  const imgY = (frameHeight - dispH) / 2 + offset.y;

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

      const sx = Math.max(0, -imgX / effectiveScale);
      const sy = Math.max(0, -imgY / effectiveScale);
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
          : 'Could not export cropped image.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Live preview scale factor
  const previewBannerW = 360;
  const previewBannerH = Math.round(previewBannerW / aspectRatio);
  const bannerRatio = previewBannerW / frameWidth;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[75] overflow-y-auto flex bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="animate-modal-enter m-auto w-full max-w-2xl max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl flex flex-col overflow-hidden">
        <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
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
                Drag image to reposition · Scroll or slide to zoom · Output {outputWidth} × {outputHeight} px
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

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col gap-gutter-md">
          {error && (
          <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
            {error}
          </div>
        )}

        {/* Interactive Crop Viewport */}
        <div className="flex flex-col items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-4">
          <div
            onPointerDown={(e) => {
              if (!resolvedSrc || naturalSize.w === 0) return;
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
              if (!resolvedSrc || naturalSize.w === 0) return;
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
            className="relative overflow-hidden rounded-lg border-2 border-secondary shadow-lg cursor-grab active:cursor-grabbing select-none bg-black/50 flex items-center justify-center"
            style={{
              width: `${frameWidth}px`,
              maxWidth: '100%',
              height: `${frameHeight}px`,
            }}
          >
            {loadingImg ? (
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Loading image...
              </span>
            ) : resolvedSrc ? (
              <img
                ref={imgRef}
                src={resolvedSrc}
                alt="Crop workspace"
                draggable={false}
                onLoad={(e) => {
                  setNaturalSize({
                    w: e.currentTarget.naturalWidth,
                    h: e.currentTarget.naturalHeight,
                  });
                  setOffset({ x: 0, y: 0 });
                }}
                onError={() => {
                  setError('Unable to display this image.');
                }}
                className="pointer-events-none absolute top-0 left-0 max-w-none select-none"
                style={{
                  width: dispW > 0 ? `${dispW}px` : '100%',
                  height: dispH > 0 ? `${dispH}px` : '100%',
                  transform:
                    naturalSize.w > 0
                      ? `translate(${imgX}px, ${imgY}px)`
                      : undefined,
                }}
              />
            ) : null}

            {/* Rule-of-Thirds Grid */}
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

        {/* Live Result Preview */}
        {resolvedSrc && naturalSize.w > 0 && (
          <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
            <span className="font-label text-label-sm text-secondary">
              Live Preview (How it will look after saving)
            </span>

            {aspectRatio >= 2 ? (
              <div
                className="relative mx-auto overflow-hidden rounded-lg border border-outline"
                style={{
                  width: `${previewBannerW}px`,
                  maxWidth: '100%',
                  height: `${previewBannerH}px`,
                }}
              >
                <img
                  src={resolvedSrc}
                  alt="Live banner preview"
                  className="pointer-events-none absolute top-0 left-0 max-w-none"
                  style={{
                    width: `${dispW * bannerRatio}px`,
                    height: `${dispH * bannerRatio}px`,
                    transform: `translate(${imgX * bannerRatio}px, ${
                      imgY * bannerRatio
                    }px)`,
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-2 left-3 flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg border border-white/30 bg-primary/60 flex items-center justify-center text-white">
                    <span className="material-symbols-outlined text-sm">
                      folder_special
                    </span>
                  </div>
                  <span className="font-headline text-title-sm text-white drop-shadow">
                    {previewLabel}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                {[64, 44, 32].map((sz) => {
                  const r = sz / frameWidth;
                  return (
                    <div
                      key={sz}
                      className="relative overflow-hidden rounded-xl border border-outline bg-black/30"
                      style={{ width: `${sz}px`, height: `${sz}px` }}
                    >
                      <img
                        src={resolvedSrc}
                        alt="Live icon preview"
                        className="pointer-events-none absolute top-0 left-0 max-w-none"
                        style={{
                          width: `${dispW * r}px`,
                          height: `${dispH * r}px`,
                          transform: `translate(${imgX * r}px, ${imgY * r}px)`,
                        }}
                      />
                    </div>
                  );
                })}
                <span className="font-body text-body-sm text-on-surface-variant">
                  Large, Card & List Icon Sizes
                </span>
              </div>
            )}
          </div>
        )}
        </div>

        <footer className="shrink-0 flex items-center justify-end gap-gutter-sm border-t border-outline-variant bg-surface-container px-6 py-4">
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
    </div>,
    document.body
  );
}
