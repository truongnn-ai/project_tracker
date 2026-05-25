import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";
import { canDeleteTask } from "@/lib/permissions";
import { TaskStatus } from "@prisma/client";
import { broadcast } from "@/lib/stream";

const VALID_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["IN_REVIEW", "TODO"],
  IN_REVIEW: ["DONE", "IN_PROGRESS"],
  DONE: ["IN_PROGRESS"],
};

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]).optional(),
  priority: z.enum(["LOW", "MED", "HIGH"]).optional(),
  assigneeId: z.string().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
});

async function getTaskAndVerify(request: NextRequest, taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: true },
  });

  if (!task) {
    return { error: errorResponse("NOT_FOUND", "Task not found", 404) as Response };
  }

  const auth = await requireMember(request, task.project.workspaceId, "MEMBER");
  if (auth instanceof Response) {
    return { error: auth };
  }

  return { task, auth };
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getTaskAndVerify(request, params.id);
  if (result.error) return result.error;

  const task = await prisma.task.findUnique({
    where: { id: params.id },
    include: {
      assignee: { select: { id: true, name: true } },
      comments: {
        where: { parentId: null },
        include: {
          author: { select: { id: true, name: true } },
          replies: {
            include: { author: { select: { id: true, name: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      activities: {
        include: { actor: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return jsonResponse(task);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getTaskAndVerify(request, params.id);
  if (result.error) return result.error;

  const { task, auth } = result;
  const body = await request.json();
  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const updates = parsed.data;

  // Validate status transition
  if (updates.status && updates.status !== task.status) {
    const validNext = VALID_TRANSITIONS[task.status];
    if (!validNext.includes(updates.status)) {
      return errorResponse(
        "INVALID_STATUS_TRANSITION",
        `Cannot transition from ${task.status} to ${updates.status}`,
        409
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.task.update({
      where: { id: params.id },
      data: {
        ...updates,
        dueDate: updates.dueDate === null
          ? null
          : updates.dueDate
          ? new Date(updates.dueDate)
          : undefined,
      },
    });

    // Log activity for status change
    if (updates.status && updates.status !== task.status) {
      await tx.activity.create({
        data: {
          taskId: params.id,
          type: "STATUS_CHANGED",
          actorId: auth.userId,
          oldValue: task.status,
          newValue: updates.status,
        },
      });
    }

    // Log activity for assignee change
    if (updates.assigneeId !== undefined && updates.assigneeId !== task.assigneeId) {
      await tx.activity.create({
        data: {
          taskId: params.id,
          type: updates.assigneeId ? "ASSIGNED" : "UNASSIGNED",
          actorId: auth.userId,
          newValue: updates.assigneeId || null,
        },
      });
    }

    return t;
  });

  broadcast(task.project.workspaceId, "task_updated", { taskId: params.id });

  return jsonResponse(updated);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const result = await getTaskAndVerify(request, params.id);
  if (result.error) return result.error;

  if (!canDeleteTask(result.auth.role)) {
    return errorResponse("FORBIDDEN", "Admin required", 403);
  }

  const workspaceId = result.task.project.workspaceId;
  await prisma.task.delete({ where: { id: params.id } });

  broadcast(workspaceId, "task_deleted", { taskId: params.id });

  return jsonResponse({ success: true });
}
