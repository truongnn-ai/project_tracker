import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";
import { Role, InviteType } from "@prisma/client";
import { randomUUID } from "crypto";

const inviteSchema = z.object({
  type: z.enum(["OPEN_LINK", "EMAIL"]),
  email: z.string().email().optional(),
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]).default("MEMBER"),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireMember(request, params.id, "ADMIN");
  if (auth instanceof Response) return auth;

  const body = await request.json();
  const parsed = inviteSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { type, email, role } = parsed.data;

  if (type === "EMAIL" && !email) {
    return errorResponse("VALIDATION_ERROR", "Email required for email invites", 422);
  }

  const code = randomUUID();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  const invite = await prisma.workspaceInvite.create({
    data: {
      workspaceId: params.id,
      type: type as InviteType,
      email: email || null,
      code,
      role: role as Role,
      expiresAt,
    },
  });

  if (type === "EMAIL" && email) {
    const workspace = await prisma.workspace.findUnique({ where: { id: params.id } });
    const joinUrl = `${process.env.NEXT_PUBLIC_APP_URL}/w/${workspace?.slug}/join?code=${code}`;
    console.log(`[MOCK EMAIL] To: ${email}`);
    console.log(`Subject: Workspace Invite`);
    console.log(`Body: Join here: ${joinUrl}`);
  }

  return jsonResponse(invite, 201);
}
