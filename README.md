# DClub Antigravity Production Skill Pack

## Install
Copy the `.agents/` directory and `AGENTS.md` into the **root of the DClub repository**. Merge with existing files; do not overwrite existing AGENTS.md/rules/skills blindly.

Expected:
```text
dclub/
├── AGENTS.md
├── .agents/
│   └── skills/
│       └── dclub-production-engineer/
│           └── SKILL.md
└── docs/
    └── engineering/
        ├── PROJECT_MAP_TEMPLATE.md
        ├── AUDIT_TEMPLATE.md
        ├── RELEASE_CHECKLIST.md
        └── WORKING_AGREEMENT.md
```

Antigravity discovers workspace skills in `.agents/skills/<skill-folder>/SKILL.md`; workspace rules include `AGENTS.md`. See official docs:
- https://antigravity.google/docs/skills
- https://antigravity.google/docs/rules/

## Activate
Restart/reload Antigravity or refresh skills if needed. Invoke:
- `/dclub-production-engineer`
- Or ask: “Use the DClub Production Engineer skill in AUDIT mode…”

## Important
This is a disciplined operating protocol, not an autonomous background daemon. The agent uses it when a task/session invokes or matches it. It cannot continuously monitor your repo while no agent is running, guarantee perfect memory, or guarantee zero bugs.

## Archive safety warning
If the provided project archive contains tracked `.env` files with real credentials, treat them as compromised:
1. Revoke/rotate PhonePe, Shiprocket, Fast2SMS, database, JWT/session, Cloudflare and any other exposed credentials.
2. Remove secret files from Git tracking and history; `.gitignore` alone does not erase historical commits.
3. Replace with `.env.example` containing names and placeholder values only.
4. Never send production secrets or customer data to an AI agent.
