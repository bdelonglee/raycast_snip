// Form to add a snippet to one of the snippet files.
// Used by the "New Snippet" command and by Cmd-N in "Search Snippets".

import { Action, ActionPanel, Form, showToast, Toast, useNavigation } from "@raycast/api";
import { showFailureToast, useCachedPromise } from "@raycast/utils";
import { useEffect, useState } from "react";
import { appendSnippet, snippetFiles } from "./lib";

type Values = { file: string; tag: string; title: string; notes: string; code: string };

export function SnippetForm(props: { defaultFile?: string; onCreated?: () => void }) {
  const { pop } = useNavigation();
  const { data: files = [], isLoading } = useCachedPromise(snippetFiles);
  const [file, setFile] = useState<string>(props.defaultFile ?? "");
  const [tag, setTag] = useState<string>("");
  const [titleError, setTitleError] = useState<string | undefined>();
  const [codeError, setCodeError] = useState<string | undefined>();

  // Default file: the one given, else snippets_system.md, else the first one.
  useEffect(() => {
    if (file || files.length === 0) return;
    setFile((files.find((f) => f.name === "snippets_system.md") ?? files[0]).path);
  }, [files]);

  // The tag follows the chosen file (SYSTEM, GIT...), and stays editable.
  useEffect(() => {
    const f = files.find((x) => x.path === file);
    if (f) setTag(f.defaultTag);
  }, [file, files]);

  async function submit(values: Values) {
    if (!values.title.trim()) return setTitleError("A title is required");
    if (!values.code.trim()) return setCodeError("A command is required");
    try {
      const line = await appendSnippet(values.file, values.tag || "SYSTEM", values.title, values.notes, values.code);
      await showToast({
        style: Toast.Style.Success,
        title: "Snippet added",
        message: `${values.file.split("/").pop()}:${line}`,
      });
      props.onCreated?.();
      pop();
    } catch (error) {
      await showFailureToast(error, { title: "Could not add the snippet" });
    }
  }

  return (
    <Form
      isLoading={isLoading}
      navigationTitle="New Snippet"
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Add Snippet" onSubmit={submit} />
        </ActionPanel>
      }
    >
      <Form.Dropdown id="file" title="File" value={file} onChange={setFile}>
        {files.map((f) => (
          <Form.Dropdown.Item key={f.path} value={f.path} title={f.name} />
        ))}
      </Form.Dropdown>
      <Form.TextField
        id="tag"
        title="Tag"
        value={tag}
        onChange={(v) => setTag(v.toUpperCase())}
        info="First word of the title: SYSTEM, GIT, VIM, VFX..."
      />
      <Form.TextField
        id="title"
        title="Title"
        placeholder="What the snippet does"
        error={titleError}
        onChange={() => setTitleError(undefined)}
      />
      <Form.TextArea
        id="notes"
        title="Notes"
        placeholder="Optional, one per line (shown in the preview, never pasted)"
      />
      <Form.TextArea
        id="code"
        title="Command"
        placeholder="What gets pasted"
        enableMarkdown={false}
        error={codeError}
        onChange={() => setCodeError(undefined)}
      />
    </Form>
  );
}
