import { describe, it, expect, vi } from "vitest";
import { prisma } from "../../src/lib/prisma";
import { hashPassword } from "../../src/lib/hash";
import { composeAndSendDigest } from "../../src/lib/jobs";

describe("Nightly Digest", () => {
  it("composes digest with new comments, status changes, and assignments", async () => {
    const user = await prisma.user.create({
      data: {
        email: "digest@test.com",
        name: "Digest User",
        passwordHash: await hashPassword("password123"),
      },
    });

    const workspace = await prisma.workspace.create({
      data: {
        name: "Digest Workspace",
        slug: `digest-${Date.now()}`,
        inviteCode: "test",
        ownerId: user.id,
        members: {
          create: { userId: user.id, role: "OWNER" },
        },
      },
    });

    const project = await prisma.project.create({
      data: {
        name: "Digest Project",
        workspaceId: workspace.id,
      },
    });

    const task = await prisma.task.create({
      data: {
        title: "Digest Task",
        status: "TODO",
        priority: "MED",
        projectId: project.id,
        assigneeId: user.id,
      },
    });

    // Create a comment from another user on the assigned task
    const otherUser = await prisma.user.create({
      data: {
        email: "other@test.com",
        name: "Other User",
        passwordHash: await hashPassword("password123"),
      },
    });

    await prisma.comment.create({
      data: {
        taskId: task.id,
        authorId: otherUser.id,
        content: "This is a new comment on your task",
      },
    });

    // Create a status change activity
    await prisma.activity.create({
      data: {
        taskId: task.id,
        type: "STATUS_CHANGED",
        actorId: otherUser.id,
        oldValue: "TODO",
        newValue: "IN_PROGRESS",
      },
    });

    // Create an assignment activity
    await prisma.activity.create({
      data: {
        taskId: task.id,
        type: "ASSIGNED",
        actorId: otherUser.id,
        newValue: user.id,
      },
    });

    // Mock console.log to capture output
    const logs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => {
      logs.push(args.map((a) => String(a)).join(" "));
    };

    const member = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
    });

    if (!member) throw new Error("Member not found");

    await composeAndSendDigest(
      user,
      workspace,
      member
    );

    console.log = originalLog;

    const digest = logs.join("\n");
    expect(digest).toContain("Nightly Digest for Digest Workspace");
    expect(digest).toContain("New Comments:");
    expect(digest).toContain("Other User on \"Digest Task\"");
    expect(digest).toContain("This is a new comment on your task");
    expect(digest).toContain("Status Changes:");
    expect(digest).toContain("\"Digest Task\": TODO → IN_PROGRESS");
    expect(digest).toContain("New Assignments:");
    expect(digest).toContain("\"Digest Task\"");

    // Verify lastDigestAt was updated
    const updatedMember = await prisma.workspaceMember.findUnique({
      where: { id: member.id },
    });
    expect(updatedMember?.lastDigestAt).not.toBeNull();
  });

  it("skips digest when there is nothing new", async () => {
    const user = await prisma.user.create({
      data: {
        email: "empty-digest@test.com",
        name: "Empty User",
        passwordHash: await hashPassword("password123"),
      },
    });

    const workspace = await prisma.workspace.create({
      data: {
        name: "Empty Workspace",
        slug: `empty-${Date.now()}`,
        inviteCode: "test",
        ownerId: user.id,
        members: {
          create: { userId: user.id, role: "OWNER" },
        },
      },
    });

    const logs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => {
      logs.push(args.map((a) => String(a)).join(" "));
    };

    const member = await prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
    });

    if (!member) throw new Error("Member not found");

    await composeAndSendDigest(user, workspace, member);

    console.log = originalLog;

    expect(logs.length).toBe(0);
  });
});
