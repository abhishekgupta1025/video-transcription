const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const Groq = require("groq-sdk");
const { SarvamAIClient } = require("sarvamai");

// 1. Define storage directory structures
const BASE_DIR = __dirname;
const VIDEO_DIR = path.join(BASE_DIR, "storage", "videos");
const AUDIO_DIR = path.join(BASE_DIR, "storage", "audio");
const TRANSCRIPT_DIR = path.join(BASE_DIR, "storage", "transcripts");

// Ensure all pipeline directories exist
[VIDEO_DIR, AUDIO_DIR, TRANSCRIPT_DIR].forEach((folder) => {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
  }
});

/**
 * Processes a video file: extracts compressed mp3 audio with ffmpeg, transcribes it
 * with Groq Whisper or Sarvam Saaras (STT_PROVIDER), and saves the transcript.
 * @param {string} videoInputPath - The path to the uploaded video file.
 * @returns {Promise<{segments: Array, stats: object}>} Transcript segments plus sizes/timings.
 */
async function processVideoPipeline(videoInputPath) {
  const videoPath = path.resolve(videoInputPath);
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Source file ${videoInputPath} does not exist.`);
  }

  const videoFilename = path.basename(videoPath);
  const videoStem = path.parse(videoFilename).name;

  // Step 1: Store/Ingest the video file securely
  const storedVideo = path.join(VIDEO_DIR, videoFilename);
  if (videoPath !== storedVideo) {
    console.log(`[+] Ingesting video to storage: ${storedVideo}`);
    fs.copyFileSync(videoPath, storedVideo);
  }

  const videoBytes = fs.statSync(storedVideo).size;

  // Step 2: Extract & Compress Audio using ffmpeg
  const audioOutput = path.join(AUDIO_DIR, `${videoStem}.mp3`);
  console.log(`[+] Extracting audio via ffmpeg...`);

  const ffmpegCmd = [
    "-y", // Overwrite file if exists
    "-i",
    storedVideo, // Video Input
    "-vn", // Strip video stream
    "-acodec",
    "libmp3lame", // Convert to standard MP3
    "-ar",
    "16000", // Downsample to 16kHz
    "-ac",
    "1", // Merge channels to Mono
    "-b:a",
    "32k", // Target highly compressed 32kbps bitrate
    audioOutput,
  ];

  const ffmpegStart = Date.now();
  try {
    await new Promise((resolve, reject) => {
      const ffmpeg = spawn("ffmpeg", ffmpegCmd, { stdio: "ignore" });
      ffmpeg.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`ffmpeg exited with code ${code}`));
        }
      });
      ffmpeg.on("error", reject);
    });
    console.log(`[+] Audio successfully optimized: ${audioOutput}`);
  } catch (error) {
    throw new Error(`ffmpeg extraction failed: ${error.message}`);
  }
  const ffmpegMs = Date.now() - ffmpegStart;

  // Step 3: Speech-to-text with the configured provider
  const provider = getSttProvider();
  console.log(`[+] Transcribing with ${provider === "groq" ? "Groq Whisper" : "Sarvam Saaras"}...`);
  const sttStart = Date.now();
  let formattedSegments;
  try {
    formattedSegments =
      provider === "groq"
        ? await transcribeWithGroq(audioOutput)
        : await transcribeWithSarvam(audioOutput);
  } catch (error) {
    throw new Error(`${provider} transcription failed: ${error.message || error}`);
  }
  const sttMs = Date.now() - sttStart;

  // Step 4: Store transcript
  const transcriptFile = path.join(TRANSCRIPT_DIR, `${videoStem}_transcript.txt`);
  const lines = formattedSegments.map((s) =>
    s.start !== undefined ? `[${s.start}s -> ${s.end}s]: ${s.text}` : s.text,
  );
  fs.writeFileSync(transcriptFile, lines.join("\n"), "utf8");
  console.log(`[✔] Complete! Transcript saved to: ${transcriptFile}\n`);

  return {
    segments: formattedSegments,
    stats: {
      provider,
      videoBytes,
      audioBytes: fs.statSync(audioOutput).size,
      ffmpegMs,
      sttMs,
    },
  };
}

/**
 * Which STT engine to use: STT_PROVIDER=groq|sarvam, or (if unset) Groq when
 * GROQ_API_KEY is configured, otherwise Sarvam.
 */
function getSttProvider() {
  const explicit = (process.env.STT_PROVIDER || "").toLowerCase();
  if (explicit === "groq" || explicit === "sarvam") return explicit;
  return hasKey(process.env.GROQ_API_KEY) ? "groq" : "sarvam";
}

function hasKey(value) {
  return Boolean(value) && !/^your_.*_here$/.test(value);
}

// Groq Whisper (whisper-large-v3-turbo on Groq LPUs): fast, with segment timestamps
async function transcribeWithGroq(audioPath) {
  if (!hasKey(process.env.GROQ_API_KEY)) throw new Error("GROQ_API_KEY is not set");
  const client = new Groq(); // reads GROQ_API_KEY from the environment
  const transcription = await client.audio.transcriptions.create({
    file: fs.createReadStream(audioPath),
    model: "whisper-large-v3-turbo",
    response_format: "verbose_json",
    timestamp_granularities: ["segment"],
    temperature: 0.0,
  });
  return (transcription.segments || []).map((segment) => ({
    start: segment.start.toFixed(2).padStart(5, "0"),
    end: segment.end.toFixed(2).padStart(5, "0"),
    text: segment.text.trim(),
  }));
}

// Sarvam Saaras v3: tuned for Indian languages and accents; returns plain text
async function transcribeWithSarvam(audioPath) {
  if (!hasKey(process.env.SARVAM_API_KEY)) throw new Error("SARVAM_API_KEY is not set");
  const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });
  const transcription = await client.speechToText.transcribe({
    file: fs.createReadStream(audioPath),
    model: "saaras:v3",
    mode: "transcribe",
  });
  if (transcription.transcript) return [{ text: transcription.transcript }];
  // Fallback in case a model/API version returns segments
  return (transcription.segments || []).map((segment) => ({
    start: segment.start.toFixed(2).padStart(5, "0"),
    end: segment.end.toFixed(2).padStart(5, "0"),
    text: segment.text,
  }));
}

module.exports = {
  processVideoPipeline,
  getSttProvider,
};
