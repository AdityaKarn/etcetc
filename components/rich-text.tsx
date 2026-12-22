import { Fragment, type ReactNode } from "react";

/** Blank line for a paragraph, *italic*, **bold**, [link](https://…). Nothing else, and no raw HTML. */
export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={`space-y-[1em] ${className ?? ""}`}>
      {text.trim().split(/\n\s*\n/).map((p, i) => (
        <p key={i}>{p.split("\n").map((line, j) => <Fragment key={j}>{j > 0 && <br />}{inline(line)}</Fragment>)}</p>
      ))}
    </div>
  );
}

function inline(line: string): ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:https?:\/\/|mailto:|\/)[^\s)]+\))/g).map((part, i) => {
    if (part.startsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\((.+)\)$/);
    if (link) return <a key={i} className="link" href={link[2]}>{link[1]}</a>;
    return part;
  });
}
