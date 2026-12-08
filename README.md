# ShipSense — Release Readiness, Blocker Graph & Rovo/MCP Guardian for Jira

**Codegeist 2026 Submission (`Apps for Software Teams` + `Best Agents` / `Best App with Atlassian MCP`)**

ShipSense embeds a real-time, deterministic **7-Point Engineering Release Readiness Engine**, an interactive **Portfolio Release Hub**, a **Rovo AI Guardian Agent**, **Atlassian MCP (`rovo:mcp`) tools**, and **one-click Confluence Release Report publishing** directly inside Jira Cloud.

## What ShipSense Does

1. **Jira Issue Panel (`jira:issuePanel` — `ShipSense Readiness`)**
   - Computes a live **0–100 Ship Readiness Score** (`READY TO SHIP`, `AT RISK`, or `BLOCKED`) directly inside every Jira issue.
   - Evaluates 7 concrete engineering checks from live Jira REST API v3 data:
     - **Assignee & Ownership** (15 pts)
     - **Priority & Triage** (10 pts)
     - **Spec & Acceptance Criteria** (20 pts — parses ADF description & acceptance/verification criteria)
     - **Blocker Dependencies** (20 pts — inspects `issuelinks` for unresolved upstream blockers)
     - **Subtask Completion** (15 pts — ratio of completed subtasks)
     - **Comment Risk Scan** (10 pts — detects regression, hotfix, revert, outage, or blocker signals in comments)
     - **Activity Freshness** (10 pts — flags stale non-done issues)
   - **One-Click Jira Actions:**
     - **Post Readiness Checklist:** Writes a formatted Atlassian Document Format (ADF) audit checklist comment directly onto the issue.
     - **Sync Label:** Applies `shipsense-ready`, `shipsense-risk`, or `shipsense-blocked`.

2. **Jira Global Page (`jira:globalPage` — `ShipSense Release Hub`)**
   - Portfolio-wide release dashboard across all Jira projects (or filtered by project).
   - KPI summary cards (`Portfolio Readiness`, `Ready to Ship`, `At Risk`, `Blocked Issues & Blocker Links`).
   - Tabbed drill-down (`All Audited Issues`, `Blocked & At Risk`, `Confluence & Rovo / MCP`).
   - **One-Click Confluence Release Report:** Publishes a live formatted release readiness table directly into any selected Confluence Cloud space via `/wiki/api/v2/pages`.

3. **Rovo Agent & Atlassian MCP (`rovo:agent`, `action`, `rovo:mcp`)**
   - **`ShipSense Release Guardian`** Rovo Agent with 3 live actions:
     - `evaluate-issue-readiness`
     - `audit-project-readiness`
     - `post-readiness-checklist`
   - **`ShipSense MCP Tools`** (`rovo:mcp`) exposing `evaluate-issue-readiness` and `audit-project-readiness` to Rovo Studio and external MCP-compatible AI clients.

## Tech Stack
- **Platform:** Atlassian Forge (`nodejs24.x`, UI Kit 2 / `@forge/react` `^12.0.0`, `@forge/bridge`, `@forge/resolver`, `@forge/api`)
- **APIs:** Jira Cloud REST API v3 (`/rest/api/3/issue`, `/rest/api/3/search/jql`, `/rest/api/3/project/search`), Confluence Cloud REST API v2 (`/wiki/api/v2/spaces`, `/wiki/api/v2/pages`)

## Setup & Deploy
```bash
forge lint
forge deploy -e production
forge install -e production -s <your-site>.atlassian.net -p jira
forge install -e production -s <your-site>.atlassian.net -p confluence
```
