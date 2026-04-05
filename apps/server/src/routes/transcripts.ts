import { db } from "@my-better-t-app/db";
import { meetings, transcripts } from "@my-better-t-app/db";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";

const transcriptsRoutes = new Hono();

transcriptsRoutes.get("/", async (c) => {
  const rows = await db
    .select({
      id: transcripts.id,
      meetingId: transcripts.meetingId,
      status: transcripts.status,
      fullText: transcripts.fullText,
      createdAt: transcripts.createdAt,
      updatedAt: transcripts.updatedAt,
      title: meetings.title,
      code: meetings.code,
    })
    .from(transcripts)
    .innerJoin(meetings, eq(transcripts.meetingId, meetings.id))
    .orderBy(desc(transcripts.createdAt));

  return c.json({ transcripts: rows });
});

transcriptsRoutes.get("/:meetingId", async (c) => {
  const meetingId = c.req.param("meetingId");
  const transcript = await db.query.transcripts.findFirst({
    where: eq(transcripts.meetingId, meetingId),
  });

  if (!transcript) {
    return c.json({ error: "Transcript not found." }, 404);
  }

  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });

  return c.json({ transcript, meeting });
});

export default transcriptsRoutes;
