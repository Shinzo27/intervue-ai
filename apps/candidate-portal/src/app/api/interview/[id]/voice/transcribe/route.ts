import { NextRequest, NextResponse } from "next/server";

/**
 * Same-origin proxy for voice transcription (voice-interviews-plan.md, day 3).
 *
 * The ai-service is an internal service with no CORS, so the browser never
 * talks to it directly. This forwards the multipart recording unchanged and
 * passes the candidate's invite token through as `X-Interview-Token` — the
 * ai-service refuses a token that does not belong to this interview.
 */
const AI_SERVICE = process.env.AI_SERVICE_URL ?? "http://localhost:3100";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;

  try {
    const form = await req.formData();
    const res = await fetch(`${AI_SERVICE}/interviews/${id}/transcribe`, {
      method: "POST",
      headers: { "X-Interview-Token": req.headers.get("x-interview-token") ?? "" },
      body: form,
      cache: "no-store",
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          message:
            error instanceof Error
              ? `transcription unavailable: ${error.message}`
              : "transcription unavailable",
        },
      },
      { status: 502 },
    );
  }
}
