# Video Transcription & Analysis

Upload a video, get a transcript and an AI analysis of what was said, including a summary and the speaker's soft skills (communication, decision-making, personality).

## How it works

1. **Upload** – drag-and-drop web UI (`public/`) posts the video to `POST /api/transcribe`.
2. **Audio extraction** – `ffmpeg` strips the video and produces a compact mono MP3 (16 kHz, 32 kbps).
3. **Speech-to-text** – audio is transcribed with Sarvam AI (`saaras:v3`).
4. **Analysis** – the transcript is summarized and assessed with Sarvam's chat API (`sarvam-105b`).
5. **Result** – analysis and transcript are shown in the browser, with copy-to-clipboard.

Videos, audio, and transcripts are saved under `storage/` (git-ignored).

Earlier versions used Groq Whisper for transcription and Gemma via OpenRouter for analysis. That code is still in the source, commented out.

## Requirements

- Node.js
- `ffmpeg` on your `PATH`
- A Sarvam AI API key

## Setup

```bash
npm install
cp .env.example .env   # then fill in SARVAM_API_KEY (and any value for GROQ_API_KEY)
node server.js
```

Open http://localhost:3000.
