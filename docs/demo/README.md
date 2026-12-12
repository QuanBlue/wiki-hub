# WikiHub — Demo & Screenshots

A closer look at WikiHub than the [main README](../../README.md#-demo) has room
for. Every image below is a real, unedited capture of a running local
instance — nothing here is a mockup.

The captures were taken in a throwaway space, **Product Engineering** (`DEMO`),
signed in as the seeded administrator, in light mode and English. On
**3 November 2026** these were retaken against the current interface: the
editing and search GIFs, and the page, code block, search, drafts,
permissions, Help centre, backup and theme screenshots. The other images
(sign-in, the *Go to* and Help search captures, language switching, the phone
GIF and the like/pin GIF) are from 18 October 2026 and show the interface as
it was then. The seasonal-effects, festival, welcome-effect, status, sign-in
settings and announcement captures were taken on **21 November 2026** on a local test instance,
with the Valentine's Day pack live. On **11 December 2026**, the real-time
collaborative editing and team messaging screenshots were captured from a standalone
production build with an isolated 3-member workspace (`ENG`).

Nothing is edited except what is hidden at capture time: the Next.js
development badge (not part of the product) and, on the test instance, a
system-announcement banner and the *Related pages* block, which lists pages
from other spaces. Search terms were chosen so that only the demo space's pages
come back.

- [Signing in](#signing-in)
- [Editing a page](#editing-a-page)
- [A page, rendered](#a-page-rendered)
- [Real-time collaborative editing](#real-time-collaborative-editing)
- [Real-time team messaging](#real-time-team-messaging)
- [Code blocks](#code-blocks)
- [Global search, shortcuts & commands](#global-search-shortcuts--commands)
- [Likes, pins & saved-for-later](#likes-pins--saved-for-later)
- [Drafts & recovery](#drafts--recovery)
- [Permissions & access control](#permissions--access-control)
- [Help centre](#help-centre)
- [Backup & migration](#backup--migration)
- [Theme & branding](#theme--branding)
- [Seasonal effects & festivals](#seasonal-effects--festivals)
- [Welcome effects & personal status](#welcome-effects--personal-status)
- [Customising the sign-in page](#customising-the-sign-in-page)
- [System announcements](#system-announcements)
- [Language switching](#language-switching)
- [Small screens](#small-screens)
- [AI features](#ai-features)

## Signing in

<img src="assets/screenshot-login.png" alt="The WikiHub sign-in screen: a brand-blue cover with the headline, a capture of a WikiHub page, and three features; the sign-in form on the right" width="720">

The sign-in screen is in two halves. The cover on the left is in the
workspace's brand colour. It holds the headline, a capture of a real WikiHub
page (the same one shown under [A page, rendered](#a-page-rendered)), and three
features: *Ask your wiki*, *Organised in spaces*, *Control and history*. On a
short window the cover drops the least important text rather than scrolling,
and on a phone only the form is shown.

The form takes a username or an e-mail. **Contact an administrator** opens a
request form for people who cannot sign in. The colour and logo follow
**Administration → Settings → Theme & Branding** (see
[Theme & branding](#theme--branding)); this is the default WikiHub Blue.

## Editing a page

<img src="assets/demo-editor.gif" alt="Signing in, landing in the Product Engineering space, opening Getting Started from the page tree, choosing Edit then Normal editor, typing /callout, picking Callout: Tip, typing into it, and saving" width="720">

The full path, start to finish: open **Onboarding checklist** from the **page tree** →
**Edit ▾ → Normal editor** → at the end of the page type `/callout` to open the
slash-command menu, pick **Callout: Tip**, and type into it → **Save**. The
toast in the last frame is the real save confirmation.

The **Edit ▾** menu also opens the page as **Markdown source** or **HTML
source**. While editing, the bar above the page has **Live preview**,
**Auto-save on** (the draft is kept on the server as you type), **Save draft**,
**Save** (marked `*` while there are unsaved changes) and **Cancel**. The same
`/` menu inserts headings, tables, code blocks, images, to-do lists, toggles,
dividers, and links to other pages. The in-app **Help** centre has the full
command reference.

## A page, rendered

<img src="assets/screenshot-page.png" alt="The Getting Started page: headings, a quote, a bulleted list and a table, with the space's page tree on the left and the page actions above the title" width="720">

A typical page: headings, a blockquote-style callout, a bulleted list, and a
data table, all in the same document. Above the title sit the page actions:
**Create**, **Edit ▾**, **TL;DR** (an AI summary of the page),
**Save for later**, **Pin page**, **Share** and **⋯** for the rest (move,
history, access, labels, attachments, export, delete). Under the title are who
created and last changed it, and its labels. The foot of the page holds
reactions and comments.

The space's own sidebar shows its identity and its **page tree**. Pages can be
nested arbitrarily deep and moved anywhere, including into another space. The
padlock beside the breadcrumb says the space is Restricted.

The top bar is the same on every screen: the sidebar toggle, the logo,
**Search** (`Ctrl`+`K`), then **Help**, **Notifications** (with an unread
count), **Theme** (light/dark), **Language** (`EN`/`VI`) and the account menu.
When an administrator has set up the AI assistant, a chat button also appears
there.

## Real-time collaborative editing

<img src="assets/screenshot-collab.png" alt="Real-time collaborative editing on Q4 Release Runbook with live colour-coded cursor for Linh Pham, separate Editing and Viewing presence badges, green Synced status, Discard my edits, and Publish button" width="720">

Joining a page in **Edit ▾ → Normal editor** connects via WebSockets to a shared
Yjs CRDT session (`pycrdt`). Multiple teammates edit the title and rich-text body
concurrently while readers continue seeing the latest published revision. Separate
**Editing** and **Viewing** presence badges keep active co-editors distinct from
passive readers, each peer gets a persistent colour-coded cursor and name pill
with one-click **Jump to cursor**, and **Discard my edits** reverts only your
unpublished changes in the session while notifying peers. Clicking **Publish**
creates one immutable snapshot crediting all contributors since the last publish
as co-authors without removing active editors.

## Real-time team messaging

<img src="assets/screenshot-messages.png" alt="Full 3-card /messages workspace with the Ocean theme applied across header, canvas, bubbles and composer bar alongside a neutral right info panel with single-row Media, Files and Links tabs, shared Wiki page card, code block, and live poll" width="720">

WikiHub's built-in real-time chat runs in the top-bar Messenger popover,
floating mini dock, and the 3-card `/messages` workspace. Teammates can create
1-on-1 or group conversations, inspect live presence dots, format messages with
Markdown and syntax-highlighted code blocks, edit recent messages within 5 minutes
using `ArrowUp`, mention individuals or groups (`@all` / `@everyone`), and browse
shared content in the neutral 3-tab `Media` / `Files` / `Links` info panel.
Sharing a Wiki page internally also delivers an automatic direct message with a
permission-checked Wiki card (with an in-chat **Quick View** modal), alongside
a searchable categorized emoji picker, live single- or multi-choice polls, and
26 synced conversation themes across 4 categories with modal live preview and a
themed composer bar.

## Code blocks

<img src="assets/screenshot-architecture.png" alt="The Architecture overview page with a numbered list and a Python code block with syntax highlighting, line numbers and a language label" width="720">

Code blocks get syntax highlighting, line numbers, a language label, and a
one-click copy button. That suits runbooks, architecture notes, and anything
else that mixes prose with real code or config.

## Global search, shortcuts & commands

<img src="assets/demo-search.gif" alt="Opening search with Ctrl+K, searching for onboarding, typing keyboard shortcuts to get a Go to shortcut, typing : to list commands, then :help change password to search the Help guides" width="720">

`Ctrl`/`⌘`+`K` from anywhere in the app opens one search box that does three
things.

**Find spaces and pages.** It matches space names, keys and descriptions, and
page titles and content. The matched words are highlighted, and only results
the signed-in user may see are listed. Accents are optional (`tai khoan` finds
*tài khoản*), and common English/Vietnamese pairs count as the same word.

<img src="assets/screenshot-search.png" alt="Search for onboarding: one space and three pages from the demo space, with the matched word highlighted" width="720">

**Go to a place in the app.** The words people use for a task bring up a
**Go to** section above the results: *change password* or *đổi mật khẩu* opens
the password form in your account, *manage users* opens Administration →
Users, *keyboard shortcuts* opens the shortcut settings. Administration
shortcuts appear only for accounts that may open them.

<img src="assets/screenshot-search-goto.png" alt="Search for keyboard shortcuts: a Go to section with a single Keyboard shortcuts entry" width="720">

**Run a command.** Starting with `:` turns the box into a command list, and the
wiki is not searched:

| Command | What it does |
| --- | --- |
| `:help` | Open the Help centre; `:help <words>` searches the Help guides |
| `:account`, `:password`, `:security`, `:sessions`, `:shortcuts` | Open that part of your account (`:password` opens the form directly) |
| `:home`, `:spaces`, `:recent`, `:favorites`, `:saved`, `:issues`, `:contact` | Open that page |
| `:chat` | Open the AI chat panel |
| `:ask <question>` | Ask the AI and read the answer in the search box |
| `:users`, `:groups`, `:manage-spaces`, `:manage-issues`, `:stats`, `:server`, `:settings`, `:backup`, `:storage`, `:mail`, `:ai` | Administration pages, for those who may open them |

The first letters are enough (`:he` finds `:help`). `:chat` and `:ask` stay in
the list while the AI assistant is off, greyed out and marked as turned off.

<img src="assets/screenshot-search-help.png" alt="Search for :help change password: the Help command, then Help guides led by Profile, Password Security and Active Sessions" width="720">

With an AI endpoint configured, the box also offers **Ask AI** for any question
(`Ctrl`+`Enter`). See [AI features](#ai-features).

## Likes, pins & saved-for-later

<img src="assets/demo-knowledge.gif" alt="Liking the Architecture overview page, saving it for later with a confirmation toast, and pinning it" width="720">

Three lightweight, independent ways to keep track of pages that matter:

- **Like** (the thumb at the foot of the page) flags a page as useful. The count
  is visible to everyone, and clicking it shows who liked it.
- **Save for later** bookmarks a page for yourself. Everything you've saved is
  listed at `/saved`. This one lives in your browser, not your account.
- **Pin page** adds it to **Pinned pages** in the main sidebar, one click away
  from anywhere. **Manage sidebar** chooses which pins and favourite spaces show
  there.

## Drafts & recovery

<img src="assets/screenshot-draft.png" alt="The Onboarding checklist page with a Draft not released banner offering Open editor or Discard draft" width="720">

Publishing a page and merely having unsaved changes are two different things.
While editing, an auto-saved draft is kept on the server separately from the
published content. If you navigate away or close the tab before hitting
**Save**, coming back to the page shows this banner, with the date the draft
was last saved, instead of silently losing the edit. **Open editor** resumes
exactly where you left off; **Discard draft** throws it away and keeps the
page as published. If the page has changed since the draft began, the banner
says so.

## Permissions & access control

<img src="assets/screenshot-permissions.png" alt="The Page access dialog for Architecture overview: the Inherit permissions from parent page switch, General access set to Open, an empty group table, and a user table listing the administrator with View and Edit" width="720">

Access can be scoped at the space level or narrowed further on a single page.
**⋯ → Page access** starts with **Inherit permissions from parent page**: on,
the page follows its parent, unless you give it its own list. Below it,
**General access** (Open or Restricted) and exactly which groups and users can
view or edit *this* page. Restricted starts from an
empty allow-list you build up by adding specific people or groups, and View
and Edit restrictions inherit down to child pages. **Reset to default** clears
the page's own allow-list or blocks, after a confirmation. The demo space is Restricted with no groups, so
only its owner is listed here.

The same model applies at the space level, with the full permission set
(`View`, `Add/Edit`, `Delete`, `Delete own`, `Restrictions`, `Move`, `Admin`).
It lives under the space's **Edit** (bottom of its sidebar) or
**Administration → Spaces**, which also has an **Effective permissions**
checker. It resolves exactly what any one person can do without
cross-referencing groups by hand. The foot of every page says how many users
and groups can actually read it.

## Help centre

<img src="assets/screenshot-help.png" alt="The Help centre: How can we help, a search box with an Ask AI button, suggested questions, and Start here guides" width="720">

`/help` (the book icon in the top bar, or `:help`) holds the user guide, in
English and Vietnamese. The search box lists matching guides as you type, in
either language and with accents optional. With the AI assistant on,
**Ask AI** answers a whole question from the guides and names the ones to
open; with it off, the button is disabled. **Start here** lists the guides most
people need first, then **Browse by topic** groups the rest. Each guide has its
own page with a navigation of every topic and *Previous* / *Next*.

## Backup & migration

<img src="assets/screenshot-backup.png" alt="Administration, Backup and migration: Export WikiHub Backup, Export Confluence Backup marked coming soon, and the Automatic backups schedule" width="720">

**Export / Backup** offers two formats side by side. A native **WikiHub
Backup** `.zip` restores WikiHub itself. A **Confluence Backup** XML archive
hands content off to a Confluence Data Center instance (one-way; it cannot
restore WikiHub). That export is switched off for now and marked
*Coming soon*. Below them, **Automatic backups** runs a recurring WikiHub
backup on a schedule (every *n* days at a start time and time zone, keeping a
set number), with **Run now**, **Run history** and an on/off switch.
**Import / Restore** restores a WikiHub backup or imports a Confluence export
with a live progress report.

## Theme & branding

<img src="assets/screenshot-theme.png" alt="Administration, Instance settings, Theme and Branding: brand colour presets, a custom hex colour, and logo icon presets" width="720">

**Administration → Settings → Theme & Branding**: pick a curated colour palette
or a custom hex colour, choose a logo preset or upload your own image or SVG,
and pick the default page typeface. **Preview Theme** shows the result before
**Save Theme** applies it to the whole workspace. A value marked *Inherited
from environment* comes from the server's configuration until it is changed
here. The other sections are **General & Sessions**, **Sidebar access** and
**System Announcement** (a scheduled banner for everyone).

## Seasonal effects & festivals

<img src="assets/screenshot-seasonal.png" alt="Administration, Settings, Seasonal effects: a Showing now box with Off, Automatic schedule and Manual override, and a grid of effect packs such as Christmas, Lunar New Year, Halloween and Valentine's Day marked Live" width="720">

**Administration → Settings → Seasonal Effects** dresses WikiHub for the
occasion. Choose *Off*, *Automatic schedule* (switches on by date from an
editable calendar of 35+ Vietnamese and international holidays, solar and lunar)
or *Manual override* (click a pack to keep it on). There is no Save button:
every change applies as you make it.

<img src="assets/screenshot-seasonal-preview.png" alt="The Preview window: a scaled copy of the Home page with the Valentine's Day pack, with tabs for In the app and Sign-in page and a Play welcome effect button" width="720">

**Preview** opens a scaled copy of Home, with every effect of the pack, without
saving anything; its second tab shows the sign-in page.

<img src="assets/screenshot-festival-home.png" alt="Home during Valentine's Day: a lace edge and a greeting on the top bar, falling hearts, and Hubby the owl with a speech bubble beside the profile card" width="720">

While a pack is live, every return to **Home** plays its festival scene: here
Hubby, the WikiHub owl, dressed for Valentine's Day, with a festive greeting.
**Skip** stops it for the session. The top bar carries a line-art edge and the
holiday greeting, and a glow sweeps across it while you move between pages.

<img src="assets/screenshot-login-festival.png" alt="The sign-in page with a Valentine's Day greeting above the card, a lace band, and a scene along the foot of the blue brand panel" width="720">

The sign-in page wears the same pack before anyone signs in.

## Welcome effects & personal status

<img src="assets/screenshot-welcome-effect.png" alt="The Guest welcome effect dialog: a None option and cards for Phoenix, Hacker, Admin, Aurora, Sakura, Fireworks, Ocean, Neon and more, each with a play button" width="720">

The palette button over the cover on your own Home (or **Welcome effect** in
**Edit profile**) opens 26 themes in four groups: Classic, Games, Adventure and
Styles. The chosen one plays for about five seconds when someone visits your
profile.

<img src="assets/screenshot-welcome-preview.png" alt="Home preview - Sakura: a mock Home with falling petals and Hubby the owl wearing a flower, with Replay welcome and Use this theme buttons" width="720">

The play button on a card previews it in a mock Home; **Use this theme** picks
and saves it. An optional greeting becomes Hubby's speech bubble.

<img src="assets/screenshot-status.png" alt="The Set a status dialog: an icon button, a What's happening box with a 140 character counter, a Clear status after list and presets such as Free to chat and Travelling" width="720">

**Set status** in the account menu (or on your profile) shares an icon and up to
140 characters, from a preset or your own words, with the workspace. It clears
itself after 1 hour, 4 hours, 24 hours or 7 days, or never.

## Customising the sign-in page

<img src="assets/screenshot-signin-settings.png" alt="Administration, Settings, Sign-in page: English and Tieng Viet tabs, text fields for the headline and description, feature blurbs, and a live preview of the panel" width="720">

**Settings → Sign-in page** edits the left panel of the sign-in screen
(headline, description, three feature blurbs, footer and illustration)
separately for English and Tiếng Việt, with a live preview as you type.

## System announcements

<img src="assets/screenshot-announcement.png" alt="Administration, Settings, System Announcement: a live banner preview, a banner tone of Information, Warning, Critical or Completed, a rich-text message and a display schedule, with the banner already showing above the page" width="720">

**Settings → System Announcement** pins a banner above every signed-in page: a
title, a rich-text message, a tone (*Information*, *Warning*, *Critical* or
*Completed*), a schedule from one hour to no expiry, and whether each person can
dismiss it. A live preview shows exactly what people will see.

## Language switching

<img src="assets/screenshot-language.png" alt="The language menu in the top bar, open, with English checked and Tiếng Việt" width="460">

The **EN**/**VI** button in the top bar switches the whole interface between
English and Vietnamese. Every label, button, toast, and validation message
comes from the same translation dictionary, so nothing is left half-translated.
The choice is per-browser (cookie + `localStorage`, no account setting or
server round-trip) and applies instantly, without a page reload. Anything
mid-edit in the page editor survives the switch untouched.

## Small screens

<img src="assets/demo-mobile.gif" alt="At phone width: signing in, opening the page tree drawer and choosing Onboarding checklist, then Edit and Normal editor, typing /callout, picking Callout: Tip, typing into it, and saving" width="300">

The same sign-in → space → page → edit → save flow at a real phone width
(360×780, Playwright's *Galaxy S24* preset) rather than a scaled-down desktop
layout, now with the callout from the `/` menu as well. The sign-in cover is
left out, and the editor's toolbar keeps the basic formatting buttons and puts
the rest behind **⋯**.

- **Page tree drawer.** A space's page tree is hidden behind the top bar's
  sidebar button; it slides in over the page, and puts itself away when you
  choose a page, press `Esc`, or tap outside it.
- **A top bar that fits.** Below 640px the site name and the search field give
  way to the logo and one search button, the language button shows only its
  icon, and below 400px the Help button moves into the account menu, so
  the avatar is no longer cut off at the edge.

## AI features

The AI assistant is optional and uses an OpenAI-compatible endpoint that an
administrator connects under **Administration → AI assistant**. The instance
these captures came from has no endpoint connected, so there are no captures of
AI answers here; showing invented ones would defeat the point of this page.
Without an endpoint every AI control stays visible and says it is not set up,
which is what the greyed **Ask AI** button in the [Help centre](#help-centre)
shows.

What the assistant does is described in the
[main README](../../README.md#-key-features) and in the in-app Help centre:
TL;DR summaries, *Create page with AI*, explaining and translating a
selection, writing in the editor, labels and related pages, **Ask AI** from
search, the chat panel (which knows your account and the Help guides, and can
carry out confirmed actions), optional web search, and semantic search.

---

Want to try it yourself? The [main README](../../README.md#-getting-started)
has the two-command Docker Compose quick start.
