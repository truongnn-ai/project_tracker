import { NextRequest } from "next/server";
import { TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";
import { broadcast } from "@/lib/stream";

const createSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  priority: z.enum(["LOW", "MED", "HIGH"]).default("MED"),
  assigneeId: z.string().optional(),
  dueDate: z.string().datetime().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
  });

  if (!project) {
    return errorResponse("NOT_FOUND", "Project not found", 404);
  }

  const auth = await requireMember(request, project.workspaceId);
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as string | undefined;

  const tasks = await prisma.task.findMany({
    where: {
      projectId: params.id,
      ...(status ? { status: status as TaskStatus } : {}),
    },
    include: {
      assignee: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return jsonResponse(tasks);
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
  });

  if (!project) {
    return errorResponse("NOT_FOUND", "Project not found", 404);
  }

  const auth = await requireMember(request, project.workspaceId, "MEMBER");
  if (auth instanceof Response) return auth;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const task = await prisma.$transaction(async (tx) => {
    const t = await tx.task.create({
      data: {
        ...parsed.data,
        projectId: params.id,
        status: "TODO",
        dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : undefined,
      },
    });

    await tx.activity.create({
      data: {
        taskId: t.id,
        type: "CREATED",
        actorId: auth.userId,
      },
    });

    return t;
  });

  broadcast(project.workspaceId, "task_created", { taskId: task.id, projectId: params.id });

  return jsonResponse(task, 201);
}
