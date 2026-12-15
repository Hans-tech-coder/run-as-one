"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import jsQR from 'jsqr';
import { normalizeKitCode } from '@/lib/kit-code';

/**
 * The phone's camera reading kit-claim QRs (QR_KIT_CLAIM_PLAN.md D1).
 *
 * The browser's own `BarcodeDetector` where it has one (Chrome on Android),
 * else `jsqr` on a frame drawn to a canvas (iPhone Safari has none). `jsqr`
 * is a static import, bundled with this desk's own chunks (no other route
 * imports this file), so it is cached with them: a phone that opened the desk
 * online can turn the camera on for the first time at the tent with no signal.
 * A frame is
 * read five times a second, which is fast enough that nobody waits and slow
 * enough not to heat a phone that runs the desk all morning.
 *
 * `paused` keeps the camera running but stops reading, so the order on screen
 * is not replaced while staff are still handing its kits over; turning the
 * camera off and on again would ask iPhone users for permission each time.
 * Anything read that is not a kit code is ignored, so a payment QR on the same
 * screen does nothing.
 */

type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type Decoder = (video: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>;

async function makeDecoder(): Promise<Decoder> {
  const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike })
    .BarcodeDetector;
  if (Detector) {
    const detector = new Detector({ formats: ['qr_code'] });
    return async video => (await detector.detect(video))[0]?.rawValue ?? null;
  }
  return async (video, canvas) => {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(video, 0, 0, width, height);
    const found = jsQR(context.getImageData(0, 0, width, height).data, width, height, {
      inversionAttempts: 'dontInvert',
    });
    return found?.data ?? null;
  };
}

const READ_EVERY_MS = 200;

export default function KitScanner({ paused, onCode }: { paused: boolean; onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read inside the loop without restarting the camera when they change.
  const pausedRef = useRef(paused);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    pausedRef.current = paused;
    onCodeRef.current = onCode;
  }, [paused, onCode]);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let loop: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const decode = await makeDecoder();
        const tick = async () => {
          if (stopped) return;
          if (!pausedRef.current && videoRef.current && canvasRef.current) {
            const raw = await decode(videoRef.current, canvasRef.current).catch(() => null);
            const code = normalizeKitCode(raw);
            if (code) onCodeRef.current(code);
          }
          loop = setTimeout(() => void tick(), READ_EVERY_MS);
        };
        void tick();
      } catch (cause) {
        const name = (cause as { name?: string })?.name;
        setError(
          name === 'NotAllowedError'
            ? 'The camera is blocked for this site. Allow it in the browser’s settings, or type the code below.'
            : 'The camera could not start. Type the code or search a name below.',
        );
        setOn(false);
      }
    })();

    return () => {
      stopped = true;
      if (loop) clearTimeout(loop);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [on]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full max-w-sm self-center overflow-hidden rounded-panel border border-[var(--dash-border)] bg-black/80">
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Camera view for scanning a kit-claim QR"
          className={`h-full w-full object-cover ${on ? '' : 'hidden'}`}
        />
        {!on && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/70">
            Turn on the camera to scan a runner’s QR.
          </div>
        )}
        {on && paused && (
          <div className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-center text-xs text-white">
            Scanning paused while an order is open
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
      <button
        type="button"
        className="btn-filter min-h-11 w-full justify-center gap-2"
        onClick={() => {
          setError(null);
          setOn(value => !value);
        }}
      >
        {on ? <CameraOff size={18} aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}
        {on ? 'Turn Off Camera' : 'Turn On Camera'}
      </button>
      {error && (
        <p role="alert" className="status-note pending m-0 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
