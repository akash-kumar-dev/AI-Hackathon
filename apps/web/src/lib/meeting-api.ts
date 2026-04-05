import { env } from "@my-better-t-app/env/web"

export type Meeting = {
  id: string
  code: string
  title: string
  status: "active" | "processing" | "ended"
  createdAt: string
  endedAt: string | null
}

export type TranscriptSegment = {
  speaker: number
  start: number
  end: number
  text: string
}

export type Transcript = {
  id: string
  meetingId: string
  status: "processing" | "ready" | "failed"
  provider: string
  fullText: string
  segments: TranscriptSegment[]
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}

export type TranscriptListItem = {
  id: string
  meetingId: string
  status: string
  fullText: string
  title: string
  code: string
  createdAt: string
  updatedAt: string
}

export type FinalizeChunk = {
  sequence: number
  durationSec: number
  mimeType: string
  chunkBase64: string
}

const apiBase = env.NEXT_PUBLIC_SERVER_URL

function makeUrl(path: string) {
  return `${apiBase}${path}`
}

export function makeMeetingWsUrl(meetingId: string) {
  const wsBase = apiBase.startsWith("https://")
    ? apiBase.replace("https://", "wss://")
    : apiBase.replace("http://", "ws://")

  return `${wsBase}/ws/meetings/${meetingId}`
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(makeUrl(path), {
    headers: {
      "Content-Type": "application/json",
    },
    ...init,
  })

  const data = (await response.json().catch(() => ({}))) as T & { error?: string }

  if (!response.ok) {
    throw new Error(data.error ?? `Request failed with status ${response.status}`)
  }

  return data
}

export async function createMeeting(title?: string): Promise<Meeting> {
  const data = await requestJson<{ meeting: Meeting }>("/api/meetings", {
    method: "POST",
    body: JSON.stringify({ title }),
  })

  return data.meeting
}

export async function joinMeeting(code: string): Promise<Meeting> {
  const data = await requestJson<{ meeting: Meeting }>("/api/meetings/join", {
    method: "POST",
    body: JSON.stringify({ code: code.toUpperCase() }),
  })

  return data.meeting
}

export async function getMeeting(meetingId: string): Promise<Meeting> {
  const data = await requestJson<{ meeting: Meeting }>(`/api/meetings/${meetingId}`)
  return data.meeting
}

export async function finalizeMeeting(
  meetingId: string,
  chunks?: FinalizeChunk[],
): Promise<Transcript | null> {
  const data = await requestJson<{ transcript: Transcript | null }>(
    `/api/meetings/${meetingId}/finalize`,
    {
      method: "POST",
      body: JSON.stringify({ chunks }),
    },
  )

  return data.transcript
}

export async function listTranscripts(): Promise<TranscriptListItem[]> {
  const data = await requestJson<{ transcripts: TranscriptListItem[] }>("/api/transcripts")
  return data.transcripts
}

export async function getTranscript(meetingId: string): Promise<{ transcript: Transcript; meeting: Meeting | null }> {
  return requestJson<{ transcript: Transcript; meeting: Meeting | null }>(`/api/transcripts/${meetingId}`)
}
