"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const STEPS = [
  ["Import a repository", "Paste a public GitHub link or upload a ZIP."],
  ["Describe the bug", "Say what happened and what you expected."],
  ["Investigate", "Three agents plan, search and review."],
  ["Check the evidence", "See the suspected lines and a suggested patch."],
];

export default function Home() {
  const [step, setStep] = useState(-1);
  const [watch, setWatch] = useState(false);

  useEffect(() => {
    try { document.documentElement.dataset.theme = localStorage.getItem("theme") ?? "dark"; } catch {}
  }, []);

  useEffect(() => {
    if (step < 0) return;
    const timer = setTimeout(() => setStep(step + 1 < STEPS.length ? step + 1 : -1), 2500);
    return () => clearTimeout(timer);
  }, [step]);

  return (
    <main className="wrap">
      <h1>RepoMedic AI</h1>
      <p>An AI assistant that helps you investigate bugs in Python repositories. It finds likely code, explains the cause and suggests a fix for you to check.</p>
      <p className="muted">Built for students, junior developers and open-source contributors. Your code is never run, findings can be wrong, and snippets are sent to Google Gemini, so use public code only.</p>

      <div className="flex flex-wrap gap-3">
        <Link href="/workspace" className="btn">Open workspace</Link>
        <button className="ghost" onClick={() => setWatch(!watch)}>{watch ? "Close demo" : "Watch demo"}</button>
      </div>

      <section className="panel">
        <h2>How it works</h2>
        <div className="demo">
          {STEPS.map(([title, text], i) => (
            <button key={title} className={`item demo-row ${step === i ? "on" : ""}`} onClick={() => setStep(i)}>
              <b>{i + 1}. {title}</b>
              <span className="muted block">{text}</span>
            </button>
          ))}
          {step >= 0 && (
            <div className="pointer" style={{ top: `${step * 4.5 + 2}rem` }}>
              <span key={step} className="ripple" />
              <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 2l16 9-7 2-3 7z" fill="var(--a)" stroke="var(--text)" strokeWidth="1.5" />
              </svg>
            </div>
          )}
        </div>
        <p className="muted text-sm">This is an illustration, not a live investigation.</p>
      </section>

      {watch && <video src="/demo.mp4" controls autoPlay playsInline className="w-full rounded-xl" />}
    </main>
  );
}
