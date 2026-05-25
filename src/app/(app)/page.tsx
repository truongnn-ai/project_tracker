import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { verifyAccessToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function HomePage() {
  const cookieStore = cookies();
  const accessToken = cookieStore.get("accessToken")?.value;

  if (!accessToken) {
    redirect("/login");
  }

  const payload = await verifyAccessToken(accessToken);
  if (!payload) {
    redirect("/login");
  }

  const membership = await prisma.workspaceMember.findFirst({
    where: { userId: payload.sub },
    include: { workspace: true },
    orderBy: { joinedAt: "desc" },
  });

  if (membership) {
    redirect(`/w/${membership.workspace.slug}/projects`);
  }

  redirect("/workspaces");
}
