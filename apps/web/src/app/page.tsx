"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@my-better-t-app/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@my-better-t-app/ui/components/card"
import { Input } from "@my-better-t-app/ui/components/input"
import { Label } from "@my-better-t-app/ui/components/label"
import {
  createMeeting,
  joinMeeting,
  listTranscripts,
  type TranscriptListItem,
} from "@/lib/meeting-api"

function previewText(text: string) {
  if (!text) {
    return "Transcript is processing..."
  }

  return text.length > 120 ? `${text.slice(0, 120)}...` : text
}

export default function HomePage() {
  const router = useRouter()

  const [title, setTitle] = useState("")
  const [joinCode, setJoinCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loadingAction, setLoadingAction] = useState<"create" | "join" | null>(null)
  const [transcripts, setTranscripts] = useState<TranscriptListItem[]>([])
  const [loadingTranscripts, setLoadingTranscripts] = useState(true)

  useEffect(() => {
    async function loadTranscripts() {
      setLoadingTranscripts(true)
      try {
        const items = await listTranscripts()
        setTranscripts(items.slice(0, 6))
      } catch {
        setTranscripts([])
      } finally {
        setLoadingTranscripts(false)
      }
    }

    void loadTranscripts()
  }, [])

  async function onCreateMeeting() {
    setError(null)
    setLoadingAction("create")
    try {
      const meeting = await createMeeting(title.trim() || undefined)
      router.push(`/meetings/${meeting.id}`)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create meeting")
    } finally {
      setLoadingAction(null)
    }
  }

  async function onJoinMeeting() {
    setError(null)
    setLoadingAction("join")
    try {
      const meeting = await joinMeeting(joinCode.trim().toUpperCase())
      router.push(`/meetings/${meeting.id}`)
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "Failed to join meeting")
    } finally {
      setLoadingAction(null)
    }
  }

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">Quick Meeting Transcriber</h1>
        <p className="text-sm text-muted-foreground">
          Create or join a room, record, then view transcript below.
        </p>
      </div>

      <div className="grid gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Create Meeting</CardTitle>
            <CardDescription>Start a room and share the code.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="meeting-title">Meeting title</Label>
              <Input
                id="meeting-title"
                placeholder="Daily standup"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <Button onClick={onCreateMeeting} disabled={loadingAction !== null}>
              {loadingAction === "create" ? "Creating..." : "Create and start"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Join Meeting</CardTitle>
            <CardDescription>Enter meeting code from host.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="join-code">Meeting code</Label>
              <Input
                id="join-code"
                placeholder="A1B2C3"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              />
            </div>
            <Button
              variant="outline"
              onClick={onJoinMeeting}
              disabled={loadingAction !== null || joinCode.trim().length < 4}
            >
              {loadingAction === "join" ? "Joining..." : "Join"}
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Transcripts</CardTitle>
            <CardDescription>Latest completed or processing meetings.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {loadingTranscripts && <p className="text-sm text-muted-foreground">Loading transcripts...</p>}
            {!loadingTranscripts && transcripts.length === 0 && (
              <p className="text-sm text-muted-foreground">No transcripts yet.</p>
            )}
            {!loadingTranscripts &&
              transcripts.map((item) => (
                <div key={item.id} className="rounded border border-border/60 p-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">Code {item.code} | {item.status}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{previewText(item.fullText)}</p>
                  <Link href={`/transcripts/${item.meetingId}`} className="mt-2 inline-block text-sm underline">
                    Open transcript
                  </Link>
                </div>
              ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
