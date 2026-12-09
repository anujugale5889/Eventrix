 <div align="center">

<br />

 <img width="1844" height="768" alt="image" src="https://github.com/user-attachments/assets/6df4111f-2bcc-424b-b894-4fe83d2965ea" />
 <br>
 
 <img src="public/icon.svg" alt="EVENTRIX Logo" width="104" />


<h1>EVENTRIX</h1>

<p>
  <strong>AI-Powered Event Planning & Risk Intelligence</strong><br />
  <sub>Plan Smart &nbsp;·&nbsp; Challenge Everything &nbsp;·&nbsp; Execute Better</sub>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16-111827?style=flat-square&logo=next.js&logoColor=white" />
  <img src="https://img.shields.io/badge/React-19-111827?style=flat-square&logo=react&logoColor=61DAFB" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-111827?style=flat-square&logo=typescript&logoColor=3178C6" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-111827?style=flat-square&logo=tailwindcss&logoColor=38BDF8" />
  <img src="https://img.shields.io/badge/Gemini-AI-111827?style=flat-square&logo=googlegemini&logoColor=8AB4F8" />
  <img src="https://img.shields.io/badge/Zod-Validation-111827?style=flat-square&logo=zod&logoColor=3068B7" />
</p>

<p>
  <a href="#overview">Overview</a> &nbsp;·&nbsp;
  <a href="#core-capabilities">Capabilities</a> &nbsp;·&nbsp;
  <a href="#multi-agent-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#planning--risk-methodology">Methodology</a> &nbsp;·&nbsp;
  <a href="#security--limitations">Security</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick Start</a>
</p>

<br />

</div>

---

## Overview

Event planning involves more than creating a checklist. Budgets can become unrealistic, vendors can delay deliveries, schedules can miss dependencies, and small planning mistakes can affect the entire event.

**EVENTRIX** is an AI-powered event planning platform designed to turn event requirements into structured, reviewable plans.

Instead of relying on a single AI response, EVENTRIX uses a three-agent planning workflow backed by deterministic financial calculations, validation rules, and seeded risk simulation.

The platform takes four primary inputs:

- Event type
- Event date
- Total budget (INR)
- Expected guest count

It then builds an execution strategy, allocates the budget, creates a timeline and task checklist, evaluates risks, and determines whether the resulting plan is ready for approval or needs manual review.

---

## Core Capabilities

| Capability | Description |
| :--- | :--- |
| **AI Event Strategy** | Breaks an event into structured planning phases, tasks, dependencies, assumptions, and constraints. |
| **Automated Scheduling** | Generates execution timelines, task owners, deadlines, priorities, and backup arrangements. |
| **Budget Intelligence** | Deterministically distributes the available budget across seven event expense categories while preserving contingency. |
| **Financial Feasibility** | Evaluates indicative per-guest planning floors and identifies infeasible budgets or scope-change requirements. |
| **Risk Assessment** | Reviews task dependencies, schedule risks, budget risks, missing backups, and other planning issues. |
| **Monte Carlo Simulation** | Runs 1,000 seeded simulations to estimate budget overrun, vendor-delay, and schedule-disruption risks. |
| **AI Revision Workflow** | Routes review findings back to the relevant agents for up to three revision rounds. |
| **Agent Activity Tracking** | Displays agent actions, execution modes, revision activity, and final review status. |
| **Plan Robustness** | Compares robustness scores before and after optimization. |
| **Theme Support** | Supports dark and light visual themes. |
| **Personalized Workspace** | Provides display-name onboarding, profile preferences, and a planning dashboard. |

---

## Multi-Agent Architecture

EVENTRIX uses three specialized agents, each with a separate responsibility.

| Agent | Responsibility | Output |
| :--- | :--- | :--- |
| **Mastermind** | Understands event constraints and develops the overall strategy. | Planning phases, tasks, dependencies, assumptions, and risks. |
| **Workhorse** | Converts the strategy into an executable event plan. | Schedule, task checklist, deadlines, owners, and backup arrangements. |
| **Devil's Advocate** | Challenges the generated plan and identifies weaknesses. | Validation findings, corrections, approval or manual-review decision. |

### Agent Collaboration Flow

```mermaid
flowchart TD
    A["Event Requirements<br/>Type · Date · Budget · Guests"]
    B["Mastermind<br/>Strategy & Dependencies"]
    C["Deterministic Budget Engine<br/>Allocation & Feasibility"]
    D["Workhorse<br/>Schedule & Execution Plan"]
    E["Devil's Advocate<br/>Review & Stress Test"]
    F["Seeded Monte Carlo Simulation<br/>1,000 Runs"]
    G{"Final Validation"}
    H["APPROVED"]
    I["MANUAL_REVIEW"]
    J["REQUIRES_SCOPE_CHANGE"]
    K["INFEASIBLE"]

    A --> B
    B --> C
    C --> D
    D --> E
    D --> F
    F --> E
    E --> G
    G -->|Valid| H
    G -->|Unresolved Findings| I
    G -->|Scope Issue| J
    G -->|Budget Infeasible| K
    G -.->|Actionable Feedback| B
    G -.->|Revision| D
```

The orchestrator coordinates the agents and controls the revision process. Deterministic checks remain responsible for budget arithmetic, feasibility, and final approval conditions.

---

## Planning & Risk Methodology

### 1. Deterministic Budget Allocation

The budget engine distributes available funds across seven categories:

| Category |
| :--- |
| Venue |
| Catering |
| Production & Experience |
| Marketing & Invitations |
| Vendors & Services |
| Operations & Staff |
| Decor & Logistics |

The engine reserves contingency instead of allocating the entire budget to estimated expenditure.

It also calculates:

- Budget per guest
- Indicative planning floor
- Financial shortfall
- Planned expenditure
- Remaining contingency

Financial feasibility is classified as:

- `FEASIBLE`
- `REQUIRES_SCOPE_CHANGE`
- `INFEASIBLE`

These are indicative planning estimates, not verified vendor quotations.

### 2. Seeded Monte Carlo Simulation

EVENTRIX performs approximately 1,000 deterministic simulation runs using a seed derived from the event inputs.

The simulation evaluates:

- Guest turnout variation of up to 20%.
- Modeled cost increases of up to 30%.
- Vendor-delay probability.
- Schedule-disruption probability.
- Fragile tasks and dependency concentration.
- Overall plan robustness.

The simulation is reproducible for the same inputs and assumptions. Its probabilities are estimates, not guarantees of real-world outcomes.

### 3. Review & Revision

Devil's Advocate evaluates the generated strategy and execution plan.

When actionable findings are identified:

1. Findings are routed to the responsible agent.
2. Mastermind can revise the strategy.
3. Workhorse can revise the execution plan.
4. The budget and simulation are recalculated.
5. The plan is reviewed again.

The orchestrator allows a maximum of three revision rounds by default.

### 4. Final Approval States

| Status | Meaning |
| :--- | :--- |
| `APPROVED` | Deterministic checks and review requirements are satisfied. |
| `MANUAL_REVIEW` | Unresolved findings require human attention. |
| `REQUIRES_SCOPE_CHANGE` | The available budget requires changes to the event scope. |
| `INFEASIBLE` | The budget fails the configured financial feasibility threshold. |

---

## Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend | Next.js 16, React 19 | Application interface and rendering |
| Language | TypeScript 5.7 | Type-safe application logic |
| Styling | Tailwind CSS v4 | Responsive interface and visual system |
| AI Integration | Google Gemini API | Structured AI agent generation |
| AI SDK | `@google/genai` | Gemini model integration |
| Validation | Zod v4 | Input and agent-output validation |
| Simulation | Custom TypeScript engine | Seeded Monte Carlo risk modeling |
| Budget Engine | Deterministic TypeScript | Financial allocation and feasibility |
| Icons | Lucide React | Interface iconography |
| Deployment | Vercel-compatible Next.js application | Production hosting |

---

## Project Structure

```text
Eventrix/
├── app/
│   ├── api/
│   │   └── plan/
│   │       └── route.ts
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
│
├── components/
│   ├── eventrix/
│   │   ├── event-form.tsx
│   │   ├── eventrix-app.tsx
│   │   ├── overview.tsx
│   │   ├── results.tsx
│   │   └── settings.tsx
│   └── ui/
│
├── lib/
│   ├── server/
│   │   ├── agents/
│   │   │   ├── mastermind.ts
│   │   │   ├── workhorse.ts
│   │   │   ├── devils-advocate.ts
│   │   │   └── orchestrator.ts
│   │   ├── budget-engine.ts
│   │   ├── event-planner.ts
│   │   ├── gemini.ts
│   │   ├── simulation.ts
│   │   ├── validation.ts
│   │   └── types.ts
│   ├── plan.ts
│   ├── profile.ts
│   └── theme.ts
│
├── public/
├── tests/
├── .gitignore
├── package.json
├── pnpm-lock.yaml
└── tsconfig.json
```

---

## Security & Limitations

### Security Controls

- **Environment Variable Protection:** Gemini credentials are accessed through server-side environment variables.
- **Request Validation:** Event inputs are validated using strict Zod schemas.
- **Request Size Limit:** Planning API requests are limited to 16 KB.
- **Rate Limiting:** Planning requests have a rate limit of 10 requests per minute.
- **Structured AI Responses:** Agent outputs are parsed and validated before being accepted.
- **Error Handling:** Invalid input, malformed JSON, oversized payloads, and unavailable planning services receive controlled error responses.
- **Fallback Handling:** Deterministic agent fallback paths allow planning logic to continue when valid live AI output is unavailable.

### Honest Limitations

- Budget categories and financial planning floors are estimates, not live vendor prices.
- Simulation results are modeled probabilities, not real-world guarantees.
- Gemini availability, response quality, rate limits, and API quotas can affect live agent execution.
- Agent fallback execution does not mean Gemini successfully responded.
- The current workspace is session-oriented; it should not be represented as a persistent multi-user event database.
- Vendor booking, payments, guest RSVP synchronization, and external event-service integrations are not currently established capabilities.

---

## Quick Start

### Prerequisites

- Node.js 22+
- pnpm
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone https://github.com/anujugale5889/Eventrix.git
cd Eventrix
```

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
```

**Important:** Never commit `.env.local` or expose your API key in frontend code.

### 4. Run Development Server

```bash
pnpm dev
```

Open:

```text
http://localhost:3000
```

### 5. Build for Production

```bash
pnpm build
pnpm start
```

---

## API Reference

### Generate an Event Plan

`POST /api/plan`

**Request Body**

```json
{
  "eventType": "Conference",
  "eventDate": "2027-01-08",
  "budget": 500000,
  "guestCount": 500
}
```

**Supported Event Types**

- `College Fest`
- `Conference`
- `Wedding`
- `Birthday`
- `Other`

**Response**

The planning endpoint returns a structured plan containing:

- Event overview
- Financial feasibility
- Budget breakdown
- Timeline
- Task checklist
- Risk findings
- Simulation results
- Robustness comparison
- Agent collaboration status
- Agent activity

---

## Verification & Testing

The repository includes an agent-focused test file at `tests/agents.test.ts`.

The project has also undergone TypeScript checks, production-build checks, browser-flow checks, and targeted regression verification during development.

**Verification note:** The existing automated test file has had a Node test-runner dependency-resolution issue involving `next/server`. Do not interpret the presence of the test file as proof that the full automated test suite currently passes.

---

## Project Status & Attribution

**Project:** EVENTRIX — AI-Powered Event Planning Platform

**Maintainer:** Anuj Ugale

**Repository:** [github.com/anujugale5889/Eventrix](https://github.com/anujugale5889/Eventrix)

**Status:** Active Development

EVENTRIX explores the use of collaborative AI agents, deterministic financial logic, and simulation-driven risk assessment to make event planning more structured and transparent.

The goal is not just to generate an event checklist, but to challenge the plan before execution.

---

<div align="center">

<br />

<strong>EVENTRIX</strong>

<br />

<sub>Plan Smart. Challenge Everything. Execute Better.</sub>

<br /><br />

<a href="#eventrix">Back to Top</a>

<br /><br />

<sub>© 2026 Anuj Ugale. All rights reserved.</sub>

</div>
