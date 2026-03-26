import { z } from "zod";
import { tool } from "ai";
import { config } from "../config.js";

const schema = z.object({
  query: z.string().describe("The web search query"),
  max_results: z
    .number()
    .min(1)
    .max(10)
    .optional()
    .default(5)
    .describe("Maximum number of results to return"),
});

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export const webSearchTool = tool({
  description:
    "Search the web for current information, news, or topics not in the knowledge base.",
  parameters: schema,
  execute: async ({ query, max_results = 5 }) => {
    const { engine, apiKey } = config.webSearch;

    if (!apiKey) {
      return {
        results: [],
        message: "Web search is not configured. Please provide WEB_SEARCH_API_KEY.",
      };
    }

    try {
      let results: SearchResult[] = [];

      if (engine === "brave") {
        results = await searchBrave(query, max_results, apiKey);
      } else {
        results = await searchSerper(query, max_results, apiKey);
      }

      if (results.length === 0) {
        return { results: [], message: "No web results found." };
      }

      return {
        results,
        message: `Found ${results.length} web result(s).`,
      };
    } catch (err) {
      return {
        results: [],
        error: err instanceof Error ? err.message : "Unknown error",
        message: "Web search failed.",
      };
    }
  },
});

async function searchBrave(
  query: string,
  count: number,
  apiKey: string
): Promise<SearchResult[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", String(count));

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip",
      "X-Subscription-Token": apiKey,
    },
  });

  if (!response.ok) throw new Error(`Brave search failed: ${response.status}`);

  const data = (await response.json()) as {
    web?: { results?: Array<{ title: string; url: string; description: string }> };
  };

  return (data.web?.results ?? []).map((r) => ({
    title: r.title,
    url: r.url,
    snippet: r.description,
  }));
}

async function searchSerper(
  query: string,
  num: number,
  apiKey: string
): Promise<SearchResult[]> {
  const response = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify({ q: query, num }),
  });

  if (!response.ok) throw new Error(`Serper search failed: ${response.status}`);

  const data = (await response.json()) as {
    organic?: Array<{ title: string; link: string; snippet: string }>;
  };

  return (data.organic ?? []).map((r) => ({
    title: r.title,
    url: r.link,
    snippet: r.snippet,
  }));
}
