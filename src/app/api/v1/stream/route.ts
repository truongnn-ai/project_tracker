import { NextRequest } from "next/server";
import { verifyAccessToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addClient } from "@/lib/stream";
import { errorResponse } from "@/lib/api";

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get("accessToken")?.value;
  if (!accessToken) {
    return errorResponse("UNAUTHORIZED", "Authentication required", 401);
  }

  const payload = await verifyAccessToken(accessToken);
  if (!payload) {
    return errorResponse("UNAUTHORIZED", "Invalid token", 401);
  }

  const workspaceId = request.headers.get("x-workspace-id");
  if (!workspaceId) {
    return errorResponse("VALIDATION_ERROR", "x-workspace-id required", 422);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: payload.sub } },
  });

  if (!member) {
    return errorResponse("FORBIDDEN", "Not a workspace member", 403);
  }

  const stream = new ReadableStream<string>({
    start(controller) {
      const cleanup = addClient(workspaceId, {
        controller,
        userId: payload.sub,
      });

      // Send initial connection event
      controller.enqueue(`event: connected\ndata: {}\n\n`);

      // Heartbeat
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(`event: heartbeat\ndata: {}\n\n`);
        } catch {
          clearInterval(heartbeat);
          cleanup();
        }
      }, 30000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        cleanup();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
