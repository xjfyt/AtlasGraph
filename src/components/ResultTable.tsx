import { Fragment, useEffect, useState } from "react";
import { cellText, type resultTable } from "./resultData";

interface TableProps {
  table: ReturnType<typeof resultTable>;
  onNodeClick: (id: string) => void;
  onEdgeClick: (id: string) => void;
}

function Cell({ value, onNodeClick, onEdgeClick }: Omit<TableProps, "table"> & { value: unknown }) {
  if (value && typeof value === "object") {
    const item = value as Record<string, any>;
    if (item.id != null && Array.isArray(item.properties?._labels)) {
      const name = item.properties.name ?? item.properties.title ?? item.properties._labels[0];
      return <button className="data-type-badge node" title={cellText(value)}
        onClick={() => onNodeClick(String(item.id))}>{String(name ?? `#${item.id}`)}</button>;
    }
    if (item.id != null && item.source != null && item.target != null && item.label) {
      return <button className="data-type-badge edge" title={cellText(value)}
        onClick={() => onEdgeClick(String(item.id))}>{String(item.label)}</button>;
    }
    if (Array.isArray(item.nodes) && Array.isArray(item.edges)) {
      if (item.nodes.length === item.edges.length + 1 && item.nodes.length <= 10 &&
          item.nodes.every((node: any) => node?.id != null && Array.isArray(node.properties?._labels)) &&
          item.edges.every((edge: any) => edge?.id != null && edge.source != null && edge.target != null)) {
        return <span className="flex gap-2 items-center flex-wrap">
          {item.nodes.map((node: any, i: number) => {
            const edge = item.edges[i];
            const forward = edge && String(node.id) === String(edge.source);
            return <Fragment key={i}>
              <Cell value={node} onNodeClick={onNodeClick} onEdgeClick={onEdgeClick} />
              {edge && <>{forward ? "—" : "←"}
                <Cell value={edge} onNodeClick={onNodeClick} onEdgeClick={onEdgeClick} />
                {forward ? "→" : "—"}</>}
            </Fragment>;
          })}
        </span>;
      }
      return <details><summary>路径 · {item.nodes.length} 个节点，{item.edges.length} 条关系</summary>
        {cellText(value)}</details>;
    }
  }
  return <span className={value == null ? "text-text-muted italic" : ""}>{cellText(value)}</span>;
}

const PAGE_SIZE = 100;
export default function ResultTable({ table, onNodeClick, onEdgeClick }: TableProps) {
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [table]);
  const { columns, rows } = table;
  const start = page * PAGE_SIZE;
  return (
    <div className="table-view custom-scrollbar" key={page}>
      <table className="data-table">
        <thead><tr>{columns.map((column, i) => <th key={i}>{column}</th>)}</tr></thead>
        <tbody>
          {rows.slice(start, start + PAGE_SIZE).map((row, i) => (
            <tr key={i}>
              {columns.map((_, j) => (
                <td key={j}><Cell value={row[j]} onNodeClick={onNodeClick} onEdgeClick={onEdgeClick} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="my-5 text-center text-xs text-text-muted">查询完成，没有返回记录</p>}
      {rows.length > PAGE_SIZE && <div className="result-pages">
        <button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
        {start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} / {rows.length}
        <button disabled={start + PAGE_SIZE >= rows.length} onClick={() => setPage(page + 1)}>下一页</button>
      </div>}
    </div>
  );
}
