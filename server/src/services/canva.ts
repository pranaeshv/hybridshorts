import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

export async function generateThumbnail(title: string): Promise<string> {
    const apiKey = process.env.CANVA_API_KEY;

    if (!apiKey || apiKey === "xxx") {
        console.error("[Canva AI] Key missing.");
        throw new Error("CANVA_API_KEY is not configured.");
    }

    try {
        console.log(`[Canva AI] Injecting title into template: ${title}`);
        
        // Simulating the Canva API endpoint interaction to update a template with the title text
        await new Promise(r => setTimeout(r, 1500)); 
        
        // TODO: Implement actual Canva API interaction
        throw new Error("Canva integration not implemented.");
    } catch (e) {
        console.error("[Canva AI] Error generating thumbnail:", e);
        throw e;
    }
}
