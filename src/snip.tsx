// "Search Snippets": the Raycast version of the `snip` terminal picker.
//
//   Enter          paste the command into the frontmost app
//   Cmd-Enter      copy it
//   Cmd-E          edit in Neovim (new Rex window, at the snippet's line)
//   Cmd-N          new snippet (form), Cmd-R reload
//   Tag dropdown   filter by tag (SYSTEM, GIT, VIM, VFX...)

import { Action, ActionPanel, closeMainWindow, Icon, Keyboard, List, open } from "@raycast/api";
import { showFailureToast, useCachedPromise } from "@raycast/utils";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { useState } from "react";
import { loadSnippets, REX_CLI, Snippet, snippetMarkdown, snippetsDir, tagColor, tagIcon } from "./lib";
import { SnippetForm } from "./snippet-form";

export default function Command() {
  const {
    data: snippets = [],
    isLoading,
    revalidate,
  } = useCachedPromise(loadSnippets, [snippetsDir()], {
    onError: (error) => {
      showFailureToast(error, { title: "Could not read the snippets" });
    },
  });
  const [tagFilter, setTagFilter] = useState<string>("all");

  const tags = [...new Set(snippets.map((s) => s.tag))].sort();
  const visible = tagFilter === "all" ? snippets : snippets.filter((s) => s.tag === tagFilter);

  return (
    <List
      isLoading={isLoading}
      isShowingDetail
      searchBarPlaceholder="Search snippets..."
      searchBarAccessory={
        <List.Dropdown tooltip="Filter by tag" storeValue onChange={setTagFilter}>
          <List.Dropdown.Item title={`All tags (${snippets.length})`} value="all" icon={Icon.List} />
          {tags.map((tag) => (
            <List.Dropdown.Item
              key={tag}
              title={`${tag} (${snippets.filter((s) => s.tag === tag).length})`}
              value={tag}
              icon={tagIcon(tag)}
            />
          ))}
        </List.Dropdown>
      }
    >
      {visible.map((s) => (
        <List.Item
          key={s.id}
          id={s.id}
          title={s.title}
          icon={tagIcon(s.tag)}
          keywords={[s.tag, ...s.notes.split(/\s+/).filter(Boolean)]}
          accessories={[{ tag: { value: s.tag, color: tagColor(s.tag) } }]}
          detail={
            <List.Item.Detail
              markdown={snippetMarkdown(s)}
              metadata={
                <List.Item.Detail.Metadata>
                  <List.Item.Detail.Metadata.Label title="File" text={`${path.basename(s.file)}:${s.line}`} />
                </List.Item.Detail.Metadata>
              }
            />
          }
          actions={<SnippetActions snippet={s} onChange={revalidate} />}
        />
      ))}
    </List>
  );
}

function SnippetActions(props: { snippet: Snippet; onChange: () => void }) {
  const s = props.snippet;
  return (
    <ActionPanel title={s.title}>
      <ActionPanel.Section>
        <Action.Paste title="Paste Command" content={s.code} />
        <Action.CopyToClipboard title="Copy Command" content={s.code} />
      </ActionPanel.Section>
      <ActionPanel.Section>
        <Action
          title="Edit in Neovim"
          icon={Icon.Pencil}
          shortcut={Keyboard.Shortcut.Common.Edit}
          onAction={() => editInNeovim(s)}
        />
        <Action.Push
          title="New Snippet"
          icon={Icon.Plus}
          shortcut={Keyboard.Shortcut.Common.New}
          target={<SnippetForm defaultFile={s.file} onCreated={props.onChange} />}
        />
        <Action
          title="Reload Snippets"
          icon={Icon.ArrowClockwise}
          shortcut={Keyboard.Shortcut.Common.Refresh}
          onAction={props.onChange}
        />
        <Action.ShowInFinder path={s.file} shortcut={{ modifiers: ["cmd", "shift"], key: "f" }} />
      </ActionPanel.Section>
    </ActionPanel>
  );
}

// Cmd-E: open the snippet in Neovim, in a new pane split to the right of the
// pane focused in the Rex app (whatever session it shows), at the title line.
// `rex run` can't be used from Raycast: outside a Rex pane it can't tell which
// session to use. So: ask the Rex app to split its focused pane (pane.split),
// find the one new pane, then start Neovim in it. `exec` closes the pane when
// Neovim quits; the leading space keeps the command out of the shell history.
// Without the Rex CLI or app, fall back to the default app for .md files.
async function editInNeovim(s: Snippet) {
  try {
    if (!existsSync(REX_CLI)) return await open(s.file);
    const client = await rexAppClient();
    if (!client) return await open(s.file);

    const before = await rexBlockIds();
    await rex("-C", client, "do", "pane.split", "direction=right");
    let pane: string | undefined;
    for (let i = 0; i < 20 && !pane; i++) {
      pane = [...(await rexBlockIds())].find((id) => !before.has(id));
      if (!pane) await new Promise((r) => setTimeout(r, 100));
    }
    if (!pane) throw new Error("The new Rex pane did not show up");

    await rex("send", "-b", pane, ` exec nvim +${s.line} ${shellQuote(s.file)}`);
    await rex("send-key", "-b", pane, "enter");
    await open("/Applications/Rex.app");
    await closeMainWindow();
  } catch (error) {
    await showFailureToast(error, { title: "Could not open Neovim in Rex" });
  }
}

function rex(...args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile(REX_CLI, args, (error: Error | null, stdout: string) => (error ? reject(error) : resolve(stdout))),
  );
}

// Id of the connected Rex app (kind "app"), if any.
async function rexAppClient(): Promise<string | undefined> {
  const list = JSON.parse(await rex("client", "ls", "--json"));
  const clients: { client_id: string; info?: { kind?: string } }[] = Array.isArray(list) ? list : (list.clients ?? []);
  return clients.find((c) => c.info?.kind === "app")?.client_id;
}

// Short ids of every pane in every session (`rex block ls --all`, ID column
// found from the header, so session names with spaces don't matter).
async function rexBlockIds(): Promise<Set<string>> {
  const [header, ...rows] = (await rex("block", "ls", "--all")).split("\n");
  const col = header.search(/\bID\b/);
  return new Set(rows.map((r) => r.slice(col).split(/\s+/)[0]).filter(Boolean));
}

function shellQuote(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`;
}
