"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** A guide box as fractions of the preview area (0..1). */
export interface GuideBox {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CaptureResult {
  /** What the tech saw in the preview, as a JPEG data URL (kept for QA). */
  photo: string;
  /** One JPEG data URL per guide box, keyed by box id. */
  crops: Record<string, string>;
}

type Source = HTMLVideoElement | HTMLImageElement;

function sourceSize(el: Source): { w: number; h: number } {
  return el instanceof HTMLVideoElement
    ? { w: el.videoWidth, h: el.videoHeight }
    : { w: el.naturalWidth, h: el.naturalHeight };
}

/**
 * Map a rectangle in preview (CSS px) coordinates to source pixel coordinates,
 * given the source is drawn with object-fit: cover and centered.
 */
function previewToSource(
  rect: { x: number; y: number; w: number; h: number },
  preview: { w: number; h: number },
  src: { w: number; h: number },
) {
  const scale = Math.max(preview.w / src.w, preview.h / src.h);
  const ox = (preview.w - src.w * scale) / 2;
  const oy = (preview.h - src.h * scale) / 2;
  return { x: (rect.x - ox) / scale, y: (rect.y - oy) / scale, w: rect.w / scale, h: rect.h / scale };
}

function cropToJpeg(el: Source, r: { x: number; y: number; w: number; h: number }, maxW: number, quality: number) {
  const outW = Math.max(1, Math.round(Math.min(r.w, maxW)));
  const outH = Math.max(1, Math.round((r.h / r.w) * outW));
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't available");
  ctx.drawImage(el, r.x, r.y, r.w, r.h, 0, 0, outW, outH);
  return canvas.toDataURL("image/jpeg", quality);
}

export function CameraCapture({
  title,
  hint,
  boxes,
  onCapture,
  onClose,
}: {
  title: string;
  hint: string;
  boxes: GuideBox[];
  onCapture: (r: CaptureResult) => void;
  onClose: () => void;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<"starting" | "live" | "nocamera">("starting");
  const [filePhoto, setFilePhoto] = useState<string | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("nocamera");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
        setTorchAvailable(!!caps.torch);
        setStatus("live");
      } catch {
        if (!cancelled) setStatus("nocamera");
      }
    }
    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }, [torchOn]);

  const capture = useCallback(() => {
    setError(null);
    const area = areaRef.current;
    const el: Source | null = filePhoto ? imgRef.current : videoRef.current;
    if (!area || !el) return;
    const src = sourceSize(el);
    if (!src.w || !src.h) {
      setError("The camera isn't ready yet. Try again.");
      return;
    }
    const preview = { w: area.clientWidth, h: area.clientHeight };
    try {
      const visible = previewToSource({ x: 0, y: 0, w: preview.w, h: preview.h }, preview, src);
      const photo = cropToJpeg(el, visible, 1600, 0.8);
      const crops: Record<string, string> = {};
      for (const b of boxes) {
        // Pad each crop a little so digits touching the edge aren't cut off.
        const padX = b.w * preview.w * 0.04;
        const padY = b.h * preview.h * 0.12;
        const rect = {
          x: b.x * preview.w - padX,
          y: b.y * preview.h - padY,
          w: b.w * preview.w + padX * 2,
          h: b.h * preview.h + padY * 2,
        };
        crops[b.id] = cropToJpeg(el, previewToSource(rect, preview, src), 1200, 0.9);
      }
      onCapture({ photo, crops });
    } catch {
      setError("Couldn't take the photo. Try again.");
    }
  }, [boxes, filePhoto, onCapture]);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setFilePhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col" role="dialog" aria-label={title}>
      <div className="flex items-center justify-between px-4 py-3 bg-black/70">
        <button type="button" onClick={onClose} className="px-2 py-1 text-lg" aria-label="Close camera">
          ✕
        </button>
        <span className="font-medium">{title}</span>
        {torchAvailable && !filePhoto ? (
          <button type="button" onClick={toggleTorch} className={`px-2 py-1 text-sm rounded ${torchOn ? "bg-amber-400 text-black" : "bg-white/15"}`}>
            Light
          </button>
        ) : (
          <span className="w-12" />
        )}
      </div>

      <div ref={areaRef} className="relative flex-1 overflow-hidden bg-raised">
        {filePhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img ref={imgRef} src={filePhoto} alt="Chosen photo" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-cover" />
        )}

        {boxes.map((b) => (
          <div
            key={b.id}
            className="absolute border-2 border-[#3d8bff] bg-[#3d8bff]/20 rounded-md pointer-events-none"
            style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
          >
            <span className="absolute -top-5 left-0 text-[11px] font-medium tracking-wide text-[#9cc4ff] uppercase">{b.label}</span>
          </div>
        ))}

        <p className="absolute left-0 right-0 bottom-6 text-center text-sm px-6 drop-shadow">{hint}</p>

        {status === "starting" && !filePhoto && (
          <p className="absolute inset-0 flex items-center justify-center text-muted">Starting camera…</p>
        )}
        {status === "nocamera" && !filePhoto && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
            <p>Camera isn&apos;t available. Allow camera access, or take a photo instead.</p>
            <button type="button" onClick={() => fileRef.current?.click()} className="rounded-xl bg-fuel text-on-fuel px-5 py-3 font-medium">
              Take or choose photo
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-6 py-5 bg-black/80">
        <button type="button" onClick={() => fileRef.current?.click()} className="text-sm text-fuel-ink w-20 text-left">
          {filePhoto ? "Other photo" : "Use photo"}
        </button>
        <button
          type="button"
          onClick={capture}
          disabled={!filePhoto && status !== "live"}
          aria-label="Capture"
          className="h-18 w-18 rounded-full border-4 border-white bg-white/25 active:bg-white/60 disabled:opacity-40"
        />
        <span className="w-20 text-right text-xs text-danger">{error}</span>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
    </div>
  );
}
