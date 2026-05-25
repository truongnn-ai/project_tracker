import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getUserId, jsonResponse, errorResponse } from "@/lib/api";

const joinSchema = z.object({
  code: z.string().uuid(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const userId = getUserId(request);
  if (!userId) {
    return errorResponse("UNAUTHORIZED", "Authentication required", 401);
  }

  const body = await request.json();
  const parsed = joinSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid code", 422);
  }

  const { code } = parsed.data;

  const invite = await prisma.workspaceInvite.findUnique({
    where: { code },
  });

  if (!invite || invite.workspaceId !== params.id) {
    return errorResponse("NOT_FOUND", "Invite not found", 404);
  }

  if (invite.expiresAt < new Date() || invite.usedAt) {
    return errorResponse("INVALID_INVITE", "Invite expired or used", 400);
  }

  if (invite.type === "EMAIL" && invite.email) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user?.email !== invite.email) {
      return errorResponse("FORBIDDEN", "Invite is for a different email", 403);
    }
  }

  const existing = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: params.id, userId } },
  });

  if (existing) {
    return errorResponse("CONFLICT", "Already a member", 409);
  }

  await prisma.$transaction([
    prisma.workspaceMember.create({
      data: {
        workspaceId: params.id,
        userId,
        role: invite.role,
      },
    }),
    prisma.workspaceInvite.update({
      where: { id: invite.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return jsonResponse({ success: true });
}
