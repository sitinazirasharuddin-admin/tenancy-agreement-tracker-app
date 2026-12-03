import { cpSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
mkdirSync(resolve(root,"public/pdfjs"),{recursive:true});
cpSync(resolve(root,"node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"),resolve(root,"public/pdfjs/pdf.worker.min.mjs"));
for (const dir of ["cmaps","standard_fonts","wasm"]) cpSync(resolve(root,"node_modules/pdfjs-dist",dir),resolve(root,"public/pdfjs",dir),{recursive:true});

