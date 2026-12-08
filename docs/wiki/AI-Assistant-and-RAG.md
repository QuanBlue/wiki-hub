# AI Assistant and RAG

> Optional OpenAI-compatible AI assistant, hybrid semantic search (`pgvector`), self-hosted Ollama, and knowledge graph retrieval.

**On this page:** [How Retrieval Works](#how-retrieval-works) · [User Features](#user-features) · [Setting Up Providers & Ollama](#setting-up-providers--ollama) · [Web Search & Privacy](#web-search--privacy) · [Document Import Review & Translation](#document-import-review--translation)

WikiHub's AI features are completely optional. When no AI connection is configured, zero model calls occur and background indexing stays idle.

## How Retrieval Works

Full architecture notes live in [`docs/knowledge-graph-and-rag.md`](https://github.com/QuanBlue/wiki-hub/blob/master/docs/knowledge-graph-and-rag.md).

```text
Question
  ├─▶ Keyword search   (PostgreSQL tsvector + wh_unaccent + EN/VI synonyms + attachment texts)
  ├─▶ Semantic search  (pgvector cosine similarity on page_chunks, optional)
  └─▶ Named space rank (questions mentioning a space key or name)
        │
        ▼ Reciprocal Rank Fusion + Permission check (can_view_page)
  Top unique pages (skipping duplicate copies)
        │
        ▼ Knowledge graph expansion (links, tags, hierarchy, similarity)
  Passages + attached file excerpts under character budget
        │
        ▼ Chat / Answer model
  Cited answer with numbered links to source pages
```

- **Permission-checked**: Every retrieved page, attached file, and knowledge graph neighbor is checked with `PermissionService.can_view_page` for the current user.
- **Reasoning mode**: Questions that ask to count, compare, sum, or apply rules automatically expand the passage budget and match table rows accurately across documents and spreadsheets.
- **Attached files**: Worker cron `extract_attachment_texts` extracts readable text from attached Word, Excel, PDF, HTML, and plain text files into `attachment_texts` so search and AI can cite them.

## User Features

- **Ask AI from Search** (`Ctrl`/`⌘`+`K` → *Ask AI* or `Ctrl`+`Enter`): Grounded answers with clickable citations; secrets and tokens are redacted to `[hidden]`. Repeated identical questions while pages are unchanged reuse the cached answer.
- **AI Chat Panel** (sparkle icon in top bar or `:chat`): Streaming multi-turn panel with resizable width, multiple saved chats, search across chats, answer *Detail* levels (*Brief*, *Balanced*, *Detailed*), and confirmation-gated workspace actions (*Confirm and run*). Chat histories are stored encrypted in the user's browser using a per-user derived key (`WIKIHUB_CHAT_STORAGE_KEY`).
- **TL;DR Summaries**: One-click page summary in the page's language or translated to English/Vietnamese.
- **Create Page with AI**: Describe a topic; WikiHub searches related pages, asks clarifying multiple-choice questions, and drafts a page marked *AI-written* for review before saving.
- **In-Editor Assistance**: Press `Ctrl`+`Space` on an empty line to generate content, or select text to rewrite, fix grammar, continue, explain, or translate.

## Setting Up Providers & Ollama

System administrators configure AI under **Administration → AI assistant**:

1. **Key management**: Add one or more OpenAI-compatible endpoints (base URL, API key, model name) and select the active connection. Keys are stored encrypted and excluded from backups.
2. **Semantic search**: Choose the active chat endpoint, a separate embedding endpoint, or **Self-hosted Ollama** (managed by `ollama-controller` in Docker Compose). Pick an embedding model (default `bge-m3`, 1024 dimensions) and tune batch size, timeouts, and similarity thresholds.
3. **Skill management**: Inspect or customize the system instructions for each AI capability, with one-click reset.

<p align="center">
<img src="images/screenshot-help.png" alt="Help centre with Ask AI" width="720"><br>
<em>The Help centre answers "how do I..." questions directly from the built-in EN/VI guides.</em>
</p>

## Web Search & Privacy

Under **Administration → AI assistant → Web search** (disabled by default):
- Administrators can enable optional internet fallback via the AI gateway, Tavily, Brave Search, or Serper.
- Questions about internal systems, accounts, or people stay strictly inside WikiHub.
- Only a sanitized short query stripped of emails, IP addresses, and internal hostnames leaves WikiHub when falling back to public web search.

## Document Import Review & Translation

When importing Word, PDF, or HTML files via **⋯ → Import from file...**:
- **Review with AI after importing** compares each converted page against the source file to repair missing headings, nested lists, broken tables, and repeated headers/footers.
- **Translate with AI** translates paragraphs into English or Tiếng Việt while preserving formatting, links, images, and code blocks. Both keep the original converted import in page revision history.

---

<div align="center">

[← Configuration](Configuration) &nbsp;|&nbsp; [Admin Console →](Admin-Console)

</div>
