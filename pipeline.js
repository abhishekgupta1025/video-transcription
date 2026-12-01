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
 * Processes a video file: converts to mp3, transcribes with Groq, and saves transcript.
 * @param {string} videoInputPath - The path to the uploaded video file.
 * @returns {Promise<Array>} The parsed segments of the transcript.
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

  // Step 3: Run Speech-to-Text via Groq LPU API
  console.log(`[+] Initiating Groq LPU engine...`);
  try {
    const client = new Groq(); // Fetches GROQ_API_KEY from environment

    // const transcription = await client.audio.transcriptions.create({
    //     file: fs.createReadStream(audioOutput),
    //     model: "whisper-large-v3-turbo",
    //     response_format: "verbose_json",
    //     timestamp_granularities: ["segment"],
    //     temperature: 0.0
    // });
    //
    //
    const client1 = new SarvamAIClient({
      apiSubscriptionKey: process.env.SARVAM_API_KEY,
    });
    const audiofile = fs.createReadStream(audioOutput);

    const transcription = await client1.speechToText.transcribe({
      file: audiofile,
      model: "saaras:v3",
      mode: "transcribe",
    });

    // Step 4: Format and Store Transcript
    const transcriptFile = path.join(TRANSCRIPT_DIR, `${videoStem}_transcript.txt`);
    const out = fs.createWriteStream(transcriptFile, { encoding: "utf8" });

    const formattedSegments = [];
    
    // Sarvam synchronous API returns the full text in `transcript`, not in `segments`
    if (transcription.transcript) {
      out.write(transcription.transcript);
      // Pass the text without timestamps since Sarvam doesn't provide them
      formattedSegments.push({ text: transcription.transcript });
    } else if (transcription.segments) {
      // Fallback in case a different Sarvam model or API version returns segments
      for (const segment of transcription.segments) {
        const start = segment.start.toFixed(2).padStart(5, "0");
        const end = segment.end.toFixed(2).padStart(5, "0");
        const text = segment.text;
        const line = `[${start}s -> ${end}s]: ${text}\n`;
        out.write(line);
        formattedSegments.push({ start, end, text });
      }
    }
    
    out.end();

    console.log(`[✔] Complete! Pipeline transcript saved to: ${transcriptFile}\n`);

    // Return segments for the API response
    return formattedSegments;
  } catch (error) {
    throw new Error(`Groq API Transmission failed: ${error.message || error}`);
  }
}

module.exports = {
  processVideoPipeline,
};
