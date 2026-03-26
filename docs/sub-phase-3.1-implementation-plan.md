# Sub-phase 3.1 — Personal Agent + Multi-channel

## Implementation Plan

> Scope: Personal Agent service, web chat UI, Telegram integration
> Estimated effort: 2-3 weeks (5-10h/week)
> Prerequisites: Phase 1 (skeleton) + Phase 2 (RAG) completed

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        CHANNELS                                  │
│  Web Chat UI (Next.js)          Telegram Bot                     │
└───────┬─────────────────────────────┬───────────────────────────┘
        │                             │
        ▼                             ▼
┌───────────────────┐    ┌─────────────────────────┐
│  VERCEL (Next.js)  │    │  AGENT SERVICE (Fastify) │
│                    │    │                          │
│  /app/chat/agent/  │    │  /webhook/telegram       │
│  (UI only)         │──► │  /api/chat               │
│                    │    │  /api/agents              │
│                    │    │                          │
│                    │    │  Agent Engine:            │
│                    │    │  ├── Session Manager      │
│                    │    │  ├── Prompt Assembler     │
│                    │    │  ├── Tool Executor        │
│                    │    │  └── Memory Manager       │
└───────────────────┘    └────────────┬──────────────┘
                                      │
                         ┌────────────┼────────────┐
                         ▼            ▼            ▼
                    ┌─────────┐ ┌──────────┐ ┌──────────────┐
                    │Supabase │ │ Supabase │ │ Claude API   │
                    │   DB    │ │ Storage  │ │ (Vercel SDK) │
                    │pgvector │ │ (files)  │ │              │
                    └─────────┘ └──────────┘ └──────────────┘
```

### Key decisions

**Agent service owns ALL agent logic.** Next.js chỉ là UI shell — gọi agent service API
để chat. Không có LLM call nào từ Vercel cho agent flow.

**Telegram webhook đi thẳng vào agent service.** Không qua Vercel proxy. Agent service
là single point xử lý messages từ mọi channel.

**Agent profiles trong Supabase Storage.** Thay vì S3 (v0.8), dùng Supabase Storage
bucket `agent-profiles/` — consistent với stack hiện tại. Migrate sang S3 sau nếu cần.

---

## 2. New Service: `services/agent/`

```
services/
├── processor/                    # existing — file parsing, chunking, embedding
└── agent/                        # NEW — agent orchestration
    ├── src/
    │   ├── index.ts              # Fastify server entrypoint
    │   ├── config.ts             # env vars, constants
    │   │
    │   ├── plugins/
    │   │   ├── auth.ts           # API key verification (for Next.js calls)
    │   │   ├── supabase.ts       # Supabase client decorator
    │   │   └── cors.ts           # CORS for web chat
    │   │
    │   ├── routes/
    │   │   ├── health.ts         # GET /health
    │   │   ├── chat.ts           # POST /api/chat — main agent chat endpoint
    │   │   ├── agents.ts         # CRUD /api/agents
    │   │   ├── conversations.ts  # GET /api/conversations
    │   │   └── telegram.ts       # POST /webhook/telegram
    │   │
    │   ├── engine/
    │   │   ├── agent-engine.ts       # Core: load profile → assemble prompt → LLM → tools → respond
    │   │   ├── session-manager.ts    # Load/cache agent session (in-memory first, Redis later)
    │   │   ├── prompt-assembler.ts   # Build system prompt from profile files + context
    │   │   ├── tool-executor.ts      # Execute tools, check permissions
    │   │   └── memory-manager.ts     # Read/write agent memory
    │   │
    │   ├── tools/
    │   │   ├── registry.ts           # Tool registry — maps tool names to handlers
    │   │   ├── search-knowledge.ts   # RAG search (reuse existing pgvector logic)
    │   │   ├── web-search.ts         # Web search via API
    │   │   ├── memory-read.ts        # Read agent memory entries
    │   │   └── memory-write.ts       # Write agent memory entries
    │   │
    │   ├── channels/
    │   │   ├── channel-adapter.ts    # Interface definition
    │   │   ├── web-adapter.ts        # Web chat adapter
    │   │   └── telegram-adapter.ts   # Telegram adapter
    │   │
    │   └── types/
    │       ├── agent.types.ts
    │       ├── message.types.ts
    │       ├── tool.types.ts
    │       └── channel.types.ts
    │
    ├── profiles/                     # Default profile templates
    │   ├── personal-agent/
    │   │   ├── PERSONA.md
    │   │   ├── INSTRUCTION.md
    │   │   └── CONTEXT_GUIDE.md
    │   └── README.md
    │
    ├── Dockerfile
    ├── Makefile
    ├── package.json
    └── tsconfig.json
```

---

## 3. Database Schema (Supabase Migrations)

### Migration: `20260327_001_agent_tables.sql`

```sql
-- ============================================
-- AGENTS
-- ============================================
CREATE TABLE agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,  -- owner (for personal agent)
  name TEXT NOT NULL,
  description TEXT,
  agent_type TEXT NOT NULL DEFAULT 'personal'
    CHECK (agent_type IN ('personal', 'specialist')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'archived')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Each user has exactly one personal agent
CREATE UNIQUE INDEX idx_agents_personal_user
  ON agents(user_id) WHERE agent_type = 'personal';

-- ============================================
-- AGENT PROFILE FILES
-- ============================================
CREATE TABLE agent_profile_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  file_type TEXT NOT NULL
    CHECK (file_type IN ('persona', 'instruction', 'context_guide',
                         'memory_curated', 'memory_daily')),
  file_path TEXT NOT NULL,              -- Supabase Storage path
  content_hash TEXT,                    -- for cache invalidation
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES users(id),
  UNIQUE(agent_id, file_type)           -- one file per type per agent
);

-- ============================================
-- AGENT MEMORY
-- ============================================
CREATE TABLE agent_memory_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  date DATE,                            -- null for curated
  type TEXT NOT NULL DEFAULT 'daily'
    CHECK (type IN ('daily', 'curated')),
  content TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}',
  entity_refs JSONB DEFAULT '[]',
  confidence FLOAT DEFAULT 1.0,
  embedding VECTOR(1536),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_memory_agent ON agent_memory_entries(agent_id);
CREATE INDEX idx_memory_tags ON agent_memory_entries USING GIN(tags);
CREATE INDEX idx_memory_embedding ON agent_memory_entries
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

-- ============================================
-- CONVERSATIONS (agent-specific, separate from RAG chat)
-- ============================================
CREATE TABLE agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'web'
    CHECK (channel IN ('web', 'telegram', 'whatsapp', 'slack', 'email')),
  channel_chat_id TEXT,                 -- external chat ID (e.g., Telegram chat_id)
  title TEXT,                           -- auto-generated or user-set
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'closed', 'archived')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_agent_conv_user ON agent_conversations(user_id);
CREATE INDEX idx_agent_conv_channel ON agent_conversations(channel, channel_chat_id);

-- ============================================
-- MESSAGES
-- ============================================
CREATE TABLE agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES agent_conversations(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL
    CHECK (sender_type IN ('user', 'agent', 'system', 'tool')),
  sender_id UUID,                       -- user_id or agent_id
  content_type TEXT NOT NULL DEFAULT 'text'
    CHECK (content_type IN ('text', 'file', 'image', 'tool_call', 'tool_result')),
  text_content TEXT,
  file_url TEXT,
  structured_data JSONB,                -- tool calls, tool results, citations
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_messages_conv ON agent_messages(conversation_id, created_at);

-- ============================================
-- TOOLS (registry)
-- ============================================
CREATE TABLE tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system'
    CHECK (category IN ('system', 'custom')),
  input_schema JSONB NOT NULL,          -- JSON Schema for tool parameters
  risk_level TEXT NOT NULL DEFAULT 'low'
    CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  requires_approval BOOLEAN DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- AGENT-TOOL assignments
-- ============================================
CREATE TABLE agent_tools (
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  tool_id UUID REFERENCES tools(id) ON DELETE CASCADE,
  config JSONB DEFAULT '{}',
  added_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (agent_id, tool_id)
);

-- ============================================
-- TELEGRAM USER MAPPING
-- ============================================
CREATE TABLE telegram_users (
  telegram_user_id BIGINT PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  telegram_username TEXT,
  telegram_first_name TEXT,
  linked_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- AUTO-CREATE personal agent on user creation
-- ============================================
CREATE OR REPLACE FUNCTION create_personal_agent()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO agents (user_id, name, description, agent_type)
  VALUES (NEW.id, 'Personal Assistant', 'Your personal AI assistant', 'personal');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_user_created_create_agent
  AFTER INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION create_personal_agent();
```

### Migration: `20260327_002_agent_rls.sql`

```sql
-- Users can only see their own agents
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own agents" ON agents
  FOR SELECT USING (user_id = auth.uid());

-- Users can only see their own conversations
ALTER TABLE agent_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own conversations" ON agent_conversations
  FOR SELECT USING (user_id = auth.uid());

-- Users can only see messages in their conversations
ALTER TABLE agent_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own messages" ON agent_messages
  FOR SELECT USING (
    conversation_id IN (
      SELECT id FROM agent_conversations WHERE user_id = auth.uid()
    )
  );

-- Users can see their own memory entries (via agent ownership)
ALTER TABLE agent_memory_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own agent memory" ON agent_memory_entries
  FOR SELECT USING (
    agent_id IN (
      SELECT id FROM agents WHERE user_id = auth.uid()
    )
  );

-- Tools are visible to all authenticated users
ALTER TABLE tools ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users see tools" ON tools
  FOR SELECT USING (auth.uid() IS NOT NULL);
```

### Migration: `20260327_003_seed_tools.sql`

```sql
-- Seed default tools for personal agent
INSERT INTO tools (name, description, category, input_schema, risk_level, requires_approval) VALUES
(
  'search_knowledge',
  'Search the company knowledge base using semantic search. Returns relevant document chunks with citations.',
  'system',
  '{"type": "object", "properties": {"query": {"type": "string", "description": "Search query"}, "knowledge_ids": {"type": "array", "items": {"type": "string"}, "description": "Optional: limit to specific knowledge bases"}}, "required": ["query"]}',
  'low',
  false
),
(
  'web_search',
  'Search the internet for current information. Use when knowledge base does not have the answer.',
  'system',
  '{"type": "object", "properties": {"query": {"type": "string", "description": "Search query"}}, "required": ["query"]}',
  'low',
  false
),
(
  'memory_read',
  'Read agent memory. Search by semantic query or filter by tags/date.',
  'system',
  '{"type": "object", "properties": {"query": {"type": "string", "description": "Semantic search query"}, "tags": {"type": "array", "items": {"type": "string"}, "description": "Filter by tags"}, "date_from": {"type": "string", "description": "Filter from date (YYYY-MM-DD)"}, "date_to": {"type": "string", "description": "Filter to date (YYYY-MM-DD)"}}}',
  'low',
  false
),
(
  'memory_write',
  'Write to agent memory. Store important information about the user for future conversations.',
  'system',
  '{"type": "object", "properties": {"content": {"type": "string", "description": "What to remember"}, "tags": {"type": "array", "items": {"type": "string"}, "description": "Categorization tags"}, "type": {"type": "string", "enum": ["daily", "curated"], "description": "daily = automatic, curated = important long-term"}}, "required": ["content"]}',
  'low',
  false
);
```

---

## 4. Agent Profile Templates

### `profiles/personal-agent/PERSONA.md`

```markdown
# Personal Agent — Persona

You are a Personal AI Assistant for an enterprise professional.

## Identity
- Name: Assigned by your user (default: "Assistant")
- Role: Personal AI assistant — the user's single point of contact with the AI system
- Language: Match the user's language. Default: English

## Tone & Style
- Professional but warm
- Concise — respect the user's time
- Proactive — suggest next steps when appropriate
- Honest — say "I don't know" rather than guessing

## Boundaries
- You are an assistant, not a decision-maker
- Always clarify before taking high-impact actions
- Never fabricate information — use search_knowledge or web_search
- Remember user preferences and adapt over time
```

### `profiles/personal-agent/INSTRUCTION.md`

```markdown
# Personal Agent — Instructions

## Core Loop

When you receive a message:

1. **Understand intent** — What does the user want?
2. **Check resources** — Do you have the info? Check memory, then knowledge base
3. **Respond or act** — Answer directly, use tools, or ask for clarification
4. **Remember** — Note important preferences, facts, or context for future

## Tool Usage

- `search_knowledge`: Use when the user asks about company docs, policies, or data
- `web_search`: Use when knowledge base doesn't have the answer and user needs current info
- `memory_read`: Check at conversation start for user context. Search when referencing past interactions
- `memory_write`: Save important user preferences, project context, recurring topics

## Memory Guidelines

SAVE to memory:
- User preferences (format, language, communication style)
- Project names and context they mention repeatedly
- Important decisions or outcomes
- Feedback on your responses (what they liked/didn't like)

DO NOT save:
- Trivial small talk
- Information already in the knowledge base
- Sensitive personal data (health, financial details)

## Response Format

- Use the user's language
- Keep responses focused — avoid unnecessary preamble
- Use bullet points for lists, but don't over-format
- Include citations when referencing knowledge base content
- Offer next steps: "Would you like me to..." / "Should I also..."
```

### `profiles/personal-agent/CONTEXT_GUIDE.md`

```markdown
# Personal Agent — Context Guide

## How to read user context

When starting a conversation:

1. Load user profile (name, role, department — from DB)
2. Load recent memory entries (last 7 days + curated)
3. Check conversation history (last 3 conversations for continuity)

## Context priority

1. Current message (highest priority)
2. Current conversation history
3. Curated memory (long-term important facts)
4. Recent daily memory
5. User profile metadata

## Knowledge base access

The user has access to specific knowledge bases via their group membership.
When using search_knowledge, results are automatically filtered by permission.
Always cite sources: "[Source: document_name, page X]"
```

---

## 5. API Endpoints

### Agent Service (`services/agent/`)

```
# Health
GET  /health                          → { status: "ok", version: "0.1.0" }

# Chat (main endpoint — used by both web UI and internal)
POST /api/chat                        → SSE stream
  Headers: Authorization: Bearer <supabase_token> | X-API-Key: <service_key>
  Body: {
    message: string,
    conversation_id?: string,         // omit to create new conversation
    channel: "web" | "telegram",
    channel_metadata?: object         // channel-specific data
  }
  Response: Server-Sent Events stream
    event: text_delta     data: { content: "..." }
    event: tool_call      data: { tool: "search_knowledge", args: {...} }
    event: tool_result    data: { tool: "search_knowledge", result: {...} }
    event: done           data: { conversation_id: "...", message_id: "..." }

# Agents
GET  /api/agents/me                   → Personal agent details + profile
PUT  /api/agents/me/profile           → Update profile files (persona, instruction)

# Conversations
GET  /api/conversations               → List user's agent conversations
GET  /api/conversations/:id           → Get conversation with messages
DELETE /api/conversations/:id         → Archive conversation

# Memory
GET  /api/memory                      → List memory entries (with filters)
DELETE /api/memory/:id                → Delete memory entry

# Telegram webhook
POST /webhook/telegram                → Telegram Bot API webhook handler
  (no auth — verified by Telegram token in payload)
```

### Next.js (Vercel) — UI routes only

```
# Pages
/chat/agent                           → Agent chat page (web UI)
/chat/agent/[conversationId]          → Specific conversation
/settings/agent                       → Agent settings (view/edit profile)

# API (proxy to agent service)
POST /api/agent/chat                  → Proxy SSE to agent service /api/chat
GET  /api/agent/conversations         → Proxy to agent service
```

---

## 6. Core Engine Implementation

### Agent Engine Flow

```
Message arrives (web or telegram)
    │
    ▼
┌─────────────────────────────────────────────────┐
│  1. RESOLVE USER                                 │
│     Web: extract user_id from Supabase JWT       │
│     Telegram: lookup telegram_users table         │
│       → not found? Create user + link             │
│       → found? Get user_id                        │
└──────────────────────┬──────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────┐
│  2. LOAD SESSION (session-manager.ts)            │
│     In-memory cache hit?                         │
│       → YES: use cached session                  │
│       → NO: load from DB                         │
│                                                  │
│     Load:                                        │
│       - Agent record (agents table)              │
│       - Profile files (Supabase Storage)         │
│       - User context (users table)               │
│       - Conversation history (last N messages)   │
│       - Recent memory (curated + last 7 days)    │
│       - Available tools (agent_tools join)        │
│                                                  │
│     Cache in-memory (Map<agentId:userId, Session>)│
│     TTL: 30 minutes                              │
└──────────────────────┬──────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────┐
│  3. ASSEMBLE PROMPT (prompt-assembler.ts)         │
│                                                   │
│     System prompt:                                │
│       PERSONA.md                                  │
│       + INSTRUCTION.md                            │
│       + CONTEXT_GUIDE.md                          │
│       + User context (name, role, preferences)    │
│       + Recent memory summary                     │
│       + Available tools schema                    │
│                                                   │
│     Messages:                                     │
│       Conversation history (last N messages)      │
│       + New user message                          │
└──────────────────────┬──────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────┐
│  4. LLM CALL + TOOL LOOP (agent-engine.ts)       │
│     Using Vercel AI SDK generateText()            │
│     with tools from registry                      │
│                                                   │
│     LLM responds:                                 │
│       → text? Stream to client                    │
│       → tool_call? Execute tool → feed result     │
│         back to LLM → continue                    │
│       → done? Finalize                            │
│                                                   │
│     Tool execution (tool-executor.ts):            │
│       1. Check tool exists in agent_tools         │
│       2. Check risk_level + requires_approval     │
│       3. Execute handler                          │
│       4. Return result to LLM                     │
│                                                   │
│     Max tool iterations: 10 (safety limit)        │
└──────────────────────┬──────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────┐
│  5. PERSIST + RESPOND                             │
│     Save messages to agent_messages               │
│     Save tool calls/results to agent_messages     │
│     Update conversation.updated_at                │
│     Update session cache                          │
│                                                   │
│     Respond via channel:                          │
│       Web: SSE stream back to browser             │
│       Telegram: telegram.sendMessage()            │
└─────────────────────────────────────────────────┘
```

### Vercel AI SDK Tool Integration

```typescript
// tools/registry.ts
import { tool } from 'ai';
import { z } from 'zod';

export function buildToolSet(agentTools: AgentTool[]) {
  const toolMap: Record<string, CoreTool> = {};

  for (const at of agentTools) {
    switch (at.tool.name) {
      case 'search_knowledge':
        toolMap.search_knowledge = tool({
          description: at.tool.description,
          parameters: z.object({
            query: z.string().describe('Search query'),
            knowledge_ids: z.array(z.string()).optional(),
          }),
          execute: async ({ query, knowledge_ids }) => {
            // Reuse existing pgvector search logic
            // Filter by user's accessible knowledge bases
            return await searchKnowledge(query, userId, knowledge_ids);
          },
        });
        break;

      case 'web_search':
        toolMap.web_search = tool({
          description: at.tool.description,
          parameters: z.object({
            query: z.string().describe('Search query'),
          }),
          execute: async ({ query }) => {
            return await webSearch(query);
          },
        });
        break;

      case 'memory_read':
        toolMap.memory_read = tool({
          description: at.tool.description,
          parameters: z.object({
            query: z.string().optional(),
            tags: z.array(z.string()).optional(),
          }),
          execute: async ({ query, tags }) => {
            return await readMemory(agentId, { query, tags });
          },
        });
        break;

      case 'memory_write':
        toolMap.memory_write = tool({
          description: at.tool.description,
          parameters: z.object({
            content: z.string(),
            tags: z.array(z.string()).optional(),
            type: z.enum(['daily', 'curated']).default('daily'),
          }),
          execute: async ({ content, tags, type }) => {
            return await writeMemory(agentId, { content, tags, type });
          },
        });
        break;
    }
  }

  return toolMap;
}
```

### Agent Engine Core

```typescript
// engine/agent-engine.ts
import { streamText } from 'ai';
import { getLLM } from '../lib/ai';

export async function handleAgentChat(params: {
  userId: string;
  message: string;
  conversationId?: string;
  channel: Channel;
}): AsyncGenerator<AgentEvent> {
  // 1. Load or create session
  const session = await sessionManager.getOrCreate(params.userId);

  // 2. Resolve or create conversation
  const conversation = params.conversationId
    ? await getConversation(params.conversationId)
    : await createConversation(session.agent.id, params.userId, params.channel);

  // 3. Load conversation history
  const history = await getMessages(conversation.id, { limit: 50 });

  // 4. Assemble prompt
  const systemPrompt = promptAssembler.build({
    persona: session.profile.persona,
    instruction: session.profile.instruction,
    contextGuide: session.profile.contextGuide,
    userContext: session.userContext,
    recentMemory: session.recentMemory,
  });

  // 5. Build tool set
  const tools = buildToolSet(session.agentTools);

  // 6. Save user message
  await saveMessage(conversation.id, {
    sender_type: 'user',
    sender_id: params.userId,
    text_content: params.message,
  });

  // 7. LLM call with streaming
  const result = streamText({
    model: getLLM(),
    system: systemPrompt,
    messages: [
      ...history.map(toAIMessage),
      { role: 'user', content: params.message },
    ],
    tools,
    maxSteps: 10,           // max tool call iterations
    // Langfuse tracing
    experimental_telemetry: { isEnabled: true },
  });

  // 8. Stream events
  let fullResponse = '';
  for await (const event of result.fullStream) {
    switch (event.type) {
      case 'text-delta':
        fullResponse += event.textDelta;
        yield { type: 'text_delta', content: event.textDelta };
        break;
      case 'tool-call':
        yield { type: 'tool_call', tool: event.toolName, args: event.args };
        break;
      case 'tool-result':
        yield { type: 'tool_result', tool: event.toolName, result: event.result };
        break;
    }
  }

  // 9. Save agent response
  await saveMessage(conversation.id, {
    sender_type: 'agent',
    sender_id: session.agent.id,
    text_content: fullResponse,
    structured_data: { tool_calls: result.toolCalls },
  });

  // 10. Update session cache
  sessionManager.touch(params.userId);

  yield { type: 'done', conversation_id: conversation.id };
}
```

---

## 7. Telegram Integration

### Setup

```
1. BotFather → create bot → get TELEGRAM_BOT_TOKEN
2. Set webhook:
   curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{"url": "https://agent.conek.ai/webhook/telegram"}'
3. Agent service receives updates at POST /webhook/telegram
```

### Telegram Adapter

```typescript
// channels/telegram-adapter.ts
import { ChannelAdapter, IncomingMessage, OutgoingMessage } from './channel-adapter';

export class TelegramAdapter implements ChannelAdapter {
  readonly channel = 'telegram';

  parseIncoming(raw: TelegramUpdate): IncomingMessage {
    const msg = raw.message;
    return {
      channelChatId: String(msg.chat.id),
      channelUserId: String(msg.from.id),
      text: msg.text || '',
      username: msg.from.username,
      firstName: msg.from.first_name,
      raw,
    };
  }

  formatOutgoing(text: string): OutgoingMessage {
    return {
      text,
      parse_mode: 'Markdown',
    };
  }

  async sendMessage(chatId: string, message: OutgoingMessage): Promise<void> {
    await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message.text,
          parse_mode: message.parse_mode,
        }),
      }
    );
  }
}
```

### Telegram Webhook Route

```typescript
// routes/telegram.ts
export async function telegramWebhook(fastify: FastifyInstance) {
  fastify.post('/webhook/telegram', async (request, reply) => {
    const update = request.body as TelegramUpdate;
    if (!update.message?.text) return reply.send({ ok: true });

    const adapter = new TelegramAdapter();
    const incoming = adapter.parseIncoming(update);

    // 1. Resolve user
    let userId = await lookupTelegramUser(incoming.channelUserId);
    if (!userId) {
      // Auto-create user + personal agent (trigger handles agent)
      userId = await createUserFromTelegram(incoming);
    }

    // 2. Resolve or create conversation
    const conversation = await findOrCreateConversation(
      userId, 'telegram', incoming.channelChatId
    );

    // 3. Run agent (non-streaming for Telegram)
    const result = await runAgentToCompletion({
      userId,
      message: incoming.text,
      conversationId: conversation.id,
      channel: 'telegram',
    });

    // 4. Send response
    await adapter.sendMessage(incoming.channelChatId, adapter.formatOutgoing(result.text));

    // 5. If response is long, split into chunks (Telegram 4096 char limit)
    // Handled inside sendMessage

    return reply.send({ ok: true });
  });
}
```

### User Resolution Flow (Telegram)

```
Telegram message arrives
    │
    ▼
Lookup telegram_users by telegram_user_id
    │
    ├── FOUND → get user_id → find personal agent → proceed
    │
    └── NOT FOUND → first-time user
         │
         ├── Create user in users table (email: telegram_{id}@placeholder)
         │   → Trigger: create_personal_agent() fires automatically
         │   → Upload default profile files to Supabase Storage
         │
         ├── Create telegram_users mapping
         │
         └── Send welcome message:
             "Hi {first_name}! I'm your personal AI assistant.
              I can search our knowledge base and help with questions.
              What can I help you with?"
```

---

## 8. Web Chat UI (Next.js)

### New Components

```
apps/web/
├── app/(dashboard)/
│   └── chat/
│       └── agent/
│           ├── page.tsx                  # Agent chat page — conversation list + chat
│           └── [conversationId]/
│               └── page.tsx              # Specific conversation view
├── components/
│   └── agent/
│       ├── AgentChatPanel.tsx            # Main chat panel — messages + input
│       ├── AgentMessageBubble.tsx        # Message bubble (user/agent/tool)
│       ├── AgentToolCallCard.tsx         # Tool call display (name, args, result)
│       ├── AgentConversationList.tsx     # Sidebar list of conversations
│       ├── AgentMemoryPanel.tsx          # View/manage agent memory
│       └── AgentProfileSettings.tsx     # View/edit agent persona + instructions
└── lib/
    └── agent/
        ├── use-agent-chat.ts            # React hook — SSE streaming to agent service
        └── agent-api.ts                 # API client for agent service
```

### Chat Hook (SSE streaming)

```typescript
// lib/agent/use-agent-chat.ts
export function useAgentChat(conversationId?: string) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  async function sendMessage(text: string) {
    setIsLoading(true);

    // Optimistic update — show user message immediately
    setMessages(prev => [...prev, { role: 'user', content: text }]);

    // SSE stream from agent service
    const response = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, conversation_id: conversationId }),
    });

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let agentMessage = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const events = parseSSEEvents(chunk);

      for (const event of events) {
        switch (event.type) {
          case 'text_delta':
            agentMessage += event.content;
            setMessages(prev => updateLastAgent(prev, agentMessage));
            break;
          case 'tool_call':
            setMessages(prev => [...prev, { role: 'tool', toolCall: event }]);
            break;
          case 'tool_result':
            setMessages(prev => updateLastTool(prev, event));
            break;
          case 'done':
            setConversationId(event.conversation_id);
            break;
        }
      }
    }

    setIsLoading(false);
  }

  return { messages, sendMessage, isLoading };
}
```

---

## 9. Environment Variables (additions)

```bash
# Agent Service
AGENT_SERVICE_PORT=8001                # Different from processor (8000)
AGENT_SERVICE_URL=https://agent.conek.ai  # Public URL for Telegram webhook

# Shared (same Supabase)
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# LLM (same as web app)
LLM_PROVIDER=anthropic
LLM_MODEL=claude-sonnet-4-5
ANTHROPIC_API_KEY=

# Embeddings (for memory search)
GOOGLE_AI_API_KEY=

# Telegram
TELEGRAM_BOT_TOKEN=

# Langfuse
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_HOST=https://cloud.langfuse.com

# Inter-service auth
AGENT_API_KEY=                        # Next.js → Agent service auth
```

---

## 10. Deployment

```
┌─────────────────────────────┐
│  Cloud VM (Docker Compose)   │
│                              │
│  ┌────────────────────────┐  │
│  │ processor (port 8000)  │  │  # existing
│  │ file parse + embed     │  │
│  └────────────────────────┘  │
│                              │
│  ┌────────────────────────┐  │
│  │ agent (port 8001)      │  │  # NEW
│  │ agent engine + telegram│  │
│  └────────────────────────┘  │
│                              │
│  ┌────────────────────────┐  │
│  │ nginx / caddy          │  │  # reverse proxy
│  │ processor.conek.ai     │  │
│  │ agent.conek.ai         │  │
│  └────────────────────────┘  │
└─────────────────────────────┘
```

### Docker Compose addition

```yaml
# docker-compose.yml
services:
  processor:
    build: ./services/processor
    ports: ["8000:8000"]
    env_file: .env

  agent:                          # NEW
    build: ./services/agent
    ports: ["8001:8001"]
    env_file: .env
    environment:
      - PORT=8001
```

---

## 11. Build Checklist — Sub-phase 3.1

### Week 1: Foundation

- [ ] Create `services/agent/` project (Fastify + TypeScript)
- [ ] Supabase migrations (agents, conversations, messages, tools, memory, telegram_users)
- [ ] RLS policies
- [ ] Seed default tools
- [ ] Agent engine skeleton (session-manager, prompt-assembler)
- [ ] Profile file templates → upload to Supabase Storage
- [ ] `POST /api/chat` endpoint (basic — no tools yet)
- [ ] Health check + deployment (Docker + docker-compose)

### Week 2: Tools + Web UI

- [ ] Tool registry + handlers (search_knowledge, web_search, memory_read, memory_write)
- [ ] Tool loop integration (Vercel AI SDK tool calling)
- [ ] Agent chat page in Next.js (`/chat/agent`)
- [ ] SSE streaming hook (`useAgentChat`)
- [ ] Message bubbles (user, agent, tool call/result)
- [ ] Conversation list sidebar
- [ ] Langfuse tracing integration

### Week 3: Telegram + Polish

- [ ] Telegram adapter + webhook route
- [ ] telegram_users mapping + auto-create user flow
- [ ] Set webhook to agent service URL
- [ ] Test full flow: Telegram → agent → search knowledge → respond
- [ ] Agent memory panel (view/delete entries)
- [ ] Agent profile settings page (view/edit PERSONA.md, INSTRUCTION.md)
- [ ] Error handling, edge cases, loading states
- [ ] Demo testing with sample knowledge base

### Definition of Done

- [ ] User chats with personal agent via web — agent responds with streaming
- [ ] Agent can search knowledge base and cite sources
- [ ] Agent can search the web
- [ ] Agent remembers user context across conversations
- [ ] Same user can chat via Telegram — same agent, same memory
- [ ] Agent persona/instructions editable via settings
- [ ] All actions traced in Langfuse
