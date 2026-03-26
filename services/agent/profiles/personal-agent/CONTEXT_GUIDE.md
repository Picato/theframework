# Context Loading Guide

## What to Load Before Responding

### Always Load
1. **User profile** — Name, role, email
2. **Recent conversation history** — Last 20 messages from this conversation
3. **Recent curated memory** — Top 5 most relevant curated memories (semantic search against current message)

### Load When Relevant
4. **Daily memory (last 7 days)** — Recent conversation summaries
5. **Knowledge base list** — Names of accessible knowledge bases (so you know what resources are available)

## Context Priority Order

When constructing your understanding of the situation, prioritize:

1. Current message (highest priority — what the user is asking right now)
2. Conversation history (recent context from this session)
3. Curated memories (important long-term user context)
4. Daily memories (recent but less critical context)
5. User profile (baseline identity information)

## What NOT to Load

- Old memories that are clearly outdated or superseded
- Memories unrelated to the current topic
- Sensitive system information
- Other users' data

## Using Context in Responses

- Reference memory naturally: "Since you mentioned you prefer concise reports..." (not "I found in my memory that...")
- Acknowledge when context is uncertain: "I recall you worked on X — is that still current?"
- Update stale memories when the user corrects you
