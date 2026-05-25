import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { revokeRefreshToken, clearAuthCookies } from "@/lib/auth";
import { jsonResponse } from "@/lib/api";

export async function POST(request: NextRequest) {
  const cookieStore = cookies();
  const refreshToken = cookieStore.get("refreshToken")?.value;

  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }

  clearAuthCookies();
  return jsonResponse({ success: true });
}
