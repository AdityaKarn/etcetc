"use client";
import { createContext, use, useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { FormState } from "@/lib/admin/util";

export function Notice({ state }: { state: FormState }) {
  return (
    <div aria-live="polite">
      {state?.error && <p className="border-l-4 border-[#b3261e] bg-[#f9e3e0] px-3 py-2 text-[#6d1410]">{state.error}</p>}
      {state?.ok && <p className="border-l-4 border-[#23713f] bg-[#e1f0e4] px-3 py-2 text-[#17492a]">{state.ok}</p>}
    </div>
  );
}

const Pending = createContext(false);

export function Submit({ children, className = "", quiet }: { children: React.ReactNode; className?: string; quiet?: boolean }) {
  const pending = use(Pending);
  return <button className={`btn ${quiet ? "btn-quiet" : ""} ${className}`} disabled={pending}>{pending ? "One moment…" : children}</button>;
}

/** A form that keeps what you typed when the server says no. */
export function ActionForm({ action, children, className }: { action: (s: FormState, f: FormData) => Promise<FormState>; children: React.ReactNode; className?: string }) {
  const [state, run, pending] = useActionState(action, null);
  const [, start] = useTransition();
  return (
    <form className={className} onSubmit={(e) => { e.preventDefault(); if (pending) return; const f = new FormData(e.currentTarget); start(() => run(f)); }} action={run}>
      <Pending value={pending}>{children}</Pending>
      <Notice state={state} />
    </form>
  );
}

/** One button, one action, with an optional "are you sure". */
export function ActionButton({ action, children, confirm, quiet = true, danger }: {
  action: () => Promise<FormState | void>; children: React.ReactNode; confirm?: string; quiet?: boolean; danger?: boolean;
}) {
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (asking) dialog.current?.showModal(); else dialog.current?.close(); }, [asking]);
  const go = () => { setAsking(false); start(async () => { setState((await action()) ?? null); }); };
  return (
    <div className="contents">
      <button type="button" disabled={pending} onClick={() => (confirm ? setAsking(true) : go())}
        className={`btn min-h-11 ${quiet ? "btn-quiet" : ""} ${danger ? "!text-[#a02219] hover:!bg-[#a02219] hover:!text-white" : ""}`}>
        {pending ? "One moment…" : children}
      </button>
      {state && <div className="basis-full"><Notice state={state} /></div>}
      {confirm && (
        <dialog ref={dialog} onClose={() => setAsking(false)} className="m-auto max-w-md bg-card p-6 text-ink">
          <p className="text-lg leading-snug">{confirm}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={go} className={`btn ${danger ? "!bg-[#a02219]" : ""}`}>{children}</button>
            <button type="button" onClick={() => setAsking(false)} className="btn btn-quiet">Never mind</button>
          </div>
        </dialog>
      )}
    </div>
  );
}
