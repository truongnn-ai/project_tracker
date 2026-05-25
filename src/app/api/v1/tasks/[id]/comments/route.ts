import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse, errorResponse } from "@/lib/api";
import { broadcast } from "@/lib/stream";

const createSchema = z.object({
  content: z.string().min(1).max(5000),
  parentId: z.string().optional(),
});

async function getTaskWorkspaceId(taskId: string): Promise<string | null> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { project: true },
  });
  return task?.project.workspaceId ?? null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const workspaceId = await getTaskWorkspaceId(params.id);
  if (!workspaceId) {
    return errorResponse("NOT_FOUND", "Task not found", 404);
  }

  const auth = await requireMember(request, workspaceId, "MEMBER");
  if (auth instanceof Response) return auth;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Invalid input", 422);
  }

  const { content, parentId } = parsed.data;

  // Validate parent exists and is top-level
  if (parentId) {
    const parent = await prisma.comment.findUnique({
      where: { id: parentId },
    });
    if (!parent || parent.taskId !== params.id || parent.parentId) {
      return errorResponse("VALIDATION_ERROR", "Invalid parent comment", 422);
    }
  }

  const comment = await prisma.$transaction(async (tx) => {
    const c = await tx.comment.create({
      data: {
        taskId: params.id,
        authorId: auth.userId,
        content,
        parentId,
      },
      include: {
        author: { select: { id: true, name: true } },
      },
    });

    await tx.activity.create({
      data: {
        taskId: params.id,
        type: "COMMENTED",
        actorId: auth.userId,
        newValue: c.id,
      },
    });

    return c;
  });

  broadcast(workspaceId, "comment_added", { commentId: comment.id, taskId: params.id });

  return jsonResponse(comment, 201);
}
