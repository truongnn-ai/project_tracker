import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/hash";
import { jsonResponse, errorResponse } from "@/lib/api";

const schema = z.object({
  token: z.string().uuid(),
  password: z.string().min(8).max(100),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { token, password } = parsed.data;

  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: token },
  });

  if (!reset || reset.expiresAt < new Date() || reset.usedAt) {
    return errorResponse("INVALID_TOKEN", "Token expired or invalid", 400);
  }

  const passwordHash = await hashPassword(password);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: reset.userId },
      data: { passwordHash },
    }),
    prisma.passwordReset.update({
      where: { id: reset.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return jsonResponse({ success: true });
}
