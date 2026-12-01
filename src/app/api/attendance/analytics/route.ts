import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { AttendanceAnalyticsOrchestrator } from "@/lib/attendance/ai/orchestrator";
import { enforceRateLimit, RATE_LIMIT_TIERS } from "@/lib/rateLimit";

const AnalyticsQuestionSchema = z.object({
  message: z.string().trim().min(1).max(500).optional(),
  question: z.string().trim().min(1).max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult instanceof NextResponse) return authResult;
    const user = authResult;

    if (user.activeRole === "CLIENT") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Analytics assistant is restricted to internal staff." },
        { status: 403 }
      );
    }

    const rateLimited = enforceRateLimit(req, RATE_LIMIT_TIERS.AI, `attendance-ai:${user.id}`);
    if (rateLimited) return rateLimited;

    const body = await req.json().catch(() => ({}));
    const parsed = AnalyticsQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Question must be between 1 and 500 characters.",
        },
        { status: 400 }
      );
    }

    const question = parsed.data.message || parsed.data.question;
    if (!question) {
      return NextResponse.json(
        { success: false, error: "Missing 'message' or 'question' in request body." },
        { status: 400 }
      );
    }

    const response = await AttendanceAnalyticsOrchestrator.processQuestion(question, user);
    const status = response.error === "Forbidden" ? 403 : 200;

    return NextResponse.json(response, { status });
  } catch (error: unknown) {
    console.error("[API /api/attendance/analytics Error]:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error in Analytics Assistant" },
      { status: 500 }
    );
  }
}
