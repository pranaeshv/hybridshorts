// Drizzle ORM schema for AutoChannel AI PostgreSQL

import { pgTable, serial, text, integer, boolean, timestamp, uuid, jsonb } from 'drizzle-orm/pg-core';

export const channel = pgTable('channel', {
  id: serial('id').primaryKey(),
  niche: text('niche').notNull(),
  subNiche: text('sub_niche').notNull(),
  audience: text('audience').notNull(),
  tone: text('tone').notNull(),
  voiceId: text('voice_id').notNull(),
  klingStyle: text('kling_style').notNull(),
  uploadSchedule: text('upload_schedule').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ideas = pgTable('ideas', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  hookPreview: text('hook_preview').notNull(),
  retentionScore: integer('retention_score').notNull(),
  category: text('category').notNull(),
  status: text('status').notNull(), // 'pending', 'approved', 'skipped', 'published'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scripts = pgTable('scripts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ideaId: uuid('idea_id').references(() => ideas.id).notNull(),
  hook: text('hook').notNull(),
  scenes: jsonb('scenes').notNull(), // Array of Scene objects
  fullScript: text('full_script').notNull(),
  hookEdited: boolean('hook_edited').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pipeline = pgTable('pipeline', {
  id: uuid('id').defaultRandom().primaryKey(),
  scriptId: uuid('script_id').references(() => scripts.id).notNull(),
  voiceUrl: text('voice_url'),
  mp4Url: text('mp4_url'),
  thumbnailUrl: text('thumbnail_url'),
  status: text('status').notNull(), // 'rendering', 'completed', 'failed'
  errorMsg: text('error_msg'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const queue = pgTable('queue', {
  id: uuid('id').defaultRandom().primaryKey(),
  pipelineId: uuid('pipeline_id').references(() => pipeline.id).notNull(),
  scheduledAt: timestamp('scheduled_at'),
  uploadedAt: timestamp('uploaded_at'),
  youtubeVideoId: text('youtube_video_id'),
  status: text('status').notNull(), // 'pending', 'scheduled', 'live'
  ownerDecision: text('owner_decision'), // 'approved', 'rejected'
});

export const analytics = pgTable('analytics', {
  id: uuid('id').defaultRandom().primaryKey(),
  queueId: uuid('queue_id').references(() => queue.id).notNull(),
  views: integer('views').default(0).notNull(),
  watchThroughPct: integer('watch_through_pct').default(0).notNull(),
  ctr: integer('ctr').default(0).notNull(),
  likes: integer('likes').default(0).notNull(),
  comments: integer('comments').default(0).notNull(),
  fetchedAt: timestamp('fetched_at').defaultNow().notNull(),
});

export const apiSpend = pgTable('api_spend', {
  id: serial('id').primaryKey(),
  service: text('service').notNull(),
  tokensOrUnits: integer('tokens_or_units').notNull(),
  costInr: integer('cost_inr').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
