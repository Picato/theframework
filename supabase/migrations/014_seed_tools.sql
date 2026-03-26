-- ============================================================
-- Conek AI Platform — Default Agent Tools Seed
-- Migration: 014_seed_tools.sql
-- ============================================================
-- Inserts the 4 default tools available to all personal agents.
-- ============================================================

INSERT INTO public.tools (name, description, input_schema, risk_level, requires_approval, status)
VALUES
  (
    'search_knowledge',
    'Search the knowledge base for relevant information using semantic similarity. Returns matching document chunks with citations.',
    '{
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "The search query to find relevant information"
        },
        "knowledge_ids": {
          "type": "array",
          "items": { "type": "string", "format": "uuid" },
          "description": "Optional list of knowledge base IDs to search within. If empty, searches all accessible knowledge bases."
        },
        "max_results": {
          "type": "number",
          "description": "Maximum number of results to return (default: 5, max: 10)",
          "default": 5
        }
      },
      "required": ["query"]
    }'::jsonb,
    'low',
    false,
    'active'
  ),
  (
    'web_search',
    'Search the web for current information, news, or topics not in the knowledge base.',
    '{
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "The web search query"
        },
        "max_results": {
          "type": "number",
          "description": "Maximum number of results to return (default: 5)",
          "default": 5
        }
      },
      "required": ["query"]
    }'::jsonb,
    'medium',
    false,
    'active'
  ),
  (
    'memory_read',
    'Retrieve relevant memories about the user from previous conversations. Use this to recall user preferences, past decisions, and context.',
    '{
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "What to look for in memory (semantic search)"
        },
        "tags": {
          "type": "array",
          "items": { "type": "string" },
          "description": "Optional tags to filter memories (e.g., [\"preference\", \"work\"])"
        },
        "days_back": {
          "type": "number",
          "description": "How many days back to search (default: 30)",
          "default": 30
        },
        "limit": {
          "type": "number",
          "description": "Maximum number of memories to return (default: 5)",
          "default": 5
        }
      },
      "required": ["query"]
    }'::jsonb,
    'low',
    false,
    'active'
  ),
  (
    'memory_write',
    'Save important information about the user to memory for future conversations. Use this for preferences, key decisions, important context.',
    '{
      "type": "object",
      "properties": {
        "content": {
          "type": "string",
          "description": "The information to remember"
        },
        "tags": {
          "type": "array",
          "items": { "type": "string" },
          "description": "Tags to categorize this memory (e.g., [\"preference\", \"work\", \"personal\"])"
        },
        "type": {
          "type": "string",
          "enum": ["daily", "curated"],
          "description": "Memory type: daily for routine observations, curated for important long-term info",
          "default": "curated"
        }
      },
      "required": ["content"]
    }'::jsonb,
    'low',
    false,
    'active'
  )
ON CONFLICT (name) DO UPDATE SET
  description  = EXCLUDED.description,
  input_schema = EXCLUDED.input_schema,
  risk_level   = EXCLUDED.risk_level,
  status       = EXCLUDED.status;
