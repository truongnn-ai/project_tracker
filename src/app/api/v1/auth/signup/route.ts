import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/hash";
import {
  createAccessToken,
  createRefreshToken,
  setAuthCookies,
} from "@/lib/auth";
import { jsonResponse, errorResponse } from "@/lib/api";

const signupSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  password: z.string().min(8).max(100),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = signupSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { email, name, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return errorResponse("CONFLICT", "Email already registered", 409);
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, name, passwordHash },
    select: { id: true, email: true, name: true },
  });

  const accessToken = await createAccessToken(user.id, user.email);
  const refreshToken = await createRefreshToken(user.id);
  setAuthCookies(accessToken, refreshToken);

  return jsonResponse({ user });
}
