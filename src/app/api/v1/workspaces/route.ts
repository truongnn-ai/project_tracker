import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getUserId, jsonResponse, errorResponse } from "@/lib/api";
import { randomUUID } from "crypto";

const createSchema = z.object({
  name: z.string().min(1).max(100),
});

export async function GET(request: NextRequest) {
  const userId = getUserId(request);
  if (!userId) {
    return errorResponse("UNAUTHORIZED", "Authentication required", 401);
  }

  const memberships = await prisma.workspaceMember.findMany({
    where: { userId },
    include: { workspace: true },
  });

  const workspaces = memberships.map((m) => ({
    ...m.workspace,
    role: m.role,
  }));

  return jsonResponse(workspaces);
}

export async function POST(request: NextRequest) {
  const userId = getUserId(request);
  if (!userId) {
    return errorResponse("UNAUTHORIZED", "Authentication required", 401);
  }

  const body = await request.json();
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { name } = parsed.data;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const inviteCode = randomUUID();

  try {
    const workspace = await prisma.workspace.create({
      data: {
        name,
        slug,
        ownerId: userId,
        inviteCode,
        members: {
          create: { userId, role: "OWNER" },
        },
      },
    });

    return jsonResponse(workspace, 201);
  } catch {
    return errorResponse("CONFLICT", "Workspace slug already exists", 409);
  }
}
