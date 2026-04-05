"use client"

import { useEffect, useMemo, useState } from "react"
import { useParams } from "next/navigation"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@my-better-t-app/ui/components/card"
import { getTranscript, type Transcript } from "@/lib/meeting-api"

function formatSeconds(value: number) {
  return `${value.toFixed(1)}s`
}

export default function TranscriptDetailPage() {
  const params = useParams<{ id: string }>()
  const meetingId = params.id

  const [transcript, setTranscript] = useState<Transcript | null>(null)
  const [meetingTitle, setMeetingTitle] = useState<string>("Meeting")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const data = await getTranscript(meetingId)
        if (!active) {
          return
        }
        setTranscript(data.transcript)
        setMeetingTitle(data.meeting?.title ?? "Meeting")
        setError(null)
      } catch (loadError) {
        if (!active) {
          return
        }
        setError(loadError instanceof Error ? loadError.message : "Could not load transcript")
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void load()

    const interval = setInterval(() => {
      if (transcript?.status === "processing") {
        void load()
      }
    }, 2500)

    return () => {
      active = false
      clearInterval(interval)
    }
  }, [meetingId, transcript?.status])

  const segments = useMemo(() => transcript?.segments ?? [], [transcript?.segments])

  return (
    <div className="container mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>{meetingTitle}</CardTitle>
          <CardDescription>
            {loading ? "Loading transcript..." : `Status: ${transcript?.status ?? "unknown"}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!error && transcript?.status === "processing" && (
            <p className="text-sm text-muted-foreground">Transcription is processing. This page refreshes automatically.</p>
          )}
          {!error && transcript?.status === "failed" && (
            <p className="text-sm text-destructive">{transcript.errorMessage ?? "Transcription failed."}</p>
          )}
          {!error && transcript?.status === "ready" && (
            <p className="text-sm leading-6 text-muted-foreground">{transcript.fullText}</p>
          )}
        </CardContent>
      </Card>

      {segments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Speaker timeline</CardTitle>
            <CardDescription>Auto-labeled speaker diarization from Deepgram.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {segments.map((segment, index) => (
              <div key={`${segment.speaker}-${segment.start}-${index}`} className="rounded border border-border/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Speaker {segment.speaker} | {formatSeconds(segment.start)} - {formatSeconds(segment.end)}
                </p>
                <p className="mt-1 text-sm leading-6">{segment.text}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
