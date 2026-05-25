"use client";

import { TaskPriority } from "@/types";

interface TaskCardProps {
  task: {
    id: string;
    title: string;
    priority: TaskPriority;
    assignee?: { name: string } | null;
    dueDate?: string | null;
  };
  onClick?: () => void;
}

const priorityColors: Record<TaskPriority, string> = {
  LOW: "bg-gray-100 text-gray-700",
  MED: "bg-yellow-100 text-yellow-700",
  HIGH: "bg-red-100 text-red-700",
};

export function TaskCard({ task, onClick }: TaskCardProps) {
  return (
    <div
      onClick={onClick}
      className="bg-white p-3 rounded border shadow-sm hover:shadow cursor-pointer"
    >
      <h4 className="font-medium text-sm mb-2">{task.title}</h4>
      <div className="flex items-center gap-2 text-xs">
        <span className={`px-2 py-0.5 rounded ${priorityColors[task.priority]}`}>
          {task.priority}
        </span>
        {task.assignee && (
          <span className="text-gray-500">{task.assignee.name}</span>
        )}
      </div>
      {task.dueDate && (
        <p className="text-xs text-gray-400 mt-1">
          Due {new Date(task.dueDate).toLocaleDateString()}
        </p>
      )}
    </div>
  );
}
