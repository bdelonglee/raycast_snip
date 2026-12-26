// Shared code for the Snip commands.
//
// Snippets live in ~/.config/snippets/snippets_*.md (same files as the `snip`
// terminal picker). Parsing is NOT done here: `snippets.manager.sh --dump`
// returns every snippet in one pass, so both tools always agree on the format.

import { Color, getPreferenceValues, Icon, Image } from "@raycast/api";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

export type Snippet = {
  id: string; // file:line
  file: string; // absolute path
  line: number; // line of the "#### " title
  tag: string; // SYSTEM, GIT, VIM... (upper case)
  title: string; // title without the tag word
  notes: string; // "## " lines, one per line, not copied
  code: string; // what gets pasted / copied
};

// ------------------------------------------------------------------ paths --
export function snippetsDir(): string {
  const { snippetsDir } = getPreferenceValues<Preferences>();
  return (snippetsDir || "~/.config/snippets").replace(/^~(?=\/|$)/, homedir());
}

export function managerPath(dir = snippetsDir()): string {
  return path.join(dir, "snippets.manager.sh");
}

// Rex CLI (not on Raycast's PATH)
export const REX_CLI = path.join(
  homedir(),
  "Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex",
);

// ------------------------------------------------------------------ parse --
export async function loadSnippets(dir = snippetsDir()): Promise<Snippet[]> {
  const { stdout } = await execFileP("/bin/bash", [managerPath(dir), "--dump"], {
    env: { ...process.env, SNIPPETS_DIR: dir },
    maxBuffer: 32 * 1024 * 1024,
  });
  return stdout
    .split("\x1e")
    .filter((r) => r.length > 0)
    .map((rec) => {
      const [file, line, tag, title, notes, code] = rec.split("\x1f");
      return { id: `${file}:${line}`, file, line: Number(line), tag, title, notes, code };
    });
}

// ----------------------------------------------------------------- styles --
// Same colors as the terminal picker (Rose Pine).
type TagStyle = { icon: Icon; color: string; lang: string };
const TAG_STYLES: Record<string, TagStyle> = {
  GIT: { icon: Icon.Code, color: "#eb6f92", lang: "bash" },
  VIM: { icon: Icon.Pencil, color: "#9ccfd8", lang: "vim" },
  SYSTEM: { icon: Icon.Terminal, color: "#f6c177", lang: "bash" },
  FIND: { icon: Icon.MagnifyingGlass, color: "#c4a7e7", lang: "bash" },
  NUKE: { icon: Icon.Video, color: "#ebbcba", lang: "tcl" },
  RV: { icon: Icon.Play, color: "#ebbcba", lang: "bash" },
  VFX: { icon: Icon.Camera, color: "#ebbcba", lang: "bash" },
  SG: { icon: Icon.Cloud, color: "#31748f", lang: "markdown" },
  MGL: { icon: Icon.Building, color: "#31748f", lang: "bash" },
};
const DEFAULT_STYLE: TagStyle = { icon: Icon.Document, color: "#31748f", lang: "bash" };

export function tagStyle(tag: string): TagStyle {
  return TAG_STYLES[tag] ?? DEFAULT_STYLE;
}

export function tagIcon(tag: string): Image.ImageLike {
  const s = tagStyle(tag);
  return { source: s.icon, tintColor: s.color };
}

export function tagColor(tag: string): Color.ColorLike {
  return tagStyle(tag).color;
}

// --------------------------------------------------------------- markdown --
function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>#|])/g, "\\$1");
}

// Detail panel: 1. title  2. notes  3. command
export function snippetMarkdown(s: Snippet): string {
  const parts = [`### ${escapeMarkdown(s.title)}`];
  if (s.notes)
    parts.push(
      s.notes
        .split("\n")
        .map((n) => `> ${escapeMarkdown(n)}`)
        .join("  \n"),
    );
  // A fence longer than any backtick run inside the code (some snippets hold ``` blocks)
  const longest = Math.max(0, ...(s.code.match(/`+/g) ?? []).map((m) => m.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  parts.push(`${fence}${tagStyle(s.tag).lang}\n${s.code || "(empty snippet)"}\n${fence}`);
  return parts.join("\n\n");
}

// ------------------------------------------------------------- new snippet --
export type SnippetFile = { path: string; name: string; defaultTag: string };

// snippets_*.md files of the folder, with the tag their snippets use.
export async function snippetFiles(dir = snippetsDir()): Promise<SnippetFile[]> {
  const names = (await readdir(dir)).filter((n) => n.endsWith(".md")).sort();
  return Promise.all(
    names.map(async (name) => {
      const p = path.join(dir, name);
      const first = (await readFile(p, "utf8")).match(/^#### (\S+)/m);
      const category = name.replace(/^snippets_/, "").replace(/\.md$/, "");
      return { path: p, name, defaultTag: (first?.[1] ?? category).toUpperCase() };
    }),
  );
}

// Append a snippet in the file format: two blank lines before the title,
// "## " notes, then the command. Returns the line of the new title.
export async function appendSnippet(
  file: string,
  tag: string,
  title: string,
  notes: string,
  code: string,
): Promise<number> {
  const current = existsSync(file) ? (await readFile(file, "utf8")).replace(/\s+$/, "") : "";
  const noteLines = notes
    .split("\n")
    .map((n) => n.trim())
    .filter(Boolean)
    .map((n) => `## ${n}`);
  const block = [`#### ${tag.trim().toUpperCase()} ${title.trim()}`, ...noteLines, code.replace(/\s+$/, "")].join("\n");
  const head = current ? `${current}\n\n\n` : "";
  await writeFile(file, `${head}${block}\n`, "utf8");
  return head.split("\n").length;
}
