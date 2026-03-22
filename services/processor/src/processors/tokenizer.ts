import { encode } from "gpt-tokenizer";

/**
 * Count approximate tokens in a string using the cl100k_base tokenizer
 * (same as GPT-3.5/4). Good enough approximation for chunking purposes.
 */
export function countTokens(text: string): number {
  return encode(text).length;
}
