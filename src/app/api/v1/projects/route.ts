import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const workspaceId = request.headers.get("x-workspace-id");
  if (!workspaceId) {
    return errorResponse("VALIDATION_ERROR", "x-workspace-id required", 422);
  }

  const auth = await requireMember(request, workspaceId);
  if (auth instanceof Response) return auth;

  const projects = await prisma.project.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(projects);
}

export async function POST(request: NextRequest) {
  const workspaceId = request.headers.get("x-workspace-id");
  if (!workspaceId) {
    return errorResponse("VALIDATION_ERROR", "x-workspace-id required", 422);
  }

  const auth = await requireMember(request, workspaceId, "ADMIN");
  if (auth instanceof Response) return auth;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const project = await prisma.project.create({
    data: {
      ...parsed.data,
      workspaceId,
    },
  });

  return jsonResponse(project, 201);
}
