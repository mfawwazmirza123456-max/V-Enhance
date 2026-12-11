import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface FrameInput {
  timestamp: number;
  dataUrl: string;
}

function buildFrameParts(frames: FrameInput[]) {
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  for (const frame of frames.slice(0, 10)) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(frame.dataUrl || '');
    if (match) {
      parts.push({
        text: `Frame at ${frame.timestamp.toFixed(1)}s:`,
      });
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    }
  }
  return parts;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/edit', async (req, res) => {
    try {
      const { frames = [], durationSec = 0, width = 1920, height = 1080, prompt = '', currentSettings = {} } = req.body || {};
      const ai = getAiClient();

      const frameParts = buildFrameParts(Array.isArray(frames) ? frames : []);
      const instructionText = `You are a professional video colorist and editor inside V-Enhance.
Analyze the uploaded video frames (${width}x${height}, total duration ${Number(durationSec).toFixed(1)}s).
Current editor state: ${JSON.stringify(currentSettings)}.
User's AI editing direction: "${String(prompt || 'Auto-enhance lighting, color balance, contrast, sharpness, and suggest a punchy hook caption').slice(0, 500)}".

Return an optimized enhancement preset that genuinely improves the visual quality and matches the user's direction:
- brightness: 70 to 145 (100 is neutral)
- contrast: 80 to 150 (100 is neutral)
- saturation: 65 to 165 (100 is neutral)
- warmth: -40 to 40 (0 is neutral; positive is warmer amber, negative is cooler cyan)
- sharpness: 0 to 85
- vignette: 0 to 65
- playbackRate: 0.75 to 1.75 (1 is normal)
- aspectRatio: one of "16:9", "9:16", "1:1", "4:5"
- suggestedTrimStart: number >= 0 and < durationSec
- suggestedTrimEnd: number > suggestedTrimStart and <= durationSec
- captionText: concise on-screen title or hook overlay (max 80 chars, empty string if user requested no text)
- summary: 2 concise sentences explaining what you observed in the frames and why you applied these adjustments.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [...frameParts, { text: instructionText }],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brightness: { type: Type.NUMBER },
              contrast: { type: Type.NUMBER },
              saturation: { type: Type.NUMBER },
              warmth: { type: Type.NUMBER },
              sharpness: { type: Type.NUMBER },
              vignette: { type: Type.NUMBER },
              playbackRate: { type: Type.NUMBER },
              aspectRatio: { type: Type.STRING },
              suggestedTrimStart: { type: Type.NUMBER },
              suggestedTrimEnd: { type: Type.NUMBER },
              captionText: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: [
              'brightness',
              'contrast',
              'saturation',
              'warmth',
              'sharpness',
              'vignette',
              'playbackRate',
              'aspectRatio',
              'suggestedTrimStart',
              'suggestedTrimEnd',
              'captionText',
              'summary',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const safeDuration = Math.max(1, Number(durationSec) || 10);
      const trimStart = Math.max(0, Math.min(safeDuration - 0.5, Number(parsed.suggestedTrimStart) || 0));
      const trimEnd = Math.max(trimStart + 0.5, Math.min(safeDuration, Number(parsed.suggestedTrimEnd) || safeDuration));
      const allowedRatios = ['16:9', '9:16', '1:1', '4:5'];

      res.json({
        brightness: Math.max(60, Math.min(160, Math.round(Number(parsed.brightness) || 105))),
        contrast: Math.max(70, Math.min(160, Math.round(Number(parsed.contrast) || 110))),
        saturation: Math.max(50, Math.min(180, Math.round(Number(parsed.saturation) || 112))),
        warmth: Math.max(-50, Math.min(50, Math.round(Number(parsed.warmth) || 6))),
        sharpness: Math.max(0, Math.min(100, Math.round(Number(parsed.sharpness) || 25))),
        vignette: Math.max(0, Math.min(80, Math.round(Number(parsed.vignette) || 18))),
        playbackRate: Math.max(0.5, Math.min(2, Number(parsed.playbackRate) || 1)),
        aspectRatio: allowedRatios.includes(parsed.aspectRatio) ? parsed.aspectRatio : '16:9',
        suggestedTrimStart: Number(trimStart.toFixed(2)),
        suggestedTrimEnd: Number(trimEnd.toFixed(2)),
        captionText: String(parsed.captionText ?? '').slice(0, 120),
        summary: String(parsed.summary ?? 'Applied AI color enhancement and framing adjustments.').slice(0, 500),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate AI video edit.';
      const status = message.includes('PERMISSION_DENIED') ? 403 : message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/clips', async (req, res) => {
    try {
      const { frames = [], durationSec = 0, targetPlatform = 'YouTube Shorts', goalPrompt = '' } = req.body || {};
      const ai = getAiClient();

      const safeDuration = Math.max(2, Number(durationSec) || 15);
      const frameParts = buildFrameParts(Array.isArray(frames) ? frames : []);
      const promptText = `You are a short-form video strategist inside V-Enhance.
Analyze these timestamped frames from a ${safeDuration.toFixed(1)}s video.
Target platform preference: ${String(targetPlatform)}.
User clip goal: "${String(goalPrompt || 'Extract the most engaging short-form highlight clips with strong visual hooks').slice(0, 400)}".

Create 3 to 4 distinct short clips from within 0s to ${safeDuration.toFixed(1)}s.
For short videos (< 20s), create tight 3s-8s micro-clips covering distinct moments; for longer videos, create 8s-45s clips.
Every clip must have endTime > startTime, both within [0, ${safeDuration.toFixed(1)}].
aspectRatio must be one of "9:16", "1:1", "4:5", "16:9" (default "9:16" for Shorts/TikTok/Reels).
hashtags should be a space-separated string of 3-5 relevant hashtags.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [...frameParts, { text: promptText }],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                hookText: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                aspectRatio: { type: Type.STRING },
                suggestedPlatform: { type: Type.STRING },
                viralityReason: { type: Type.STRING },
                hashtags: { type: Type.STRING },
              },
              required: [
                'title',
                'hookText',
                'startTime',
                'endTime',
                'aspectRatio',
                'suggestedPlatform',
                'viralityReason',
                'hashtags',
              ],
            },
          },
        },
      });

      const rawList = JSON.parse((response.text ?? '[]').trim());
      const allowedRatios = ['9:16', '1:1', '4:5', '16:9'];
      const clips = (Array.isArray(rawList) ? rawList : []).slice(0, 5).map((clip, idx) => {
        const rawStart = Math.max(0, Math.min(safeDuration - 1.5, Number(clip.startTime) || idx * (safeDuration / 4)));
        const rawEnd = Math.max(rawStart + 1.5, Math.min(safeDuration, Number(clip.endTime) || rawStart + Math.min(8, safeDuration - rawStart)));
        return {
          title: String(clip.title || `Clip ${idx + 1}`).slice(0, 120),
          hookText: String(clip.hookText || '').slice(0, 160),
          startTime: Number(rawStart.toFixed(2)),
          endTime: Number(rawEnd.toFixed(2)),
          aspectRatio: allowedRatios.includes(clip.aspectRatio) ? clip.aspectRatio : '9:16',
          suggestedPlatform: String(clip.suggestedPlatform || targetPlatform).slice(0, 40),
          viralityReason: String(clip.viralityReason || 'Strong visual focal point and clear pacing.').slice(0, 350),
          hashtags: String(clip.hashtags || '#video #shorts #creator').slice(0, 180),
        };
      });

      res.json({ clips });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate AI short clips.';
      const status = message.includes('PERMISSION_DENIED') ? 403 : message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`V-Enhance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
