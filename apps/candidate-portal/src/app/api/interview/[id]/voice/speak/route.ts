import { NextRequest, NextResponse } from "next/server";

/**
 * Same-origin proxy for text-to-speech (voice-interviews-plan.md, day 3).
 *
 * Answers with the audio bytes and their content type so the browser can play
 * them directly; errors stay JSON so the client can fall back to reading the
 * question on screen.
 */
const AI_SERVICE = process.env.AI_SERVICE_URL ?? "http://localhost:3100";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;

  try {
    const res = await fetch(`${AI_SERVICE}/interviews/${id}/speak`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Interview-Token": req.headers.get("x-interview-token") ?? "",
      },
      body: await req.text(),
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text();
      return new NextResponse(text, {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const audio = await res.arrayBuffer();
    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          message:
            error instanceof Error
              ? `speech unavailable: ${error.message}`
              : "speech unavailable",
        },
      },
      { status: 502 },
    );
  }
}
