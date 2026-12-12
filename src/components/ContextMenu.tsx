import { useLayoutEffect, useRef } from "react";
import { Maximize, EyeOff, Link, Unlink, Trash2, PlusSquare, Eraser } from "lucide-react";
import { useUIStore } from "../store/uiStore";
import { useGraphStore } from "../store/graphStore";

interface ContextMenuProps {
  handleMenuItemClick: (action: string) => void;
  canEdit: boolean;
}

export default function ContextMenu({ handleMenuItemClick, canEdit }: ContextMenuProps) {
  const { contextMenu, setContextMenu, setDetail } = useUIStore();
  const menu = useRef<HTMLDivElement>(null);
  const edges = useGraphStore(state => state.graphData.edges);
  const drafts = useGraphStore(state => state.tempData);
  const isDraft = contextMenu && (contextMenu.type === "node" ? drafts.nodes : drafts.edges)
    .some(item => String(item.id) === contextMenu.id);

  useLayoutEffect(() => {
    if (!contextMenu || !menu.current) return;
    const element = menu.current;
    // Container queries create a containing block even for position:fixed.
    const rect = element.getBoundingClientRect();
    element.style.left = `${Math.max(6, Math.min(contextMenu.x, innerWidth - rect.width - 6)) - rect.left}px`;
    element.style.top = `${Math.max(6, Math.min(contextMenu.y, innerHeight - rect.height - 6)) - rect.top}px`;
    const dismiss = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) setContextMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [contextMenu, setContextMenu]);

  if (!contextMenu || isDraft) return null;
  const { type, id } = contextMenu;
  const related = type === "node" ? edges.filter(e => String(e.source) === id || String(e.target) === id).length : 0;
  const name = type === "node" ? "节点" : "关系";
  return (
    <div
      ref={menu} key={`${contextMenu.x}:${contextMenu.y}`}
      className="context-menu fixed left-0 top-0 z-[100] bg-bg-card rounded-lg py-1.5 min-w-[184px] border border-border-primary shadow-lg"
      onContextMenu={e => { e.preventDefault(); setContextMenu(null); }}
    >
      {type === "canvas" ? (
        <>
          {canEdit && <button className="context-menu-item" onClick={() => handleMenuItemClick("add_node")}>
            <PlusSquare size={16} /> 添加新节点
          </button>}
          <button className="context-menu-item" onClick={() => { setDetail(null); handleMenuItemClick("clear_canvas"); }}>
            <Eraser size={16} /> 清空当前画布
          </button>
        </>
      ) : (
        <>
          {type === "node" ? <button className="context-menu-item" onClick={() => handleMenuItemClick("expand")}>
            <Maximize size={16} /> 展开选中节点
          </button> : <button className="context-menu-item" onClick={() => handleMenuItemClick("show_rels")}>
            <Link size={16} /> 展开两端邻居
          </button>}
          <button className="context-menu-item" onClick={() => { setDetail(null); handleMenuItemClick("dismiss"); }}>
            <EyeOff size={16} /> 隐藏选中{name}
          </button>
          {!!related && <button className="context-menu-item" onClick={() => { setDetail(null); handleMenuItemClick("undo_connect"); }}>
            <Unlink size={16} /> 隐藏关联关系（{related}）
          </button>}
          {canEdit && <>
            <div className="context-menu-divider" />
            <button className="context-menu-item delete" style={{ color: "var(--error-text)" }} onClick={() => handleMenuItemClick("delete_db")}>
              <Trash2 size={16} /> 删除{name}
            </button>
          </>}
        </>
      )}
    </div>
  );
}
