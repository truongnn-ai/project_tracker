"use client";

import { useParams } from "next/navigation";
import { useState, useEffect } from "react";
import { KanbanBoard } from "@/components/task/KanbanBoard";
import { TaskDetail } from "@/components/task/TaskDetail";

export default function ProjectPage() {
  const params = useParams();
  const projectId = params.projectId as string;
  const slug = params.slug as string;
  const [workspaceId, setWorkspaceId] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/v1/workspaces");
      const data = await res.json();
      const ws = data.data?.find((w: any) => w.slug === slug);
      if (ws) setWorkspaceId(ws.id);
    }
    load();
  }, [slug]);

  return (
    <div className="h-full">
      <h1 className="text-xl font-bold mb-4">Project Board</h1>
      <div className="h-[calc(100%-3rem)]">
        <KanbanBoard
          projectId={projectId}
          workspaceId={workspaceId}
          onTaskClick={(id) => setSelectedTaskId(id)}
        />
      </div>
      {selectedTaskId && workspaceId && (
        <TaskDetail
          taskId={selectedTaskId}
          workspaceId={workspaceId}
          onClose={() => setSelectedTaskId(null)}
        />
      )}
    </div>
  );
}
