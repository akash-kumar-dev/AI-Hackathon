import { db } from "@my-better-t-app/db";
import { meetings, recordingChunks, transcripts, type TranscriptSegment } from "@my-better-t-app/db";
import { env } from "@my-better-t-app/env/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

const deepgramResponseSchema = z.object({
  results: z
    .object({
      utterances: z
        .array(
          z.object({
            start: z.number(),
            end: z.number(),
            transcript: z.string(),
            speaker: z.number().optional(),
          }),
        )
        .optional(),
      channels: z
        .array(
          z.object({
            alternatives: z.array(
              z.object({
                transcript: z.string(),
              }),
            ),
          }),
        )
        .optional(),
    })
    .optional(),
});

function decodeBase64ToBytes(base64Data: string): Uint8Array {
  const stripped = base64Data.includes(",") ? (base64Data.split(",")[1] ?? "") : base64Data;
  return Uint8Array.from(Buffer.from(stripped, "base64"));
}

function writeLittleEndian32(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >> 8) & 0xff;
  target[offset + 2] = (value >> 16) & 0xff;
  target[offset + 3] = (value >> 24) & 0xff;
}

function mergeAudioChunks(chunks: Array<{ chunkBase64: string }>): Uint8Array {
  const decoded = chunks
    .map((chunk) => {
    const bytes = decodeBase64ToBytes(chunk.chunkBase64);
    return bytes;
    })
    .filter((bytes) => bytes.length >= 44);

  if (decoded.length === 0) {
    return new Uint8Array();
  }

  const firstChunk = decoded[0];
  if (!firstChunk) {
    return new Uint8Array();
  }

  let totalPcmLength = 0;
  const pcmParts: Uint8Array[] = [];
  for (const wavBytes of decoded) {
    const pcm = wavBytes.slice(44);
    totalPcmLength += pcm.length;
    pcmParts.push(pcm);
  }

  const merged = new Uint8Array(44 + totalPcmLength);
  merged.set(firstChunk.slice(0, 44), 0);

  // RIFF chunk size (file size - 8) and data chunk size must be updated for merged WAV.
  writeLittleEndian32(merged, 4, 36 + totalPcmLength);
  writeLittleEndian32(merged, 40, totalPcmLength);

  let offset = 44;
  for (const pcmPart of pcmParts) {
    merged.set(pcmPart, offset);
    offset += pcmPart.length;
  }

  return merged;
}

function mapSegments(payload: z.infer<typeof deepgramResponseSchema>): TranscriptSegment[] {
  const utterances = payload.results?.utterances;
  if (!utterances || utterances.length === 0) {
    return [];
  }

  return utterances.map((utterance) => ({
    speaker: utterance.speaker ?? 0,
    start: utterance.start,
    end: utterance.end,
    text: utterance.transcript,
  }));
}

function mapFullText(payload: z.infer<typeof deepgramResponseSchema>, segments: TranscriptSegment[]): string {
  if (segments.length > 0) {
    return segments.map((segment) => segment.text).join(" ").trim();
  }

  return payload.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";
}

export async function createTranscriptForMeeting(meetingId: string) {
  const existing = await db.query.transcripts.findFirst({
    where: eq(transcripts.meetingId, meetingId),
  });

  if (existing && existing.status === "ready") {
    return existing;
  }

  if (!existing) {
    await db.insert(transcripts).values({
      meetingId,
      status: "processing",
      provider: "deepgram",
      fullText: "",
      segments: [],
    });
  }

  const chunkRows = await db
    .select({ chunkBase64: recordingChunks.chunkBase64 })
    .from(recordingChunks)
    .where(eq(recordingChunks.meetingId, meetingId))
    .orderBy(asc(recordingChunks.sequence));

  if (chunkRows.length === 0) {
    await db
      .update(transcripts)
      .set({
        status: "failed",
        errorMessage: "No audio chunks were uploaded for this meeting.",
        updatedAt: new Date(),
      })
      .where(eq(transcripts.meetingId, meetingId));

    return db.query.transcripts.findFirst({ where: eq(transcripts.meetingId, meetingId) });
  }

  const mergedAudio = mergeAudioChunks(chunkRows);
  const params = new URLSearchParams({
    model: env.DEEPGRAM_MODEL,
    language: env.DEEPGRAM_LANGUAGE,
    punctuate: "true",
    smart_format: "true",
    diarize: "true",
    utterances: "true",
  });

  try {
    const response = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
      method: "POST",
      headers: {
        Authorization: `Token ${env.DEEPGRAM_API_KEY}`,
        "Content-Type": "audio/wav",
      },
      body: mergedAudio,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Deepgram request failed: ${response.status} ${text}`);
    }

    const json = deepgramResponseSchema.parse(await response.json());
    const segments = mapSegments(json);
    const fullText = mapFullText(json, segments);

    await db
      .update(transcripts)
      .set({
        status: "ready",
        fullText,
        segments,
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(transcripts.meetingId, meetingId));

    await db
      .update(meetings)
      .set({
        status: "ended",
        endedAt: new Date(),
      })
      .where(and(eq(meetings.id, meetingId), eq(meetings.status, "active")));

    return db.query.transcripts.findFirst({ where: eq(transcripts.meetingId, meetingId) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to transcribe meeting audio.";

    await db
      .update(transcripts)
      .set({
        status: "failed",
        errorMessage: message,
        updatedAt: new Date(),
      })
      .where(eq(transcripts.meetingId, meetingId));

    return db.query.transcripts.findFirst({ where: eq(transcripts.meetingId, meetingId) });
  }
}
