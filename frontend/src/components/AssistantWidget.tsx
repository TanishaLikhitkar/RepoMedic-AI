"use client";
import { useEffect, useRef, useState } from "react";
import { guideContext } from "@/lib/guide";

type Msg = { role: "user" | "assistant"; content: string; time: string };
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const suggestions = ["What is RepoMedic?", "Why would I use it?", "How do I use this?", "Explain my report"];

function Bot({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M16 8V4M3 17v4M29 17v4M12 23h8" />
      <circle cx="16" cy="3.5" r="1.5" fill="currentColor" />
      <rect x="6" y="8" width="20" height="19" rx="7" />
      <circle className="eye" cx="12" cy="17" r="2" fill="currentColor" stroke="none" />
      <circle className="eye" cx="20" cy="17" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function AssistantWidget() {
  const [view, setView] = useState<"closed" | "open" | "min">("closed");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, typing, view]);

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
      <button className="fab" onClick={() => setView("open")} aria-label="Open RepoMedic AI Guide">
        <Bot />
      </button>
    );

  return (
    <div className={`chat ${view === "min" ? "mini" : "full"}`}>
      <div className="flex items-center justify-between gap-2 p-3">
        <b className="flex items-center gap-2"><Bot size={24} /> {view === "min" ? "Guide" : "RepoMedic AI Guide"}</b>
        <div className="flex gap-2 text-sm">
          {view === "open" && <button onClick={() => { setMessages([]); setError(""); }}>Clear</button>}
          <button onClick={() => setView(view === "min" ? "open" : "min")}>{view === "min" ? "Expand" : "Minimize"}</button>
          <button onClick={() => setView("closed")}>Close</button>
        </div>
      </div>
      {view === "open" && (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
            <p className="msg">Hi! Ask me how RepoMedic AI works or about your report.</p>
            {messages.length === 0 && suggestions.map((s) => (
              <button key={s} onClick={() => send(s)} className="ghost mr-2">{s}</button>
            ))}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "msg me" : "msg mr-8"}>
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                <span className="muted text-xs">{m.time}</span>
              </div>
            ))}
            {typing && <p className="muted animate-pulse">Guide is typing...</p>}
            {error && <p className="bad">{error}</p>}
            <div ref={end} />
          </div>
          <div className="flex gap-2 p-3">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
              onKeyDown={(e) => e.key === "Enter" && send(text)} placeholder="Ask anything..."
              className="field text-sm" />
            <button onClick={() => send(text)} disabled={typing} className="btn">Send</button>
          </div>
        </>
      )}
    </div>
  );
}