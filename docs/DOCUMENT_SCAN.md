# Document scan

Dashboard and Agreements offer Upload & scan TA to authenticated workspace members. Explicit consent is required before sending derived page images/text to OpenRouter. No original file or extracted content is logged or stored by this app; only the user's reviewed agreement save persists business fields.

## Large documents

There is no application MB cutoff on the selected original file. PDF.js renders every PDF page locally, up to a 2400-pixel long edge at 2.5x scale, and releases page canvases after encoding. Up to three JPEG pages are sent per request, under a 3 MiB transport budget. This budget is not an original-file limit. The browser retains the loaded PDF in memory, so device memory, readability and service availability still constrain processing. No unlimited-size promise is made. All PDF pages must finish before a draft can be used; failures never silently import a partial scan. Cancel aborts the pending request and stops further preparation. Keep the window open during scanning.

Supported: PDF, text-based DOCX, TXT, JPG, PNG, WebP and BMP. DOCX extraction uses raw text, not HTML, and does not read embedded scans; export those to PDF. Unsupported/encrypted/unreadable files produce guidance. No macro execution or arbitrary URL fetching. Each scan can incur multiple AI requests; large documents cost more and take longer.

## Extraction and privacy

The server checks session, temporary-password gate, same origin and team membership for every section. It validates file signatures, count, total request bytes, text length and page references. A legacy single PDF request remains supported for an already-open old client. Credentials stay server-side: OPENROUTER_API_KEY or existing Open_router_key; optional TENANCY_SCAN_MODEL defaults to anthropic/claude-sonnet-4.5. Routing requests data_collection=deny and zdr=true; provider/account privacy policies still apply.

Only agreement reference, tenant/property/unit, monthly MYR rental for years 1-3, explicit square feet and dates can be extracted. Source quotes and original PDF page numbers accompany values. DOCX/TXT section numbers are not represented as page numbers. Across sections, conflicting certain values are left blank for manual review; missing values do not erase evidenced values. Uncertain values never prefill. No workflow/payment status is inferred. Users review before New TA and explicitly save through the existing validation and team RLS. No tables or storage bucket are added.

## Build and validation

`node scripts/copy-pdf-assets.mjs` copies version-matched worker/fonts/CMaps/WASM from the installed pdfjs-dist to public/pdfjs. These generated assets are ignored by Git and prepared during the build script; no external CDN receives document data.

Run `node --test tests/scan.test.mjs tests/workflow.test.mjs` and the production build. Local rendering validation on the supplied 56,089,087-byte, 48-page scanned PDF completed all 48 pages in 16 batches; largest combined image payload 1,837,056 bytes. This verifies preparation, not AI extraction accuracy or production browser behavior. Keep P&C source documents, previews and extracted content out of Git. Live AI verification remains separate.

AI service failures now distinguish rejected credentials (AI-401), credits/key budgets (AI-402), access restrictions (AI-403), missing compatible model/privacy routing (AI-404), rate limits (AI-429), invalid request sections and temporary provider failures. Server logs include only the upstream status, never raw provider response bodies, credentials or document content.
