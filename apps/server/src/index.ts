import { env } from "@my-better-t-app/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import meetingsRoutes from "@/routes/meetings";
import transcriptsRoutes from "@/routes/transcripts";
import wsRoutes from "@/routes/ws";

const app = new Hono();

app.use(logger());
app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "OPTIONS"],
  }),
);

app.get("/", (c) => {
  return c.json({ ok: true, service: "meeting-transcript-server" });
});

app.route("/api/meetings", meetingsRoutes);
app.route("/api/transcripts", transcriptsRoutes);
app.route("/ws/meetings", wsRoutes);

export default app;
