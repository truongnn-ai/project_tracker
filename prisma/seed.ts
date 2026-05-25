import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/hash";

async function main() {
  const passwordHash = await hashPassword("password123");
  const user = await prisma.user.create({
    data: {
      email: "demo@example.com",
      name: "Demo User",
      passwordHash,
    },
  });

  const workspace = await prisma.workspace.create({
    data: {
      name: "Demo Workspace",
      slug: "demo",
      ownerId: user.id,
      inviteCode: "demo-invite",
      members: {
        create: { userId: user.id, role: "OWNER" },
      },
    },
  });

  const project = await prisma.project.create({
    data: {
      name: "Demo Project",
      workspaceId: workspace.id,
    },
  });

  await prisma.task.create({
    data: {
      title: "First task",
      projectId: project.id,
      status: "TODO",
      priority: "MED",
    },
  });

  console.log("Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
