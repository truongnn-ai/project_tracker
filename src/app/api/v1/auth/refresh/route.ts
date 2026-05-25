import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  createAccessToken,
  rotateRefreshToken,
  setAuthCookies,
} from "@/lib/auth";
import { jsonResponse, errorResponse } from "@/lib/api";

export async function POST(request: NextRequest) {
  const cookieStore = cookies();
  const refreshToken = cookieStore.get("refreshToken")?.value;

  if (!refreshToken) {
    return errorResponse("UNAUTHORIZED", "No refresh token", 401);
  }

  const newRefreshToken = await rotateRefreshToken(refreshToken);
  if (!newRefreshToken) {
    return errorResponse("UNAUTHORIZED", "Invalid refresh token", 401);
  }

  const user = await prisma.user.findFirst({
    where: { refreshTokens: { some: { tokenHash: newRefreshToken } } },
    select: { id: true, email: true, name: true },
  });

  if (!user) {
    return errorResponse("UNAUTHORIZED", "User not found", 401);
  }

  const accessToken = await createAccessToken(user.id, user.email);
  setAuthCookies(accessToken, newRefreshToken);

  return jsonResponse({ user });
}
