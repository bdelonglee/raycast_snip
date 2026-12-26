# Snip for Raycast

Raycast version of the `snip` terminal picker: search the shell snippets kept in
`~/.config/snippets/snippets_*.md`, preview them, paste them into any app.

## Commands

**Search Snippets**

| Key | Action |
|---|---|
| `⏎` | Paste the command into the frontmost app |
| `⌘⏎` | Copy it |
| `⌘E` | Edit in Neovim: new pane split right of the pane focused in Rex, at the snippet's line (the pane closes when Neovim quits) |
| `⌘N` | New snippet (form) |
| `⌘R` | Reload |
| `⌘⇧F` | Show the file in Finder |

The detail panel shows the title, the `##` notes and the command. The dropdown
filters by tag (SYSTEM, GIT, VIM, VFX...).

**New Snippet**: form (file, tag, title, notes, command) that appends a snippet
in the file format.

## How it works

Parsing is not done here: `snippets.manager.sh --dump` (in the snippets repo)
returns every snippet in one pass, so this extension and the terminal picker
always read the files the same way.

The snippets folder is a preference (default `~/.config/snippets`).

## Development

```sh
npm install
npm run dev     # build and load into Raycast (stays installed after Ctrl-C)
npm run lint
```

Requires Node 22+ and the snippets repo (`snippets.manager.sh` with `--dump`).
