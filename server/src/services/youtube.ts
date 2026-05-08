import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

export async function uploadToYouTube(videoFilePath: string, title: string, description: string) {
    const CLIENT_ID = process.env.YOUTUBE_CLIENT_ID;
    const CLIENT_SECRET = process.env.YOUTUBE_CLIENT_SECRET;
    const REFRESH_TOKEN = process.env.YOUTUBE_REFRESH_TOKEN;

    if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN || CLIENT_ID === "xxx.apps.googleusercontent.com") {
        console.warn("[YouTube API] Keys missing. Mocking Video Upload.");
        await new Promise(r => setTimeout(r, 2000));
        return "mock_youtube_id_12345";
    }

    try {
        const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, 'http://localhost');
        oauth2Client.setCredentials({ refresh_token: REFRESH_TOKEN });

        const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

        const videoPath = path.join(__dirname, '../../../assets/output', videoFilePath);

        console.log(`[YouTube API] Uploading ${videoFilePath} to YouTube...`);
        
        const response = await youtube.videos.insert({
            part: ['snippet', 'status'],
            requestBody: {
                snippet: {
                    title: title,
                    description: description,
                    tags: ['Shorts', 'ZackDFilms', 'Facts'],
                    categoryId: '27', // Education
                },
                status: {
                    privacyStatus: 'public',
                    selfDeclaredMadeForKids: false,
                },
            },
            media: {
                body: fs.createReadStream(videoPath),
            },
        });

        console.log(`[YouTube API] Upload successful! Video ID: ${response.data.id}`);
        return response.data.id;
    } catch (e) {
        console.error("[YouTube API] Upload failed:", e);
        throw e;
    }
}
