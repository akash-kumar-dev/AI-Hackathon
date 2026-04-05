import { index, integer, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const meetings = pgTable(
	"meetings",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		code: varchar("code", { length: 8 }).notNull().unique(),
		title: varchar("title", { length: 120 }).notNull().default("Quick Meeting"),
		status: varchar("status", { length: 24 }).notNull().default("active"),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		endedAt: timestamp("ended_at", { withTimezone: true }),
	},
	(table) => [index("meetings_status_idx").on(table.status), index("meetings_created_at_idx").on(table.createdAt)],
);

export const recordingChunks = pgTable(
	"recording_chunks",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		meetingId: uuid("meeting_id")
			.notNull()
			.references(() => meetings.id, { onDelete: "cascade" }),
		sequence: integer("sequence").notNull(),
		mimeType: varchar("mime_type", { length: 80 }).notNull().default("audio/wav"),
		durationSec: integer("duration_sec").notNull().default(0),
		chunkBase64: text("chunk_base64").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index("recording_chunks_meeting_id_idx").on(table.meetingId),
		index("recording_chunks_sequence_idx").on(table.sequence),
	],
);

export type TranscriptSegment = {
	speaker: number;
	start: number;
	end: number;
	text: string;
};

export const transcripts = pgTable(
	"transcripts",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		meetingId: uuid("meeting_id")
			.notNull()
			.references(() => meetings.id, { onDelete: "cascade" })
			.unique(),
		status: varchar("status", { length: 24 }).notNull().default("processing"),
		provider: varchar("provider", { length: 40 }).notNull().default("deepgram"),
		fullText: text("full_text").notNull().default(""),
		segments: jsonb("segments").$type<TranscriptSegment[]>().notNull().default([]),
		errorMessage: text("error_message"),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index("transcripts_created_at_idx").on(table.createdAt)],
);
