document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const videoInput = document.getElementById('videoInput');
    const fileInfo = document.getElementById('fileInfo');
    const fileNameDisplay = document.getElementById('fileName');
    const removeFileBtn = document.getElementById('removeFileBtn');
    const submitBtn = document.getElementById('submitBtn');
    const uploadForm = document.getElementById('uploadForm');
    
    const loadingState = document.getElementById('loadingState');
    const errorState = document.getElementById('errorState');
    const errorText = document.getElementById('errorText');
    const resultsContainer = document.getElementById('resultsContainer');
    const transcriptContent = document.getElementById('transcriptContent');
    const copyBtn = document.getElementById('copyBtn');

    let selectedFile = null;

    // Show which engines the server is configured with
    fetch('/api/config')
        .then(r => r.json())
        .then(cfg => {
            document.getElementById('engineInfo').textContent =
                `FFmpeg → ${cfg.stt} → ${cfg.analysis} soft-skill analysis`;
        })
        .catch(() => {});

    // --- Drag and Drop Handlers ---
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, () => dropzone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, () => dropzone.classList.remove('dragover'), false);
    });

    dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        handleFiles(files);
    });

    // --- Click to Upload Handler ---
    dropzone.addEventListener('click', () => {
        videoInput.click();
    });

    videoInput.addEventListener('change', function() {
        handleFiles(this.files);
    });

    function handleFiles(files) {
        if (files.length > 0) {
            const file = files[0];
            if (file.type.startsWith('video/')) {
                selectedFile = file;
                updateUIForFile();
            } else {
                showError("Please upload a valid video file.");
            }
        }
    }

    function updateUIForFile() {
        if (selectedFile) {
            fileNameDisplay.textContent = selectedFile.name;
            dropzone.classList.add('hidden');
            fileInfo.classList.remove('hidden');
            submitBtn.disabled = false;
            errorState.classList.add('hidden');
        } else {
            dropzone.classList.remove('hidden');
            fileInfo.classList.add('hidden');
            submitBtn.disabled = true;
            videoInput.value = '';
        }
    }

    removeFileBtn.addEventListener('click', () => {
        selectedFile = null;
        updateUIForFile();
    });

    // --- Form Submission ---
    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!selectedFile) return;

        // UI Updates
        uploadForm.classList.add('hidden');
        errorState.classList.add('hidden');
        resultsContainer.classList.add('hidden');
        loadingState.classList.remove('hidden');

        const formData = new FormData();
        formData.append('video', selectedFile);

        try {
            const response = await fetch('/api/transcribe', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to process video.');
            }

            renderTranscript(data.segments);
            renderAnalysis(data.analysis);
            renderStats(data.stats);
        } catch (error) {
            showError(error.message);
            uploadForm.classList.remove('hidden');
        } finally {
            loadingState.classList.add('hidden');
        }
    });

    function renderTranscript(segments) {
        transcriptContent.innerHTML = '';
        
        segments.forEach(segment => {
            const div = document.createElement('div');
            div.className = 'segment';
            
            if (segment.start !== undefined && segment.end !== undefined) {
                const timeSpan = document.createElement('span');
                timeSpan.className = 'segment-time';
                timeSpan.textContent = `[${segment.start}s -> ${segment.end}s]`;
                div.appendChild(timeSpan);
                div.appendChild(document.createTextNode(' '));
            }
            
            const textSpan = document.createElement('span');
            textSpan.className = 'segment-text';
            textSpan.textContent = segment.text;
            
            div.appendChild(textSpan);
            
            transcriptContent.appendChild(div);
        });

        resultsContainer.classList.remove('hidden');
    }

    function renderAnalysis(analysisText) {
        const analysisContainer = document.getElementById('analysisContainer');
        const analysisContent = document.getElementById('analysisContent');

        if (analysisText) {
            analysisContent.textContent = analysisText;
            analysisContainer.classList.remove('hidden');
        } else {
            analysisContainer.classList.add('hidden');
        }
    }

    function renderStats(stats) {
        const el = document.getElementById('statsLine');
        if (!stats) { el.textContent = ''; return; }
        const mb = b => (b / 1048576).toFixed(1) + ' MB';
        el.textContent =
            `Video ${mb(stats.videoBytes)} → audio ${mb(stats.audioBytes)} (${stats.compressionPct}% smaller) · ` +
            `FFmpeg ${stats.ffmpegMs} ms · ${stats.provider} STT ${stats.sttMs} ms · analysis ${stats.analysisMs} ms`;
    }

    function showError(msg) {
        errorText.textContent = msg;
        errorState.classList.remove('hidden');
    }

    // --- Copy to Clipboard ---
    copyBtn.addEventListener('click', () => {
        const textToCopy = Array.from(transcriptContent.querySelectorAll('.segment'))
            .map(el => {
                const timeEl = el.querySelector('.segment-time');
                const time = timeEl ? timeEl.textContent + ' ' : '';
                const text = el.querySelector('.segment-text').textContent;
                return `${time}${text}`;
            }).join('\n');
            
        navigator.clipboard.writeText(textToCopy).then(() => {
            const originalText = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            copyBtn.style.background = 'rgba(16, 185, 129, 0.2)'; // Greenish tint
            copyBtn.style.color = '#34d399';
            
            setTimeout(() => {
                copyBtn.textContent = originalText;
                copyBtn.style.background = 'rgba(255, 255, 255, 0.1)';
                copyBtn.style.color = 'var(--text-main)';
            }, 2000);
        });
    });
});
