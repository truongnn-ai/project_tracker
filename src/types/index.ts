export interface ApiResponse<T> {
  data: T | null;
  error: { code: string; message: string } | null;
}

export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type TaskPriority = "LOW" | "MED" | "HIGH";
