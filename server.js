require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { processVideoPipeline, getSttProvider } = require('./pipeline');
const { analyzeTranscript } = require('./analyzer');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure Multer for file uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Which engines are active (shown in the UI header)
app.get('/api/config', (req, res) => {
    const provider = getSttProvider();
    res.json({
        stt: provider === 'groq' ? 'Groq Whisper (whisper-large-v3-turbo)' : 'Sarvam Saaras v3',
        analysis: 'Sarvam-105B',
    });
});

// Transcription API Endpoint
app.post('/api/transcribe', upload.single('video'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No video file uploaded' });
    }

    try {
        console.log(`Received file for transcription: ${req.file.path}`);
        
        // Run the transcription pipeline (provider keys are checked inside)
        const { segments, stats } = await processVideoPipeline(req.file.path);

        // Optionally, clean up the initial upload from the /uploads folder if you want, 
        // since the pipeline copies it to /storage/videos anyway.
        fs.unlinkSync(req.file.path);

        // Soft-skill analysis with Sarvam-105B
        let analysis = null;
        const analysisStart = Date.now();
        try {
            const transcriptText = segments
                .map(s => (s.start !== undefined ? `[${s.start}s -> ${s.end}s]: ${s.text}` : s.text))
                .join('\n');
            analysis = await analyzeTranscript(transcriptText);
        } catch (analysisError) {
            console.error("AI Analysis Failed:", analysisError.message);
            analysis = "Analysis failed or no API key provided.";
        }
        stats.analysisMs = Date.now() - analysisStart;
        stats.compressionPct = Math.round((1 - stats.audioBytes / stats.videoBytes) * 1000) / 10;
        console.log('[stats]', stats);

        res.json({ success: true, segments, analysis, stats });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
        
        // Clean up uploaded file on error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
