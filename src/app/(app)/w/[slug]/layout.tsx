import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { verifyAccessToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { slug: string };
}) {
  const cookieStore = cookies();
  const accessToken = cookieStore.get("accessToken")?.value;

  if (!accessToken) redirect("/login");

  const payload = await verifyAccessToken(accessToken);
  if (!payload) redirect("/login");

  const workspace = await prisma.workspace.findUnique({
    where: { slug: params.slug },
  });

  if (!workspace) redirect("/workspaces");

  const member = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: { workspaceId: workspace.id, userId: payload.sub },
    },
  });

  if (!member) redirect("/workspaces");

  return (
    <div className="flex h-[calc(100vh-60px)]">
      <aside className="w-64 bg-white border-r p-4">
        <nav className="space-y-2">
          <a
            href={`/w/${params.slug}/projects`}
            className="block px-3 py-2 rounded hover:bg-gray-100 text-sm font-medium"
          >
            Projects
          </a>
        </nav>
      </aside>
      <div className="flex-1 overflow-auto p-6">{children}</div>
    </div>
  );
}
