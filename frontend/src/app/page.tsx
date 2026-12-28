"use client";
import { useState } from "react";

const API = "http://127.0.0.1:8000";

type Repo = { id: string; name: string; file_count: number; files: string[] };

export default function Home() {
  const [url, setUrl] = useState("");
  const [repo, setRepo] = useState<Repo | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function send(path: string, options: RequestInit) {
    setLoading(true);
    setError("");
    setRepo(null);
    try {
      const res = await fetch(`${API}${path}`, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Import failed.");
      setRepo(data);
    } catch (e) {
      setError(
        e instanceof TypeError ? "Cannot reach the backend." : (e as Error).message
      );
    } finally {
      setLoading(false);
    }
  }

  function importGithub() {
    send("/api/repositories/github", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  }

  function uploadZip(file?: File) {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    send("/api/repositories/upload", { method: "POST", body });
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 sm:p-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold">RepoMedic AI</h1>
        <p className="text-slate-400">Import a Python repository to begin.</p>

        <div className="flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repo"
            className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2"
          />
          <button
            onClick={importGithub}
            disabled={loading || !url}
            className="rounded-lg bg-indigo-600 px-4 py-2 disabled:opacity-50"
          >
            Import
          </button>
        </div>

        <label className="block text-sm text-slate-400">
          Or upload a ZIP (max 20 MB)
          <input
            type="file"
            accept=".zip"
            disabled={loading}
            onChange={(e) => uploadZip(e.target.files?.[0])}
            className="mt-2 block"
          />
        </label>

        {loading && <p>Importing...</p>}
        {error && <p className="text-red-400">{error}</p>}
        {repo && (
          <section className="rounded-lg border border-slate-700 p-4">
            <h2 className="font-semibold">
              {repo.name}: {repo.file_count} Python files
            </h2>
            <ul className="mt-3 max-h-80 overflow-auto font-mono text-sm text-slate-300">
              {repo.files.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}