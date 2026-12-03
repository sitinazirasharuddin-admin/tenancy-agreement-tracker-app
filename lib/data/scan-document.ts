import { MAX_SCAN_BYTES } from "./scan";

export type DocumentPart = { files: Blob[]; pages: number[]; text?: string; total: number };
const cancelled = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException("Cancelled", "AbortError"); };

async function jpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  for (const quality of [0.88, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size < MAX_SCAN_BYTES / 3 - 16384) return blob;
  }
  throw new Error("This page is too detailed to read reliably. Export that page as a clearer PDF and try again.");
}

// Original bytes stay in the browser. Only bounded page images/text leave it.
export async function* documentParts(file: File, signal: AbortSignal, progress: (text: string) => void): AsyncGenerator<DocumentPart> {
  const signature = new Uint8Array(await file.slice(0,8).arrayBuffer());
  cancelled(signal);
  if (String.fromCharCode(...signature.slice(0,5)) === "%PDF-") {
    progress("Opening PDF…");
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    const bytes = new Uint8Array(await file.arrayBuffer());
    cancelled(signal);
    const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/" });
    const abort = () => { void task.destroy(); };
    signal.addEventListener("abort", abort, {once:true});
    try {
      const pdf = await task.promise;
      let files: Blob[] = [], pages: number[] = [];
      for (let n=1; n<=pdf.numPages; n++) {
        cancelled(signal); progress(`Preparing page ${n} of ${pdf.numPages}…`);
        const page = await pdf.getPage(n);
        const original = page.getViewport({scale:1});
        const viewport = page.getViewport({scale: Math.min(2.5, 2400 / Math.max(original.width, original.height))});
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Your browser cannot prepare this document. Try Chrome or Edge on a desktop.");
        try {
          await page.render({canvasContext:ctx, canvas, viewport, background:"white"}).promise;
          cancelled(signal); files.push(await jpeg(canvas)); pages.push(n);
        } finally { canvas.width=0; canvas.height=0; page.cleanup(); }
        if (files.length === 3 || n === pdf.numPages) {
          yield {files,pages,total:pdf.numPages}; files=[]; pages=[];
        }
      }
    } catch (e) {
      if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is password protected. Upload an unlocked copy.");
      throw e;
    } finally { signal.removeEventListener("abort",abort); await task.destroy(); }
    return;
  }
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx") || name.endsWith(".txt")) {
    progress("Reading document text…");
    const text = name.endsWith(".docx")
      ? (await (await import("mammoth")).extractRawText({arrayBuffer:await file.arrayBuffer()})).value
      : await file.text();
    cancelled(signal);
    if (!text.trim() || text.includes("\0")) throw new Error("No readable text was found. For scanned Word documents, export to PDF first.");
    // Overlap keeps fields spanning a section boundary together.
    const size=18000, step=16000, total=Math.max(1,Math.ceil(Math.max(0,text.length-size)/step)+1);
    for (let i=0;i<total;i++) { cancelled(signal); yield {files:[],pages:[i+1],text:text.slice(i*step,i*step+size),total}; }
    return;
  }
  if (/\.(jpe?g|png|webp|bmp)$/i.test(name) || /^image\/(jpeg|png|webp|bmp)$/.test(file.type)) {
    progress("Preparing image…");
    const bitmap = await createImageBitmap(file);
    const canvas=document.createElement("canvas");
    const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.ceil(bitmap.width*scale); canvas.height=Math.ceil(bitmap.height*scale);
    try {
      const ctx=canvas.getContext("2d"); if (!ctx) throw new Error("Image could not be prepared.");
      ctx.fillStyle="white"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      cancelled(signal); yield {files:[await jpeg(canvas)],pages:[1],total:1};
    } finally {bitmap.close(); canvas.width=0; canvas.height=0;}
    return;
  }
  throw new Error("This format cannot be read yet. Use PDF, DOCX, TXT, JPG, PNG, WebP, or BMP. Export other formats to PDF.");
}

