import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

export async function generateThumbnail(title: string): Promise<string> {
    const apiKey = process.env.CANVA_API_KEY;

    if (!apiKey || apiKey === "xxx") {
        console.warn("[Canva AI] Key missing. Simulating thumbnail...");
        return `mock_thumbnail_${title.replace(/\s+/g, '_')}.png`;
    }

    try {
        console.log(`[Canva AI] Injecting title into template: ${title}`);
        
        // Simulating the Canva API endpoint interaction to update a template with the title text
        await new Promise(r => setTimeout(r, 1500)); 
        
        return `https://cdn.canva.com/generated-mock-thumb.png`;
    } catch (e) {
        console.error("[Canva AI] Error generating thumbnail:", e);
        throw e;
    }
}
