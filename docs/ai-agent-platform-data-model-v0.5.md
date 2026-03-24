# AI Agent Platform for Enterprise — Data Model

> Version: 0.5
> Metaphor: Agent = nhân viên mới join công ty.

---

## 1. Design Principles

### Principle 1: Unified Actor Model
Human và agent được đối xử hoàn toàn giống nhau.
- Task là task — không phân biệt agent hay human.
- "Human review" là một step riêng trong workflow, assign cho human actor.
- Workflow engine xử lý mọi step y hệt: tạo task → assign actor → chờ completed → next step.

### Principle 2: Step mô tả việc, không chỉ định Skill
- WorkflowStep chỉ có `instruction`, không chỉ định skill.
- Agent tự match skill phù hợp. Human tự làm theo cách của mình.
- Task ghi lại `skill_used_id` sau khi agent xử lý (runtime record).

### Principle 3: Agent là stateless runtime, state nằm ngoài
- Mọi state nằm trong database + file storage.
- Bất kỳ worker nào cũng chạy được bất kỳ agent nào.
- Agent profile (.md files) được inject vào prompt mỗi lần chạy.

### Principle 4: Tools là capabilities, Skills là know-how
- Tool = khả năng thực thi (search, create file, call API).
- Skill = biết cách làm (instruction + knowledge).
- Agent được gán cả Tools và Skills. Skill reference tools bằng tên nhưng không ràng buộc cứng.

### Principle 5: Person là trung tâm — internal và external bình đẳng
- Mọi người tương tác với hệ thống đều là Person.
- Internal person (nhân viên) có thêm auth + admin role.
- External person (khách hàng) tương tác qua channels.
- Cả hai đều có context riêng, conversation riêng, workflow access riêng.

### Principle 6: Quality Gates — output phải đạt chuẩn trước khi chuyển tiếp
- Học từ GoClaw: mỗi step có thể có evaluator kiểm tra output.
- Nếu không đạt → agent retry với feedback. Loop cho đến khi đạt hoặc hết retry.
- Evaluator có thể là rule-based, command-based, hoặc agent-based.

---

## 2. Entity Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         WORKSPACE                                │
│                      (Company / Tenant)                          │
│                                                                  │
│  ┌────────┐ ┌───────┐ ┌────────┐ ┌────────┐ ┌──────────────┐   │
│  │ Agent  │ │ Skill │ │Library │ │Workflow│ │ToolProvider  │   │
│  └───┬────┘ └───┬───┘ └───┬────┘ └───┬────┘ └──────┬───────┘   │
│      │          │          │          │             │            │
│      │          │          │     ┌────┴────┐   ┌────┴────┐      │
│      │          │          │     │  Step   │   │  Tool   │      │
│      │          │          │     └────┬────┘   └────┬────┘      │
│      │          │          │          │             │            │
│      └──────────┴──────────┴────┬─────┴─────────────┘            │
│                                 │                                │
│                           ┌─────┴─────┐                          │
│                           │   Task    │                          │
│                           └─────┬─────┘                          │
│                                 │                                │
│                           ┌─────┴─────┐                          │
│                           │  Context  │                          │
│                           └───────────┘                          │
│                                                                  │
│  ┌────────┐  ┌─────────────────────────────────────────────┐     │
│  │ Person │  │                 Channel                      │     │
│  │(int/ext)│ │     (human / agent / system connections)     │     │
│  └────────┘  └─────────────────────────────────────────────┘     │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │              Notification Service                        │     │
│  │  (auto-reply / agent-initiated / system notification)    │     │
│  └─────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────┘
```

---

## 3. Entity: Workspace

```yaml
Workspace:
  id: uuid
  name: string                    # "Acme Corp"
  slug: string                    # "acme-corp"
  plan: enum [free, pro, enterprise]
  settings:
    default_language: string
  
  # LLM config (per workspace, encrypted)
  llm_config: jsonb
  # {
  #   "default_provider": "anthropic",
  #   "providers": [
  #     { "name": "anthropic", "api_key": "encrypted:...", "models": ["claude-sonnet-4-20250514"] },
  #     { "name": "openai", "api_key": "encrypted:...", "models": ["gpt-4o"] }
  #   ]
  # }
  
  created_at: timestamp
  updated_at: timestamp
```

---

## 4. Entity: Person

Mọi người tương tác với hệ thống — nhân viên lẫn khách hàng.

```yaml
Person:
  id: uuid
  workspace_id: uuid

  # Identity
  name: string
  email: string | null
  phone: string | null
  avatar_url: string | null

  # Type
  type: enum [internal, external]
  # internal = nhân viên công ty
  # external = khách hàng, đối tác

  # Organization
  company: string | null         # external: tên công ty khách
  department: string | null      # internal: phòng ban
  title: string | null

  # Contact channels (unified identity across platforms)
  channels: jsonb
  # [
  #   { "type": "whatsapp", "identifier": "+6591234567" },
  #   { "type": "telegram", "identifier": "@nguyenvana" },
  #   { "type": "email", "identifier": "a@abccorp.com" },
  #   { "type": "web_portal", "identifier": "session_xyz" }
  # ]

  # Context (injected vào agent prompt khi xử lý cho Person này)
  locale: jsonb
  # { "timezone": "Asia/Singapore", "language": "vi", "currency": "SGD" }

  attributes: jsonb              # custom fields
  # { "industry": "fintech", "decision_maker": true, "notes": "..." }

  # Preferred channels for outbound messages
  preferred_channels: jsonb
  # {
  #   "notification": "whatsapp",
  #   "document": "email",
  #   "urgent": "whatsapp"
  # }

  # Auth (chỉ internal)
  auth_provider: string | null   # "google", "saml", "email"
  role: enum [owner, admin, manager, member, viewer] | null

  status: enum [active, inactive, archived]
  created_at: timestamp
  updated_at: timestamp
```

### PersonWorkflow (workflow access)
```yaml
PersonWorkflow:
  person_id: uuid
  workflow_id: uuid
  can_trigger: boolean           # kick workflow
  can_view_runs: boolean         # xem workflow runs của mình
  can_view_all_runs: boolean     # xem tất cả runs (manager)
  can_manage: boolean            # sửa workflow design (admin)
  config: jsonb | null
  # {
  #   "auto_trigger": true,
  #   "max_concurrent_runs": 5,
  #   "notification_channels": ["slack", "email"]
  # }
  granted_by: uuid
  granted_at: timestamp
```

### PersonNote
```yaml
PersonNote:
  id: uuid
  person_id: uuid
  content: text
  author_type: enum [user, agent, system]
  author_id: uuid
  created_at: timestamp
```

### Resolve Person từ channel message
```
Message đến từ WhatsApp +6591234567
    │
    ▼
Lookup: identifier "+6591234567" type "whatsapp"
        trong Person.channels
    │
    ├── FOUND → Person "Nguyen Van A"
    │           Load locale, attributes, preferred_channels
    │           Load PersonWorkflow (allowed workflows)
    │
    └── NOT FOUND → Create Person (anonymous)
                    Enrich later
```

Compound sender ID format (học từ GoClaw): `{channel_type}:{identifier}` → `whatsapp:+6591234567`
Session key format: `agent:{agentId}:channel:{channelType}:person:{personId}`

---

## 5. Entity: Agent

```yaml
Agent:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  avatar_url: string
  status: enum [active, paused, archived]
  created_at: timestamp
  updated_at: timestamp
```

### Agent Profile Files (.md)

```
agents/{agent_id}/
  ├── PERSONA.md          # Personality, tone, language, ranh giới
  ├── INSTRUCTION.md      # Operating instructions, quy tắc, priorities
  ├── CONTEXT_GUIDE.md    # Hướng dẫn cách đọc và xử lý Context
  ├── MEMORY.md           # Long-term curated memory (injected mỗi session)
  └── memory/
       └── YYYY-MM-DD.md  # Daily working memory (on-demand via search)
```

Files nằm trong file storage (S3/MinIO). Database lưu metadata:

```yaml
AgentProfileFile:
  id: uuid
  agent_id: uuid
  file_type: enum [persona, instruction, context_guide, memory_curated, memory_daily]
  file_path: string
  updated_at: timestamp
  updated_by: uuid
```

### Agent Memory (searchable)
```yaml
AgentMemoryEntry:
  id: uuid
  agent_id: uuid
  date: date | null
  type: enum [daily, curated]
  content: text
  embedding: vector(1536)
  created_at: timestamp
  updated_at: timestamp
```

### Quan hệ
- Agent **has many** Skills (AgentSkill)
- Agent **has many** Libraries (AgentLibrary)
- Agent **has many** Tools (AgentTool)
- Agent **has many** Channels (AgentChannel)
- Agent **has** Profile Files

---

## 6. Entity: Skill

```yaml
Skill:
  id: uuid
  workspace_id: uuid | null
  name: string
  description: string
  version: string
  instruction: text
  input_schema: jsonb
  output_schema: jsonb
  pattern: enum [retrieve, generate, transform, action]
  required_tools: string[]
  recommended_tools: string[]
  is_public: boolean
  tags: string[]
  created_at: timestamp
  updated_at: timestamp
```

### AgentSkill
```yaml
AgentSkill:
  agent_id: uuid
  skill_id: uuid
  config: jsonb | null
  added_at: timestamp
```

### SkillVersion & SkillFeedback
```yaml
SkillVersion:
  id: uuid
  skill_id: uuid
  version: string
  instruction: text
  changelog: text
  created_at: timestamp
  created_by: uuid

SkillFeedback:
  id: uuid
  skill_id: uuid
  task_id: uuid
  rating: int
  comment: text
  lessons_learned: text
  created_at: timestamp
  created_by: uuid
```

---

## 7. Entity: ToolProvider

```yaml
ToolProvider:
  id: uuid
  workspace_id: uuid | null
  name: string
  description: string
  type: enum [built_in, mcp, custom_api]
  mcp_url: string | null
  mcp_transport: enum [sse, stdio] | null
  mcp_auth: jsonb | null
  api_config: jsonb | null
  status: enum [active, disconnected, error]
  last_synced_at: timestamp | null
  error_message: text | null
  created_at: timestamp
  updated_at: timestamp
```

---

## 8. Entity: Tool

```yaml
Tool:
  id: uuid
  workspace_id: uuid | null
  provider_id: uuid | null
  name: string
  description: string
  category: enum [system, mcp, custom]
  input_schema: jsonb
  output_schema: jsonb
  handler_type: enum [built_in, mcp, http, webhook, code]
  handler_config: jsonb | null
  risk_level: enum [low, medium, high, critical]
  requires_approval: boolean
  status: enum [active, disabled]
  created_at: timestamp
  updated_at: timestamp
```

### System Tools

| Tool | Risk | Description |
|------|------|-------------|
| `search_library` | low | Semantic search trong Library |
| `read_document` | low | Đọc document từ Library/Context |
| `create_file` | medium | Tạo file mới |
| `edit_file` | medium | Sửa file |
| `ask_agent` | medium | Gọi agent khác (sync + timeout) |
| `send_message` | medium | Gửi tin nhắn chủ động qua channel |
| `start_workflow` | medium | Khởi chạy workflow |
| `web_search` | low | Tìm kiếm internet |
| `web_fetch` | low | Đọc URL |
| `run_code` | high | Chạy code trong sandbox |
| `memory_read` | low | Đọc agent memory |
| `memory_write` | low | Ghi agent memory |
| `handoff_conversation` | medium | Chuyển conversation cho agent khác |

### Permission Layers (5 layers, học từ GoClaw)

```
Layer 1: Gateway Auth
  → Person có quyền access hệ thống không?
  
Layer 2: Global Tool Policy
  → Tool nào bị cấm toàn workspace?
  → Ví dụ: workspace cấm run_code cho tất cả agents
  
Layer 3: Per-Agent (AgentTool)
  → Agent này được dùng tool nào?
  
Layer 4: Per-Channel
  → Qua channel này được dùng tool gì?
  → Ví dụ: qua WhatsApp không cho run_code, qua web portal thì OK
  
Layer 5: Per-Person Role
  → Person với role này trigger được tool gì?
  → Ví dụ: chỉ admin trigger start_workflow cho critical workflows
```

### AgentTool (Layer 3)
```yaml
AgentTool:
  agent_id: uuid
  tool_id: uuid
  config: jsonb | null
  risk_override: enum [low, medium, high, critical] | null
  requires_approval_override: boolean | null
  added_at: timestamp
```

### ChannelToolPolicy (Layer 4)
```yaml
ChannelToolPolicy:
  channel_id: uuid
  tool_allow: string[]           # whitelist
  tool_deny: string[]            # blacklist (takes precedence)
```

### ToolApprovalRequest
```yaml
ToolApprovalRequest:
  id: uuid
  task_id: uuid
  tool_id: uuid
  tool_params: jsonb
  requested_at: timestamp
  status: enum [pending, approved, rejected, timeout]
  reviewed_by: uuid | null
  reviewed_at: timestamp | null
  review_note: text | null
  timeout_seconds: int
  timeout_action: enum [reject, skip]
```

---

## 9. Entity: Library

```yaml
Library:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  type: enum [sop, template, case_study, pricing, policy, reference, output_archive]
  embedding_model: string
  chunk_strategy: enum [fixed, semantic, document]
  last_indexed_at: timestamp
  status: enum [active, indexing, archived]
  created_at: timestamp
  updated_at: timestamp
```

### LibraryDocument
```yaml
LibraryDocument:
  id: uuid
  library_id: uuid
  name: string
  file_url: string               # S3 path
  file_type: string
  file_size: int
  raw_text: text
  metadata: jsonb
  chunk_count: int
  indexed_at: timestamp
  status: enum [active, processing, failed, archived]
  created_at: timestamp
  updated_at: timestamp
```

### LibraryChunk (for RAG)
```yaml
LibraryChunk:
  id: uuid
  document_id: uuid
  library_id: uuid
  content: text
  embedding: vector(1536)
  chunk_index: int
  metadata: jsonb
  created_at: timestamp
```

### AgentLibrary
```yaml
AgentLibrary:
  agent_id: uuid
  library_id: uuid
  access_level: enum [read, write]
  added_at: timestamp
```

---

## 10. Entity: Context

```yaml
Context:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  source_type: enum [message, email, document, form, webhook, agent, task_output]
  source_channel_id: uuid | null
  status: enum [active, completed, archived]
  created_at: timestamp
  updated_at: timestamp
```

### ContextItem (appendable)
```yaml
ContextItem:
  id: uuid
  context_id: uuid
  type: enum [text, file, email, structured_data]
  text_content: text | null
  file_url: string | null
  file_type: string | null
  structured_data: jsonb | null
  added_by: uuid
  added_by_type: enum [user, agent, system]
  embedding: vector(1536) | null
  order: int
  created_at: timestamp
```

---

## 11. Entity: Channel

```yaml
Channel:
  id: uuid
  workspace_id: uuid
  name: string
  type: enum [human, agent, system]

  # Human channels
  platform: enum [whatsapp, telegram, slack, discord, email, web_portal, teams, zalo] | null
  platform_config: jsonb | null

  # Agent channels
  target_agent_id: uuid | null

  # System channels
  system_type: enum [webhook, api, crm, erp, email_inbox] | null
  system_config: jsonb | null

  # Routing config
  routing_mode: enum [fixed, rules, router_agent, hybrid]
  default_agent_id: uuid | null    # fixed mode
  router_agent_id: uuid | null     # router_agent / hybrid mode

  status: enum [active, paused, disconnected]
  created_at: timestamp
  updated_at: timestamp
```

### ChannelRoutingRule (for rules / hybrid mode)
```yaml
ChannelRoutingRule:
  id: uuid
  channel_id: uuid
  priority: int
  condition: jsonb
  # { "type": "keyword", "keywords": ["báo giá", "proposal"] }
  # { "type": "sender", "person_id": "uuid" }
  # { "type": "time", "after": "18:00", "before": "08:00" }
  route_to_agent_id: uuid
  created_at: timestamp
```

### AgentChannel
```yaml
AgentChannel:
  agent_id: uuid
  channel_id: uuid
  direction: enum [inbound, outbound, bidirectional]
  role: enum [listener, responder, initiator, full]
  added_at: timestamp
```

---

## 12. Entity: Workflow

```yaml
Workflow:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  version: string

  trigger: jsonb
  # { "type": "manual" | "channel_message" | "webhook" | "schedule",
  #   "conditions": { ... } }

  # Required context to kick workflow (used by intake agent)
  required_context: jsonb
  # {
  #   "fields": [
  #     { "name": "rfp_document", "type": "file", "required": true,
  #       "description": "File RFP từ khách" },
  #     { "name": "client_name", "type": "string", "required": true },
  #     { "name": "deadline", "type": "date", "required": true },
  #     { "name": "budget_range", "type": "string", "required": false }
  #   ]
  # }

  timeout_hours: int
  on_failure: enum [pause, retry, notify, cancel]
  status: enum [draft, active, paused, archived]
  created_at: timestamp
  updated_at: timestamp
  created_by: uuid
```

### WorkflowStep

```yaml
WorkflowStep:
  id: uuid
  workflow_id: uuid
  name: string
  order: int

  # Instruction
  instruction: text

  # Actor (unified)
  actor_type: enum [agent, human]
  actor_agent_id: uuid | null
  actor_role: string | null
  actor_user_id: uuid | null

  # Skill hint (optional)
  skill_hint: uuid | null

  # Input mapping
  input_mapping: jsonb

  # Expected output
  expected_output: jsonb | null

  # Timeout
  timeout_hours: int | null
  timeout_action: enum [remind, reassign, skip, fail] | null

  # Notification (khi step bắt đầu hoặc hoàn thành)
  notify_requester: boolean      # notify Person đã trigger workflow
  notify_template: text | null   # "{{step.name}} đã hoàn thành."
  notification: jsonb | null     # channels + template for assigned actor

  # Quality Gate (học từ GoClaw)
  quality_gate: jsonb | null
  # {
  #   "enabled": true,
  #   "evaluator_type": "rule" | "command" | "agent",
  #
  #   # rule: kiểm tra format, length, required fields
  #   "rules": [
  #     { "check": "output.format", "equals": "pdf" },
  #     { "check": "output.word_count", "min": 500 }
  #   ],
  #
  #   # command: chạy script validate
  #   "command": "python validate_proposal.py",
  #
  #   # agent: delegate cho agent reviewer
  #   "evaluator_agent_id": "uuid",
  #   "evaluation_instruction": "Review proposal quality...",
  #
  #   "max_retries": 3,
  #   "on_fail": "retry_with_feedback" | "escalate" | "fail"
  # }

  # Condition (branching)
  condition: jsonb | null

  # Parallel execution
  execution_type: enum [sequential, parallel_start, parallel_end]
  parallel_group: string | null

  created_at: timestamp
```

---

## 13. Entity: Task

```yaml
Task:
  id: uuid
  workspace_id: uuid

  workflow_id: uuid
  workflow_step_id: uuid
  workflow_run_id: uuid

  context_id: uuid

  # Assignment (unified)
  assigned_to_type: enum [agent, user]
  assigned_to_agent_id: uuid | null
  assigned_to_user_id: uuid | null

  # Skill used (runtime record)
  skill_used_id: uuid | null

  # Parent task
  parent_task_id: uuid | null
  task_type: enum [workflow_step, direct_ask]

  # Person context (ai trigger, task liên quan đến ai)
  requester_person_id: uuid | null    # Person trigger workflow
  related_person_id: uuid | null      # Person mà task phục vụ (client)

  # Status
  status: enum [
    pending, queued, processing,
    waiting_dependency, waiting_approval,
    evaluating,                  # đang qua quality gate
    completed, failed, cancelled, escalated
  ]

  priority: enum [low, normal, high, urgent]

  # Timing
  started_at: timestamp | null
  completed_at: timestamp | null
  deadline: timestamp | null

  # Input & Output
  input: jsonb
  output: jsonb | null
  output_files: jsonb | null

  # Quality gate result
  evaluation_result: jsonb | null
  # {
  #   "passed": false,
  #   "feedback": "Thiếu pricing table, cần bổ sung",
  #   "attempt": 2,
  #   "evaluator": "agent:reviewer_bot"
  # }

  # Error handling
  error_message: text | null
  retry_count: int
  max_retries: int

  created_at: timestamp
  updated_at: timestamp
```

### WorkflowRun
```yaml
WorkflowRun:
  id: uuid
  workflow_id: uuid
  workspace_id: uuid
  triggered_by: uuid              # person_id
  triggered_by_type: enum [person, webhook, schedule, agent]
  trigger_context_id: uuid
  related_person_id: uuid | null  # client mà workflow phục vụ
  status: enum [running, paused, completed, failed, cancelled]
  current_step_id: uuid | null
  started_at: timestamp
  completed_at: timestamp | null
  final_output: jsonb | null
  created_at: timestamp
  updated_at: timestamp
```

---

## 14. Entity: Conversation & Message

```yaml
Conversation:
  id: uuid
  workspace_id: uuid
  channel_id: uuid
  agent_id: uuid                 # agent đang xử lý conversation
  person_id: uuid                # person đang nói chuyện
  task_id: uuid | null           # linked task nếu có
  status: enum [active, closed, archived]
  created_at: timestamp
  updated_at: timestamp

Message:
  id: uuid
  conversation_id: uuid
  sender_type: enum [person, agent, system]
  sender_id: uuid
  content_type: enum [text, file, image, audio, structured]
  text_content: text | null
  file_url: string | null
  structured_data: jsonb | null
  metadata: jsonb
  created_at: timestamp
```

---

## 15. Supporting Entities

```yaml
AuditLog:
  id: uuid
  workspace_id: uuid
  actor_type: enum [person, agent, system]
  actor_id: uuid
  action: string
  entity_type: string
  entity_id: uuid
  details: jsonb
  created_at: timestamp
```

---

## 16. Agent-to-Agent Communication

### Kiểu 1: Orchestrated (qua Workflow)
Output step trước → input step sau. Workflow engine điều phối.

### Kiểu 2: Direct (`ask_agent` tool)
Synchronous với timeout. Agent A gọi Agent B qua tool.

```yaml
Tool: ask_agent
  params:
    target_agent: string
    question: string
    context: jsonb | null
    wait_timeout: int            # default 120s

  execution:
    1. Check AgentChannel → có quyền không?
    2. Tạo sub-task (type: direct_ask, priority: high)
    3. Queue → Worker picks up → Agent B xử lý
    4. Wait completed (timeout)
    5. Return result về Agent A
```

### Kiểu 3: Shared Task Board (học từ GoClaw, future)
Agents post task lên board chung. Agent phù hợp claim và xử lý.
Có `blocked_by` dependencies. Useful khi không biết chính xác agent nào nên xử lý.

---

## 17. Tool: `start_workflow`

Agent thu thập đủ thông tin từ Person → kick workflow.

```yaml
Tool: start_workflow
  params:
    workflow_id: string
    context_data: jsonb
    triggered_for: string | null  # person_id (client)

  execution:
    1. Check PersonWorkflow.can_trigger
    2. Validate context_data vs Workflow.required_context
       → Thiếu → return { missing_fields: [...] }
       → Agent hỏi Person tiếp
    3. Create Context + ContextItems
    4. Create WorkflowRun
    5. Dispatch to Temporal
    6. Return { workflow_run_id, status: "started" }
```

---

## 18. Workflow Intake Pattern

```
Person nhắn: "Tạo proposal cho RFP của ABC Corp"
    │
    ▼
┌─────────────────────────────┐
│ Phase 1: INTAKE              │
│ Agent nói chuyện với Person  │
│ Đọc workflow.required_context│
│ Thu thập: RFP file, deadline │
│ Hỏi thêm nếu thiếu          │
└──────────────┬──────────────┘
               │ đủ thông tin
               ▼
┌─────────────────────────────┐
│ Phase 2: KICK WORKFLOW       │
│ Agent gọi start_workflow     │
│ Notify Person: "Đã bắt đầu"│
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│ Phase 3: PROCESSING          │
│ Workflow steps chạy          │
│ Proactive notifications      │
│ Có thể hỏi thêm Person       │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│ Phase 4: REVIEW (human step) │
│ Person review draft           │
│ Approve / edit / reject       │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│ Phase 5: DELIVERY            │
│ Final output gửi cho Person  │
│ Person quyết định gửi client │
└─────────────────────────────┘
```

---

## 19. Inbound Message Routing

```
Message đến từ Channel
    │
    ▼
┌──────────────────────────────────────┐
│ Tầng 0: Resolve Person               │
│ Lookup identifier → Person           │
│ Load locale, attributes              │
│ Load PersonWorkflow                  │
│ NEW? → create anonymous Person       │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 1: Conversation continuity      │
│ Person có active conversation?       │
│ CÓ → route đến agent trong          │
│       conversation đó                │
│ KHÔNG ↓                              │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 2: Workflow trigger check       │
│ Message match workflow trigger?      │
│ AND Person có quyền workflow đó?     │
│ CÓ → create Context, kick workflow  │
│ KHÔNG ↓                              │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 3: Channel routing              │
│ fixed → default_agent               │
│ rules → check ChannelRoutingRule     │
│ hybrid → rules first, then router   │
│ router_agent → Router Agent classify │
└──────────────────────────────────────┘
```

---

## 20. Outbound Message Handling

3 cơ chế gửi message, tất cả đi qua Channel Adapter:

### Auto-reply
Agent response tự động gửi về channel gốc.
```
Person nhắn → Agent xử lý → output
    → Channel Adapter gửi ngược về cùng conversation
```

### Agent-initiated (tool: send_message)
Agent chủ động gửi message (notification, follow-up).
```
Agent → send_message(person_id, channel_preference, content)
    → Notification Service resolve channel
    → Channel Adapter gửi
```

### System notification (workflow events)
Workflow engine gửi dựa trên WorkflowStep config.
```
Step completed + notify_requester = true
    → Notification Service resolve Person + channel
    → Render template: "{{step.name}} đã hoàn thành"
    → Channel Adapter gửi
```

### Notification Service

```
┌─────────────────────────────────────────┐
│           Message Sources                │
│                                          │
│  Auto-reply    Agent tool    Workflow    │
│  (output)      (send_msg)   (step done) │
└────┬──────────────┬──────────────┬───────┘
     │              │              │
     ▼              ▼              ▼
┌──────────────────────────────────────────┐
│         Notification Service              │
│                                           │
│  1. Resolve Person                        │
│  2. Determine channel:                    │
│     - Auto-reply: same channel as inbound │
│     - Agent tool: specified or preferred  │
│     - System: Person.preferred_channels   │
│  3. Format content for platform           │
│  4. Queue outbound message                │
└──────────────────┬───────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────┐
│         Channel Adapters                  │
│  ┌────────┐ ┌────────┐ ┌──────┐ ┌─────┐ │
│  │WhatsApp│ │Telegram│ │Email │ │Slack│ │
│  │format  │ │format  │ │HTML  │ │fmt  │ │
│  │+ send  │ │+ send  │ │+send │ │+send│ │
│  └────────┘ └────────┘ └──────┘ └─────┘ │
└──────────────────────────────────────────┘
```

---

## 21. Agent Execution Loop

```
Task assigned to Agent
    │
    ▼
┌─────────────────────────────────┐
│  1. Load Agent Profile           │
│     PERSONA.md, INSTRUCTION.md   │
│     CONTEXT_GUIDE.md, MEMORY.md  │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  2. Load Person Context          │
│     Requester locale, attributes │
│     Related person context       │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  3. Load Resources               │
│     Skills, Tools, Task input    │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  4. Assemble Prompt              │
│     System: profile + skills     │
│       + tools + person context   │
│     User: task instruction       │
│       + input + conv history     │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  5. LLM Inference + Tool Loop   │◄──┐
│     Call LLM → response          │   │
│     Tool call? → execute tool    │   │
│       risk check (5 layers)      │   │
│       high risk → approval req   │   │
│     Tool result → back to LLM    │───┘
│     Text response → output       │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  6. Quality Gate (if configured) │
│     Evaluate output              │
│     PASS → continue              │
│     FAIL → retry with feedback   │
│       (back to step 5)           │
│     MAX RETRIES → escalate/fail  │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  7. Persist & Complete           │
│     Save output, update task     │
│     Write memory if needed       │
│     Notify requester if config'd │
│     Workflow engine → next step  │
└─────────────────────────────────┘
```

---

## 22. Deployment Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Channels                             │
│  WhatsApp  Telegram  Slack  WebPortal  Email  Webhook   │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                  API Gateway                             │
│            (stateless, horizontal scale)                  │
│                                                          │
│  - Channel Adapters (inbound + outbound)                 │
│  - Person resolution (compound sender ID)                │
│  - Message routing (4 tầng)                              │
│  - WebSocket for real-time                               │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│            Notification Service                          │
│                                                          │
│  - Resolve Person + preferred channel                    │
│  - Auto-reply routing                                    │
│  - Agent send_message                                    │
│  - Workflow step notifications                           │
│  - Template rendering                                    │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│               Temporal (Workflow Engine)                  │
│                                                          │
│  - Orchestrate workflow steps                            │
│  - Dispatch tasks as activities                          │
│  - Handle retry, timeout, quality gates                  │
│  - Wait for human signals                                │
│  - Agent-to-agent sub-tasks                              │
└────────────────────────┬────────────────────────────────┘
                         │
            ┌────────────┼────────────┐
            ▼            ▼            ▼
┌───────────────┐ ┌───────────────┐ ┌───────────────┐
│   Worker 1    │ │   Worker 2    │ │   Worker 3    │
│               │ │               │ │               │
│ Load agent    │ │ Load agent    │ │ Load agent    │
│ Load person   │ │ Load person   │ │ Load person   │
│ context       │ │ context       │ │ context       │
│ Run exec loop │ │ Run exec loop │ │ Run exec loop │
│ Quality gate  │ │ Quality gate  │ │ Quality gate  │
│ Return output │ │ Return output │ │ Return output │
└───────────────┘ └───────────────┘ └───────────────┘

┌─────────────────────────────────────────────────────────┐
│                   Data Layer                             │
│                                                          │
│  PostgreSQL + pgvector    S3 / MinIO      Redis          │
│  (entities, vectors)      (files, .md)    (cache, locks) │
│                                                          │
│  PostgreSQL: structured data, relationships, queries     │
│  S3: agent profiles, library docs, task output files     │
│  Redis: cache, distributed locks, session temp data      │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│              MCP Proxy (future)                          │
│  MVP: workers connect directly to MCP servers            │
└─────────────────────────────────────────────────────────┘
```

---

## 23. Relationships Diagram

```
Workspace (tenant = company)
 │
 ├── Person (many)
 │    ├── type: internal (nhân viên + auth + role)
 │    ├── type: external (khách hàng)
 │    ├── channels: [whatsapp, telegram, email...]
 │    ├── locale: { timezone, language, currency }
 │    ├── preferred_channels: { notification, document, urgent }
 │    ├── PersonWorkflow ──► Workflow (access + permissions)
 │    ├── PersonNote (history)
 │    ├── Conversation (many, across channels)
 │    └── WorkflowRun (triggered by/for person)
 │
 ├── Agent (many)
 │    ├── Profile Files (.md in S3)
 │    ├── AgentMemoryEntry (vector indexed)
 │    ├── AgentSkill ──► Skill
 │    │                   ├── SkillVersion
 │    │                   └── SkillFeedback
 │    ├── AgentLibrary ──► Library
 │    │                     └── LibraryDocument → LibraryChunk
 │    ├── AgentTool ──► Tool ──► ToolProvider (built_in/mcp/custom)
 │    └── AgentChannel ──► Channel
 │         ├── ChannelRoutingRule
 │         └── ChannelToolPolicy (per-channel tool restrictions)
 │
 ├── Workflow (many)
 │    ├── required_context (intake fields)
 │    └── WorkflowStep (ordered)
 │         ├── instruction
 │         ├── actor: agent | human
 │         ├── quality_gate (evaluator config)
 │         └── notify_requester
 │
 ├── WorkflowRun → Task (per step + sub-tasks)
 │    ├── context_id → Context → ContextItem
 │    ├── assigned_to → Agent | Person
 │    ├── skill_used_id (runtime)
 │    ├── evaluation_result (quality gate)
 │    └── status → state machine
 │
 ├── Conversation → Message
 │
 └── AuditLog (append-only)
```

---

## 24. Task State Machine

```
                    ┌──────────┐
                    │ pending   │
                    └─────┬─────┘
                          │
                          ▼
                    ┌──────────┐
                    │ queued    │
                    └─────┬─────┘
                          │
                          ▼
                    ┌──────────┐
           ┌───────│processing │◄──────────────┐
           │       └──┬────┬───┘               │
           │          │    │                    │
           │     tool │    │ done          dependency
           │  approval│    │               resolved
           │          ▼    │                    │
           │  ┌────────────┴─┐           ┌─────┴────────┐
           │  │waiting_      │           │waiting_      │
           │  │approval      │           │dependency    │
           │  └──────┬───────┘           └──────────────┘
           │         │ approved
           │         ▼
           │   back to processing
           │         │ done
           │         ▼
           │   ┌───────────┐
           │   │evaluating │ (quality gate)
           │   └─────┬─────┘
           │         │
           │    PASS? │ FAIL?
           │    ┌────┴────┐
           │    ▼         ▼
           │ completed  retry (back to processing
           │            with feedback)
           │
           │ error
           ▼
     ┌──────────┐
     │ failed    │──► retry < max → back to queued
     └─────┬─────┘
           │ max exceeded
           ▼
     ┌──────────┐
     │ escalated │
     └──────────┘
```

---

## 25. Ví dụ: Full Flow "Nhân viên Sales xử lý RFP"

```
1. Tran Thi B (internal, Sales) nhắn WhatsApp:
   "Tạo proposal cho RFP của ABC Corp giúp tôi"

2. Resolve Person → Tran Thi B (internal)
   Conversation continuity → không có active
   Channel routing → Agent Sales Assistant

3. Agent Sales nhận message
   Đọc PersonWorkflow → Tran Thi B có quyền "Xử lý RFP"
   Đọc Workflow.required_context:
     - rfp_document (required) → THIẾU
     - client_name (required) → có: "ABC Corp"
     - deadline (required) → THIẾU

4. Agent hỏi:
   "OK, tôi cần file RFP và deadline submit. Gửi cho tôi nhé."

5. Tran Thi B gửi file RFP.pdf + "Deadline 2 tuần nữa"
   (conversation continuity → cùng agent)

6. Agent gọi start_workflow:
   - workflow: "Xử lý RFP"
   - context: { rfp: RFP.pdf, client: "ABC Corp", deadline: 2026-04-07 }
   - triggered_for: Person "ABC Corp contact" (nếu có)

7. Workflow chạy:
   Step 1 → Agent Sales phân tích (tool: search_library, read_document)
   Step 2a → Agent Technical viết approach (parallel)
   Step 2b → Agent Finance tính giá (parallel, tool: jira_search via MCP)
   Step 3 → Agent Sales tổng hợp
     → Quality gate: evaluator agent kiểm tra
     → FAIL: "Thiếu pricing breakdown"
     → Retry: Agent Sales bổ sung → PASS
   Step 4 → Human review
     → Notify Tran Thi B: "Proposal draft xong, review tại [link]"
     → Tran Thi B approve qua WhatsApp: "OK"
   Step 5 → Agent Sales format PDF

8. Workflow completed
   Agent → Tran Thi B: "Proposal final đã xong. [attach PDF]
     Gửi cho khách luôn không?"
```

---

## 26. Câu hỏi mở

1. Skill builder UI
2. Workflow builder UI
3. Library indexing strategy
4. Agent cross-task memory
5. Billing model
6. Skill marketplace
7. Workflow versioning
8. MCP Proxy timeline
9. Custom Tool builder
10. Observability & tracing
11. Shared Task Board implementation
12. Knowledge Graph (future, học từ GoClaw)
