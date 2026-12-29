import React, { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

const ESC_HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (v) => String(v || "").replace(/[&<>"]/g, (ch) => ESC_HTML[ch]);

const wrapInlineMark = (text, mark) => {
  const [, lead = "", core = "", trail = ""] = text.match(/^(\s*)([\s\S]*?)(\s*)$/) || [];
  return core ? `${lead}${mark}${core}${mark}${trail}` : text;
};

/** Converts stored message markup (**bold**, _italic_, lists) into TipTap HTML. */
export function markupToHtml(value) {
  const raw = String(value || "").replace(/\r\n/g, "\n");
  if (!raw.trim()) return "<p></p>";
  const formatInline = (line) =>
    esc(line)
      .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^\w*])\*([^*\n]+?)\*(?=$|[^\w*])/g, "$1<strong>$2</strong>")
      .replace(/(^|[^\w])_([^_\n]+?)_(?=$|[^\w])/g, "$1<em>$2</em>");

  const blocks = raw.split(/\n{2,}/);
  const out = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*[•-]\s+/.test(l))) {
      out.push(`<ul>${lines.map((l) => `<li><p>${formatInline(l.replace(/^\s*[•-]\s+/, ""))}</p></li>`).join("")}</ul>`);
    } else if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
      out.push(`<ol>${lines.map((l) => `<li><p>${formatInline(l.replace(/^\s*\d+\.\s+/, ""))}</p></li>`).join("")}</ol>`);
    } else {
      out.push(`<p>${lines.map(formatInline).join("<br>")}</p>`);
    }
  }
  return out.join("") || "<p></p>";
}

/** Serializes TipTap HTML back to clean message markup with spaces outside markers. */
function htmlToMarkup(html) {
  if (!html || typeof html !== "string") return "";
  const decode = (s) =>
    s
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, "&");

  const convertInline = (frag) =>
    decode(
      frag
        .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => wrapInlineMark(convertInline(inner), "**"))
        .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => wrapInlineMark(convertInline(inner), "_"))
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, ""),
    );

  const parts = [];
  const blockRe = /<(p|ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = blockRe.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const inner = match[2];
    if (tag === "p") {
      parts.push(convertInline(inner));
    } else {
      const items = [];
      const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let li;
      while ((li = liRe.exec(inner)) !== null) {
        items.push(convertInline(li[1].replace(/<\/?p\b[^>]*>/gi, "")).trim());
      }
      if (items.length) {
        parts.push(
          items.map((item, idx) => (tag === "ol" ? `${idx + 1}. ${item}` : `• ${item}`)).join("\n"),
        );
      }
    }
  }
  return parts.join("\n\n").trim();
}

export default function LeadRichMessageEditor({ value, onChange, disabled = false, placeholder = "Write your message..." }) {
  const lastMarkup = useRef(String(value || ""));
  const editor = useEditor({
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        heading: false,
        strike: false,
      }),
    ],
    content: markupToHtml(value),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Message",
        "aria-multiline": "true",
        class: "min-h-[110px] px-3 py-2 text-sm text-[var(--text-primary)] outline-none [&_p]:my-1 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5",
      },
    },
    onUpdate: ({ editor: inst }) => {
      const next = htmlToMarkup(inst.getHTML());
      lastMarkup.current = next;
      onChange(next);
    },
  });

  useEffect(() => {
    const incoming = String(value || "");
    if (!editor || incoming === lastMarkup.current) return;
    lastMarkup.current = incoming;
    editor.commands.setContent(markupToHtml(incoming), false);
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  const btnCls = (active) =>
    `rounded border px-2 py-0.5 text-xs font-semibold transition ${active ? "border-transparent bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)]" : "border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--text-primary)]"}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] focus-within:border-[var(--glass-border-strong)]">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-2.5 py-1.5" role="toolbar" aria-label="Message formatting">
        <button type="button" className={btnCls(editor?.isActive("bold"))} disabled={disabled || !editor} onClick={() => editor.chain().focus().toggleBold().run()}>
          B
        </button>
        <button type="button" className={btnCls(editor?.isActive("italic"))} disabled={disabled || !editor} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <em>I</em>
        </button>
        <button type="button" className={btnCls(editor?.isActive("bulletList"))} disabled={disabled || !editor} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          • List
        </button>
        <button type="button" className={btnCls(editor?.isActive("orderedList"))} disabled={disabled || !editor} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          1. List
        </button>
      </div>
      <div className="relative">
        {!String(value || "").trim() && (
          <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-slate-400">{placeholder}</span>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
