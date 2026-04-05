import { db } from "@my-better-t-app/db";
import { meetings, recordingChunks } from "@my-better-t-app/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { upgradeWebSocket } from "hono/bun";
import { z } from "zod";

const roomSockets = new Map<string, Set<{ send: (value: string) => void }>>();

const socketMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
  }),
  z.object({
    type: z.literal("chunk"),
    sequence: z.number().int().nonnegative(),
    durationSec: z.number().nonnegative().default(0),
    mimeType: z.string().default("audio/wav"),
    chunkBase64: z.string().min(1),
  }),
  z.object({
    type: z.literal("stop"),
  }),
  z.object({
    type: z.literal("ping"),
  }),
]);

function broadcastToRoom(meetingId: string, payload: Record<string, unknown>) {
  const sockets = roomSockets.get(meetingId);
  if (!sockets) {
    return;
  }

  const serialized = JSON.stringify(payload);
  for (const socket of sockets) {
    socket.send(serialized);
  }
}

function addSocket(meetingId: string, socket: { send: (value: string) => void }) {
  const sockets = roomSockets.get(meetingId) ?? new Set();
  sockets.add(socket);
  roomSockets.set(meetingId, sockets);
}

function removeSocket(meetingId: string, socket: { send: (value: string) => void }) {
  const sockets = roomSockets.get(meetingId);
  if (!sockets) {
    return;
  }
  sockets.delete(socket);
  if (sockets.size === 0) {
    roomSockets.delete(meetingId);
  }
}

const wsRoutes = new Hono();

wsRoutes.get(
  "/:meetingId",
  upgradeWebSocket(async (c) => {
    const maybeMeetingId = c.req.param("meetingId");
    if (!maybeMeetingId) {
      throw new Error("Missing meeting id");
    }
    const meetingId = maybeMeetingId;
    const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });

    if (!meeting) {
      throw new Error("Meeting not found");
    }

    return {
      onOpen(_event, ws) {
        addSocket(meetingId, ws);
        const count = roomSockets.get(meetingId)?.size ?? 0;
        broadcastToRoom(meetingId, { type: "presence", participants: count });
      },
      async onMessage(event, ws) {
        const parsed = socketMessageSchema.safeParse(JSON.parse(event.data.toString()));

        if (!parsed.success) {
          ws.send(JSON.stringify({ type: "error", message: "Invalid socket payload." }));
          return;
        }

        const payload = parsed.data;

        if (payload.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", timestamp: Date.now() }));
          return;
        }

        if (payload.type === "start") {
          ws.send(JSON.stringify({ type: "ack", status: "recording" }));
          return;
        }

        if (payload.type === "chunk") {
          await db.insert(recordingChunks).values({
            meetingId,
            sequence: payload.sequence,
            chunkBase64: payload.chunkBase64,
            mimeType: payload.mimeType,
            durationSec: Math.round(payload.durationSec),
          });
          ws.send(JSON.stringify({ type: "ack", sequence: payload.sequence }));
          return;
        }

        if (payload.type === "stop") {
          ws.send(JSON.stringify({ type: "ack", status: "stopped" }));
        }
      },
      onClose(_event, ws) {
        removeSocket(meetingId, ws);
        const count = roomSockets.get(meetingId)?.size ?? 0;
        broadcastToRoom(meetingId, { type: "presence", participants: count });
      },
    };
  }),
);

export default wsRoutes;
