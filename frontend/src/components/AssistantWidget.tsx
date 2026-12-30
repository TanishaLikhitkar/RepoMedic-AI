"use client";
import { useState } from "react";
import { guideContext } from "@/lib/guide";

type Msg = { role: "user" | "assistant"; content: string; time: string };
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const suggestions = ["How do I use this?", "Explain my report", "What does confidence mean?"];

export default function AssistantWidget() {
  const [view, setView] = useState<"closed" | "open" | "min">("closed");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");

  async function send(message: string) {
    if (!message.trim() || typing) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: message, time: now() }]);
    setText("");
    setError("");
    setTyping(true);
    try {
      const res = await fetch((process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000") + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, context: guideContext.current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed.");
      setMessages((m) => [...m, { role: "assistant", content: data.answer, time: now() }]);
    } catch (e) {
      setError(e instanceof TypeError ? "Cannot reach the backend." : (e as Error).message);
    } finally {
      setTyping(false);
    }
  }

  if (view === "closed")
    return (
      <button onClick={() => setView("open")} aria-label="Open RepoMedic AI Guide"
        className="fixed bottom-5 right-5 z-50 h-14 w-14 rounded-full bg-indigo-600 text-2xl text-white shadow-lg">
        ?
      </button>
    );

  const size = view === "min" ? "bottom-5 right-5 w-72"
    : "inset-0 sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[32rem] sm:w-96";

  return (
    <div className={`fixed z-50 flex flex-col rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl ${size}`}>
      <div className="flex items-center justify-between border-b border-slate-700 p-3">
        <b>RepoMedic AI Guide</b>
        <div className="flex gap-3 text-sm">
          <button onClick={() => { setMessages([]); setError(""); }}>Clear</button>
          <button onClick={() => setView(view === "min" ? "open" : "min")}>{view === "min" ? "Expand" : "Minimize"}</button>
          <button onClick={() => setView("closed")}>Close</button>
        </div>
      </div>
      {view === "open" && (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
            <p>Hi! Ask me how RepoMedic AI works or about your report.</p>
            {messages.length === 0 && suggestions.map((s) => (
              <button key={s} onClick={() => send(s)} className="mr-2 rounded-full border border-slate-600 px-3 py-1">{s}</button>
            ))}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-8 rounded-lg bg-indigo-700 p-2" : "mr-8 rounded-lg bg-slate-800 p-2"}>
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                <span className="text-xs text-slate-400">{m.time}</span>
              </div>
            ))}
            {typing && <p className="animate-pulse text-slate-400">Guide is typing...</p>}
            {error && <p className="text-red-400">{error}</p>}
          </div>
          <div className="flex gap-2 border-t border-slate-700 p-3">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
              onKeyDown={(e) => e.key === "Enter" && send(text)} placeholder="Ask anything..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
            <button onClick={() => send(text)} disabled={typing} className="rounded-lg bg-indigo-600 px-3 text-sm disabled:opacity-50">Send</button>
          </div>
        </>
      )}
    </div>
  );
}

