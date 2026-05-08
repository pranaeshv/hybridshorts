import { Worker, Queue } from 'bullmq';
import { generateVoiceover } from '../services/elevenlabs';
import { generateWordTimestamps } from '../services/whisper';
import { generateKlingScene } from '../services/kling';
import { generateRunwayScene } from '../services/runway';
import { db } from '../db';
import { pipeline as dbPipeline } from '../db/schema';
import { eq } from 'drizzle-orm';

// Use environment variable for Redis Host to support Docker Networks, fallback to localhost for normal dev
const connection = { host: process.env.REDIS_HOST || 'localhost', port: 6379 };

export const generationQueue = new Queue('VideoGeneration', { connection });

export async function initPipelineWorker() {
    const worker = new Worker('VideoGeneration', async job => {
        const { scriptId, hook, scenes, full_script } = job.data;
        
        console.log(`[Pipeline] Starting generation for Script ID: ${scriptId}`);

        let pipelineRowId = '';
        try {
            const ins = await db.insert(dbPipeline).values({
                scriptId: scriptId,
                status: 'rendering'
            }).returning();
            pipelineRowId = ins[0].id;
        } catch(e) {
            console.error("DB Insert Pipeline error", e);
        }

        try {
            // 1. Voiceover Generation
            console.log(`[Pipeline] 1/3 Generating Voiceover...`);
            const audioFileName = await generateVoiceover(scriptId, full_script);

            // 2. Whisper Captioning
            console.log(`[Pipeline] 2/4 Generating Word-level Captions...`);
            const timestamps = await generateWordTimestamps(audioFileName);

            // 3. 3D Scene Generation (Kling)
            console.log(`[Pipeline] 3/4 Generating Scenes Parallelly...`);
            
            const sceneAssets: any[] = [];
            
            for (let i = 0; i < (scenes || []).length; i++) {
                const scene = scenes[i];
                if (scene.sceneType === 'kling') {
                    const url = await generateKlingScene(scene.visualPrompt || '', `scene_${i}`, scriptId);
                    sceneAssets.push({ ...scene, videoUrl: url });
                } else {
                    // Remotion transition scenes don't need a pre-rendered videoUrl
                    sceneAssets.push({ ...scene });
                }
            }

            // 4. Effects (Runway)
            console.log(`[Pipeline] 4/4 Applying Runway Effects...`);
            for (let i = 0; i < sceneAssets.length; i++) {
                if (sceneAssets[i].sceneType === 'kling' && sceneAssets[i].videoUrl) {
                    sceneAssets[i].videoUrl = await generateRunwayScene(sceneAssets[i].videoUrl, i + 1, scriptId);
                }
            }

            console.log(`[Pipeline] SUCCESS! Assets ready for Remotion Assembly.`);
            
            console.log(`[Pipeline] SUCCESS! Assets ready for Remotion Assembly.`);
            
            if (pipelineRowId) {
                const completedPayload = {
                    status: 'completed',
                    voiceUrl: audioFileName,
                    mp4Url: `final_render_${scriptId}.mp4`
                };
                
                try {
                    await db.update(dbPipeline).set(completedPayload).where(eq(dbPipeline.id, pipelineRowId));
                } catch(e) {
                    console.error("DB Update Pipeline error", e);
                }
            }

            return { sceneAssets, audioFileName, timestamps };

        } catch (error) {
            console.error(`[Pipeline] Fatal error processing script ${scriptId}:`, error);
            if (pipelineRowId) {
                try {
                    await db.update(dbPipeline).set({
                        status: 'failed',
                        errorMsg: error instanceof Error ? error.message : 'Worker fatal exception'
                    }).where(eq(dbPipeline.id, pipelineRowId));
                } catch(e) {
                    console.error("Failed to write failure state", e);
                }
            }
            throw error; 
        }

    }, { connection });

    worker.on('completed', job => {
        console.log(`[Queue] Job ${job.id} has completed!`);
    });

    worker.on('failed', (job, err) => {
        console.log(`[Queue] Job ${job?.id} failed with ${err.message}`);
        // Notify owner via Telegram of failure here!
    });
}
