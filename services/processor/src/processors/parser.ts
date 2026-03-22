import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { load } from "cheerio";
import { marked } from "marked";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Segment {
  text: string;
  pageNumber?: number;
  heading?: string;
  paragraphIndex?: number;
}

export interface ParseResult {
  /** Raw segments extracted from the document (pages / sections / paragraphs) */
  segments: Segment[];
  /** Full concatenated text (convenience field) */
  fullText: string;
}

// ── Parser dispatch ───────────────────────────────────────────────────────────

/**
 * Parse a document buffer into segments based on content type.
 * Segments represent natural document boundaries (pages, headings, paragraphs).
 */
export async function parseDocument(
  buffer: Buffer,
  contentType: string
): Promise<ParseResult> {
  const ct = contentType.toLowerCase();

  if (ct === "application/pdf") return parsePdf(buffer);
  if (
    ct === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ct === "application/msword"
  ) {
    return parseDocx(buffer);
  }
  if (ct === "text/plain") return parseTxt(buffer);
  if (ct === "text/html") return parseHtml(buffer);
  if (ct === "text/markdown" || ct === "text/x-markdown") return parseMarkdown(buffer);

  // Fallback: treat as plain text
  return parseTxt(buffer);
}

// ── PDF ───────────────────────────────────────────────────────────────────────

async function parsePdf(buffer: Buffer): Promise<ParseResult> {
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();

  const segments: Segment[] = result.pages
    .map((page) => ({ text: page.text.trim(), pageNumber: page.num }))
    .filter((s) => s.text.length > 0);

  await parser.destroy();

  return { segments, fullText: segments.map((s) => s.text).join("\n\n") };
}

// ── DOCX ──────────────────────────────────────────────────────────────────────

async function parseDocx(buffer: Buffer): Promise<ParseResult> {
  const result = await mammoth.convertToHtml({ buffer });
  return parseHtmlString(result.value);
}

// ── TXT ───────────────────────────────────────────────────────────────────────

function parseTxt(buffer: Buffer): ParseResult {
  const fullText = buffer.toString("utf-8");
  const paragraphs = fullText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const segments: Segment[] = paragraphs.map((text, i) => ({
    text,
    paragraphIndex: i,
  }));

  return { segments, fullText };
}

// ── HTML ──────────────────────────────────────────────────────────────────────

function parseHtml(buffer: Buffer): ParseResult {
  return parseHtmlString(buffer.toString("utf-8"));
}

function parseHtmlString(html: string): ParseResult {
  const $ = load(html);
  const segments: Segment[] = [];
  let currentHeading = "";

  $("body")
    .children()
    .each((_i, el) => {
      const tag = (el as { tagName?: string }).tagName?.toLowerCase() ?? "";
      if (tag === "h1" || tag === "h2" || tag === "h3") {
        currentHeading = $(el).text().trim();
      } else {
        const text = $(el).text().trim();
        if (text.length > 0) {
          segments.push({ text, heading: currentHeading || undefined });
        }
      }
    });

  if (segments.length === 0) {
    // Fallback: just extract all text
    const fullText = $("body").text().trim();
    return { segments: [{ text: fullText }], fullText };
  }

  return { segments, fullText: segments.map((s) => s.text).join("\n\n") };
}

// ── Markdown ──────────────────────────────────────────────────────────────────

async function parseMarkdown(buffer: Buffer): Promise<ParseResult> {
  const md = buffer.toString("utf-8");
  const html = await marked(md);
  return parseHtmlString(html);
}
