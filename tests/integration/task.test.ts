import { describe, it, expect } from "vitest";
import { prisma } from "../../src/lib/prisma";
import { hashPassword } from "../../src/lib/hash";
import { GET, PATCH } from "../../src/app/api/v1/tasks/[id]/route";
import { NextRequest } from "next/server";

function mockRequest(options: {
  url?: string;
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}): NextRequest {
  const url = new URL(options.url || "http://localhost:3000/api/v1/test");
  return new NextRequest(url, {
    method: options.method || "GET",
    headers: options.headers || {},
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

async function seedUser(email: string) {
  return prisma.user.create({
    data: {
      email,
      name: "Test",
      passwordHash: await hashPassword("password123"),
    },
  });
}

async function seedWorkspace(ownerId: string) {
  return prisma.workspace.create({
    data: {
      name: "Test Workspace",
      slug: `test-${Date.now()}`,
      inviteCode: "test-code",
      ownerId,
      members: {
        create: { userId: ownerId, role: "OWNER" },
      },
    },
  });
}

async function seedProject(workspaceId: string) {
  return prisma.project.create({
    data: {
      name: "Test Project",
      workspaceId,
    },
  });
}

async function seedTask(
  projectId: string,
  status: "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE"
) {
  return prisma.task.create({
    data: {
      title: "Test Task",
      status,
      priority: "MED",
      projectId,
    },
  });
}

describe("Task State Machine", () => {
  const validTransitions: [string, string][] = [
    ["TODO", "IN_PROGRESS"],
    ["IN_PROGRESS", "IN_REVIEW"],
    ["IN_REVIEW", "DONE"],
    ["DONE", "IN_PROGRESS"],
    ["IN_PROGRESS", "TODO"],
    ["IN_REVIEW", "IN_PROGRESS"],
  ];

  const invalidTransitions: [string, string][] = [
    ["TODO", "IN_REVIEW"],
    ["TODO", "DONE"],
    ["DONE", "TODO"],
    ["DONE", "IN_REVIEW"],
    ["IN_REVIEW", "TODO"],
  ];

  it("allows all valid status transitions", async () => {
    for (const [from, to] of validTransitions) {
      const user = await seedUser(`valid-${from}-${to}@test.com`);
      const workspace = await seedWorkspace(user.id);
      const project = await seedProject(workspace.id);
      const task = await seedTask(project.id, from as any);

      const req = mockRequest({
        url: `http://localhost:3000/api/v1/tasks/${task.id}`,
        method: "PATCH",
        headers: { "x-user-id": user.id, "Content-Type": "application/json" },
        body: { status: to },
      });

      const res = await PATCH(req, { params: { id: task.id } });
      expect(res.status).toBe(200);

      const updated = await prisma.task.findUnique({ where: { id: task.id } });
      expect(updated?.status).toBe(to);
    }
  });

  it("rejects all invalid status transitions with 409", async () => {
    for (const [from, to] of invalidTransitions) {
      const user = await seedUser(`invalid-${from}-${to}@test.com`);
      const workspace = await seedWorkspace(user.id);
      const project = await seedProject(workspace.id);
      const task = await seedTask(project.id, from as any);

      const req = mockRequest({
        url: `http://localhost:3000/api/v1/tasks/${task.id}`,
        method: "PATCH",
        headers: { "x-user-id": user.id, "Content-Type": "application/json" },
        body: { status: to },
      });

      const res = await PATCH(req, { params: { id: task.id } });
      expect(res.status).toBe(409);

      const body = await res.json();
      expect(body.error.code).toBe("INVALID_STATUS_TRANSITION");

      const unchanged = await prisma.task.findUnique({ where: { id: task.id } });
      expect(unchanged?.status).toBe(from);
    }
  });

  it("logs activity on status change", async () => {
    const user = await seedUser("activity@test.com");
    const workspace = await seedWorkspace(user.id);
    const project = await seedProject(workspace.id);
    const task = await seedTask(project.id, "TODO");

    const req = mockRequest({
      url: `http://localhost:3000/api/v1/tasks/${task.id}`,
      method: "PATCH",
      headers: { "x-user-id": user.id, "Content-Type": "application/json" },
      body: { status: "IN_PROGRESS" },
    });

    await PATCH(req, { params: { id: task.id } });

    const activities = await prisma.activity.findMany({
      where: { taskId: task.id },
    });

    expect(activities.length).toBeGreaterThanOrEqual(1);
    const statusChange = activities.find((a) => a.type === "STATUS_CHANGED");
    expect(statusChange).toBeDefined();
    expect(statusChange?.oldValue).toBe("TODO");
    expect(statusChange?.newValue).toBe("IN_PROGRESS");
  });
});
