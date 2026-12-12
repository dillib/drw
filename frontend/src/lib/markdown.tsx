import { For, type JSX } from "solid-js";

function inline(text: string): JSX.Element {
  const nodes: JSX.Element[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(<strong>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code>{token.slice(1, -1)}</code>);
    } else {
      nodes.push(<em>{token.slice(1, -1)}</em>);
    }
    cursor = match.index + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}

export function Markdown(props: { text: string }) {
  const blocks = () => {
    const lines = props.text.replace(/\r/g, "").split("\n");
    const out: JSX.Element[] = [];
    let list: string[] = [];
    const flush = () => {
      if (!list.length) return;
      const items = list;
      list = [];
      out.push(
        <ul>
          <For each={items}>{(item) => <li>{inline(item)}</li>}</For>
        </ul>,
      );
    };
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        flush();
        continue;
      }
      if (line.startsWith("- ")) {
        list.push(line.slice(2));
        continue;
      }
      flush();
      if (line.startsWith("### ")) out.push(<h3>{inline(line.slice(4))}</h3>);
      else if (line.startsWith("## ")) out.push(<h2>{inline(line.slice(3))}</h2>);
      else if (line.startsWith("# ")) out.push(<h2>{inline(line.slice(2))}</h2>);
      else if (line.startsWith("_") && line.endsWith("_"))
        out.push(<p class="prose-meta">{inline(line.slice(1, -1))}</p>);
      else out.push(<p>{inline(line)}</p>);
    }
    flush();
    return out;
  };

  return <div class="prose-drw">{blocks()}</div>;
}
