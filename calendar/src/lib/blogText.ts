/**
 * HTML本文から一覧抜粋・meta description 用のプレーンテキストを生成する。
 * ブログ記事本文の描画HTML自体は変更しない。
 */
export function extractPlainTextFromHtml(
  html: string | undefined | null,
  maxLength?: number
): string {
  if (!html) {
    return '';
  }

  const decoded = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!maxLength || decoded.length <= maxLength) {
    return decoded;
  }

  return `${decoded.slice(0, maxLength).trimEnd()}…`;
}
