import { useState } from "react";
import { X, PlusCircle, Trash2, Network } from "lucide-react";
import type { DetailInfo } from "../types";
import { useDBStore } from "../store/dbStore";
import { useGraphStore } from "../store/graphStore";
import { getLabelColor } from "../utils/colors";
import { cellText } from "./resultData";

export interface DetailPanelProps {
  detail: DetailInfo;
  setDetail: (v: DetailInfo | null) => void;
  canEdit: boolean;
  onExpand: () => void;
  handleSaveProp: (key: string, value: string) => Promise<void>;
  handleDeleteProp: (key: string) => void;
  handleSaveTempEntity: (labelOrType: string, customProps: Record<string, unknown>) => Promise<void>;
  handleCancelTempEntity: () => void;
}

export default function DetailPanel({
  detail, setDetail, canEdit, onExpand, handleSaveProp, handleDeleteProp,
  handleSaveTempEntity, handleCancelTempEntity,
}: DetailPanelProps) {
  const { schemaLabels, schemaRelTypes } = useDBStore();
  const { loading, setError } = useGraphStore();
  const [editing, setEditing] = useState<{ key: string; value: string; adding?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState("");
  const [attributes, setAttributes] = useState("");
  const isNode = detail.type === "node";
  const title = isNode ? String(detail.properties?.name ?? detail.properties?.title ?? `#${detail.id}`) :
    detail.label || "关系";
  const busy = saving || loading;

  async function submit(action: () => Promise<void> | void) {
    if (!canEdit || busy) return;
    setSaving(true);
    setError("");
    try {
      await action();
      if (!useGraphStore.getState().error) setEditing(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  function saveDraft() {
    let props: unknown;
    try {
      props = JSON.parse(attributes.trim() || "{}");
    } catch {
      throw new Error('属性需要填写 JSON 对象，例如 {"name":"林夏"}。');
    }
    if (!props || typeof props !== "object" || Array.isArray(props) || "_labels" in props) {
      throw new Error("请填写 JSON 对象，并避开保留字段 _labels。");
    }
    return handleSaveTempEntity(label.trim() || (isNode ? "NewEntity" : "Unassigned"), props as Record<string, unknown>);
  }

  return (
    <aside className="graph-detail bg-bg-card border border-border-primary rounded-lg flex flex-col overflow-hidden shadow-sm">
      <div className="px-3.5 py-3 border-b border-border-primary flex items-center gap-2 bg-bg-secondary">
        <span className={`data-type-badge shrink-0 ${isNode ? "node" : "edge"}`}>{isNode ? "节点" : "关系"}</span>
        <span className="text-text-heading font-semibold truncate flex-1" title={title}>{title}</span>
        <button title="关闭详情" className="tab-icon-btn shrink-0" disabled={saving}
          onClick={() => detail.isTemp ? handleCancelTempEntity() : setDetail(null)}>
          <X />
        </button>
      </div>
      <div className="p-3.5 overflow-y-auto flex-1 custom-scrollbar">
        {detail.isTemp && canEdit ? <>
          <p className="text-xs mb-3 text-text-muted">尚未保存至图谱</p>
          <label className="form-label">{isNode ? "选择或新建类别 (Label)" : "选择或新建关系类型 (Type)"}
            <input list="schema-list" className="form-input" value={label} onChange={e => setLabel(e.target.value)}
              placeholder={isNode ? "例如: Person" : "例如: KNOWS"} autoFocus />
          </label>
          <datalist id="schema-list">
            {(isNode ? schemaLabels : schemaRelTypes).map(l => <option key={l} value={l} />)}
          </datalist>
          <label className="form-label">初始属性（JSON，可选）
            <textarea className="form-input resize-y" rows={4} value={attributes} onChange={e => setAttributes(e.target.value)}
              placeholder={isNode ? '{"name":"林夏"}' : '{"since":2024}'} />
          </label>
          <div className="detail-actions">
            <button disabled={busy} onClick={handleCancelTempEntity}>取消</button>
            <button className="primary" disabled={busy} onClick={() => submit(saveDraft)}>
              {saving ? "提交中…" : "保存进数据库"}
            </button>
          </div>
        </> : <>
          {isNode ? <div className="flex items-center flex-wrap gap-1.5 mb-4">
            {detail.labels?.map(l => <span key={l} className="rounded-full text-xs font-semibold px-3 py-1 break-all text-slate-800"
              style={{ background: getLabelColor(l) }}>{l}</span>)}
            <button className="detail-btn ml-auto" onClick={onExpand} disabled={busy}>
              <Network size={14} />展开邻居
            </button>
          </div> : <>
            <div className="detail-field"><span>起点</span><span>{detail.source}</span></div>
            <div className="detail-field"><span>终点</span><span>{detail.target}</span></div>
          </>}
          <div className="detail-field"><span>内部 ID</span><span>{detail.id}</span></div>
          <h3 className="font-semibold mt-4 text-xs text-text-muted">属性</h3>
          {Object.entries(detail.properties).filter(([key]) => key !== "_labels").map(([key, val]) => (
            <div className="detail-field" key={key}>
              <span>{key}</span>
              {canEdit ? <>
                <button className="text-left cursor-pointer hover:text-accent" title="点击修改内容" disabled={busy}
                  onClick={() => setEditing({ key, value: JSON.stringify(val) })}>{cellText(val) || '""'}</button>
                <button className="tab-icon-btn" title="从数据库删除此属性" disabled={busy} onClick={() => {
                  if (window.confirm(`确定要删除属性「${key}」吗？`)) void submit(() => handleDeleteProp(key));
                }}><Trash2 /></button>
              </> : <span>{cellText(val) || '""'}</span>}
            </div>
          ))}
          {canEdit && (editing ? (
            <div className="mt-4">
              {editing.adding ? <input className="form-input mb-2" placeholder="属性名 (Key)" value={editing.key}
                onChange={e => setEditing({ ...editing, key: e.target.value })} autoFocus /> :
                <p className="form-label break-all">修改 {editing.key}</p>}
              <textarea className="form-input resize-y" rows={3} placeholder="属性值 (Value)" value={editing.value}
                onChange={e => setEditing({ ...editing, value: e.target.value })} autoFocus={!editing.adding} />
              <div className="detail-actions">
                <button onClick={() => setEditing(null)} disabled={busy}>取消</button>
                <button className="primary" disabled={busy || !editing.key.trim()} onClick={() => submit(() => {
                  const key = editing.adding ? editing.key.trim() : editing.key;
                  if (key === "_labels") throw new Error("请避开保留字段 _labels。");
                  if (editing.adding && Object.prototype.hasOwnProperty.call(detail.properties, key)) {
                    throw new Error("该属性已存在，请直接点击属性值进行修改。");
                  }
                  if (!editing.adding && editing.value === JSON.stringify(detail.properties[key])) return;
                  return handleSaveProp(key, editing.value);
                })}>{saving ? "保存中…" : editing.adding ? "保存新字段" : "确认修改"}</button>
              </div>
            </div>
          ) : <button className="detail-btn w-full mt-4" disabled={busy}
            onClick={() => setEditing({ key: "", value: "", adding: true })}>
            <PlusCircle size={14} /> 添加新属性字段
          </button>)}
        </>}
      </div>
    </aside>
  );
}
