import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return; } catch { /* fallback */ }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Copy failed");
}

export function CopyButton({ text, label = "Copy response" }) {
  const [feedback, setFeedback] = useState("");
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try { await copyText(text); setFeedback("Copied!"); }
    catch { setFeedback("Copy failed"); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(""), 2000);
  };
  return <button type="button" onClick={copy} aria-label={label} title={label}
    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400">
    {feedback === "Copied!" ? <Check size={14} /> : <Copy size={14} />}
    <span aria-live="polite">{feedback || "Copy"}</span>
  </button>;
}

function CodeBlock({ children }) {
  const code = Array.isArray(children) ? children[0] : children;
  const text = typeof code?.props?.children === "string" ? code.props.children : "";
  const language = code?.props?.className?.match(/language-([^ ]+)/)?.[1] || "Code";
  return <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111217]">
    <div className="flex items-center justify-between border-b border-white/10 px-3 py-1">
      <span className="text-xs text-zinc-400">{language}</span>
      <CopyButton text={text} label="Copy code" />
    </div>
    <pre className="overflow-x-auto p-3 text-xs leading-6">{children}</pre>
  </div>;
}

export function AssistantContent({ content }) {
  return <div className="min-w-0 space-y-3 break-words">
    <div className="space-y-3 [&_a]:text-violet-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-violet-400/50 [&_blockquote]:pl-3 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_code]:rounded [&_code]:bg-black/30 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em] [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-white/15 [&_td]:p-2 [&_th]:border [&_th]:border-white/15 [&_th]:p-2">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        pre: CodeBlock,
        a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
      }}>{content || ""}</ReactMarkdown>
    </div>
    {content?.trim() && <CopyButton text={content} />}
  </div>;
}
