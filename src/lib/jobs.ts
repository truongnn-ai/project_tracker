import PgBoss from "pg-boss";
import { prisma } from "./prisma";

const boss = new PgBoss(process.env.DATABASE_URL!);

export async function startJobs(): Promise<void> {
  await boss.start();

  await boss.schedule("nightly-digest", "0 2 * * *", {});

  await boss.work("nightly-digest", async () => {
    await runDigestJob();
  });

  console.log("[jobs] pg-boss worker started");
}

export async function stopJobs(): Promise<void> {
  await boss.stop();
}

async function runDigestJob(): Promise<void> {
  const now = new Date();

  const workspaces = await prisma.workspace.findMany();

  for (const workspace of workspaces) {
    // Check if it's around 2 AM in the workspace timezone
    const localHour = new Date(
      now.toLocaleString("en-US", { timeZone: workspace.timezone })
    ).getHours();

    if (localHour !== 2) continue;

    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId: workspace.id },
      include: { user: true },
    });

    for (const member of members) {
      await composeAndSendDigest(member.user, workspace, member);
    }
  }
}

export async function composeAndSendDigest(
  user: { id: string; email: string; name: string },
  workspace: { id: string; name: string },
  member: { id: string; lastDigestAt: Date | null }
): Promise<void> {
  const since = member.lastDigestAt ?? new Date(Date.now() - 24 * 60 * 60 * 1000);

  const assignedTaskIds = await prisma.task.findMany({
    where: { assigneeId: user.id },
    select: { id: true },
  });
  const taskIds = assignedTaskIds.map((t) => t.id);

  const commentedTaskIds = await prisma.comment.findMany({
    where: { authorId: user.id },
    select: { taskId: true },
    distinct: ["taskId"],
  });
  const allTaskIds = Array.from(new Set([...taskIds, ...commentedTaskIds.map((c) => c.taskId)]));

  const newComments = await prisma.comment.findMany({
    where: {
      taskId: { in: allTaskIds },
      createdAt: { gt: since },
      authorId: { not: user.id },
    },
    include: { task: { select: { title: true } }, author: { select: { name: true } } },
  });

  const statusChanges = await prisma.activity.findMany({
    where: {
      taskId: { in: taskIds },
      type: "STATUS_CHANGED",
      createdAt: { gt: since },
    },
    include: { task: { select: { title: true } } },
  });

  const newAssignments = await prisma.activity.findMany({
    where: {
      type: "ASSIGNED",
      newValue: user.id,
      createdAt: { gt: since },
    },
    include: { task: { select: { title: true } } },
  });

  if (newComments.length === 0 && statusChanges.length === 0 && newAssignments.length === 0) {
    return;
  }

  let body = `Nightly Digest for ${workspace.name}\n\n`;

  if (newComments.length > 0) {
    body += `New Comments:\n`;
    for (const c of newComments) {
      body += `- ${c.author.name} on "${c.task.title}": ${c.content.slice(0, 100)}${c.content.length > 100 ? "..." : ""}\n`;
    }
    body += `\n`;
  }

  if (statusChanges.length > 0) {
    body += `Status Changes:\n`;
    for (const a of statusChanges) {
      body += `- "${a.task.title}": ${a.oldValue} → ${a.newValue}\n`;
    }
    body += `\n`;
  }

  if (newAssignments.length > 0) {
    body += `New Assignments:\n`;
    for (const a of newAssignments) {
      body += `- "${a.task.title}"\n`;
    }
    body += `\n`;
  }

  console.log(`[MOCK EMAIL] To: ${user.email}`);
  console.log(`Subject: [${workspace.name}] Daily Digest`);
  console.log(`Body:\n${body}`);

  await prisma.workspaceMember.update({
    where: { id: member.id },
    data: { lastDigestAt: new Date() },
  });
}

export { boss };
