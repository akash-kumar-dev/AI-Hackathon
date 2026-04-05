"use client"

import { useEffect, useState } from "react"
import Link from "next/link"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@my-better-t-app/ui/components/card"
import { listTranscripts, type TranscriptListItem } from "@/lib/meeting-api"

function previewText(text: string) {
  if (!text) {
    return "Transcript is still processing..."
  }

  return text.length > 160 ? `${text.slice(0, 160)}...` : text
}

export default function TranscriptDashboardPage() {
  const [items, setItems] = useState<TranscriptListItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadItems() {
      setLoading(true)
      setError(null)

      try {
        const rows = await listTranscripts()
        setItems(rows)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load transcripts")
      } finally {
        setLoading(false)
      }
    }

    void loadItems()
  }, [])

  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Transcript dashboard</h1>
        <p className="text-sm text-muted-foreground">All generated meeting transcripts are listed here.</p>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading transcripts...</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {!loading && items.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No transcripts yet</CardTitle>
            <CardDescription>Finish a meeting recording to generate your first transcript.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {items.map((item) => (
        <Card key={item.id}>
          <CardHeader>
            <CardTitle>{item.title}</CardTitle>
            <CardDescription>
              Code {item.code} | Status: {item.status}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">{previewText(item.fullText)}</p>
            <Link href={`/transcripts/${item.meetingId}`} className="text-sm font-medium underline underline-offset-4">
              Open transcript
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
