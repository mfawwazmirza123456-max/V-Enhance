import { AspectRatio, ExportResolution, VideoAdjustments } from '../types';

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function buildFilterString(adj: VideoAdjustments): string {
  const brightness = (adj.brightness / 100).toFixed(2);
  const contrast = (adj.contrast + adj.sharpness * 0.22) / 100;
  const saturate = (adj.saturation / 100).toFixed(2);
  const warmth = adj.warmth;
  const sepia = warmth > 0 ? (warmth * 0.0045).toFixed(3) : '0';
  const hueRotate = warmth < 0 ? `${(warmth * 0.35).toFixed(1)}deg` : `${(-warmth * 0.08).toFixed(1)}deg`;

  return `brightness(${brightness}) contrast(${contrast.toFixed(2)}) saturate(${saturate}) sepia(${sepia}) hue-rotate(${hueRotate})`;
}

export function getAspectRatioDimensions(ratio: AspectRatio, resolution: ExportResolution): { width: number; height: number } {
  const baseShort = resolution === '4K' ? 2160 : resolution === '1080p' ? 1080 : 720;
  switch (ratio) {
    case '9:16':
      return { width: baseShort, height: Math.round((baseShort * 16) / 9) };
    case '1:1':
      return { width: baseShort, height: baseShort };
    case '4:5':
      return { width: baseShort, height: Math.round((baseShort * 5) / 4) };
    case '16:9':
    default:
      return { width: Math.round((baseShort * 16) / 9), height: baseShort };
  }
}

export async function extractVideoKeyframes(
  videoUrl: string,
  durationSec: number,
  frameCount = 8
): Promise<Array<{ timestamp: number; dataUrl: string }>> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = videoUrl;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const frames: Array<{ timestamp: number; dataUrl: string }> = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas 2D context unavailable.'));
      return;
    }

    const safeDuration = Math.max(1, durationSec);
    const count = Math.min(frameCount, Math.max(3, Math.floor(safeDuration)));
    const timestamps = Array.from({ length: count }, (_, i) =>
      Number((((i + 0.5) / count) * safeDuration).toFixed(2))
    );

    let index = 0;

    const captureNext = () => {
      if (index >= timestamps.length) {
        video.removeAttribute('src');
        video.load();
        resolve(frames);
        return;
      }
      video.currentTime = timestamps[index];
    };

    video.onloadedmetadata = () => {
      const targetWidth = 480;
      const scale = targetWidth / Math.max(1, video.videoWidth || 1280);
      canvas.width = targetWidth;
      canvas.height = Math.max(240, Math.round((video.videoHeight || 720) * scale));
      captureNext();
    };

    video.onseeked = () => {
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        frames.push({ timestamp: timestamps[index], dataUrl });
        index += 1;
        captureNext();
      } catch (err) {
        reject(err);
      }
    };

    video.onerror = () => {
      reject(new Error('Failed to decode video frames for AI analysis.'));
    };
  });
}

export async function generateSampleVideoFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for sample footage.');
  }

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const file = new File([blob], 'creator_studio_reel_demo.webm', { type: mimeType });
      resolve(file);
    };
    recorder.onerror = () => reject(new Error('Failed to generate sample video.'));

    recorder.start(100);
    const totalMs = 9000;
    const start = performance.now();

    const drawFrame = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / totalMs);
      const sec = elapsed / 1000;

      // Multi-scene visual transitions for realistic AI frame extraction
      if (sec < 3) {
        // Scene 1: Golden Hour Studio Sweep
        const grad = ctx.createLinearGradient(0, 0, 1280, 720);
        grad.addColorStop(0, '#182438');
        grad.addColorStop(0.5, '#3b2d4a');
        grad.addColorStop(1, '#9c5233');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1280, 720);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.beginPath();
        ctx.arc(320 + sec * 110, 260, 160, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 62px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Morning Studio Walkthrough', 96, 330);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 28px "DM Sans", sans-serif';
        ctx.fillText('Camera test · Natural key light & raw color profile', 96, 390);
      } else if (sec < 6) {
        // Scene 2: Product Macro Desk Shot
        const grad = ctx.createLinearGradient(0, 0, 1280, 720);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e3a5f');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1280, 720);

        ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(180 + Math.sin(sec * 2) * 16, 150, 920, 420);

        ctx.fillStyle = '#60a5fa';
        ctx.font = '600 24px "JetBrains Mono", monospace';
        ctx.fillText('02 · CLOSE-UP PRODUCT SEQUENCE', 220, 225);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 58px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('3x Faster Workflow Setup', 220, 325);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '400 28px "DM Sans", sans-serif';
        ctx.fillText('High-contrast framing ideal for 9:16 vertical short clips', 220, 395);
      } else {
        // Scene 3: Key Takeaway & CTA
        const grad = ctx.createLinearGradient(0, 0, 1280, 720);
        grad.addColorStop(0, '#111827');
        grad.addColorStop(1, '#064e3b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1280, 720);

        ctx.fillStyle = '#34d399';
        ctx.font = '600 24px "JetBrains Mono", monospace';
        ctx.fillText('03 · FINAL REVEAL & TAKEAWAY', 110, 240);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 64px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Color Graded & Export Ready', 110, 340);
        ctx.fillStyle = '#a7f3d0';
        ctx.font = '500 28px "DM Sans", sans-serif';
        ctx.fillText('Publish straight to your connected creator channels', 110, 410);
      }

      // Progress bar indicator inside footage
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(96, 635, 1088, 6);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(96, 635, 1088 * t, 6);

      if (elapsed < totalMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
  });
}

export async function renderEnhancedVideoBlob(
  videoUrl: string,
  adjustments: VideoAdjustments,
  resolution: ExportResolution,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Could not load source video for rendering.'));
  });

  const { width, height } = getAspectRatioDimensions(adjustments.aspectRatio, resolution);
  // Cap canvas dimensions slightly so browser MediaRecorder stays responsive
  const scaleDown = width > 1920 || height > 1920 ? 1920 / Math.max(width, height) : 1;
  const outW = Math.round(width * scaleDown);
  const outH = Math.round(height * scaleDown);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const trimStart = Math.max(0, adjustments.trimStart);
  const trimEnd = Math.max(trimStart + 0.3, adjustments.trimEnd || video.duration);
  const segmentDuration = trimEnd - trimStart;

  video.currentTime = trimStart;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
  });

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    let rafId = 0;

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      video.pause();
      video.removeAttribute('src');
      video.load();
      onProgress?.(100);
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      reject(new Error('MediaRecorder error while exporting video.'));
    };

    video.playbackRate = adjustments.playbackRate;
    recorder.start(120);
    video.play().catch(reject);

    const drawLoop = () => {
      const srcW = video.videoWidth || 1280;
      const srcH = video.videoHeight || 720;
      const srcRatio = srcW / srcH;
      const dstRatio = outW / outH;

      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (srcRatio > dstRatio) {
        sw = srcH * dstRatio;
        sx = (srcW - sw) / 2;
      } else {
        sh = srcW / dstRatio;
        sy = (srcH - sh) / 2;
      }

      ctx.save();
      ctx.filter = buildFilterString(adjustments);
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();

      if (adjustments.vignette > 0) {
        const vigGrad = ctx.createRadialGradient(
          outW / 2,
          outH / 2,
          Math.min(outW, outH) * 0.25,
          outW / 2,
          outH / 2,
          Math.max(outW, outH) * 0.72
        );
        vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vigGrad.addColorStop(1, `rgba(0,0,0,${(adjustments.vignette / 115).toFixed(2)})`);
        ctx.fillStyle = vigGrad;
        ctx.fillRect(0, 0, outW, outH);
      }

      if (adjustments.captionText.trim()) {
        const fontSize = Math.max(24, Math.round(outW * 0.042));
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        const text = adjustments.captionText.trim();
        const yPos = outH - Math.round(outH * 0.12);
        ctx.fillStyle = 'rgba(11, 14, 20, 0.72)';
        const metrics = ctx.measureText(text);
        const boxW = Math.min(outW - 48, metrics.width + 44);
        ctx.fillRect((outW - boxW) / 2, yPos - fontSize, boxW, fontSize * 1.45);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(text, outW / 2, yPos, outW - 64);
      }

      const pct = Math.min(99, Math.round(((video.currentTime - trimStart) / segmentDuration) * 100));
      onProgress?.(Math.max(0, pct));

      if (video.currentTime >= trimEnd || video.ended) {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
  });
}
