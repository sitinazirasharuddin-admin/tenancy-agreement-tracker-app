"use client";
import { useEffect, useRef, useState } from "react";
import { mergeScans, scanDraft, scanFields, scanSchema, type ScanKey, type ScanResult } from "@/lib/data/scan";
import { documentParts } from "@/lib/data/scan-document";
import styles from "./agreement-scan.module.css";

export default function AgreementScan({ teamId, onDraft }: { teamId: string; onDraft: (draft: Record<string, string | number>) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [progress, setProgress] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  function close() { request.current?.abort(); dialog.current?.close(); if (input.current) input.current.value=""; setBusy(false); setFile(null); setResult(null); setConsent(false); setReviewed(false); setError(""); setProgress(""); }
  async function scan() {
    if (!file || !consent || busy) return;
    if (!file.size) { setError("This file is empty. Choose a document with content."); return; }
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(""); setResult(null); setReviewed(false);
    try {
      const results: ScanResult[] = [];
      for await (const part of documentParts(file, controller.signal, setProgress)) {
        if (controller.signal.aborted) return;
        setProgress(`Reading ${part.text ? "section" : "page"} ${part.pages.join("–")} of ${part.total}… Keep this window open.`);
        const body = new FormData(); body.set("teamId",teamId); body.set("consent","yes");
        body.set("pages",JSON.stringify(part.pages));
        part.files.forEach((blob,i) => body.append("file",blob,`page-${part.pages[i]}.jpg`));
        if (part.text) body.set("text",part.text);
        const response = await fetch("/api/agreements/scan", { method: "POST", body, signal: controller.signal });
        const data = await response.json().catch(() => ({error:"Document service interrupted the request. Please try again."}));
        if (!response.ok) throw new Error(`${data.error || "Scan failed."} No partial agreement was created.`);
        const parsed=scanSchema.parse(data);
        for (const item of Object.values(parsed.fields)) {
          if (part.text) item.page=null; // Word/text sections are not PDF page numbers.
          else if (item.page !== null && !part.pages.includes(item.page)) {item.page=null; item.uncertain=true;}
        }
        results.push(parsed);
      }
      if (!controller.signal.aborted) setResult(mergeScans(results));
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Scan failed."); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <>
    <button type="button" onClick={() => dialog.current?.showModal()}>Upload &amp; scan TA</button>
    <dialog ref={dialog} className={styles.dialog} onCancel={e => { e.preventDefault(); close(); }}>
      <div className={styles.heading}><h2>Upload &amp; scan tenancy</h2><button type="button" onClick={close} aria-label="Close scan">✕</button></div>
      <p>Upload a PDF, Word document (DOCX), text file or image (JPG, PNG, WebP, BMP). Large PDFs are read automatically in sections; you do not need to compress them. Processing depends on your device and document complexity.</p>
      <p>For scanned Word documents or other formats, export to PDF. Word imports read text only. Large documents take longer and use more AI credits.</p>
      {!result && <>
        <label>Tenancy document<input ref={input} type="file" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setConsent(false); setError(""); }} /></label>
        {file && <p>{file.name}</p>}
        <label className={styles.check}><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />I am authorised to send this document to OpenRouter and its AI provider for extraction. AI processing may incur charges. The app does not retain the original file.</label>
        <button type="button" className="primary" disabled={!file || !consent || busy} onClick={scan}>{busy ? "Reading document…" : "Read document"}</button>
        {busy && <p role="status">{progress} You can cancel; no agreement has been saved.</p>}
      </>}
      {error && <p role="alert" className="alert error">{error}</p>}
      {result && <>
        <p role="status">Review these suggestions. Uncertain values will stay blank in the agreement form.</p>
        {result.warnings.length > 0 && <ul>{result.warnings.map((w,i) => <li key={i}>{w}</li>)}</ul>}
        <dl className={styles.results}>{(Object.keys(scanFields) as ScanKey[]).map(key => { const item=result.fields[key]; return <div key={key}><dt>{scanFields[key]}</dt><dd><strong>{String(item.value ?? "Not found")}</strong>{(item.uncertain || !item.evidence) && <span> — Check manually</span>}{item.evidence && <small>“{item.evidence}”{item.page ? ` · Page ${item.page}` : ""}</small>}</dd></div>; })}</dl>
        <label className={styles.check}><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} />I have reviewed the suggestions. I will check the details and choose the property in the agreement form before saving.</label>
        <button type="button" className="primary" disabled={!reviewed} onClick={() => { const draft=scanDraft(result); close(); onDraft(draft); }}>Use details in New TA</button>
      </>}
      <button type="button" onClick={close}>Cancel</button>
    </dialog>
  </>;
}
