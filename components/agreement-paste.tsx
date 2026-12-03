"use client";
import {useRef,useState} from "react";
import {parseWordPaste,pasteLabels,type PasteKey} from "@/lib/data/word-paste";
import styles from "./agreement-scan.module.css";

export default function AgreementPaste({onDraft,properties=[]}:{onDraft:(draft:Record<string,string|number>)=>void;properties?:string[]}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState("");
  const [result,setResult]=useState<ReturnType<typeof parseWordPaste>|null>(null);
  const [reviewed,setReviewed]=useState(false);
  function close(){dialog.current?.close();setText("");setResult(null);setReviewed(false);}
  return <>
    <button type="button" onClick={()=>dialog.current?.showModal()}>Paste from Word</button>
    <dialog ref={dialog} className={styles.dialog} onCancel={e=>{e.preventDefault();close();}}>
      <div className={styles.heading}><h2>Paste from Word</h2><button type="button" aria-label="Close Word import" onClick={close}>✕</button></div>
      <p>Copy your tenancy details from Word and paste below. No AI credits: text is read only in this browser. Nothing is saved until you save the agreement.</p>
      <p>You can paste the entire Schedule 1 table, including Sections 2–4 and 8–9. Keep the section numbers and rental table headings. Tenant, premises, rental, area and tenancy dates will be detected where the format is recognised. Renewal dates and deposits are not used. Numeric dates use day/month/year. Simple labelled lines also work.</p>
      <label htmlFor="word-tenancy-text">Tenancy text</label>
      <textarea id="word-tenancy-text" className={styles.pasteText} rows={10} value={text} onChange={e=>{setText(e.target.value);setResult(null);setReviewed(false);}} placeholder={'Tenant: Example Sdn Bhd\nProperty: Example Building\nUnit: A-01\nMonthly rental Year 1 (RM): 2,500\nTotal area (sq ft): 1,200\nCommencement date: 01/01/2027\nExpiry date: 31/12/2029'} />
      <button type="button" className="primary" disabled={!text.trim()} onClick={()=>{setResult(parseWordPaste(text,properties));setReviewed(false);}}>Read pasted details</button>
      {result && <>
        <p role="status">{Object.keys(result.draft).length ? `${Object.keys(result.draft).length} details found. Check each value below.` : "No labelled details found. Add labels to the pasted text, or enter the agreement manually."}</p>
        {!!result.warnings.length && <ul>{result.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
        <dl className={styles.results}>{(Object.keys(pasteLabels) as PasteKey[]).map(key=><div key={key}><dt>{pasteLabels[key]}</dt><dd><strong>{result.draft[key] ?? "Not found — fill manually"}</strong>{result.sources[key] && <small>{result.sources[key]}</small>}</dd></div>)}</dl>
        {!!Object.keys(result.draft).length && <>
          <label className={styles.check}><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} />I have checked these suggestions. I will complete any missing details in the agreement form before saving.</label>
          <button type="button" className="primary" disabled={!reviewed} onClick={()=>{const draft=result.draft;close();onDraft(draft);}}>Use details in New TA</button>
        </>}
      </>}
      <button type="button" onClick={close}>Cancel</button>
    </dialog>
  </>;
}
