import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    CORS_ORIGIN: z.url(),
    DEEPGRAM_API_KEY: z.string().min(1),
    DEEPGRAM_MODEL: z.string().default("nova-3"),
    DEEPGRAM_LANGUAGE: z.string().default("en"),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
