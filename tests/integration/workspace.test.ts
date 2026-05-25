import { describe, it, expect } from "vitest";
import { prisma } from "../../src/lib/prisma";
import { hashPassword } from "../../src/lib/hash";
import { GET } from "../../src/app/api/v1/projects/[id]/route";
import { requireMember } from "../../src/lib/api";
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

async function seedWorkspace(ownerId: string, name?: string) {
  return prisma.workspace.create({
    data: {
      name: name || "Test Workspace",
      slug: `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      inviteCode: "test-code",
      ownerId,
      members: {
        create: { userId: ownerId, role: "OWNER" },
      },
    },
  });
}

async function seedProject(workspaceId: string, name?: string) {
  return prisma.project.create({
    data: {
      name: name || "Test Project",
      workspaceId,
    },
  });
}

describe("Tenant Isolation", () => {
  it("returns 404 for cross-workspace project access", async () => {
    const userA = await seedUser("user-a@test.com");
    const userB = await seedUser("user-b@test.com");

    const wsA = await seedWorkspace(userA.id, "Workspace A");
    const wsB = await seedWorkspace(userB.id, "Workspace B");

    const projectA = await seedProject(wsA.id, "Project A");
    await seedProject(wsB.id, "Project B");

    // User B tries to access Project A (by direct ID, but sends workspace B header)
    const req = mockRequest({
      url: `http://localhost:3000/api/v1/projects/${projectA.id}`,
      headers: { "x-user-id": userB.id, "x-workspace-id": wsB.id },
    });

    const res = await GET(req, { params: { id: projectA.id } });
    // The handler first finds the project, then checks membership via requireMember
    // with the project's actual workspaceId. So userB is not a member of wsA -> 404
    expect(res.status).toBe(404);
  });

  it("returns 404 from requireMember for non-member", async () => {
    const user = await seedUser("nonmember@test.com");
    const owner = await seedUser("owner@test.com");
    const workspace = await seedWorkspace(owner.id);

    const req = mockRequest({
      url: "http://localhost:3000/api/v1/test",
      headers: { "x-user-id": user.id, "x-workspace-id": workspace.id },
    });

    const result = await requireMember(req, workspace.id);
    expect(result).toBeInstanceOf(Response);

    const response = result as Response;
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("returns 403 from requireMember for insufficient role", async () => {
    const owner = await seedUser("owner2@test.com");
    const member = await seedUser("viewer@test.com");
    const workspace = await prisma.workspace.create({
      data: {
        name: "Role Test",
        slug: `role-test-${Date.now()}`,
        inviteCode: "test",
        ownerId: owner.id,
        members: {
          create: [
            { userId: owner.id, role: "OWNER" },
            { userId: member.id, role: "VIEWER" },
          ],
        },
      },
    });

    const req = mockRequest({
      url: "http://localhost:3000/api/v1/test",
      headers: { "x-user-id": member.id, "x-workspace-id": workspace.id },
    });

    const result = await requireMember(req, workspace.id, "ADMIN");
    expect(result).toBeInstanceOf(Response);

    const response = result as Response;
    expect(response.status).toBe(403);

    const body = await response.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });
});
