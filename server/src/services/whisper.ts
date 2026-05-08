import fetch from 'node-fetch';
import fs from 'fs';
import FormData from 'form-data';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

export async function generateWordTimestamps(audioFileName: string) {
    const apiKey = process.env.OPENAI_API_KEY;
    
    if (!apiKey || apiKey === "sk-proj-xxx") {
        console.error("[Whisper] Key missing.");
        throw new Error("OPENAI_API_KEY is not configured for Whisper.");
    }

    try {
        const filePath = path.join(__dirname, '../../../assets/audio', audioFileName);
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));
        form.append('model', 'whisper-1');
        form.append('response_format', 'verbose_json');
        form.append('timestamp_granularities[]', 'word');

        const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
            },
            body: form
        });

        const data = await res.json();
        return {
            words: data.words || []
        };
    } catch (e) {
        console.error("[Whisper] Error generating timestamps:", e);
        throw e;
    }
}
