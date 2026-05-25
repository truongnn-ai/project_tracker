"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

interface Project {
  id: string;
  name: string;
  description: string | null;
}

export default function ProjectsPage() {
  const params = useParams();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [workspaceId, setWorkspaceId] = useState<string>("");

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/v1/workspaces");
      const data = await res.json();
      const ws = data.data?.find((w: any) => w.slug === params.slug);
      if (ws) {
        setWorkspaceId(ws.id);
        const pres = await fetch("/api/v1/projects", {
          headers: { "x-workspace-id": ws.id },
        });
        const pdata = await pres.json();
        setProjects(pdata.data || []);
      }
    }
    load();
  }, [params.slug]);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    const res = await fetch("/api/v1/projects", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-id": workspaceId,
      },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (data.data) {
      setProjects([...projects, data.data]);
      setName("");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Projects</h1>

      <form onSubmit={createProject} className="flex gap-3 mb-6">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New project name"
          className="flex-1 px-3 py-2 border rounded"
          required
        />
        <button
          type="submit"
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Create
        </button>
      </form>

      <div className="space-y-3">
        {projects.map((p) => (
          <div
            key={p.id}
            onClick={() => router.push(`/w/${params.slug}/projects/${p.id}`)}
            className="bg-white p-4 rounded-lg border hover:shadow cursor-pointer"
          >
            <h3 className="font-semibold">{p.name}</h3>
            {p.description && <p className="text-sm text-gray-500">{p.description}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
