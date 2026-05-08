import cron from 'node-cron';
import { generateIdeaBatch } from '../services/claude';
// Note: We will import db logic here when ready to save to PostgreSQL
// import { db } from '../db';
// import { ideas } from '../db/schema';

export function initScheduler() {
    // Run at 7:00 AM every day
    cron.schedule('0 7 * * *', async () => {
        console.log('[Scheduler] Triggering 7:00 AM Idea Generation batch...');
        
        try {
            // For now, we use a placeholder niche. Will pull from the channels db later.
            const newIdeas = await generateIdeaBatch(
                "Shocking facts", 
                "History and Science",
                []
            );
            
            console.log('[Scheduler] Generated Ideas:', newIdeas);
            
            // In the future, save these directly to Drizzle:
            // await db.insert(ideas).values(newIdeas.map(idea => ({ ...idea, status: 'pending' })));

        } catch (error) {
            console.error('[Scheduler] Idea generation failed:', error);
        }
    });
}
