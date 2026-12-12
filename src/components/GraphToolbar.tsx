import { useState, useRef, useEffect } from "react";
import { MousePointer2, PlusSquare, MoveRight, GripHorizontal } from "lucide-react";
import { useUIStore } from "../store/uiStore";

const tools = [
  { action: "pointer", title: "选择与拖拽 (Pointer)", Icon: MousePointer2 },
  { action: "create_node", title: "添加节点 (Add Node)", Icon: PlusSquare },
  { action: "create_edge", title: "添加连线 (Add Relationship)", Icon: MoveRight },
] as const;

export type ActiveTool = (typeof tools)[number]["action"];

export default function GraphToolbar() {
  const { activeTool, setActiveTool } = useUIStore();
  const [position, setPosition] = useState({ x: 14, y: 0 });
  const [horizontal, setHorizontal] = useState(false);
  const drag = useRef({ x: 0, y: 0 });
  const toolbar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = toolbar.current!;
    const parent = el.parentElement!;
    const resize = new ResizeObserver(() => {
      setPosition(({ x, y }) => ({
        x: Math.max(0, Math.min(x, parent.clientWidth - el.offsetWidth)),
        y: Math.max(0, Math.min(y, parent.clientHeight - el.offsetHeight)),
      }));
    });
    setPosition({ x: 14, y: (parent.clientHeight - el.offsetHeight) / 2 });
    resize.observe(parent);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  return (
    <div ref={toolbar} className="graph-toolbar graph-box" role="toolbar" aria-label="图谱编辑"
      style={{ top: position.y, left: position.x, flexDirection: horizontal ? "row" : "column" }}>
      <div title="拖动面板" className="cursor-grab touch-none p-1 active:cursor-grabbing"
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: position.x - e.clientX, y: position.y - e.clientY };
        }}
        onPointerMove={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const el = toolbar.current!;
          const parent = el.parentElement!;
          const x = Math.max(0, Math.min(e.clientX + drag.current.x, parent.clientWidth - el.offsetWidth));
          const y = Math.max(0, Math.min(e.clientY + drag.current.y, parent.clientHeight - el.offsetHeight));
          setHorizontal(y < 60 || y > parent.clientHeight - 180);
          setPosition({ x, y });
        }}>
        <GripHorizontal size={16} style={{ transform: horizontal ? "rotate(90deg)" : undefined }} />
      </div>
      {tools.map(({ action, title, Icon }) =>
        <button key={action} title={title} aria-pressed={activeTool === action} onClick={() => setActiveTool(action)}>
          <Icon size={17} />
        </button>)}
    </div>
  );
}
