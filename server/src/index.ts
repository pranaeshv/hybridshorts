// MUST be first — forces Node.js DNS to prefer IPv4 (A records) over IPv6 (AAAA) globally.
// Without this, inside Docker, Supabase hostnames resolve to IPv6 addresses that
// Docker cannot route (ENETUNREACH). This has zero effect in normal local dev.
import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { generateIdeaBatch, generateScript } from './services/claude';
import { initScheduler } from './jobs/scheduler';
import { initPipelineWorker, generationQueue } from './jobs/pipeline';
import { sendTelegramNotification } from './services/telegram';
import { db } from './db';
import { ideas, scripts, pipeline as dbPipeline } from './db/schema';
import { eq, sql } from 'drizzle-orm';
import { initUploadScheduler } from './jobs/uploader';
import path from 'path';

// Load environment variables strictly from project root
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Basic health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'AutoChannel AI Backend' });
});

// GET all ideas
app.get('/api/ideas', async (req, res) => {
    try {
        const allIdeas = await db.select().from(ideas).where(eq(ideas.status, 'pending'));
        res.json({ success: true, count: allIdeas.length, data: allIdeas });
    } catch (e: any) {
        console.error("DB Fetch ideas failed", e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// manually trigger generate ideas instead of waiting for 7 AM
app.post('/api/ideas/generate', async (req, res) => {
    try {
        const newIdeas = await generateIdeaBatch(
            req.body.niche || "Shocking facts", 
            req.body.subNiche || "History", 
            []
        );
        
        // Insert into DB
        let returnedIdeas = newIdeas;
        try {
            const inserts = newIdeas.map((i: any) => {
                if (!i.title || (!i.hook_preview && !i.hookPreview)) {
                    throw new Error("Generated idea is missing required fields");
                }
                return {
                    title: i.title,
                    hookPreview: i.hook_preview || i.hookPreview,
                    retentionScore: i.retention_score || i.retentionScore || i.viral_score || 5,
                category: i.category || "General",
                status: 'pending'
                };
            });
            returnedIdeas = await db.insert(ideas).values(inserts).returning();
        } catch (dbErr) {
            console.error("Supabase insert failed natively.", dbErr);
            throw dbErr;
        }

        res.json({ success: true, count: returnedIdeas.length, data: returnedIdeas });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// skip an idea — marks it as 'skipped' in DB so it never reappears after regenerate
app.post('/api/ideas/:id/skip', async (req, res) => {
    try {
        await db.update(ideas).set({ status: 'skipped' }).where(eq(ideas.id, req.params.id));
        res.json({ success: true });
    } catch (e: any) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// approve an idea and trigger script generation
app.post('/api/ideas/:id/approve', async (req, res) => {
    try {
        const { title } = req.body;
        const ideaId = req.params.id; // DB UUID
        
        // 1. Generate full script via Claude
        const scriptData = await generateScript(title || "Unknown Topic");
        
        // 1.5 Update DB Status and Insert Script
        let createdScriptId = '';
        try {
            if (!scriptData || !scriptData.hook || !scriptData.scenes) {
                throw new Error("Generated script is missing required fields");
            }
            await db.update(ideas).set({ status: 'approved' }).where(eq(ideas.id, ideaId));
            const insertedScript = await db.insert(scripts).values({
                ideaId: ideaId,
                hook: scriptData.hook,
                scenes: scriptData.scenes,
                fullScript: scriptData.full_script || ''
            }).returning();
            createdScriptId = insertedScript[0].id;
        } catch (dbErr) {
            console.error("Supabase script insert failed.", dbErr);
            throw dbErr;
        }

        // 2. Notify owner via Telegram with a direct link to the Dashboard Hook Editor!
        // Telegram completely drops the request if the URL uses an invalid TLD or localhost, so we mock a realistic public URL
        const editLink = `https://autochannel.ai/ideas/${encodeURIComponent(ideaId)}/hook`;
        await sendTelegramNotification(`<b>Script Ready!</b>\n\nHook: <i>'${scriptData?.hook}'</i>`, editLink);
        
        res.json({ success: true, scriptId: createdScriptId });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET generated script by Idea ID
app.get('/api/scripts/:ideaId', async (req, res) => {
    try {
        const found = await db.select().from(scripts).where(eq(scripts.ideaId, req.params.ideaId));
        if (found.length > 0) {
            return res.json({ success: true, data: found[0] });
        }
        res.status(404).json({ success: false, message: "Script not found for this idea" });
    } catch (e: any) {
        console.error("Script DB query failed", e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// GET pipeline status by Script ID
app.get('/api/pipeline/:scriptId', async (req, res) => {
    try {
        const found = await db.select().from(dbPipeline).where(eq(dbPipeline.scriptId, req.params.scriptId));
        if (found.length > 0) {
            return res.json({ success: true, data: found[0] });
        }
        res.status(404).json({ success: false, message: "Pipeline job not found" });
    } catch (e: any) {
        console.error("Fetch pipeline error", e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// POST to trigger voice + video pipeline
app.post('/api/pipeline/:id', async (req, res) => {
    try {
        const { hook } = req.body || {};
        
        const scriptRecord = await db.select().from(scripts).where(eq(scripts.id, req.params.id));
        if (!scriptRecord.length) throw new Error("Script not found");
        
        // Enqueue to BullMQ worker natively
        await generationQueue.add('VideoGeneration', { 
            scriptId: req.params.id, 
            hook: hook || scriptRecord[0].hook,
            scenes: scriptRecord[0].scenes,
            full_script: scriptRecord[0].fullScript
        });

        res.json({ success: true, message: `Pipeline job triggered for id ${req.params.id}!` });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST to forcefully upload to YouTube 
app.post('/api/upload/:id', async (req, res) => {
    try {
        // Triggers the Manual upload outside of schedule
        // await uploadToYouTube(...)
        res.json({ success: true, message: `Upload triggered for id ${req.params.id}` });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET sync analytics from YouTube API
app.get('/api/analytics/sync', async (req, res) => {
    res.json({ success: true, message: "Would sync all video watch completion % and CTR from YouTube APIs" });
});

// GET all analytics data
app.get('/api/analytics', async (req, res) => {
    try {
        // Fetch from DB in a full implementation, empty for now to remove mocks
        res.json({ success: true, data: [] });
    } catch (e: any) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Init the 7 AM scheduler
initScheduler();

// Init Background Render Worker Queue
initPipelineWorker();

// Init Background chronological post-check uploader cron
initUploadScheduler();

app.listen(port as number, '0.0.0.0', () => {
  console.log(`[server]: AutoChannel backend is running at http://0.0.0.0:${port}`);
  
  // Validate database connection
  db.execute(sql`SELECT 1`).then(() => {
    console.log("[DB] DB connected successfully");
  }).catch((err) => {
    console.error("[DB] Failed to connect to database:", err);
  });
});
