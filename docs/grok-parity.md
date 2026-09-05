# Grok Bot parity map

Rakazo implements the public Grok Bot product concepts with local-first, provider-neutral
primitives. This is an implementation map, not a copy of Grok Bot source code.

| Product concept | Rakazo implementation |
| --- | --- |
| Persistent named bots | Bots, durable threads, memory, routines, and per-bot model overrides |
| Agent computer | Team or dedicated computers through Docker, E2B, Daytona, Box, or trusted local mode |
| Browser, terminal, files, and apps | Computer tools, artifacts, MCP, Composio, Pipedream, Treg, and OpenAPI connectors |
| Reusable skills | Shared SKILL.md agent skills, taught-by-demonstration skills, and slash-command picker |
| Goal and plan workflows | Agent tree overlay, coordinator prompts, saved milestones, Goal planning, and Plan execution skills |
| Routines | Cron, one-shot, webhook, test-run, and run-history APIs |
| Multi-agent collaboration | Groups, peer messaging, handoffs, short-lived subagents, and durable parent-child trees |
| Long-term memory | Markdown memory plus optional semantic provider with isolated/shared scopes |
| Human approvals | Approval rules, persisted external effects, replay-safe resumes, and takeover prompts |
| Results and notifications | Durable artifacts, browser notifications, Expo push, and messaging adapters |
| Mobile and desktop access | Expo and Electron clients against the same API |

The one intentional deployment difference is infrastructure: Vercel hosts the web shell and
same-origin proxy, while the API, worker, database, and computer provider run on a persistent host.
See [Vercel deployment](./vercel.md) or [self-hosting](./self-host.md).
