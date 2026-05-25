import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./prisma";
import { Role } from "@prisma/client";
import type { ApiResponse } from "@/types";

const MINIMUM_ROLE_LEVEL: Record<Role, number> = {
  OWNER: 0,
  ADMIN: 1,
  MEMBER: 2,
  VIEWER: 3,
};

export function jsonResponse<T>(
  data: T,
  status = 200
): NextResponse<ApiResponse<T>> {
  return NextResponse.json({ data, error: null }, { status });
}

export function errorResponse(
  code: string,
  message: string,
  status = 400
): NextResponse<ApiResponse<never>> {
  return NextResponse.json({ data: null, error: { code, message } }, { status });
}

export async function requireMember(
  request: NextRequest,
  workspaceId: string,
  minimumRole: Role = "VIEWER"
): Promise<{ userId: string; role: Role } | NextResponse> {
  const userId = request.headers.get("x-user-id");

  if (!userId) {
    return errorResponse("UNAUTHORIZED", "Authentication required", 401);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });

  if (!member) {
    return errorResponse("NOT_FOUND", "Workspace not found", 404);
  }

  if (MINIMUM_ROLE_LEVEL[member.role] > MINIMUM_ROLE_LEVEL[minimumRole]) {
    return errorResponse("FORBIDDEN", "Insufficient permissions", 403);
  }

  return { userId, role: member.role };
}

export function getUserId(request: NextRequest): string | null {
  return request.headers.get("x-user-id");
}
