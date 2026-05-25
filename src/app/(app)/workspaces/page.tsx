"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface Workspace {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export default function WorkspacesPage() {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");

  useEffect(() => {
    fetch("/api/v1/workspaces")
      .then((r) => r.json())
      .then((data) => setWorkspaces(data.data || []));
  }, []);

  async function createWorkspace(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (data.data) {
      router.push(`/w/${data.data.slug}/projects`);
    }
  }

  async function joinWorkspace(e: React.FormEvent) {
    e.preventDefault();
    alert("Join via invite link from a workspace page");
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Workspaces</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg border">
          <h2 className="font-semibold mb-4">Create Workspace</h2>
          <form onSubmit={createWorkspace} className="space-y-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Workspace name"
              className="w-full px-3 py-2 border rounded"
              required
            />
            <button
              type="submit"
              className="w-full py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Create
            </button>
          </form>
        </div>

        <div className="bg-white p-6 rounded-lg border">
          <h2 className="font-semibold mb-4">Join Workspace</h2>
          <form onSubmit={joinWorkspace} className="space-y-3">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Invite code"
              className="w-full px-3 py-2 border rounded"
            />
            <button
              type="submit"
              className="w-full py-2 bg-gray-800 text-white rounded hover:bg-gray-900"
            >
              Join
            </button>
          </form>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {workspaces.map((w) => (
          <div
            key={w.id}
            onClick={() => router.push(`/w/${w.slug}/projects`)}
            className="bg-white p-4 rounded-lg border hover:shadow cursor-pointer"
          >
            <h3 className="font-semibold">{w.name}</h3>
            <p className="text-sm text-gray-500">{w.role}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
