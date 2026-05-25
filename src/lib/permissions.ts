import { Role } from "@prisma/client";

const ROLE_HIERARCHY: Record<Role, number> = {
  OWNER: 0,
  ADMIN: 1,
  MEMBER: 2,
  VIEWER: 3,
};

export function hasRole(userRole: Role, requiredRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] <= ROLE_HIERARCHY[requiredRole];
}

export function canManageMembers(role: Role): boolean {
  return hasRole(role, "ADMIN");
}

export function canDeleteWorkspace(role: Role): boolean {
  return role === "OWNER";
}

export function canCreateProject(role: Role): boolean {
  return hasRole(role, "ADMIN");
}

export function canDeleteProject(role: Role): boolean {
  return hasRole(role, "ADMIN");
}

export function canDeleteTask(role: Role): boolean {
  return hasRole(role, "ADMIN");
}
