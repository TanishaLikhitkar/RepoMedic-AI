"use client";
import { useEffect, useState } from "react";
import { guideContext } from "@/lib/guide";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

type Repo = { id: string; name: string; file_count: number };
type Evidence = { file_path: string; symbol: string; start_line: number; end_line: number; code: string; note: string };
type Report = {
  root_cause: string; explanation: string; confidence: string; approved: boolean;
  review_feedback: string; evidence: Evidence[]; patch: string; patch_status: string;
  patch_explanation: string; behaviour_risk: string;
  suggested_tests: { name: string; code: string }[];
};

const card = "rounded-lg border border-slate-700 bg-slate-900 p-4 space-y-2";
const button = "rounded-lg bg-indigo-600 px-4 py-2 disabled:opacity-50";
const input = "w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2";
const pre = "overflow-auto max-h-80 rounded bg-black p-3 text-xs";

export default function Home() {
  const [url, setUrl] = useState("");
  const [bug, setBug] = useState("");
  const [repo, setRepo] = useState<Repo | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    guideContext.current = { page: 'home', repository: repo, status: busy || (report ? 'completed' : 'not started'), error, report };
  }, [repo, busy, report, error]);

  async function post(path: string, body: BodyInit, json: boolean, label: string) {
    setBusy(label);
    setError("");
    try {
      const res = await fetch(`${API}${path}`, {
        method: "POST",
        body,
        headers: json ? { "Content-Type": "application/json" } : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed.");
      return data;
    } catch (e) {
      setError(e instanceof TypeError ? "Cannot reach the backend." : (e as Error).message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function load(path: string, body: BodyInit, json: boolean) {
    setRepo(null);
    setReport(null);
    setRepo(await post(path, body, json, "Importing repository..."));
  }

  function upload(file?: File) {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    load("/api/repositories/upload", form, false);
  }

  async function investigate() {
    setReport(null);
    const body = JSON.stringify({ repository_id: repo!.id, bug_description: bug });
    setReport(await post("/api/investigations", body, true,
      "Agents are planning, investigating and reviewing. This can take a few minutes..."));
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 sm:p-10 pb-28">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-bold">RepoMedic AI</h1>

        <section className={card}>
          <h2 className="font-semibold">1. Import a Python repository</h2>
          <input className={input} value={url} onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repo" />
          <button className={button} disabled={!!busy || !url}
            onClick={() => load("/api/repositories/github", JSON.stringify({ url }), true)}>
            Import
          </button>
          <label className="block text-sm text-slate-400">
            Or upload a ZIP
            <input type="file" accept=".zip" disabled={!!busy} className="block mt-1"
              onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          {repo && <p className="text-green-400">{repo.name}: {repo.file_count} Python files</p>}
        </section>

        {repo && (
          <section className={card}>
            <h2 className="font-semibold">2. Describe the bug</h2>
            <textarea className={input} rows={3} value={bug} onChange={(e) => setBug(e.target.value)} />
            <button className={button} disabled={!!busy || !bug.trim()} onClick={investigate}>
              Investigate
            </button>
          </section>
        )}

        {busy && <p className="animate-pulse">{busy}</p>}
        {error && <p className="text-red-400">{error}</p>}

        {report && (
          <>
            <section className={card}>
              <p className="text-sm text-amber-400">
                AI hypothesis. Confidence: {report.confidence}. Reviewer: {report.approved ? "approved" : "not approved"}.
                Not verified by running code.
              </p>
              <h2 className="font-semibold">{report.root_cause}</h2>
              <p className="text-slate-300">{report.explanation}</p>
              <p className="text-sm text-slate-400">Review: {report.review_feedback}</p>
            </section>

            {report.evidence.map((e) => (
              <section key={`${e.file_path}:${e.start_line}`} className={card}>
                <h3 className="font-mono text-sm">
                  {e.file_path} - {e.symbol} (lines {e.start_line}-{e.end_line})
                </h3>
                <p className="text-sm text-slate-300">{e.note}</p>
                <pre className={pre}>{e.code}</pre>
              </section>
            ))}

            <section className={card}>
              <h2 className="font-semibold">Suggested patch ({report.patch_status})</h2>
              <p className="text-slate-300">{report.patch_explanation}</p>
              {report.patch && <pre className={pre}>{report.patch}</pre>}
              {report.behaviour_risk && <p className="text-sm text-amber-400">Risk: {report.behaviour_risk}</p>}
            </section>

            {report.suggested_tests.length > 0 && (
              <section className={card}>
                <h2 className="font-semibold">Suggested tests (never run)</h2>
                {report.suggested_tests.map((t) => (
                  <pre key={t.name} className={pre}>{t.code}</pre>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}


