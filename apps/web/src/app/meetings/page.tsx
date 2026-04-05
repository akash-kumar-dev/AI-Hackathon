"use client"

import { useState } from "react"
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
import { createMeeting, joinMeeting } from "@/lib/meeting-api"

export default function MeetingsPage() {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [joinCode, setJoinCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loadingAction, setLoadingAction] = useState<"create" | "join" | null>(null)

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
    <div className="container mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>Start a meeting</CardTitle>
          <CardDescription>Create a room and share the code with everyone.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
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
            {loadingAction === "create" ? "Creating..." : "Create meeting"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Join with code</CardTitle>
          <CardDescription>Use the 6-character meeting code to join.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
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
            {loadingAction === "join" ? "Joining..." : "Join meeting"}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </div>
  )
}
