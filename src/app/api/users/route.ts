import { NextRequest, NextResponse } from "next/server";
import { getReviewerAvatar, NAMES } from "../../../database";

/**
 * Get users' info from their ID for Liveblocks resolveUsers.
 */
function getUser(userId: string) {
  const match = /^user-(\d+)$/.exec(userId);
  if (!match) {
    return;
  }

  const userIndex = Number(match[1]);
  if (userIndex < 0 || userIndex >= NAMES.length) {
    return;
  }

  return {
    name: NAMES[userIndex],
    avatar: getReviewerAvatar(userIndex),
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userIds = searchParams.getAll("userIds");

  if (!userIds || !Array.isArray(userIds)) {
    return new NextResponse("Missing or invalid userIds", { status: 400 });
  }

  return NextResponse.json(userIds.map((userId) => getUser(userId)));
}
