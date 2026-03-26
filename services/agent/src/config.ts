/**
 * Validated environment configuration for the agent service.
 * Throws on startup if required variables are missing.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function optionalEnv(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  port: Number(optionalEnv("AGENT_SERVICE_PORT", "8001")),
  host: optionalEnv("HOST", "0.0.0.0"),
  nodeEnv: optionalEnv("NODE_ENV", "development"),

  supabase: {
    url: requireEnv("SUPABASE_URL"),
    serviceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  },

  llm: {
    provider: optionalEnv("LLM_PROVIDER", "anthropic") as "anthropic" | "openai" | "openai-compatible",
    model: optionalEnv("LLM_MODEL", "claude-sonnet-4-5"),
    anthropicApiKey: optionalEnv("ANTHROPIC_API_KEY"),
    openaiApiKey: optionalEnv("OPENAI_API_KEY"),
    baseUrl: optionalEnv("LLM_BASE_URL"),
    apiKey: optionalEnv("LLM_API_KEY"),
  },

  google: {
    apiKey: requireEnv("GOOGLE_AI_API_KEY"),
  },

  langfuse: {
    publicKey: optionalEnv("LANGFUSE_PUBLIC_KEY"),
    secretKey: optionalEnv("LANGFUSE_SECRET_KEY"),
    host: optionalEnv("LANGFUSE_HOST", "https://cloud.langfuse.com"),
  },

  telegram: {
    botToken: optionalEnv("TELEGRAM_BOT_TOKEN"),
  },

  webSearch: {
    apiKey: optionalEnv("WEB_SEARCH_API_KEY"),
    engine: optionalEnv("WEB_SEARCH_ENGINE", "brave") as "brave" | "serper",
  },

  auth: {
    agentApiKey: requireEnv("AGENT_API_KEY"),
  },
} as const;
