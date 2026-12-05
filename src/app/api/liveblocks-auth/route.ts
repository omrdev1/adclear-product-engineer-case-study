import { Liveblocks } from "@liveblocks/node";
import { getReviewerAvatar, NAMES, REVIEWER_COOKIE } from "../../../database";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;

  if (!secret || !secret.startsWith("sk_")) {
    return NextResponse.json(
      {
        error: "MISSING_LIVEBLOCKS_KEY",
        message:
          "LIVEBLOCKS_SECRET_KEY is missing or invalid. Add your sk_dev_... key to .env.local and restart the dev server.",
      },
      { status: 503 }
    );
  }

  const liveblocks = new Liveblocks({ secret });

  // Persist reviewer identity across refreshes so comment edit/delete ownership
  // stays consistent. Defaults to Omar Ahmad (index 0) and can be switched live
  // via the header Switch Reviewer menu.
  const existingCookie = request.cookies.get(REVIEWER_COOKIE)?.value;
  const parsed = existingCookie !== undefined ? Number(existingCookie) : NaN;
  const userIndex =
    Number.isInteger(parsed) && parsed >= 0 && parsed < NAMES.length
      ? parsed
      : 0;

  const session = liveblocks.prepareSession(`user-${userIndex}`, {
    userInfo: {
      name: NAMES[userIndex],
      avatar: getReviewerAvatar(userIndex),
    },
  });

  session.allow("adclear:*", ["*:write"]);

  const { status, body } = await session.authorize();
  const response = new NextResponse(body, { status });

  if (existingCookie === undefined || Number.isNaN(parsed)) {
    response.cookies.set(REVIEWER_COOKIE, String(userIndex), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return response;
}
