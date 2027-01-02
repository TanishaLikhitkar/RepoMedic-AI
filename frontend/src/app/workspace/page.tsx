"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { guideContext } from "@/lib/guide";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const POPULAR = ["pallets/itsdangerous", "pallets/markupsafe", "pallets/click", "psf/requests"];
const EXAMPLES = ["A signature exactly max_age seconds old is still accepted", "A function crashes on empty input", "A boundary value is handled wrongly"];
const STEPS = [["planner", "Planning what to search"], ["investigator", "Investigating the code"], ["reviewer", "Reviewing the evidence"], ["fix", "Writing patch and tests"]];
const NEXT: Record<string, string> = { planner: "investigator", investigator: "reviewer", reviewer: "investigator", fix: "fix" };

type Repo = { id: string; name: string; files: string[] };
type Sym = { file_path: string; symbol: string; start_line: number; end_line: number };
type Evidence = Sym & { code: string; note: string };
type Report = {
  root_cause: string; explanation: string; confidence: string; approved: boolean;
  evidence: Evidence[]; patch: string; patch_status: string; behaviour_risk: string;
  suggested_tests: { name: string; code: string }[];
};
type Saved = { repo: string; bug: string; report: Report };

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="ghost justify-self-start" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text]));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const color = (l: string) => l.startsWith("@@") ? "hunk" : l.startsWith("+") ? "add" : l.startsWith("-") ? "del" : "";

function bugLines(patch: string) {
  let path = "";
  let line = 0;
  const lines: number[] = [];
  for (const l of patch.split("\n")) {
    if (l.startsWith("+++ b/")) path = l.slice(6).trim();
    else if (l.startsWith("@@")) line = Number(l.match(/-(\d+)/)?.[1] ?? 0);
    else if (line && l.startsWith("-")) lines.push(line++);
    else if (line && l.startsWith(" ")) line++;
  }
  return { path, lines };
}

function Typed({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const step = matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 3;
    const timer = setInterval(() => setN((v) => Math.min(v + step, text.length)), 20);
    return () => clearInterval(timer);
  }, [text]);
  return <>{text.slice(0, n)}{n < text.length && <span className="caret" />}</>;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [bug, setBug] = useState("");
  const [repo, setRepo] = useState<Repo | null>(null);
  const [symbols, setSymbols] = useState<Sym[]>([]);
  const [file, setFile] = useState({ path: "", content: "", from: 0, to: 0 });
  const [filter, setFilter] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<Saved[]>([]);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    guideContext.current = { page: "workspace", repository: repo && { name: repo.name }, open_file: file.path, status: busy || (report ? "completed" : "not started"), error, report };
  }, [repo, file.path, busy, report, error]);

  useEffect(() => {
    try {
      document.documentElement.dataset.theme = localStorage.getItem("theme") ?? "dark";
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHistory(JSON.parse(localStorage.getItem("history-v2") ?? "[]"));
    } catch {}
  }, []);

  useEffect(() => {
    document.getElementById(`L${file.from}`)?.scrollIntoView({ block: "center" });
  }, [file]);

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  }

  async function call(path: string, options?: RequestInit) {
    const res = await fetch(API + path, options);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : "Request failed.");
    }
    return res;
  }

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    setError("");
    try { await task(); }
    catch (e) { setError(e instanceof TypeError ? "Cannot reach the backend. It may be waking up." : (e as Error).message); }
    finally { setBusy(""); }
  }

  const importRepo = (path: string, options: RequestInit) => run("Importing...", async () => {
    setRepo(null); setReport(null); setSymbols([]); setSteps([]);
    setFile({ path: "", content: "", from: 0, to: 0 });
    const data: Repo = await (await call(path, options)).json();
    setRepo(data);
    const analysis = await (await call(`/api/repositories/${data.id}/analyze`, { method: "POST" })).json();
    setSymbols(analysis.symbols);
  });

  function importUrl(link: string) {
    setUrl(link);
    importRepo("/api/repositories/github", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link }) });
  }

  function upload(zip?: File) {
    if (!zip || busy) return;
    const body = new FormData();
    body.append("file", zip);
    importRepo("/api/repositories/upload", { method: "POST", body });
  }

  const open = (path: string, from = 0, to = from) => repo && run("Opening file...", async () => {
    const data = await (await call(`/api/repositories/${repo.id}/file?path=${encodeURIComponent(path)}`)).json();
    setFile({ path, content: data.content, from, to });
  });

  const investigate = () => run("investigating", async () => {
    setReport(null); setSteps([]);
    const res = await call("/api/investigations/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repository_id: repo!.id, bug_description: bug }) });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result: Report | null = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        const message = JSON.parse(line);
        if (message.step) setSteps((s) => [...s, message.step]);
        else if (message.error) throw new Error(message.error);
        else result = message.report;
      }
    }
    if (!result) throw new Error("The connection ended early. Try again.");
    setReport(result);
    const list = [{ repo: repo!.name, bug, report: result }, ...history].slice(0, 5);
    setHistory(list);
    try { localStorage.setItem("history-v2", JSON.stringify(list)); } catch {}
        const target = bugLines(result.approved ? result.patch : "");
    if (target.path) {
      const data = await (await call(`/api/repositories/${repo!.id}/file?path=${encodeURIComponent(target.path)}`)).json();
      setFile({ path: target.path, content: data.content, from: target.lines[0] ?? 0, to: 0 });
    }
  });

  const current = steps.length ? NEXT[steps[steps.length - 1]] : "planner";
  const files = repo?.files.filter((f) => f.toLowerCase().includes(filter.toLowerCase())) ?? [];
  
  const bad = bugLines(report?.approved ? report.patch : "");

  return (
    <main className="w-full">
      <header className="bar">
        <h1><Link href="/">RepoMedic AI</Link></h1>
        <button className="ghost" onClick={toggleTheme}>Light / dark</button>
      </header>

      <div className="ide">
        <aside className="panel" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); }}>
          <input className="field text-sm" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="GitHub repository URL" />
          <button className="btn" disabled={!!busy || !url} onClick={() => importUrl(url)}>Import</button>
          <label className="ghost text-center">
            Drop a ZIP here or browse
            <input type="file" accept=".zip" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          {!repo && POPULAR.map((p) => <button key={p} className="item" disabled={!!busy} onClick={() => importUrl(`https://github.com/${p}`)}>{p}</button>)}
          {repo && (
            <div>
              <h2>{repo.name}</h2>
              <input className="field text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter files" />
              {files.map((f) => (
                <div key={f}>
                  <button className={`item ${file.path === f ? "on" : ""} ${bad.path === f ? "bug" : ""}`} onClick={() => open(f)}>
                    {f}{bad.path === f && " ● suspected bug"}
                  </button>
                  {file.path === f && symbols.filter((s) => s.file_path === f).map((s) => (
                    <button key={s.start_line} className="item muted pl-5" onClick={() => open(f, s.start_line, s.end_line)}>{s.symbol}</button>
                  ))}
                </div>
              ))}
              <button className="ghost mt-3" onClick={() => { setRepo(null); setFile({ path: "", content: "", from: 0, to: 0 }); }}>Change repository</button>
            </div>
          )}
        </aside>

        <section className="panel">
          <h2>{file.path || "Code viewer"}</h2>
          {file.path ? (
            <>
              <Copy text={file.content} />
              <div className="code">
                {file.content.split("\n").map((l, i) => (
                  <div key={`${file.path}${i}`} id={`L${i + 1}`} className={bad.path === file.path && bad.lines.includes(i + 1) ? "badline" : i + 1 >= file.from && i + 1 <= file.to ? "hit" : ""}>
                    <span className="muted">{String(i + 1).padStart(4)}  </span>{l}
                  </div>
                ))}
              </div>
            </>
          ) : <p className="muted">Import a repository, then choose a file. Code is never run, and snippets are sent to Google Gemini, so use public code only.</p>}
        </section>

        <aside className="panel">
          <h2>Investigate a bug</h2>
          <textarea className="field text-sm" rows={3} value={bug} onChange={(e) => setBug(e.target.value)} placeholder="What happened, and what did you expect?" />
          {EXAMPLES.map((x) => <button key={x} className="item muted" onClick={() => setBug(x)}>{x}</button>)}
          <button className="btn" disabled={!!busy || !repo || !bug.trim()} onClick={investigate}>Investigate</button>

          {(busy === "investigating" || (report && steps.length > 0)) && (
            <ul role="status">
              {STEPS.map(([id, label]) => {
                const now = !!busy && current === id;
                const done = !now && (report ? true : steps.includes(id));
                return <li key={id} className={`step ${now ? "now" : done ? "done" : ""}`}>{done ? "✓" : "○"} {label}</li>;
              })}
            </ul>
          )}
          {busy && <><div className="scan" /><p className="muted">{busy === "investigating" ? "This can take a few minutes." : busy}</p></>}
          {error && <p className="bad" role="alert">{error}</p>}

          {report && (
            <>
              <p className="warn">AI hypothesis. Confidence: {report.confidence}. Reviewer: {report.approved ? "approved" : "not approved"}. Not verified by running code.</p>
                            <h2 className="bad"><Typed key={report.root_cause} text={report.root_cause} /></h2>
              <p className="text-sm"><Typed key={report.explanation} text={report.explanation} /></p>
              {report.evidence.map((e) => (
                <button key={`${e.file_path}${e.start_line}`} className="item on" onClick={() => open(e.file_path, e.start_line, e.end_line)}>
                  {e.symbol} in {e.file_path}, lines {e.start_line} to {e.end_line}: {e.note}
                </button>
              ))}
              <h2>Patch ({report.patch_status})</h2>
              {report.patch && (
                <>
                  <pre>{report.patch.split("\n").map((l, i) => <div key={i} className={color(l)}>{l || " "}</div>)}</pre>
                  <div className="flex gap-2">
                    <Copy text={report.patch} />
                    <button className="ghost" onClick={() => download("fix.patch", report.patch)}>Download patch</button>
                  </div>
                </>
              )}
              <p className="warn text-sm">{report.behaviour_risk}</p>
              {report.suggested_tests.map((t) => (
                <div key={t.name}>
                  <p>Suggested test (never run)</p>
                  <pre>{t.code}</pre>
                  <Copy text={t.code} />
                </div>
              ))}
              <button className="ghost" onClick={() => download("report.json", JSON.stringify(report, null, 2))}>Download report</button>
            </>
          )}

          {history.length > 0 && <h2>Recent</h2>}
          {history.map((h, i) => (
            <button key={i} className="item" disabled={!!busy} onClick={() => { setRepo(null); setFile({ path: "", content: "", from: 0, to: 0 }); setSteps([]); setBug(h.bug); setReport(h.report); }}>
              {h.repo}: {h.bug}
            </button>
          ))}
        </aside>
      </div>
    </main>
  );
}