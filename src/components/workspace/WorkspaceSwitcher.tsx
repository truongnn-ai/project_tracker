"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Workspace {
  id: string;
  name: string;
  slug: string;
}

export function WorkspaceSwitcher({ workspaces }: { workspaces: Workspace[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded hover:bg-gray-100 text-sm"
      >
        Select Workspace
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-1 w-56 bg-white border rounded shadow-lg z-50">
            {workspaces.map((w) => (
              <button
                key={w.id}
                onClick={() => {
                  router.push(`/w/${w.slug}/projects`);
                  setOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm"
              >
                {w.name}
              </button>
            ))}
            <div className="border-t">
              <button
                onClick={() => {
                  router.push("/workspaces");
                  setOpen(false);
                }}
                className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm text-blue-600"
              >
                + Create or Join
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
