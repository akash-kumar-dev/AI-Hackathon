"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Mic, Pause, Play, Square } from "lucide-react"

import { Button } from "@my-better-t-app/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@my-better-t-app/ui/components/card"
import { LiveWaveform } from "@/components/ui/live-waveform"
import { useRecorder } from "@/hooks/use-recorder"
import { finalizeMeeting, getMeeting, type Meeting } from "@/lib/meeting-api"

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  const dec = Math.floor((seconds % 1) * 10)
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}.${dec}`
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result
      if (typeof result === "string") {
        resolve(result)
        return
      }
      reject(new Error("Unable to encode audio chunk"))
    }
    reader.onerror = () => reject(new Error("Unable to encode audio chunk"))
    reader.readAsDataURL(blob)
  })
}

export default function MeetingRoomPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const meetingId = params.id

  const { status, start, stop, pause, resume, chunks, elapsed, stream } = useRecorder({
    chunkDuration: 5,
  })

  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [isFinalizing, setIsFinalizing] = useState(false)

  const isRecording = status === "recording"
  const isPaused = status === "paused"
  const isActive = isRecording || isPaused

  useEffect(() => {
    async function loadMeeting() {
      try {
        const loadedMeeting = await getMeeting(meetingId)
        setMeeting(loadedMeeting)
      } catch (error) {
        setRoomError(error instanceof Error ? error.message : "Could not load meeting")
      }
    }

    void loadMeeting()
  }, [meetingId])

  function onStart() {
    setRoomError(null)
    void start()
  }

  async function onStopAndFinalize() {
    stop()

    setIsFinalizing(true)

    try {
      const payloadChunks = await Promise.all(
        chunks.map(async (chunk, index) => ({
          sequence: index,
          durationSec: chunk.duration,
          mimeType: chunk.blob.type || "audio/wav",
          chunkBase64: await blobToBase64(chunk.blob),
        })),
      )

      await finalizeMeeting(meetingId, payloadChunks)
      router.push(`/transcripts/${meetingId}`)
    } catch (error) {
      setRoomError(error instanceof Error ? error.message : "Failed to finalize meeting")
    } finally {
      setIsFinalizing(false)
    }
  }

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>{meeting?.title ?? "Meeting room"}</CardTitle>
          <CardDescription>
            Code: <span className="font-mono">{meeting?.code ?? "..."}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="overflow-hidden rounded-sm border border-border/50 bg-muted/20 text-foreground">
            <LiveWaveform
              active={isRecording}
              processing={isPaused}
              stream={stream}
              height={90}
              barWidth={3}
              barGap={1}
              barRadius={2}
              sensitivity={1.8}
              smoothingTimeConstant={0.85}
              fadeEdges
              fadeWidth={32}
              mode="static"
            />
          </div>

          <div className="text-center font-mono text-3xl tabular-nums tracking-tight">
            {formatTime(elapsed)}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isActive ? (
              <Button className="gap-2" onClick={onStart} disabled={isFinalizing}>
                <Mic className="size-4" />
                Start recording
              </Button>
            ) : (
              <Button variant="destructive" className="gap-2" onClick={onStopAndFinalize} disabled={isFinalizing}>
                <Square className="size-4" />
                {isFinalizing ? "Finalizing..." : "Stop & generate transcript"}
              </Button>
            )}

            {isActive && (
              <Button variant="outline" className="gap-2" onClick={isPaused ? resume : pause}>
                {isPaused ? (
                  <>
                    <Play className="size-4" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="size-4" />
                    Pause
                  </>
                )}
              </Button>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Uploaded chunks: {chunks.length} (5s WAV). Transcript is generated only after you stop recording.
          </p>

          {roomError && <p className="text-sm text-destructive">{roomError}</p>}
        </CardContent>
      </Card>
    </div>
  )
}
