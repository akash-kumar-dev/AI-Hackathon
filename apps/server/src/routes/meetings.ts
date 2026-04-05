import { db } from "@my-better-t-app/db";
import { meetings, recordingChunks, transcripts } from "@my-better-t-app/db";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { createTranscriptForMeeting } from "@/services/deepgram";

const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
});

const joinMeetingSchema = z.object({
  code: z.string().trim().min(4).max(8),
});

const finalizeMeetingSchema = z.object({
  chunks: z
    .array(
      z.object({
        sequence: z.number().int().nonnegative(),
        durationSec: z.number().nonnegative().default(0),
        mimeType: z.string().default("audio/wav"),
        chunkBase64: z.string().min(1),
      }),
    )
    .optional(),
});

function generateMeetingCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const length = 6;
  let output = "";
  for (let index = 0; index < length; index += 1) {
    const charIndex = Math.floor(Math.random() * alphabet.length);
    output += alphabet[charIndex];
  }
  return output;
}

async function generateUniqueMeetingCode(): Promise<string> {
  let attempts = 0;
  while (attempts < 10) {
    const code = generateMeetingCode();
    const existing = await db.query.meetings.findFirst({ where: eq(meetings.code, code) });
    if (!existing) {
      return code;
    }
    attempts += 1;
  }

  return `${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

const meetingsRoutes = new Hono();

meetingsRoutes.post("/", async (c) => {
  const bodyResult = createMeetingSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!bodyResult.success) {
    return c.json({ error: "Invalid payload." }, 400);
  }

  const code = await generateUniqueMeetingCode();
  const [meeting] = await db
    .insert(meetings)
    .values({
      code,
      title: bodyResult.data.title ?? "Quick Meeting",
      status: "active",
    })
    .returning();

  return c.json({ meeting }, 201);
});

meetingsRoutes.post("/join", async (c) => {
  const bodyResult = joinMeetingSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!bodyResult.success) {
    return c.json({ error: "Invalid payload." }, 400);
  }

  const meeting = await db.query.meetings.findFirst({
    where: eq(meetings.code, bodyResult.data.code.toUpperCase()),
  });

  if (!meeting) {
    return c.json({ error: "Meeting not found." }, 404);
  }

  return c.json({ meeting });
});

meetingsRoutes.get("/:meetingId", async (c) => {
  const meetingId = c.req.param("meetingId");
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });

  if (!meeting) {
    return c.json({ error: "Meeting not found." }, 404);
  }

  return c.json({ meeting });
});

meetingsRoutes.post("/:meetingId/finalize", async (c) => {
  const meetingId = c.req.param("meetingId");
  const bodyResult = finalizeMeetingSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!bodyResult.success) {
    return c.json({ error: "Invalid payload." }, 400);
  }

  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });

  if (!meeting) {
    return c.json({ error: "Meeting not found." }, 404);
  }

  if (meeting.status === "ended") {
    const transcript = await db.query.transcripts.findFirst({ where: eq(transcripts.meetingId, meetingId) });
    return c.json({
      meeting,
      transcript,
    });
  }

  const inputChunks = bodyResult.data.chunks;
  if (inputChunks && inputChunks.length > 0) {
    await db.delete(recordingChunks).where(eq(recordingChunks.meetingId, meetingId));
    await db.insert(recordingChunks).values(
      inputChunks.map((chunk) => ({
        meetingId,
        sequence: chunk.sequence,
        durationSec: Math.round(chunk.durationSec),
        mimeType: chunk.mimeType,
        chunkBase64: chunk.chunkBase64,
      })),
    );
  }

  await db
    .update(meetings)
    .set({
      status: "processing",
    })
    .where(and(eq(meetings.id, meetingId), eq(meetings.status, "active")));

  const transcript = await createTranscriptForMeeting(meetingId);

  return c.json({ transcript });
});

export default meetingsRoutes;
