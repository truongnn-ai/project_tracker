import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";
import { canDeleteProject } from "@/lib/permissions";

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
});

async function getProjectAndVerify(
  request: NextRequest,
  projectId: string
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
  });

  if (!project) {
    return { error: errorResponse("NOT_FOUND", "Project not found", 404) as Response };
  }

  const auth = await requireMember(request, project.workspaceId);
  if (auth instanceof Response) {
    return { error: auth };
  }

  return { project, auth };
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getProjectAndVerify(request, params.id);
  if (result.error) return result.error;

  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: {
      tasks: {
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          assigneeId: true,
          dueDate: true,
        },
        orderBy: { updatedAt: "desc" },
      },
    },
  });

  return jsonResponse(project);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getProjectAndVerify(request, params.id);
  if (result.error) return result.error;

  if (!canDeleteProject(result.auth.role)) {
    return errorResponse("FORBIDDEN", "Admin required", 403);
  }

  const body = await request.json();
  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const project = await prisma.project.update({
    where: { id: params.id },
    data: parsed.data,
  });

  return jsonResponse(project);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getProjectAndVerify(request, params.id);
  if (result.error) return result.error;

  if (!canDeleteProject(result.auth.role)) {
    return errorResponse("FORBIDDEN", "Admin required", 403);
  }

  await prisma.project.delete({ where: { id: params.id } });
  return jsonResponse({ success: true });
}
