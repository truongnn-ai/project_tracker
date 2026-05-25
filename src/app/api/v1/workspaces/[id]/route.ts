import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMember, jsonResponse } from "@/lib/api";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireMember(request, params.id);
  if (auth instanceof Response) return auth;

  const workspace = await prisma.workspace.findUnique({
    where: { id: params.id },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      projects: true,
    },
  });

  return jsonResponse(workspace);
}
