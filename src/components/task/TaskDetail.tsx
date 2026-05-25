"use client";

import { useState, useEffect } from "react";
import { TaskStatus, TaskPriority } from "@/types";

interface TaskDetailProps {
  taskId: string;
  workspaceId: string;
  onClose: () => void;
}

export function TaskDetail({ taskId, workspaceId, onClose }: TaskDetailProps) {
  const [task, setTask] = useState<any>(null);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/v1/tasks/${taskId}`)
      .then((r) => r.json())
      .then((data) => {
        setTask(data.data);
        setLoading(false);
      });
  }, [taskId]);

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;

    await fetch(`/api/v1/tasks/${taskId}/comments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ content: comment }),
    });
    setComment("");

    // Refetch task
    const res = await fetch(`/api/v1/tasks/${taskId}`);
    const data = await res.json();
    setTask(data.data);
  }

  if (loading) {
    return (
      <div className="fixed inset-y-0 right-0 w-96 bg-white border-l shadow-xl p-6 overflow-auto z-50">
        <p>Loading...</p>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="fixed inset-y-0 right-0 w-96 bg-white border-l shadow-xl p-6 overflow-auto z-50">
        <button onClick={onClose} className="mb-4 text-gray-500 hover:text-gray-900">
          Close
        </button>
        <p>Task not found.</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-white border-l shadow-xl p-6 overflow-auto z-50">
      <button onClick={onClose} className="mb-4 text-gray-500 hover:text-gray-900">
        Close
      </button>
      <h2 className="text-xl font-bold mb-4">{task.title}</h2>

      <div className="space-y-3 text-sm">
        <div>
          <span className="text-gray-500">Status:</span>{" "}
          <span className="font-medium">{task.status}</span>
        </div>
        <div>
          <span className="text-gray-500">Priority:</span>{" "}
          <span className="font-medium">{task.priority}</span>
        </div>
        {task.assignee && (
          <div>
            <span className="text-gray-500">Assignee:</span>{" "}
            <span className="font-medium">{task.assignee.name}</span>
          </div>
        )}
        {task.dueDate && (
          <div>
            <span className="text-gray-500">Due:</span>{" "}
            <span className="font-medium">{new Date(task.dueDate).toLocaleDateString()}</span>
          </div>
        )}
        {task.description && (
          <p className="text-gray-700 mt-2">{task.description}</p>
        )}
      </div>

      <div className="mt-6">
        <h3 className="font-semibold mb-3">Comments</h3>
        <form onSubmit={addComment} className="mb-4">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full px-3 py-2 border rounded text-sm"
            rows={3}
            placeholder="Add a comment..."
          />
          <button
            type="submit"
            className="mt-2 px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
          >
            Comment
          </button>
        </form>

        <div className="space-y-3">
          {task.comments?.map((c: any) => (
            <div key={c.id} className="bg-gray-50 p-3 rounded text-sm">
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium">{c.author?.name || "Unknown"}</span>
                <span className="text-gray-400 text-xs">
                  {new Date(c.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p>{c.content}</p>
              {c.replies?.length > 0 && (
                <div className="mt-2 ml-4 space-y-2">
                  {c.replies.map((r: any) => (
                    <div key={r.id} className="bg-white p-2 rounded border text-sm">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium">{r.author?.name || "Unknown"}</span>
                        <span className="text-gray-400 text-xs">
                          {new Date(r.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p>{r.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <h3 className="font-semibold mb-3">Activity</h3>
        <div className="space-y-2">
          {task.activities?.map((a: any) => (
            <div key={a.id} className="text-sm text-gray-600">
              <span className="font-medium">{a.actor?.name || "System"}</span>{" "}
              {a.type.toLowerCase().replace("_", " ")}
              {a.oldValue && a.newValue && (
                <span>: {a.oldValue} → {a.newValue}</span>
              )}
              <span className="text-gray-400 text-xs ml-2">
                {new Date(a.createdAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
