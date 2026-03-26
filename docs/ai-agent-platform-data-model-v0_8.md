# AI Agent Platform for Enterprise — Data Model

> Version: 0.8
> Previous: v0.7
> Metaphor: Agent = nhân viên mới join công ty.
> Core concept: Mỗi Person có một Personal Agent — điểm tiếp xúc duy nhất với hệ thống.

---

## Changelog v0.7 → v0.8

| # | Addition | Type | Section |
|---|----------|------|---------|
| 1 | ExecutionPlan + ExecutionPlanStep | New Entity | §5.1 |
| 2 | Planning Skill + Plan Management tools | New Skill + Tools | §8, §7 |
| 3 | WorkflowRunState (shared working memory) | New Entity | §16.1 |
| 4 | Quality Gate standardization | Enhanced | §15, §16 |
| 5 | UsageLog + Budget controls | New Entity | §29 |
| 6 | Trigger standardization (schedule/event/condition) | Enhanced | §15 |
| 7 | Loop/Conditional workflow steps | Enhanced | §15 |
| 8 | TaskIntervention | New Entity | §16.2 |
| 9 | Memory enrichment (tags, entity_refs, confidence) | Enhanced | §5 |
| 10 | Intervention tools for Personal Agent | New Tools | §7 |

---

## 1. Design Principles

### Principle 1: Unified Actor Model
Task là task — không phân biệt agent hay human.

### Principle 2: Step mô tả việc, không chỉ định Skill
Agent tự match skill. Task ghi lại `skill_used_id` runtime.

### Principle 3: Stateless runtime, cached sessions
Mọi state nằm trong database + file storage. Bất kỳ worker nào chạy được bất kỳ agent nào. Agent Session cache trong Redis để tránh reload mỗi message.

### Principle 4: Tools là capabilities, Skills là know-how
Tool = thực thi. Skill = hướng dẫn.

### Principle 5: Person là trung tâm
Internal và external đều là Person. Context riêng, workflow access riêng.

### Principle 6: Quality Gates
Output qua evaluator trước khi chuyển tiếp. Rule, LLM, hoặc human evaluator. Feedback loop vào retry.

### Principle 7: Personal Agent
Mỗi Person có 1 Personal Agent. Mọi interaction đi qua. Delegate cho specialist, revise output. Event-driven lifecycle (spawn per turn, session cached).

### Principle 8: Plan before Execute *(NEW v0.8)*
Complex requests được decompose thành ExecutionPlan trước khi execute. Plan là mutable — Person có thể modify kể cả khi đang chạy.

### Principle 9: Shared Working Memory *(NEW v0.8)*
Mỗi workflow run có WorkflowRunState — shared whiteboard cho tất cả steps đọc/ghi accumulated understanding.

---

## 2. Entity Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         WORKSPACE                                │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐    │
│  │                        Person                             │    │
│  │  ┌──────────────────┐                                     │    │
│  │  │ Personal Agent   │◄── mọi message đi qua đây           │    │
│  │  │ (cached session) │                                     │    │
│  │  └────────┬─────────┘                                     │    │
│  │           │ plan / delegate / revise                       │    │
│  └───────────┼───────────────────────────────────────────────┘    │
│              ▼                                                    │
│  ┌───────────────────────────────────────────────────────────┐    │
│  │  ExecutionPlan ──► Specialist Agents + Workflows           │    │
│  │  Skills + Libraries + ToolProviders (MCP, built-in)        │    │
│  └───────────────────────────────────────────────────────────┘    │
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │  Channel Adapters ◄──► Notification Service                │   │
│  └────────────────────────────────────────────────────────────┘   │
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │  UsageLog ──► Budget Controls                              │   │
│  └────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

---

## 3. Entity: Workspace

```yaml
Workspace:
  id: uuid
  name: string
  slug: string
  plan: enum [free, pro, enterprise]
  settings:
    default_language: string
    budget:                              # NEW v0.8
      monthly_limit_usd: decimal | null
      alert_threshold_pct: int           # alert at 80%
      on_exceed: enum [alert, throttle, block]
  llm_config: jsonb                      # providers + encrypted API keys
  created_at: timestamp
  updated_at: timestamp
```

---

## 4. Entity: Person

```yaml
Person:
  id: uuid
  workspace_id: uuid
  name: string
  email: string | null
  phone: string | null
  avatar_url: string | null
  type: enum [internal, external]
  company: string | null
  department: string | null
  title: string | null
  channels: jsonb
  locale: jsonb
  attributes: jsonb
  preferred_channels: jsonb
  personal_agent_id: uuid | null
  auth_provider: string | null
  role: enum [owner, admin, manager, member, viewer] | null
  status: enum [active, inactive, archived]
  created_at: timestamp
  updated_at: timestamp
```

### PersonWorkflow
```yaml
PersonWorkflow:
  person_id: uuid
  workflow_id: uuid
  can_trigger: boolean
  can_view_runs: boolean
  can_view_all_runs: boolean
  can_manage: boolean
  config: jsonb | null
  granted_by: uuid
  granted_at: timestamp
```

### PersonNote
```yaml
PersonNote:
  id: uuid
  person_id: uuid
  content: text
  author_type: enum [person, agent, system]
  author_id: uuid
  created_at: timestamp
```

---

## 5. Entity: Agent

```yaml
Agent:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  avatar_url: string
  agent_type: enum [personal, specialist]
  person_id: uuid | null         # chỉ personal agent
  status: enum [active, paused, archived]
  created_at: timestamp
  updated_at: timestamp
```

### Agent Profile Files

**Personal Agent:**
```
agents/{id}/
  ├── PERSONA.md          # Tone, language, style tuned for Person
  ├── INSTRUCTION.md      # Intake/plan/delegate/revise rules
  ├── CONTEXT_GUIDE.md    # Cách đọc Person context
  ├── MEMORY.md           # Long-term memory VỀ Person
  └── memory/YYYY-MM-DD.md
```

**Specialist Agent:**
```
agents/{id}/
  ├── PERSONA.md          # Professional role identity
  ├── INSTRUCTION.md      # Operating rules, priorities
  ├── CONTEXT_GUIDE.md    # Cách đọc domain-specific context
  ├── MEMORY.md           # Lessons learned across tasks
  └── memory/YYYY-MM-DD.md
```

### AgentProfileFile
```yaml
AgentProfileFile:
  id: uuid
  agent_id: uuid
  file_type: enum [persona, instruction, context_guide, memory_curated, memory_daily]
  file_path: string              # S3 path
  content_hash: string           # cho cache invalidation
  updated_at: timestamp
  updated_by: uuid
```

### AgentMemoryEntry *(ENHANCED v0.8)*
```yaml
AgentMemoryEntry:
  id: uuid
  agent_id: uuid
  date: date | null
  type: enum [daily, curated]
  content: text
  embedding: vector(1536)
  tags: string[]                         # NEW — ["client:abc_corp", "pricing"]
  entity_refs: jsonb | null              # NEW — [{type: "person", id: "..."}, ...]
  confidence: float | null               # NEW — 0.0 - 1.0
  created_at: timestamp
  updated_at: timestamp
```

> **v0.8 Note:** `tags` cho phép filter memory theo category mà không cần semantic search. `entity_refs` link memory entries vào specific Person/company/project. `confidence` cho phép agent weight thông tin (hearsay vs confirmed fact).

---

## 5.1 Entity: ExecutionPlan *(NEW v0.8)*

ExecutionPlan là ad-hoc plan mà Personal Agent tạo on-the-fly khi yêu cầu phức tạp không map trực tiếp vào một workflow hay một specialist. Plan là parent orchestrator — mỗi step có thể spawn workflow run, ask_agent, hoặc tool call.

**Key design decisions:**
- Plan thuộc về conversation + person (không phải workflow)
- Plan là mutable — Person có thể thêm/bớt/reorder steps kể cả khi đang executing
- Plan là parent của workflow — step.output_ref chứa workflow_run_id
- Plan ≠ Workflow: Workflow là SOP (predefined, reusable); Plan là ad-hoc (one-off, dynamic)

```yaml
ExecutionPlan:
  id: uuid
  workspace_id: uuid
  conversation_id: uuid
  person_id: uuid
  agent_id: uuid                         # Personal Agent tạo plan
  goal: text                             # "Chuẩn bị meeting ABC Corp"
  status: enum [draft, confirmed, executing,
                completed, partially_completed,
                failed, cancelled]
  created_at: timestamp
  updated_at: timestamp
```

### ExecutionPlanStep
```yaml
ExecutionPlanStep:
  id: uuid
  plan_id: uuid
  order: int                             # reorder được
  description: text                      # human-readable
  action_type: enum [ask_agent, start_workflow, use_tool, manual]
  action_config: jsonb                   # target agent/workflow/tool + params
  depends_on: uuid[] | null              # step IDs — cho parallel execution
  status: enum [pending, processing, waiting_input,
                completed, failed, skipped, cancelled]
  output_ref: jsonb | null               # {task_id, workflow_run_id, result_summary}
  added_by: enum [agent, person]         # track ai thêm step này
  created_at: timestamp
  updated_at: timestamp
```

### Modification Rules (enforce ở application layer)

```
Step status = pending / waiting_input:
  → CÓ THỂ edit, delete, reorder

Step status = processing:
  → CHỈ cancel (trigger cancellation flow)

Step status = completed / failed / skipped:
  → KHÔNG modify
  → NHƯNG có thể thêm step mới sau nó

Reorder:
  → Chỉ reorder steps chưa started (pending)
  → Validate dependency chain sau khi reorder

Add step:
  → Cho phép thêm bất kỳ lúc nào
  → Agent validate dependencies với existing steps
```

### Plan vs Workflow — When to use which

```
Person: "Tạo proposal cho RFP ABC Corp"
  → Workflow "Xử lý RFP" exists
  → Dùng Workflow (predefined SOP)

Person: "Chuẩn bị meeting ABC Corp — cần analysis, slides, phòng họp"
  → Không có workflow sẵn cho tổ hợp này
  → Personal Agent tạo ExecutionPlan (ad-hoc)

Person: "Giúp tôi onboard nhân viên mới"
  → Workflow "Onboarding" exists
  → Dùng Workflow

Person: "Tháng tới team đi Singapore, plan cho tôi"
  → Không có workflow sẵn
  → Personal Agent tạo ExecutionPlan
```

### ExecutionPlan Lifecycle

```
Person: complex request
    │
    ▼
Personal Agent (Planning Skill):
    Decompose → create ExecutionPlan (status: draft)
    │
    ▼
Present plan to Person
    Person reviews → confirm / modify / cancel
    │
    ├── modify → update steps → present lại
    └── confirm → status: confirmed → executing
         │
         ▼
    Execute steps (respect depends_on):
         ┌─────────────┐
         │ Step 1       │ depends_on: []
         │ ask_agent    │──► completed
         └──────┬──────┘
                │
         ┌──────┴──────┐
         │              │
    ┌────▼─────┐  ┌────▼─────┐
    │ Step 2   │  │ Step 3   │  parallel (no dependency)
    │ workflow │  │ manual   │
    └────┬─────┘  └────┬─────┘
         │              │
         └──────┬───────┘
                │
         ┌──────▼──────┐
         │ Step 4       │ depends_on: [step2, step3]
         │ ask_agent    │
         └──────┬──────┘
                │
                ▼
         Plan completed / partially_completed

    Mid-execution: Person adds Step 5
         → validate dependencies
         → insert into plan
         → continue execution
```

---

## 6. Agent Session & Caching

Personal Agent không chạy liên tục — nó spawn per turn rồi die. Nhưng trong conversation active, profile files không thay đổi giữa các messages. Agent Session cache tránh reload lãng phí.

### AgentSession (Redis, không phải DB)

```yaml
AgentSession:
  key: "session:{agent_id}:{person_id}:{conversation_id}"

  # Cached data
  profile_content:               # PERSONA + INSTRUCTION + CONTEXT_GUIDE
    persona: text
    instruction: text
    context_guide: text
    memory_curated: text
  person_context: jsonb          # locale, attributes, preferences
  available_tools: jsonb         # tool list with schemas
  available_skills: jsonb        # skill list
  conversation_messages: jsonb   # assembled messages array
  active_plan: jsonb | null      # NEW v0.8 — cached ExecutionPlan if exists

  # Invalidation
  profile_version: string        # combined hash of all profile files
  person_version: string         # hash of Person data
  tools_version: string          # hash of AgentTool assignments
  plan_version: string | null    # NEW v0.8 — hash of active plan

  # TTL
  last_active_at: timestamp
  ttl_seconds: int               # default 1800 (30 phút)
```

### Caching Flow — 3 tầng

```
Message đến
    │
    ▼
Tầng 1: Worker memory
    Worker đang giữ session? (sticky session)
    ├── YES → dùng luôn (fastest, <1ms)
    └── NO ↓

Tầng 2: Redis
    AgentSession key exists?
    ├── YES → load từ Redis (~1-5ms)
    │         check version hashes:
    │         ├── all match → WARM PATH, dùng cache
    │         └── mismatch → PARTIAL RELOAD, chỉ reload file thay đổi
    └── NO ↓

Tầng 3: PostgreSQL + S3 (cold start)
    Load profile files từ S3 (~50-200ms)
    Load Person context từ DB (~5-10ms)
    Load conversation history từ DB (~5-20ms)
    Load tools + skills từ DB (~5-10ms)
    Load active ExecutionPlan từ DB (~5ms)    # NEW v0.8
    ├── Tạo AgentSession trong Redis
    └── Cache vào worker memory
```

### Conversation History Optimization

```
Cold start:
  Load full history từ DB

Warm messages (từ cache):
  Append message mới vào cached array
  Sync to DB (async write)

Context window gần đầy:
  Compact: summarize messages cũ, giữ messages mới đầy đủ
  Update cache + DB
```

### Cache Invalidation Events

```
Profile file updated → invalidate profile_version
Person data updated → invalidate person_version
Tool assignment changed → invalidate tools_version
Plan updated → invalidate plan_version             # NEW v0.8
Conversation closed → delete session
TTL expired (30 min inactive) → delete session
```

---

## 7. System Tools — Complete Catalog

### Knowledge & Search

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `search_library` | low | Semantic search trong Library. Input: query + library_ids. Output: ranked chunks. | ✓ | ✓ |
| `read_document` | low | Đọc nguyên document. Input: document_id. Output: full text + metadata. | ✓ | ✓ |
| `web_search` | low | Tìm kiếm internet. Input: query. Output: search results. | ✓ | ✓ |
| `web_fetch` | low | Đọc URL cụ thể. Input: url. Output: extracted content. | ✓ | ✓ |

### File & Document

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `create_file` | medium | Tạo file mới (docx, pdf, md, xlsx...). Input: content + format. Output: file_url. | ✗ | ✓ |
| `edit_file` | medium | Sửa file. Input: file_id + edits. Output: updated file_url. | ✗ | ✓ |
| `convert_file` | medium | Chuyển format (docx→pdf). Input: file_id + target. Output: new file_url. | ✗ | ✓ |

### Communication

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `send_message` | medium | Gửi tin nhắn chủ động qua channel. Input: person_id + content + channel. | ✓ | ✗ |
| `ask_agent` | medium | Gọi agent khác, sync + timeout. Input: target + question + context. | ✓ | ✓ |
| `handoff_conversation` | medium | Chuyển conversation. Input: target_agent + summary. | ✓ | ✗ |

### Workflow

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `start_workflow` | medium | Khởi chạy workflow. Input: workflow_id + context_data. | ✓ | ✗ |
| `check_workflow_status` | low | Tra cứu status. Input: workflow_run_id. Output: status + progress. | ✓ | ✗ |
| `approve_step` | medium | Approve/reject review step. Input: task_id + decision. | ✓ | ✗ |

### Plan Management *(NEW v0.8)*

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `create_plan` | low | Tạo ExecutionPlan từ complex request. Input: goal + steps. Output: plan draft. | ✓ | ✗ |
| `update_plan` | medium | Thêm/bớt/reorder steps. Input: plan_id + modifications. | ✓ | ✗ |
| `get_plan_status` | low | Xem progress của plan. Input: plan_id. Output: plan + step statuses. | ✓ | ✗ |

### Task Intervention *(NEW v0.8)*

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `intervene_task` | medium | Pause, cancel, hoặc modify đang chạy task. Input: task_id + action. | ✓ | ✗ |

### Memory

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `memory_read` | low | Đọc memory (semantic search hoặc by date/tags). | ✓ | ✓ |
| `memory_write` | low | Ghi vào memory (daily hoặc curated) với tags + entity_refs. | ✓ | ✓ |

### Data & Computation

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `run_code` | high | Chạy code sandbox (Python, JS). Input: code + language. | ✗ | ✓ |
| `query_data` | low | Query connected data sources (MCP wrapper). | ✗ | ✓ |

### Person & Context

| Tool | Risk | Description | Personal | Specialist |
|------|------|-------------|:--------:|:----------:|
| `get_person_info` | low | Đọc Person profile, attributes, notes. | ✓ | ✗ |
| `add_person_note` | low | Thêm ghi chú về Person. | ✓ | ✗ |
| `get_conversation_history` | low | Đọc lịch sử conversation. | ✓ | ✗ |

### Tool Summary

Personal Agent: **19 tools** — communication, workflow, plan management, intervention, person context, knowledge, memory.
Specialist Agent: **11 tools** — file creation, data processing, code, knowledge, memory, ask_agent.

---

## 8. Personal Agent Skills — Complete Catalog

### Skill 1: Intake & Classify

```yaml
Skill:
  name: "Intake & Classify"
  description: "Hiểu intent, phân loại yêu cầu, quyết định hành động."
  instruction: |
    Khi nhận message từ Person:
    1. Đọc message, hiểu intent
    2. Phân loại:
       - Simple query → trả lời trực tiếp (search_library hoặc knowledge)
       - Need specialist → ask_agent
       - Need workflow → check PersonWorkflow, collect required_context
       - Complex multi-step → Planning Skill (create_plan)       # NEW v0.8
       - Status check → check_workflow_status hoặc get_plan_status
       - Intervention → intervene_task                            # NEW v0.8
       - Chit-chat → trả lời thân thiện
    3. Nếu không rõ intent → hỏi clarification
    4. KHÔNG BAO GIỜ tự làm specialist work (viết doc, tính toán, code)
  pattern: action
  required_tools: [search_library, ask_agent, start_workflow,
                   check_workflow_status, create_plan, get_plan_status]
```

### Skill 2: Context Collection

```yaml
Skill:
  name: "Context Collection"
  description: "Thu thập thông tin từ Person trước khi kick workflow hoặc delegate."
  instruction: |
    1. Đọc workflow.required_context hoặc specialist input_schema
    2. Check thông tin đã có từ conversation history
    3. Chỉ hỏi những gì THIẾU
    4. Hỏi tự nhiên, không hỏi như form
       GOOD: "Bạn gửi file RFP cho tôi nhé. Deadline submit khi nào?"
       BAD: "Vui lòng cung cấp: 1. File RFP 2. Deadline 3. Budget"
    5. Khi đủ → confirm với Person trước khi proceed
  pattern: action
  required_tools: [start_workflow, ask_agent]
```

### Skill 3: Task Planning *(NEW v0.8)*

```yaml
Skill:
  name: "Task Planning"
  description: "Decompose yêu cầu phức tạp thành ExecutionPlan."
  instruction: |
    TRIGGER: Yêu cầu KHÔNG map trực tiếp vào 1 workflow hay 1 specialist.

    TẠO PLAN:
    1. Phân tích yêu cầu thành sub-goals
    2. Với mỗi sub-goal, xác định:
       - action_type: ask_agent / start_workflow / use_tool / manual
       - Dependencies giữa các sub-goals
       - Thông tin cần collect trước
    3. Tạo ExecutionPlan (status: draft) với create_plan
    4. Present plan cho Person:
       GOOD: "Tôi sẽ làm 4 bước:
         1. Phân tích competitive landscape (Research Agent)
         2. Update slide deck với data mới (Content Agent) — cần bước 1 xong
         3. Book phòng họp (Room Booking workflow) — chạy song song
         4. Bạn gửi email confirm cho khách (manual)
         OK không?"
       BAD: "ExecutionPlan created with 4 steps. Confirm?"
    5. Chờ Person confirm / modify
    6. Execute từng step, track progress

    MODIFY PLAN:
    1. Show current plan status
    2. Xác nhận thay đổi cụ thể
    3. Check impact:
       - Step bị xóa có step khác depend on không?
       - Step mới cần insert ở đâu trong dependency chain?
    4. Update plan với update_plan, re-validate dependencies
    5. Confirm với Person trước khi resume execution

    KHI STEP FAIL:
    1. Notify Person với context
    2. Đề xuất: retry / skip / re-plan phần còn lại
    3. KHÔNG tự quyết định — để Person chọn
  pattern: action
  required_tools: [create_plan, update_plan, get_plan_status,
                   ask_agent, start_workflow]
```

### Skill 4: Revise & Personalize

```yaml
Skill:
  name: "Revise & Personalize"
  description: "Điều chỉnh output từ specialist/workflow cho phù hợp Person."
  instruction: |
    Khi nhận output từ specialist hoặc workflow:
    1. Đọc Person context: language, tone preference, expertise level
    2. Revise:
       - Dịch nếu language khác
       - Tóm tắt nếu quá dài (Person thích concise)
       - Giải thích nếu quá technical (Person không phải expert)
       - Giữ nguyên nếu Person là expert muốn detail
    3. Đính kèm file gốc nếu cần xem chi tiết
    4. Thêm action options: "Approve? Sửa? Cần thêm info?"
    5. KHÔNG thay đổi nội dung chuyên môn — chỉ adjust presentation
  pattern: transform
  required_tools: [send_message]
```

### Skill 5: Status Reporting

```yaml
Skill:
  name: "Status Reporting"
  description: "Tra cứu và báo cáo tiến độ workflow/task/plan."
  instruction: |
    Khi Person hỏi status:
    1. Identify target:
       - ExecutionPlan → get_plan_status                  # NEW v0.8
       - Workflow → check_workflow_status
       - Nếu không rõ → check plan trước, rồi workflow
    2. Tóm tắt bằng ngôn ngữ Person hiểu:
       GOOD: "Plan meeting ABC Corp: 2/4 bước xong.
         ✓ Analysis done ✓ Room booked
         ⏳ Slide deck đang update — khoảng 1 tiếng
         ⬚ Gửi email confirm — chờ bạn"
       BAD: "Step 3 parallel_end waiting dependency resolution"
    3. Nếu có blocker → giải thích và đề xuất action
  pattern: retrieve
  required_tools: [check_workflow_status, get_plan_status,
                   get_conversation_history]
```

### Skill 6: Person Memory Management *(ENHANCED v0.8)*

```yaml
Skill:
  name: "Person Memory Management"
  description: "Ghi nhớ và sử dụng thông tin về Person across conversations."
  instruction: |
    TRONG conversation:
    1. Chú ý thông tin mới: preference, feedback, context quan trọng
    2. Ghi daily memory với tags + entity_refs:                    # ENHANCED v0.8
       - Tags: categorize (e.g., "preference:format", "client:abc")
       - Entity refs: link to Person, company, project
       - Confidence: 1.0 = Person stated directly, 0.6 = inferred
    3. Curate vào MEMORY.md nếu có insight lâu dài

    KHI BẮT ĐẦU conversation:
    1. Đọc memory (search by tags khi cần specific context)        # ENHANCED v0.8
    2. Sử dụng tự nhiên:
       GOOD: tự động format bullet points vì biết Person thích
       BAD: "Theo memory của tôi, bạn thích bullet points"
  pattern: action
  required_tools: [memory_read, memory_write, add_person_note]
```

### Skill 7: Escalation & Handoff

```yaml
Skill:
  name: "Escalation & Handoff"
  description: "Nhận biết khi cần escalate hoặc chuyển conversation."
  instruction: |
    Escalate khi:
    - Person yêu cầu nói chuyện với người thật
    - Vấn đề vượt quá khả năng (complaint, legal)
    - Specialist fail nhiều lần
    - Person không hài lòng sau 2 lần revise

    Hành động:
    1. Acknowledge: "Để tôi chuyển cho [role] hỗ trợ."
    2. Handoff với summary đầy đủ
    3. KHÔNG cố xử lý khi nên escalate
  pattern: action
  required_tools: [handoff_conversation, send_message]
```

### Skills Summary

| Skill | Trigger | Tools |
|-------|---------|-------|
| Intake & Classify | Mỗi message | search_library, ask_agent, start_workflow, create_plan |
| Context Collection | Trước workflow/delegate | start_workflow, ask_agent |
| **Task Planning** *(NEW)* | **Complex multi-step request** | **create_plan, update_plan, ask_agent, start_workflow** |
| Revise & Personalize | Nhận specialist output | send_message |
| Status Reporting | Person hỏi progress | check_workflow_status, get_plan_status |
| Person Memory Management | Mỗi conversation | memory_read, memory_write |
| Escalation & Handoff | Cần chuyển | handoff_conversation |

---

## 9. Entity: Skill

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

### AgentSkill, SkillVersion, SkillFeedback
```yaml
AgentSkill:
  agent_id: uuid
  skill_id: uuid
  config: jsonb | null
  added_at: timestamp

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

## 10. Entity: ToolProvider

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

## 11. Entity: Tool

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

### Permission Layers (5 layers)
```
Layer 1: Gateway Auth → Person có quyền access?
Layer 2: Global Tool Policy → Tool nào bị cấm toàn workspace?
Layer 3: Per-Agent (AgentTool) → Agent này dùng tool nào?
Layer 4: Per-Channel (ChannelToolPolicy) → Channel này cho tool gì?
Layer 5: Per-Person Role → Person role này trigger được gì?
```

### AgentTool, ChannelToolPolicy, ToolApprovalRequest
```yaml
AgentTool:
  agent_id: uuid
  tool_id: uuid
  config: jsonb | null
  risk_override: enum [low, medium, high, critical] | null
  requires_approval_override: boolean | null
  added_at: timestamp

ChannelToolPolicy:
  channel_id: uuid
  tool_allow: string[]
  tool_deny: string[]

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

## 12. Entity: Library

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

LibraryDocument:
  id: uuid
  library_id: uuid
  name: string
  file_url: string
  file_type: string
  file_size: int
  raw_text: text
  metadata: jsonb
  chunk_count: int
  indexed_at: timestamp
  status: enum [active, processing, failed, archived]
  created_at: timestamp
  updated_at: timestamp

LibraryChunk:
  id: uuid
  document_id: uuid
  library_id: uuid
  content: text
  embedding: vector(1536)
  chunk_index: int
  metadata: jsonb
  created_at: timestamp

AgentLibrary:
  agent_id: uuid
  library_id: uuid
  access_level: enum [read, write]
  added_at: timestamp
```

---

## 13. Entity: Context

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

ContextItem:
  id: uuid
  context_id: uuid
  type: enum [text, file, email, structured_data]
  text_content: text | null
  file_url: string | null
  file_type: string | null
  structured_data: jsonb | null
  added_by: uuid
  added_by_type: enum [person, agent, system]
  embedding: vector(1536) | null
  order: int
  created_at: timestamp
```

---

## 14. Entity: Channel

```yaml
Channel:
  id: uuid
  workspace_id: uuid
  name: string
  type: enum [human, agent, system]
  platform: enum [whatsapp, telegram, slack, discord, email, web_portal, teams, zalo] | null
  platform_config: jsonb | null
  target_agent_id: uuid | null
  system_type: enum [webhook, api, crm, erp, email_inbox] | null
  system_config: jsonb | null
  routing_mode: enum [fixed, rules, router_agent, hybrid, personal]
  default_agent_id: uuid | null
  router_agent_id: uuid | null
  status: enum [active, paused, disconnected]
  created_at: timestamp
  updated_at: timestamp

ChannelRoutingRule:
  id: uuid
  channel_id: uuid
  priority: int
  condition: jsonb
  route_to_agent_id: uuid
  created_at: timestamp

AgentChannel:
  agent_id: uuid
  channel_id: uuid
  direction: enum [inbound, outbound, bidirectional]
  role: enum [listener, responder, initiator, full]
  added_at: timestamp
```

---

## 15. Entity: Workflow *(ENHANCED v0.8)*

```yaml
Workflow:
  id: uuid
  workspace_id: uuid
  name: string
  description: string
  version: string
  trigger:                                       # ENHANCED v0.8 — standardized
    type: enum [manual, schedule, event, condition]
    schedule: cron_expression | null              # "0 9 * * MON"
    event: jsonb | null                          # {event_type, filter}
    condition: jsonb | null                      # data condition to evaluate
  required_context: jsonb
  timeout_hours: int
  on_failure: enum [pause, retry, notify, cancel]
  status: enum [draft, active, paused, archived]
  created_at: timestamp
  updated_at: timestamp
  created_by: uuid
```

### WorkflowStep *(ENHANCED v0.8)*
```yaml
WorkflowStep:
  id: uuid
  workflow_id: uuid
  name: string
  order: int
  instruction: text
  actor_type: enum [agent, human]
  actor_agent_id: uuid | null
  actor_role: string | null
  actor_user_id: uuid | null
  skill_hint: uuid | null
  input_mapping: jsonb
  expected_output: jsonb | null
  timeout_hours: int | null
  timeout_action: enum [remind, reassign, skip, fail] | null
  notify_requester: boolean
  notify_mode: enum [direct, via_personal_agent]
  notify_template: text | null
  notification: jsonb | null
  quality_gate: jsonb | null                     # ENHANCED v0.8 — see below
  condition: jsonb | null
  execution_type: enum [sequential, parallel_start, parallel_end,
                        conditional, loop]        # ENHANCED v0.8
  loop_config: jsonb | null                      # NEW v0.8
  parallel_group: string | null
  created_at: timestamp
```

### Quality Gate Schema *(ENHANCED v0.8)*

```yaml
# quality_gate field standardized schema:
quality_gate:
  evaluator_type: enum [rule, llm, human]
  criteria: jsonb                  # what to check
    # rule example:
    #   - {field: "word_count", operator: "gte", value: 500}
    #   - {field: "format", operator: "eq", value: "pdf"}
    # llm example:
    #   - {aspect: "completeness", weight: 0.4}
    #   - {aspect: "correctness", weight: 0.4}
    #   - {aspect: "tone", weight: 0.2}
    # human example:
    #   - {reviewer_role: "manager", aspects: ["accuracy", "compliance"]}
  pass_threshold: float            # 0.0 - 1.0 (for rule/llm)
  on_fail: enum [retry_with_feedback, escalate, pause]
  max_retries: int                 # default 2
```

### Loop Config Schema *(NEW v0.8)*

```yaml
# loop_config field schema:
loop_config:
  max_iterations: int              # safety limit
  exit_condition: jsonb            # evaluated after each iteration
    # example: {field: "approval_status", operator: "eq", value: "approved"}
    # example: {field: "quality_score", operator: "gte", value: 0.8}
```

---

## 16. Entity: Task *(ENHANCED v0.8)*

```yaml
Task:
  id: uuid
  workspace_id: uuid
  workflow_id: uuid | null                       # null for plan-triggered tasks
  workflow_step_id: uuid | null
  workflow_run_id: uuid | null
  execution_plan_id: uuid | null                 # NEW v0.8
  execution_plan_step_id: uuid | null            # NEW v0.8
  context_id: uuid
  assigned_to_type: enum [agent, person]
  assigned_to_agent_id: uuid | null
  assigned_to_person_id: uuid | null
  skill_used_id: uuid | null
  parent_task_id: uuid | null
  task_type: enum [workflow_step, plan_step, direct_ask, revise]  # ENHANCED v0.8
  requester_person_id: uuid | null
  related_person_id: uuid | null
  status: enum [
    pending, queued, processing,
    waiting_dependency, waiting_approval, evaluating,
    paused,                                      # NEW v0.8 — for intervention
    completed, failed, cancelled, escalated
  ]
  priority: enum [low, normal, high, urgent]
  started_at: timestamp | null
  completed_at: timestamp | null
  deadline: timestamp | null
  input: jsonb
  output: jsonb | null
  output_files: jsonb | null
  evaluation_result: jsonb | null                # ENHANCED v0.8 — see below
  error_message: text | null
  retry_count: int
  max_retries: int
  created_at: timestamp
  updated_at: timestamp
```

### Evaluation Result Schema *(ENHANCED v0.8)*

```yaml
# evaluation_result field standardized schema:
evaluation_result:
  evaluator_type: enum [rule, llm, human]
  score: float                     # 0.0 - 1.0
  passed: boolean
  feedback: text                   # injected into retry prompt if failed
  details: jsonb | null            # per-criteria scores
  evaluated_by: uuid               # agent_id, person_id, or system
  evaluated_at: timestamp
```

### WorkflowRun
```yaml
WorkflowRun:
  id: uuid
  workflow_id: uuid
  workspace_id: uuid
  triggered_by: uuid
  triggered_by_type: enum [person, webhook, schedule, agent, plan]  # ENHANCED v0.8
  trigger_context_id: uuid
  execution_plan_step_id: uuid | null    # NEW v0.8 — link back to plan step
  related_person_id: uuid | null
  status: enum [running, paused, completed, failed, cancelled]
  current_step_id: uuid | null
  started_at: timestamp
  completed_at: timestamp | null
  final_output: jsonb | null
  created_at: timestamp
  updated_at: timestamp
```

### 16.1 Entity: WorkflowRunState *(NEW v0.8)*

Shared working memory cho tất cả steps trong cùng một workflow run. Mỗi step có thể đọc accumulated understanding từ steps trước và ghi thêm discoveries.

```yaml
WorkflowRunState:
  workflow_run_id: uuid            # FK to WorkflowRun
  state: jsonb                     # accumulated key-value pairs
  version: int                     # optimistic locking — increment on each write
  updated_at: timestamp
```

**Usage pattern:**

```
Step 1 (Sales Analyst):
  Reads: state = {}
  Discovers: client sensitive about pricing
  Writes: state = {
    "client_profile": {"price_sensitive": true, "industry": "fintech"},
    "key_requirements": ["cloud migration", "security compliance"]
  }
  version: 0 → 1

Step 2 (Technical Specialist) — reads state version 1:
  Knows client is price_sensitive → recommends cost-effective architecture
  Writes: state = {
    ...existing,
    "technical_recommendation": {
      "architecture": "serverless",
      "reason": "cost-effective for price-sensitive client"
    }
  }
  version: 1 → 2

Step 3 (Finance) — reads state version 2:
  Knows architecture = serverless + price_sensitive
  → prices accordingly
```

**Conflict handling:**
```
Step 2a + 2b (parallel):
  Both read version 1
  Step 2a writes version 2 (succeeds)
  Step 2b tries to write version 2 (conflict!)
    → Re-read version 2
    → Merge own changes
    → Write version 3
```

### 16.2 Entity: TaskIntervention *(NEW v0.8)*

Cho phép Person can thiệp vào task đang chạy, thông qua Personal Agent.

```yaml
TaskIntervention:
  id: uuid
  task_id: uuid
  person_id: uuid
  type: enum [pause, resume, cancel, edit_input, override_output, skip]
  data: jsonb | null               # new input hoặc override output
  reason: text | null              # Person's reason
  created_at: timestamp
```

**Intervention rules:**
```
Task status = processing:
  → pause: task → paused, worker stops after current LLM call
  → cancel: task → cancelled, cleanup
  → edit_input: pause → update input → resume

Task status = paused:
  → resume: task → processing
  → cancel: task → cancelled
  → edit_input: update input (no resume needed until explicit)
  → override_output: set output manually → completed

Task status = waiting_approval:
  → skip: bypass approval → continue
  → cancel: task → cancelled

Task status = completed/failed/cancelled:
  → NO intervention allowed
```

---

## 17. Entity: Conversation & Message

```yaml
Conversation:
  id: uuid
  workspace_id: uuid
  channel_id: uuid
  agent_id: uuid
  person_id: uuid
  task_id: uuid | null
  execution_plan_id: uuid | null         # NEW v0.8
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

## 18. Entity: AuditLog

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

## 19. Inbound Message Routing

```
Message đến từ Channel
    │
    ▼
┌──────────────────────────────────────┐
│ Tầng 0: Resolve Person               │
│ Lookup compound ID → Person           │
│ NEW? → create Person + Personal Agent │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 1: Personal Agent               │
│ Person có personal_agent_id?         │
│ CÓ → check Agent Session cache:     │
│   ├── Redis hit → WARM (fast)        │
│   └── Redis miss → COLD (load S3+DB) │
│ → Personal Agent handle everything   │
│ KHÔNG → tầng 2 (anonymous)           │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 2: Workflow trigger (anonymous) │
└──────────────┬───────────────────────┘
               │
               ▼
┌──────────────────────────────────────┐
│ Tầng 3: Channel routing (fallback)   │
└──────────────────────────────────────┘
```

---

## 20. Outbound Message Handling

```
┌─────────────────────────────────────────┐
│ 3 cơ chế gửi message                    │
│                                          │
│ Auto-reply: Personal Agent → Person      │
│   (cùng channel inbound)                 │
│                                          │
│ Agent-initiated: send_message tool       │
│   (resolve preferred channel)            │
│                                          │
│ System notification:                     │
│   direct mode → template render → send   │
│   via_personal_agent mode →              │
│     spawn Personal Agent → revise → send │
└────────────────────┬─────────────────────┘
                     ▼
┌──────────────────────────────────────────┐
│         Notification Service              │
│  → Resolve Person + channel              │
│  → Format for platform                   │
│  → Queue outbound                        │
└────────────────────┬─────────────────────┘
                     ▼
┌──────────────────────────────────────────┐
│  Channel Adapters (WA, TG, Email, Slack) │
└──────────────────────────────────────────┘
```

---

## 21. Personal Agent Lifecycle (event-driven + cached)

```
Turn 1: Person nhắn message
    │
    ▼
Check AgentSession cache
    ├── WARM → skip loading, go to prompt assembly
    └── COLD → load profile (S3), Person context (DB),
              conversation history (DB), tools, skills,
              active ExecutionPlan (DB)              # NEW v0.8
              → cache into Redis
    │
    ▼
Assemble prompt → LLM → respond (may call tools, create plan)
    │
    ▼
Update cache: append message + response to session
Reset TTL (30 min)
Worker done, agent "dies"

Turn 2: Person nhắn tiếp (within TTL)
    │
    ▼
WARM PATH: AgentSession in Redis
    │ profile_version match → skip S3
    │ plan_version match → skip plan reload       # NEW v0.8
    │ append new message to cached array
    │
    ▼
Assemble prompt → LLM → respond
Reset TTL
Worker done

Turn N: Plan step completed, notify Personal Agent
    │
    ▼
Update ExecutionPlanStep status → completed
Next step ready? (dependencies met)
    ├── YES → execute next step
    └── NO → wait / notify Person
    │
    ▼
Worker done

... 30 min inactive ...
Session expired, cache evicted

Next message: COLD START again
```

---

## 22. Agent Execution Loop

```
Task assigned to Agent
    │
    ▼
┌─────────────────────────────────────┐
│  1. Session Check                    │
│     AgentSession cached?             │
│     ├── YES: warm path               │
│     └── NO: cold start (load all)    │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  2. Assemble Prompt                  │
│     System: profile + person context │
│       + skills + tools               │
│       + WorkflowRunState (if in wf)  │  # NEW v0.8
│     User: task input + conv history  │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  3. LLM Inference + Tool Loop       │◄──┐
│     LLM → response                  │   │
│     Tool call? → permission check    │   │
│       (5 layers) → execute → result  │───┘
│     Text → output                    │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  4. Quality Gate (if configured)     │    # ENHANCED v0.8
│     evaluator_type = rule?           │
│       → evaluate against criteria    │
│     evaluator_type = llm?            │
│       → LLM judge with criteria      │
│     evaluator_type = human?          │
│       → create approval request      │
│     PASS → continue                  │
│     FAIL → retry with feedback       │
│       (feedback injected into prompt)│
│       max_retries exceeded → escalate│
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  5. Output Routing                   │
│     Specialist in workflow → engine  │
│       + write to WorkflowRunState    │  # NEW v0.8
│     Personal Agent → send to Person  │
│       + update ExecutionPlan step    │  # NEW v0.8
│     Sub-task → return to caller      │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  6. Persist & Cache Update           │
│     Save output to DB                │
│     Log usage (UsageLog)             │  # NEW v0.8
│     Update AgentSession cache        │
│     Write memory if needed           │
│     Reset session TTL                │
└─────────────────────────────────────┘
```

---

## 23. Deployment Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Channels                             │
│  WhatsApp  Telegram  Slack  WebPortal  Email  Webhook   │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                  API Gateway                             │
│  - Channel Adapters (in + out)                           │
│  - Person resolution                                     │
│  - Route to Personal Agent (primary)                     │
│  - Fallback routing for anonymous                        │
│  - WebSocket for real-time                               │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│            Notification Service                          │
│  - Auto-reply / Agent send_message / Workflow notify     │
│  - direct mode: template render                          │
│  - via_personal_agent mode: spawn PA to revise           │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│               Temporal (Workflow Engine)                  │
│  - Workflow orchestration, retry, timeout, quality gates │
│  - Loop / conditional steps                              │  # NEW v0.8
│  - Human signals, agent sub-tasks                        │
│  - WorkflowRunState management                           │  # NEW v0.8
└────────────────────────┬────────────────────────────────┘
                         │
            ┌────────────┼────────────┐
            ▼            ▼            ▼
       ┌─────────┐ ┌─────────┐ ┌─────────┐
       │Worker 1 │ │Worker 2 │ │Worker 3 │
       │         │ │         │ │         │
       │ Session │ │ Session │ │ Session │
       │ cache ← │ │ cache ← │ │ cache ← │
       │ Redis   │ │ Redis   │ │ Redis   │
       └─────────┘ └─────────┘ └─────────┘

┌─────────────────────────────────────────────────────────┐
│                   Data Layer                             │
│                                                          │
│  PostgreSQL + pgvector    S3 / MinIO      Redis          │
│  (entities, vectors,      (files, .md)    (AgentSession, │
│   ExecutionPlan,                           cache, locks) │
│   WorkflowRunState,                                      │
│   UsageLog)                                              │
└─────────────────────────────────────────────────────────┘
```

---

## 24. Data Storage Strategy

```
PostgreSQL                         S3 / MinIO
┌────────────────────────────┐    ┌──────────────────────────┐
│ Structured data             │    │ agents/{id}/PERSONA.md   │
│ Vector data (pgvector)      │    │ agents/{id}/MEMORY.md    │
│ Encrypted secrets           │    │ libraries/{id}/docs/     │
│ ExecutionPlan + Steps       │    │ tasks/{id}/output/       │
│ WorkflowRunState            │    └──────────────────────────┘
│ UsageLog                    │
│ TaskIntervention            │
└────────────────────────────┘

Redis
┌────────────────────────────┐
│ AgentSession cache          │
│ (profile, context, tools,   │
│  conversation messages,     │
│  active plan)               │  # NEW v0.8
│ TTL = 30 min                │
│ Version-based invalidation  │
└────────────────────────────┘
```

---

## 25. Relationships Diagram

```
Workspace
 │
 ├── Person (many)
 │    ├── type: internal (+ auth, role)
 │    ├── type: external
 │    ├── channels, locale, preferred_channels
 │    ├── personal_agent_id ──► Agent (type: personal)
 │    │    ├── Profile (.md): PERSONA, INSTRUCTION, MEMORY
 │    │    ├── Skills: Intake, Collect, Planning, Revise, Status, Memory, Escalation
 │    │    ├── Tools: 19 (communication, workflow, plan, intervention, person, knowledge, memory)
 │    │    ├── AgentSession (Redis cache)
 │    │    └── AgentChannel → specialist agents
 │    ├── PersonWorkflow ──► Workflow
 │    ├── PersonNote
 │    ├── ExecutionPlan ──► ExecutionPlanStep          # NEW v0.8
 │    │    └── output_ref → Task / WorkflowRun
 │    └── Conversation → Message
 │
 ├── Agent (many, type: specialist)
 │    ├── Profile (.md): PERSONA, INSTRUCTION, MEMORY
 │    ├── AgentSkill ──► Skill (SkillVersion, SkillFeedback)
 │    ├── AgentLibrary ──► Library → Document → Chunk
 │    ├── AgentTool ──► Tool ──► ToolProvider (built_in/mcp/custom)
 │    └── AgentChannel ──► Channel
 │         ├── ChannelRoutingRule
 │         └── ChannelToolPolicy
 │
 ├── Workflow → WorkflowStep (instruction, actor, quality_gate, loop_config)
 ├── WorkflowRun → WorkflowRunState (shared memory)   # NEW v0.8
 │             → Task (context, assignment, evaluation)
 │                  └── TaskIntervention               # NEW v0.8
 ├── Conversation → Message
 ├── UsageLog                                          # NEW v0.8
 └── AuditLog
```

---

## 26. Task State Machine *(ENHANCED v0.8)*

```
pending → queued → processing
                      │
                 ┌────┴─────┐
            waiting_      waiting_
            approval      dependency
                 │           │
                 └────┬──────┘
                      ▼
                 processing
                      │
              ┌───────┴───────┐
              │               │
           (Person)      done normally
           intervene_task     │
              │               ▼
              ▼          evaluating (quality gate)
           paused        ┌────┴────┐
           ┌──┴──┐      PASS      FAIL
        resume  cancel    │     → retry with feedback → processing
           │      │       │       max exceeded → escalated
           ▼      ▼       ▼
       processing cancelled completed

         error → failed → retry → queued
                        → max → escalated
```

---

## 27. Full Example *(ENHANCED v0.8)*

### Example 1: Workflow-based (same as v0.7)

```
1. Tran Thi B nhắn WhatsApp: "Tạo proposal cho RFP ABC Corp"

2. Resolve Person → Tran Thi B
   Personal Agent exists → check Redis cache
   → COLD START (first msg today): load profile + context
   → Cache into Redis (TTL 30 min)

3. Personal Agent (Intake & Classify):
   → Intent: workflow "Xử lý RFP"
   → Check PersonWorkflow: can_trigger ✓
   → Missing: rfp_file, deadline (Context Collection skill)
   → "Gửi file RFP và deadline cho tôi nhé."

4. Person gửi RFP.pdf + "Deadline 2 tuần"
   → WARM PATH: Redis cache hit, no S3 read
   → Personal Agent → start_workflow

5. Workflow runs (specialists):
   Step 1: Sales → phân tích
     → Writes WorkflowRunState: {"client_profile": {"price_sensitive": true}}
   Step 2a+2b: Technical + Finance (parallel)
     → Both READ state → know client is price_sensitive
     → Technical writes: {"architecture": "serverless"}
     → Finance writes: {"pricing": "$120K"}  (merge, version 2→3)
   Step 3: Sales tổng hợp → quality gate:
     evaluator_type: llm
     criteria: [completeness, correctness, tone]
     → score: 0.85 → PASS

6. Step 3 done, notify_mode: via_personal_agent
   → Create "revise" task
   → Revise & Personalize: English technical → Vietnamese bullets
   → UsageLog: {model: "claude-4", tokens_in: 2400, tokens_out: 800, cost: $0.05}

7. Person: "OK approve"
   → approve_step → Step 5: Export PDF

8. Workflow done → Personal Agent:
   "Proposal xong. [PDF]. Gửi khách luôn không?"
   → memory_write: {content: "RFP ABC Corp done, $120K, serverless",
                     tags: ["client:abc_corp", "proposal"],
                     entity_refs: [{type: "company", name: "ABC Corp"}],
                     confidence: 1.0}
```

### Example 2: Plan-based (NEW v0.8)

```
1. Tran Thi B nhắn: "Chuẩn bị cho meeting với XYZ Corp thứ 5 —
   cần competitive analysis, update slide deck, book phòng họp"

2. Personal Agent (Intake & Classify):
   → Complex, multi-step, no single workflow matches
   → Trigger: Task Planning skill

3. Personal Agent (Task Planning):
   → create_plan:
     goal: "Chuẩn bị meeting XYZ Corp"
     steps:
       1. Competitive analysis (ask_agent → Research Specialist)
       2. Update slide deck (ask_agent → Content Specialist, depends_on: [1])
       3. Book phòng họp (start_workflow → Room Booking)
       4. Gửi calendar invite (manual — Person tự làm)
   → status: draft

4. Personal Agent presents:
   "Tôi plan 4 bước:
     1. Research Agent phân tích competitive landscape XYZ Corp
     2. Content Agent update slide deck dựa trên kết quả — cần bước 1 xong
     3. Book phòng họp qua workflow — chạy song song với 1-2
     4. Bạn gửi calendar invite cho khách
   OK không?"

5. Person: "OK, thêm bước chuẩn bị handout nữa"
   → update_plan: add step 5 (ask_agent → Content Specialist, depends_on: [1])
   → status: confirmed → executing

6. Execution:
   Step 1 + Step 3: chạy parallel (no dependency)
   Step 1 completed → Step 2 + Step 5 unlocked
   Step 3 completed → phòng đã book
   
   Person: "Tiến độ tới đâu rồi?"
   → get_plan_status:
     "3/5 bước xong:
       ✓ Analysis done ✓ Room booked ✓ Slide deck updated
       ⏳ Handout đang được tạo — khoảng 30 phút
       ⬚ Gửi calendar invite — chờ bạn"

7. Step 5 done → Revise & Personalize → gửi Person
   Step 4 (manual) → "Bạn gửi calendar invite cho XYZ Corp nhé.
   Phòng: Meeting Room A, 10:00 thứ 5."

8. Person marks step 4 done → Plan completed
   → memory_write: {content: "Meeting XYZ Corp prep done",
                     tags: ["client:xyz_corp", "meeting_prep"],
                     confidence: 1.0}
```

### Example 3: Mid-execution Intervention (NEW v0.8)

```
1. Workflow "Monthly Report" đang chạy
   Step 2 (Data Analysis) processing

2. Person: "Dừng lại, data source bị sai, cần đổi"
   → Personal Agent (Intake & Classify) → intervention
   → intervene_task: {type: "pause", reason: "Wrong data source"}
   → Task status: processing → paused

3. Person: "Đổi input thành file Q3_corrected.xlsx"
   → intervene_task: {type: "edit_input",
       data: {file: "Q3_corrected.xlsx"}}

4. Person: "OK chạy tiếp"
   → intervene_task: {type: "resume"}
   → Task status: paused → processing (with new input)
```

---

## 28. Entity: UsageLog *(NEW v0.8)*

```yaml
UsageLog:
  id: uuid
  workspace_id: uuid
  agent_id: uuid
  task_id: uuid | null
  execution_plan_id: uuid | null
  workflow_run_id: uuid | null
  model: string                    # "claude-4-sonnet", "gpt-4o", etc.
  provider: string                 # "anthropic", "openai", etc.
  tokens_input: int
  tokens_output: int
  cost_usd: decimal
  latency_ms: int
  created_at: timestamp
```

**Budget enforcement flow:**

```
Before LLM call:
  1. Check workspace budget settings
  2. Query current month total: SUM(cost_usd) WHERE workspace_id AND month
  3. Decision:
     ├── under alert_threshold → proceed
     ├── over alert_threshold → proceed + send alert
     ├── on_exceed = alert → proceed + alert
     ├── on_exceed = throttle → proceed with cheaper model
     └── on_exceed = block → reject with message

After LLM call:
  4. Insert UsageLog
  5. Update running total (cached in Redis for performance)
```

---

## 29. Câu hỏi mở

### Carried from v0.7
1. Skill builder UI
2. Workflow builder UI
3. Library indexing strategy
4. Billing model (Personal Agent cost per Person)
5. Skill marketplace
6. Workflow versioning
7. MCP Proxy timeline
8. Custom Tool builder
9. Observability & tracing (OpenTelemetry)
10. Shared Task Board (future)
11. Knowledge Graph (future → structured BusinessFact)
12. Personal Agent template marketplace
13. Personal Agent auto-learning
14. Rate limiting per Person / per Workspace
15. Sticky session optimization (worker affinity)

### New in v0.8
16. ExecutionPlan UI (plan builder / plan viewer for Person)
17. Plan analytics (agent plan accuracy, Person modification rate)
18. WorkflowRunState size limits & cleanup policy
19. Quality Gate evaluator library (reusable evaluation criteria)
20. UsageLog dashboard & alerting
21. TaskIntervention audit trail & undo
22. Loop step guardrails (infinite loop prevention beyond max_iterations)
23. Trigger condition evaluation engine (for event/condition triggers)
24. AutonomousAgent (goal-driven loop) — deferred to v1.0+
25. Sandbox execution (WASM/container) — deferred to v1.0+
