# Wiki source

This folder is the source of the [WikiHub GitHub Wiki](https://github.com/QuanBlue/wiki-hub/wiki).
The `wiki` workflow (`.github/workflows/wiki.yml`) publishes it to the wiki on every change
merged to `master`; edits made on the wiki's web page are overwritten by the next run.

- One Markdown file per page; the file name is the page name (`Getting-Started.md` becomes
  "Getting Started"). `_Sidebar.md` and `_Footer.md` are shown on every page.
- Images go in `images/` and are linked relatively (`images/screenshot-page.png`).
- Link pages with `[text](Page-Name)`; GitHub Wiki resolves them automatically.

This README is not published to the wiki.
