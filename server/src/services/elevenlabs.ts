import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

export async function generateVoiceover(scriptId: string, fullScriptText: string, voiceId: string = "pNInz6obbfIdz4RO") {
    // "pNInz6obbfIdz4RO" is an example Adam/Josh voice ID, use actual from elevenlabs
    const apiKey = process.env.ELEVENLABS_API_KEY;

    if (!apiKey || apiKey === "sk_xxx" || apiKey === "") {
        console.warn("[ElevenLabs] API key missing. Using dummy-audio.mp3 fallback.");
        return `dummy-audio.mp3`;
    }

    try {
        const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xi-api-key': apiKey,
            },
            body: JSON.stringify({
                text: fullScriptText,
                model_id: "eleven_monolingual_v1",
                voice_settings: {
                    stability: 0.5,
                    similarity_boost: 0.75,
                }
            })
        });

        if (!response.ok) {
            throw new Error(`ElevenLabs API Error: ${response.statusText}`);
        }

        const buffer = await response.arrayBuffer();
        const outputDir = path.join(__dirname, '../../../assets/audio');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
        
        const fileName = `${scriptId}_voice.mp3`;
        const filePath = path.join(outputDir, fileName);
        
        fs.writeFileSync(filePath, Buffer.from(buffer));
        console.log(`[ElevenLabs] Saved audio to ${filePath}`);
        
        return fileName;
    } catch (error) {
        console.warn("[ElevenLabs] Generation Failed. Using dummy audio fallback.");
        return `dummy_voice_${scriptId}.mp3`;
    }
}
