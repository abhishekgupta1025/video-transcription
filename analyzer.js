const ANALYSIS_QUESTION =
  "Please provide a concise summary of the main points discussed in this transcript. ALso provide soft skills like communication, decision-making, personality";

async function analyzeTranscript(transcriptText) {
  /* =========================================
     PREVIOUS CODE: OpenRouter (Gemma 31B)
     =========================================
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey === "your_openrouter_api_key_here") {
    throw new Error("OpenRouter API Key is missing or invalid in .env file.");
  }

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemma-4-31b-it:free",
      messages: [
        {
          role: "system",
          content: "You are an expert AI assistant that analyzes video transcripts.",
        },
        {
          role: "user",
          content: `Here is the transcript:\n\n${transcriptText}\n\nTask: ${ANALYSIS_QUESTION}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch (e) {
      errorData = await response.text();
    }
    throw new Error(`OpenRouter API error: ${JSON.stringify(errorData)}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
  */

  // =========================================
  // NEW CODE: Sarvam API (Sarvam 105B or 30B)
  // =========================================
  const sarvamApiKey = process.env.SARVAM_API_KEY;
  if (!sarvamApiKey) {
    throw new Error("Sarvam API Key is missing in .env file.");
  }

  // You can change "sarvam-105b" to "sarvam-30b" here
  const response = await fetch("https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${sarvamApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "sarvam-105b", 
      messages: [
        {
          role: "system",
          content: "You are an expert AI assistant that analyzes video transcripts."
        },
        {
          role: "user",
          content: `Here is the transcript:\n\n${transcriptText}\n\nTask: ${ANALYSIS_QUESTION}`
        }
      ]
    })
  });

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch (e) {
      errorData = await response.text();
    }
    throw new Error(`Sarvam API error: ${JSON.stringify(errorData)}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

module.exports = {
  ANALYSIS_QUESTION,
  analyzeTranscript,
};
