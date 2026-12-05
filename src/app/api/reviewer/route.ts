import { NextRequest, NextResponse } from "next/server";
import { NAMES, REVIEWER_COOKIE } from "../../../database";

export async function POST(request: NextRequest) {
  let body: { userIndex?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const userIndex = Number(body.userIndex);
  if (!Number.isInteger(userIndex) || userIndex < 0 || userIndex >= NAMES.length) {
    return NextResponse.json(
      { error: "userIndex out of range" },
      { status: 400 }
    );
  }

  const response = NextResponse.json({
    ok: true,
    userId: `user-${userIndex}`,
    name: NAMES[userIndex],
  });

  response.cookies.set(REVIEWER_COOKIE, String(userIndex), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
