"use client";

import { useState, useEffect, useCallback } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from "@dnd-kit/core";
import { TaskCard } from "./TaskCard";
import { TaskStatus, TaskPriority } from "@/types";

interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee?: { name: string } | null;
  dueDate?: string | null;
}

const COLUMNS: TaskStatus[] = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"];
const COLUMN_LABELS: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  DONE: "Done",
};

interface KanbanBoardProps {
  projectId: string;
  workspaceId: string;
  onTaskClick?: (taskId: string) => void;
}

export function KanbanBoard({ projectId, workspaceId, onTaskClick }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  useEffect(() => {
    fetch(`/api/v1/projects/${projectId}/tasks`)
      .then((r) => r.json())
      .then((data) => setTasks(data.data || []));
  }, [projectId]);

  // SSE connection
  useEffect(() => {
    const eventSource = new EventSource(`/api/v1/stream?workspace-id=${workspaceId}`, {
      headers: { "x-workspace-id": workspaceId },
    } as any);

    eventSource.addEventListener("task_updated", () => {
      fetch(`/api/v1/projects/${projectId}/tasks`)
        .then((r) => r.json())
        .then((data) => setTasks(data.data || []));
    });

    return () => eventSource.close();
  }, [projectId, workspaceId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    setActiveTask(task || null);
  }, [tasks]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over) return;

    const newStatus = over.id as TaskStatus;
    const taskId = active.id as string;
    const task = tasks.find((t) => t.id === taskId);

    if (!task || task.status === newStatus) return;

    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    fetch(`/api/v1/tasks/${taskId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ status: newStatus }),
    }).then(async (res) => {
      if (!res.ok) {
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: task.status } : t))
        );
        const data = await res.json();
        alert(data.error?.message || "Update failed");
      }
    });
  }, [tasks, workspaceId]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 h-full">
        {COLUMNS.map((status) => (
          <div
            key={status}
            id={status}
            className="flex-1 min-w-0 bg-gray-100 rounded-lg p-3"
            data-status={status}
          >
            <h3 className="font-semibold text-sm mb-3 px-1">
              {COLUMN_LABELS[status]}
            </h3>
            <div className="space-y-2 min-h-[100px]">
              {tasks
                .filter((t) => t.status === status)
                .map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onClick={() => onTaskClick?.(task.id)}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
      <DragOverlay>
        {activeTask ? <TaskCard task={activeTask} /> : null}
      </DragOverlay>
    </DndContext>
  );
}
