import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comparePassword } from "@/lib/hash";
import {
  createAccessToken,
  createRefreshToken,
  setAuthCookies,
} from "@/lib/auth";
import { jsonResponse, errorResponse } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return errorResponse("UNAUTHORIZED", "Invalid credentials", 401);
  }

  const valid = await comparePassword(password, user.passwordHash);
  if (!valid) {
    return errorResponse("UNAUTHORIZED", "Invalid credentials", 401);
  }

  const accessToken = await createAccessToken(user.id, user.email);
  const refreshToken = await createRefreshToken(user.id);
  setAuthCookies(accessToken, refreshToken);

  return jsonResponse({
    user: { id: user.id, email: user.email, name: user.name },
  });
}
