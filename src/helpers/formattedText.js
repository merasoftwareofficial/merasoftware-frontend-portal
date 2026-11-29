/**
 * SSOT helper for safely displaying formatted HTML descriptions (from Mera Software's VisualTextEditor)
 * as clean plain text in portal headers, cards, and summaries without leaking raw HTML tags.
 */
export function stripFormattedText(value) {
  if (!value || typeof value !== 'string') return '';
  return value
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|li|ul|ol)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
