require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { processVideoPipeline } = require('./pipeline');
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

// Transcription API Endpoint
app.post('/api/transcribe', upload.single('video'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No video file uploaded' });
    }

    try {
        console.log(`Received file for transcription: ${req.file.path}`);
        
        // Ensure Groq API Key is available
        if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === 'your_groq_api_key_here') {
            throw new Error('Groq API Key is missing or invalid in .env file.');
        }

        // Run the transcription pipeline
        const segments = await processVideoPipeline(req.file.path);

        // Optionally, clean up the initial upload from the /uploads folder if you want, 
        // since the pipeline copies it to /storage/videos anyway.
        fs.unlinkSync(req.file.path);

        // Run OpenRouter Gemma Analysis
        let analysis = null;
        try {
            const transcriptText = segments.map(s => `[${s.start}s -> ${s.end}s]: ${s.text}`).join('\n');
            analysis = await analyzeTranscript(transcriptText);
        } catch (analysisError) {
            console.error("AI Analysis Failed:", analysisError.message);
            analysis = "Analysis failed or no API key provided.";
        }

        res.json({ success: true, segments, analysis });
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
