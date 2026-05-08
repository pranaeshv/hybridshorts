import cron from 'node-cron';
import { uploadToYouTube } from '../services/youtube';
import { sendTelegramNotification } from '../services/telegram';

export function initUploadScheduler() {
    // Runs every hour to check if videos are scheduled for this hour
    cron.schedule('0 * * * *', async () => {
        console.log('[Upload Scheduler] Checking for scheduled videos...');
        
        try {
            // Mock: Check Database for queue.status === 'scheduled' & queue.scheduledAt <= NOW()
            const mockPendingVideo = null;
            
            if (mockPendingVideo) {
                const videoId = await uploadToYouTube("mock_video.mp4", "The Ocean is Black #shorts", "The shocking truth about what lies deep down... #ytshorts");
                // Update DB to mark as Live
                await sendTelegramNotification(`Uploaded to YouTube: 'The Ocean is Black' — view live link: https://youtube.com/shorts/${videoId}`);
            } else {
                console.log('[Upload Scheduler] No videos scheduled for this hour.');
            }

        } catch (error) {
            console.error('[Upload Scheduler] Upload check failed:', error);
            await sendTelegramNotification(`Pipeline failed at upload stage. Manual action needed.`);
        }
    });
}
