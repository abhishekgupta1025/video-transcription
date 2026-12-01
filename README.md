# Video Transcription & Analysis

Upload a video, get a transcript and an AI analysis of what was said, including a summary and the speaker's soft skills (communication, decision-making, personality).

## How it works

1. **Upload** – drag-and-drop web UI (`public/`) posts the video to `POST /api/transcribe`.
2. **Audio extraction** – `ffmpeg` strips the video and produces a compact mono MP3 (16 kHz, 32 kbps).
3. **Speech-to-text** – one of two engines, chosen with `STT_PROVIDER`:
   - **Groq Whisper** (`whisper-large-v3-turbo` on Groq LPUs): very fast, with segment timestamps.
   - **Sarvam Saaras v3**: tuned for Indian languages and accents.
4. **Analysis** – the transcript is summarized and assessed with Sarvam's chat API (`sarvam-105b`).
5. **Result** – analysis and transcript are shown in the browser, with copy-to-clipboard, plus a stats line: video vs audio size (% compression), FFmpeg time, speech-to-text time and analysis time.

Videos, audio, and transcripts are saved under `storage/` (git-ignored).

Analysis originally ran on Gemma via OpenRouter; that code is kept, commented out, in `analyzer.js`.

## Why compress audio first

Whisper and Saaras both resample input to 16 kHz mono internally, so sending anything richer just wastes upload bandwidth and time. FFmpeg strips the video stream and encodes 16 kHz mono MP3 at 32 kbps before upload. Each run reports the exact size reduction in the UI and in the `/api/transcribe` response (`stats.compressionPct`).

## Requirements

- Node.js
- `ffmpeg` on your `PATH`
- A Sarvam AI API key (analysis, and speech-to-text if `STT_PROVIDER=sarvam`)
- A Groq API key (optional; enables Groq Whisper speech-to-text)

## Setup

```bash
npm install
cp .env.example .env   # fill in SARVAM_API_KEY, and GROQ_API_KEY to use Groq Whisper
node server.js
```

Open http://localhost:3000. The header shows which speech-to-text engine is active.

## API

`POST /api/transcribe` (multipart, field `video`) returns:

```json
{
  "segments": [{ "start": "00.00", "end": "04.20", "text": "..." }],
  "analysis": "summary and soft-skill assessment",
  "stats": { "provider": "groq", "videoBytes": 52428800, "audioBytes": 1048576,
             "compressionPct": 98.0, "ffmpegMs": 900, "sttMs": 750, "analysisMs": 6000 }
}
```

(Numbers above are illustrative; real values come from each run.) `GET /api/config` returns the active engines.
