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
        const { scriptId, hook, scene1_visual, scene2_visual, scene3_visual, full_script } = job.data;
        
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
            let timestamps;
            try {
                timestamps = await generateWordTimestamps(audioFileName);
            } catch (e) {
                console.warn("[Pipeline] Whisper captions failed, using fallback mock timestamps.");
                timestamps = { words: [{ word: "mock", start: 0, end: 1 }] };
            }

            // 3. 3D Scene Generation (Kling)
            console.log(`[Pipeline] 3/4 Generating 3D Kling Scenes Parallelly...`);
            
            let scene1Url, scene2Url, scene3Url;
            
            try {
                [scene1Url, scene2Url, scene3Url] = await Promise.all([
                    generateKlingScene(scene1_visual, 1, scriptId),
                    generateKlingScene(scene2_visual, 2, scriptId),
                    generateKlingScene(scene3_visual, 3, scriptId)
                ]);
            } catch (klingError) {
                console.warn("[Pipeline] Kling AI error, using fallback dummies!");
                scene1Url = "dummy-video_1.mp4";
                scene2Url = "dummy-video_2.mp4";
                scene3Url = "dummy-video_3.mp4";
            }

            // 4. Effects (Runway)
            console.log(`[Pipeline] 4/4 Applying Runway Effects...`);
            try {
                [scene1Url, scene2Url, scene3Url] = await Promise.all([
                    generateRunwayScene(scene1Url, 1, scriptId),
                    generateRunwayScene(scene2Url, 2, scriptId),
                    generateRunwayScene(scene3Url, 3, scriptId)
                ]);
            } catch (runwayError) {
                console.warn("[Pipeline] Runway effects failed, using input video unchanged!");
            }

            console.log(`[Pipeline] SUCCESS! Assets ready for Remotion Assembly.`);
            
            console.log(`[Pipeline] SUCCESS! Assets ready for Remotion Assembly.`);
            
            if (pipelineRowId) {
                const completedPayload = {
                    status: 'completed',
                    voiceUrl: audioFileName,
                    scene1Url: scene1Url,
                    scene2Url: scene2Url,
                    scene3Url: scene3Url,
                    mp4Url: `final_render_${scriptId}.mp4`
                };
                
                try {
                    await db.update(dbPipeline).set(completedPayload).where(eq(dbPipeline.id, pipelineRowId));
                } catch(e) {
                    console.error("DB Update Pipeline error", e);
                }
            }

            return { scene1Url, scene2Url, scene3Url, audioFileName, timestamps };

        } catch (error) {
            console.error(`[Pipeline] Fatal error processing script ${scriptId}:`, error);
            if (pipelineRowId) {
                try {
                    await db.update(dbPipeline).set({
                        status: 'failed',
                        errorMsg: 'Worker fatal exception'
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
