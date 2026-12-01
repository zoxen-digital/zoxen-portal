"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Loader2, Mail, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { PageHeader } from "./ui";
import { useDialogs } from "./Dialogs";

type Row = { _id: string; company: string; website: string; country: string; email: string; lookup: string; status: "new" | "sent" | "replied" | "no" };
type Res = { items: Row[]; counts: Record<string, number>; pending: number };

const DEFAULT_SUBJECT = "A quick trade idea for {company}";
const DEFAULT_BODY = `Hi {company} team,

I'm Zubair, a developer at Zoxen Digital. I build games, mobile apps and websites.

My current laptop can no longer handle the tools I need for game and app development, and it keeps slowing my work down.

If your team has an older MacBook that is no longer in use, I'd be glad to do some work for you in exchange for it.

Would that be of interest?

Thanks,
Zubair
Zoxen Digital`;

const TABS = [
  { key: "new", label: "To send" },
  { key: "sent", label: "Sent" },
  { key: "replied", label: "Replied" },
  { key: "no", label: "Not interested" },
  { key: "noemail", label: "No email" },
];

/** Gmail compose in the browser with everything filled in; the person only presses Send. */
function gmailLink(to: string, subject: string, body: string, from: string) {
  const p = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  if (from) p.set("authuser", from);
  return `https://mail.google.com/mail/?${p.toString()}`;
}

const load = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};
const save = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

export function TradeList() {
  const [res, setRes] = useState<Res | null>(null);
  const [tab, setTab] = useState("new");
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [from, setFrom] = useState("");
  const [showTemplate, setShowTemplate] = useState(false);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState("");
  const { notify } = useDialogs();

  useEffect(() => {
    setSubject(load("zx-trade-subject", DEFAULT_SUBJECT));
    setBody(load("zx-trade-body", DEFAULT_BODY));
    setFrom(load("zx-trade-from", ""));
  }, []);

  const refresh = useCallback(async () => {
    try {
      setRes(await api<Res>(`/api/trade?${new URLSearchParams({ status: tab, q })}`));
    } catch (e) {
      notify((e as Error).message, "error");
    }
  }, [tab, q, notify]);
  useEffect(() => {
    const t = setTimeout(refresh, 200);
    return () => clearTimeout(t);
  }, [refresh]);

  async function setStatus(r: Row, status: Row["status"]) {
    setRes((x) => x && { ...x, items: x.items.filter((i) => i._id !== r._id) });
    await api(`/api/trade/${r._id}`, "PATCH", { status }).catch((e) => notify(e.message, "error"));
    refresh();
  }

  function openMail(r: Row) {
    const fill = (s: string) => s.replaceAll("{company}", r.company);
    window.open(gmailLink(r.email, fill(subject), fill(body), from), "_blank", "noopener");
    setStatus(r, "sent");
  }

  async function add() {
    setBusy("add");
    try {
      const r = await api<{ added: number; skipped: number }>("/api/trade", "POST", { text: adding });
      notify(`${r.added} added${r.skipped ? `, ${r.skipped} already in the list` : ""}.`, "success");
      setAdding("");
      refresh();
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  /** Checks websites for public emails, 16 per request, until none are left. */
  async function findEmails() {
    setBusy("find");
    try {
      for (let i = 0; i < 60; i++) {
        const r = await api<{ checked: number; pending: number }>("/api/trade", "POST", { action: "find-emails" });
        setRes((x) => x && { ...x, pending: r.pending });
        if (!r.pending || !r.checked) break;
      }
      notify("Email search finished.", "success");
    } catch (e) {
      notify((e as Error).message, "error");
    } finally {
      setBusy("");
      refresh();
    }
  }

  const c = res?.counts || {};

  return (
    <div>
      <PageHeader title="MacBook Trade" subtitle="Companies to email about trading work for an old MacBook. Press Mail: Gmail opens ready to send.">
        <button className="btn btn-outline" onClick={() => setShowTemplate(!showTemplate)}>
          <Mail className="h-4 w-4" /> Email text
        </button>
      </PageHeader>

      {showTemplate && (
        <div className="card mb-5 space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">Subject</span>
              <input className="input" value={subject} onChange={(e) => { setSubject(e.target.value); save("zx-trade-subject", e.target.value); }} />
            </label>
            <label>
              <span className="label">Send from Gmail account (optional)</span>
              <input className="input" placeholder="e.g. zoxendigital@gmail.com" value={from} onChange={(e) => { setFrom(e.target.value); save("zx-trade-from", e.target.value); }} />
            </label>
          </div>
          <label className="block">
            <span className="label">Message ({"{company}"} becomes the company name)</span>
            <textarea className="input min-h-[260px]" value={body} onChange={(e) => { setBody(e.target.value); save("zx-trade-body", e.target.value); }} />
          </label>
          <button className="btn btn-ghost btn-sm" onClick={() => { setSubject(DEFAULT_SUBJECT); setBody(DEFAULT_BODY); save("zx-trade-subject", DEFAULT_SUBJECT); save("zx-trade-body", DEFAULT_BODY); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset to default text
          </button>
        </div>
      )}

      <div className="card mb-5 p-4">
        <span className="label">Add companies (one per line: Name, website, country, email optional)</span>
        <textarea className="input min-h-[80px]" placeholder={"Acme Software, acme.com, USA\nBeta Labs, betalabs.io, UK, hello@betalabs.io"} value={adding} onChange={(e) => setAdding(e.target.value)} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={!!busy || !adding.trim()} onClick={add}>
            {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
          </button>
          <button className="btn btn-outline" disabled={!!busy || !res?.pending} onClick={findEmails}>
            {busy === "find" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {busy === "find" ? `Finding emails... ${res?.pending ?? ""} left` : `Find emails${res?.pending ? ` (${res.pending} unchecked)` : ""}`}
          </button>
          <span className="text-xs text-muted">Emails are read from each company&apos;s own website. Nothing is guessed.</span>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", tab === t.key ? "bg-brand text-white" : "bg-surface-2 text-muted hover:text-heading")}>
                {t.label} <span className="opacity-70">{c[t.key] || 0}</span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search company, email, country" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {!res ? (
          <div className="flex justify-center p-10 text-muted">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : res.items.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-muted">Nothing here.</div>
        ) : (
          <ul className="divide-y divide-line">
            {res.items.map((r) => (
              <li key={r._id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-heading">{r.company}</div>
                  <div className="truncate text-xs text-muted">
                    <a href={r.website} target="_blank" rel="noreferrer" className="hover:underline">
                      {r.website.replace("https://", "")} <ExternalLink className="inline h-3 w-3" />
                    </a>
                    {r.country ? ` · ${r.country}` : ""}
                  </div>
                </div>
                {r.email ? (
                  <span className="shrink-0 truncate text-xs text-muted sm:max-w-[220px]">{r.email}</span>
                ) : (
                  <span className="shrink-0 text-xs text-muted">{r.lookup === "down" ? "Site not loading" : r.lookup === "none" ? "No public email" : "Not checked yet"}</span>
                )}
                <div className="flex shrink-0 gap-1.5">
                  {r.email && r.status === "new" && (
                    <button className="btn btn-primary btn-sm" onClick={() => openMail(r)}>
                      <Mail className="h-3.5 w-3.5" /> Mail
                    </button>
                  )}
                  {r.status === "sent" && (
                    <>
                      <button title="They replied" onClick={() => setStatus(r, "replied")} className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-emerald-600 hover:border-emerald-500">
                        <Check className="h-4 w-4" />
                      </button>
                      <button title="Not interested" onClick={() => setStatus(r, "no")} className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-red-500 hover:border-red-500">
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  {r.status !== "new" && (
                    <button title="Back to To send" onClick={() => setStatus(r, "new")} className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted hover:text-heading">
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    title="Remove"
                    onClick={async () => {
                      setRes((x) => x && { ...x, items: x.items.filter((i) => i._id !== r._id) });
                      await api(`/api/trade/${r._id}`, "DELETE").catch(() => {});
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
