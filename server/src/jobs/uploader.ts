import cron from 'node-cron';
import { uploadToYouTube } from '../services/youtube';
import { sendTelegramNotification } from '../services/telegram';
import { db } from '../db';
import { queue, pipeline, scripts, ideas } from '../db/schema';
import { eq, lte, and } from 'drizzle-orm';

export function initUploadScheduler() {
    // Runs every hour to check if videos are scheduled for this hour
    cron.schedule('0 * * * *', async () => {
        console.log('[Upload Scheduler] Checking for scheduled videos...');
        
        try {
            const pendingVideos = await db.select({
                queueId: queue.id,
                videoPath: pipeline.mp4Url,
                title: ideas.title,
            })
            .from(queue)
            .innerJoin(pipeline, eq(queue.pipelineId, pipeline.id))
            .innerJoin(scripts, eq(pipeline.scriptId, scripts.id))
            .innerJoin(ideas, eq(scripts.ideaId, ideas.id))
            .where(
                and(
                    eq(queue.status, 'scheduled'),
                    lte(queue.scheduledAt, new Date())
                )
            );
            
            if (pendingVideos.length > 0) {
                for (const video of pendingVideos) {
                    if (!video.videoPath) continue;
                    const videoId = await uploadToYouTube(video.videoPath, `${video.title} #shorts`, "The shocking truth about what lies deep down... #ytshorts");
                    
                    // Update DB to mark as Live
                    await db.update(queue).set({ status: 'live', youtubeVideoId: videoId, uploadedAt: new Date() }).where(eq(queue.id, video.queueId));
                    await sendTelegramNotification(`Uploaded to YouTube: '${video.title}' — view live link: https://youtube.com/shorts/${videoId}`);
                }
            } else {
                console.log('[Upload Scheduler] No videos scheduled for this hour.');
            }

        } catch (error) {
            console.error('[Upload Scheduler] Upload check failed:', error);
            await sendTelegramNotification(`Pipeline failed at upload stage. Manual action needed.`);
        }
    });
}
