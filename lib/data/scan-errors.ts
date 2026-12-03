// Never expose upstream response text: it can include credentials or document content.
export function scanServiceError(status: number) {
  switch (status) {
    case 401: return "The AI connection key was rejected. Ask your administrator to update the OpenRouter key (AI-401).";
    case 402: return "AI credits or the key's spending limit are exhausted. Ask your administrator to check the AI account (AI-402).";
    case 403: return "The AI account or its access policy blocked this request. Ask your administrator to check the AI permissions (AI-403).";
    case 404: return "No document-reading provider is available for the configured model and privacy policy. Ask your administrator to check the AI configuration (AI-404).";
    case 429: return "The document reader is busy or its rate limit was reached. Wait a minute and try again (AI-429).";
    case 400: case 413: case 422: return "The AI provider could not accept this document section. Ask your administrator to check the document reader (AI-REQUEST).";
    default: return "The AI provider is temporarily unavailable. Try again later (AI-SERVICE).";
  }
}
