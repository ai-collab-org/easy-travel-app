"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ChatEntry, PlanRow } from "@/lib/screen";
import { apiRefinePlan } from "@/lib/api";
import { validateChatMessage } from "@/lib/chat";

function ChatTranscript({ messages }: { messages: ChatEntry[] }) {
  if (messages.length === 0) {
    return <p className="chat-empty">Ask the plan to change something.</p>;
  }
  return (
    <ul className="chat-messages">
      {messages.map((entry, index) => (
        <li
          key={index}
          className={`chat-msg ${
            entry.role === "user" ? "chat-msg-user" : "chat-msg-assistant"
          }`}
        >
          <span className="chat-msg-role">
            {entry.role === "user" ? "You" : "Travio"}
          </span>
          <span className="chat-msg-text">
            {entry.text}
            {entry.role === "assistant" &&
            /Hotels section/i.test(entry.text) ? (
              <>
                {" "}
                <a className="chat-msg-link" href="#hotels">
                  Open Hotels section
                </a>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function PlanChat({
  row,
  onRefined,
}: {
  row: PlanRow;
  onRefined?: (row: PlanRow) => void;
}) {
  const router = useRouter();
  const messages = row.chat ?? [];
  const [open, setOpen] = useState(messages.length > 0);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (raw: string) => {
    const message = raw.trim();
    const problem = validateChatMessage(message);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSending(true);
    const result = await apiRefinePlan(row.id, { message });
    setSending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setInput("");
    if (onRefined) {
      onRefined(result.row);
    } else {
      router.push(`/?plan=${encodeURIComponent(result.row.id)}`, {
        scroll: false,
      });
    }
  };

  const form = (id: string) => (
    <form
      className="chat-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(input);
      }}
    >
      <input
        id={id}
        className="chat-input"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Ask to refine this plan…"
        maxLength={500}
        aria-label="Plan chat message"
      />
      <button className="chat-send" type="submit" disabled={sending}>
        {sending ? "Working…" : "Refine"}
      </button>
    </form>
  );

  return (
    <>
      <details
        className="chat-panel"
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>Plan chat</summary>
        <ChatTranscript messages={messages} />
        {error ? <p className="chat-error">{error}</p> : null}
        {form("chat-input-panel")}
      </details>
      <div className="chat-fixed-bar">
        {form("chat-input-bar")}
      </div>
    </>
  );
}
