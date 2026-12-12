import { useEffect, useRef, useState } from "react";
import cytoscape, { type Core, type StylesheetJson } from "cytoscape";
import { ZoomIn, ZoomOut, Focus, Search, X, ImageDown, Network } from "lucide-react";
import { graphElements } from "./graphElements";
import { saveResult } from "./saveResult";
import { useGraphStore, type GraphData } from "../store/graphStore";

interface GraphCanvasProps {
  data: GraphData;
  onNodeClick: (nodeId: string) => void;
  onEdgeClick: (edgeId: string) => void;
  onCanvasClick: () => void;
  onNodeRightClick: (nodeId: string, clientX: number, clientY: number) => void;
  onEdgeRightClick: (edgeId: string, clientX: number, clientY: number) => void;
  onCanvasRightClick: (clientX: number, clientY: number) => void;
  onGlobalSearch?: (text: string) => Promise<string[]>;
  selectedEntity?: { type: "node" | "edge"; id: string } | null;
}

function graphStyle(container: HTMLElement): StylesheetJson {
  const css = getComputedStyle(container);
  const accent = css.getPropertyValue("--accent");
  const line = document.documentElement.dataset.theme === "dark" ? "#8195af" : "#8ba1bd";
  return [
    { selector: "node", style: {
      width: 72, height: 72, "background-color": "data(color)", label: "data(caption)",
      color: "#132a43", "font-family": "system-ui, sans-serif", "font-size": 13,
      "font-weight": 600, "text-valign": "center", "text-wrap": "ellipsis", "text-max-width": "65px",
      "border-width": 1.5, "border-color": "#1e3a5f", "border-opacity": 0.22,
    } },
    { selector: "edge", style: {
      width: 1.8, "line-color": line, "curve-style": "bezier", "target-arrow-color": line,
      "target-arrow-shape": "triangle", "arrow-scale": 1.2,
      label: "data(caption)", color: css.getPropertyValue("--text-primary"),
      "font-size": 11, "font-weight": 500, "font-family": "system-ui, sans-serif",
      "text-background-opacity": 1, "text-background-color": css.getPropertyValue("--bg-graph"),
      "text-background-padding": "2px", "text-rotation": "autorotate",
      "text-wrap": "ellipsis", "text-max-width": "92px", "text-events": "yes",
    } },
    { selector: ".draft", style: { "line-style": "dashed", "border-style": "dashed", "opacity": 0.75 } },
    { selector: "node.match", style: { "border-color": "#d97706", "border-width": 4, "border-opacity": 1 } },
    { selector: "node.active", style: {
      "border-opacity": 1, "border-color": accent, "border-width": 4,
      "underlay-color": accent, "underlay-shape": "ellipse", "underlay-opacity": 0.14, "underlay-padding": "8px",
    } },
    { selector: "edge.active", style: { "line-color": accent, "target-arrow-color": accent, width: 3, "font-weight": 700 } },
  ];
}

function fit(cy: Core, elements = cy.elements()) {
  if (!elements.length || cy.width() < 10 || cy.height() < 10) return;
  // Keep the first row of nodes below the floating search bar in landscape.
  const padding = Math.min(80, cy.width() / 11, cy.height() / 5);
  cy.fit(elements, padding);
  if (cy.zoom() > 1.6) cy.zoom(1.6).center(elements);
  if (padding < 58 && cy.width() > cy.height()) {
    const bounds = elements.renderedBoundingBox();
    const free = cy.height() - bounds.y2 - 12;
    const shift = Math.min(58 - bounds.y1, free);
    if (shift > 0) cy.panBy({ x: 0, y: shift });
  }
}

const layouts = { cose: "力导向", breadthfirst: "层次", circle: "环形", grid: "网格" };
type Layout = keyof typeof layouts | "team";

function arrange(cy: Core, layout: Layout) {
  if (!cy.nodes().length) return;
  const options = { animate: false, fit: false };
  if (import.meta.env.MODE === "demo" && layout === "team") {
    // Separate teams, people, projects and skills so the example paths do not cross.
    const sample: Record<string,[number, number]> = {
      t:[0,-205], p1:[-215,-56], p2:[0,-56], p3:[215,-56],
      x:[-150,115], y:[150,115], s1:[-333,128], s2:[0,224], s3:[333,128],
    };
    const tall = cy.height() > cy.width();
    cy.nodes().positions(node => {
      const [x,y] = sample[node.data("dbId")];
      return tall ? {x:y, y:x} : {x,y};
    });
  } else if (layout === "cose" && cy.edges().length) {
    // Starting from a circle avoids coincident nodes and random jumps after refresh.
    cy.layout({ ...options, name: "circle" }).run();
    cy.layout({
      ...options, name: "cose", idealEdgeLength: 115, nodeRepulsion: 18000,
      componentSpacing: 80, gravity: 0.4, numIter: 360, initialTemp: 80,
      coolingFactor: 0.96, minTemp: 0.15, edgeElasticity: 80,
    }).run();
    const bounds = cy.nodes().boundingBox();
    if ((bounds.h > bounds.w) !== (cy.height() > cy.width())) {
      cy.nodes().positions(node => ({ x: node.position("y"), y: -node.position("x") }));
    }
  } else {
    cy.layout({ ...options, name: layout === "cose" ? "grid" : layout, spacingFactor: 1.2 }).run();
  }
  fit(cy);
}

export default function GraphCanvas(props: GraphCanvasProps) {
  const callbacks = useRef(props);
  callbacks.current = props;
  const canvas = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | null>(null);
  const [layout, setLayout] = useState<Layout>(import.meta.env.MODE === "demo" ? "team" : "cose");
  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchMsg, setSearchMsg] = useState("");
  const [matches, setMatches] = useState<string[]>([]);
  const { data, selectedEntity, onGlobalSearch } = props;
  const { setError, drawingEdgeSource, stale } = useGraphStore();
  // CoSE does pairwise computations. Large results open in a linear-time grid.
  const large = data.nodes.length > 200;
  const effectiveLayout = large && layout === "cose" ? "grid" : layout;

  useEffect(() => {
    const container = canvas.current!;
    const cy = cytoscape({
      container, style: graphStyle(container), layout: { name: "preset" },
      minZoom: 0.01, maxZoom: 5, autounselectify: true, boxSelectionEnabled: false,
    });
    graph.current = cy;
    cy.on("tap", event => {
      const item = event.target;
      const cb = callbacks.current;
      if (item === cy) cb.onCanvasClick();
      else if (item.isNode()) cb.onNodeClick(item.data("dbId"));
      else cb.onEdgeClick(item.data("dbId"));
    });
    cy.on("cxttap", event => {
      event.originalEvent?.preventDefault();
      const item = event.target;
      const cb = callbacks.current;
      const rect = container.getBoundingClientRect();
      const x = rect.left + event.renderedPosition.x;
      const y = rect.top + event.renderedPosition.y;
      if (item === cy) cb.onCanvasRightClick(x, y);
      else if (item.isNode()) cb.onNodeRightClick(item.data("dbId"), x, y);
      else cb.onEdgeRightClick(item.data("dbId"), x, y);
    });
    const resize = new ResizeObserver(() => { cy.resize(); fit(cy); });
    resize.observe(container);
    const theme = new MutationObserver(() => cy.style(graphStyle(container)));
    theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => {
      resize.disconnect();
      theme.disconnect();
      graph.current = null;
      cy.destroy();
    };
  }, []);

  useEffect(() => {
    const cy = graph.current!;
    const elements = graphElements(data);
    const changed = elements.nodes.length !== cy.nodes().length || elements.edges.length !== cy.edges().length ||
      elements.nodes.some(n => !cy.getElementById(n.data.id).length) ||
      elements.edges.some(e => !cy.getElementById(e.data.id).length);
    cy.json({ elements });
    if (changed) arrange(cy, effectiveLayout);
  }, [data, effectiveLayout]);

  useEffect(() => {
    const cy = graph.current!;
    cy.elements().removeClass("active match");
    if (selectedEntity) cy.getElementById(`${selectedEntity.type}:${selectedEntity.id}`).addClass("active");
    if (drawingEdgeSource) cy.getElementById(`node:${drawingEdgeSource}`).addClass("active");
    for (const id of matches) cy.getElementById(`node:${id}`).addClass("match");
  }, [data, selectedEntity, drawingEdgeSource, matches]);

  const runSearch = async () => {
    const term = searchText.trim();
    if (!term || searching) return;
    setSearching(true);
    setSearchMsg("");
    try {
      const global = await onGlobalSearch?.(term) ?? [];
      const local = data.nodes.filter(node => Object.values(node.properties || {})
        .some(value => String(value).toLowerCase().includes(term.toLowerCase())));
      const ids = [...new Set([...global, ...local.map(node => String(node.id))])];
      setMatches(ids);
      setSearchMsg(ids.length ? `匹配 ${ids.length} 个节点` : "未找到匹配节点");
      // Wait for the parent to merge remote results into the canvas.
      requestAnimationFrame(() => {
        const cy = graph.current;
        if (cy && ids.length) {
          const hits = new Set(ids);
          fit(cy, cy.nodes().filter(node => hits.has(node.data("dbId"))));
        }
      });
    } catch (error) {
      setError(`搜索失败，${String(error)}`);
    } finally {
      setSearching(false);
    }
  };

  const exportImage = async () => {
    const cy = graph.current;
    if (!cy || !canvas.current) return;
    try {
      const bg = getComputedStyle(canvas.current).getPropertyValue("--bg-graph").trim();
      const image = await cy.png({ output: "blob-promise", full: true, maxWidth: 3200, maxHeight: 2400, bg });
      await saveResult(image, "png");
    } catch (error) {
      setError(`导出图片失败，${String(error)}`);
    }
  };

  function zoom(factor: number) {
    const cy = graph.current!;
    cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  return (
    <>
      <div ref={canvas} className="w-full h-full" aria-label="图谱画布" onContextMenu={event => event.preventDefault()} />
      <div className="graph-controls">
        <label className="graph-box" title="切换布局">
          <Network size={15} />
          <select aria-label="图谱布局" value={effectiveLayout} onChange={event => {
            const next = event.target.value as Layout;
            setLayout(next);
            arrange(graph.current!, next);
          }}>
            {import.meta.env.MODE === "demo" && <option value="team">团队布局</option>}
            {Object.entries(layouts).map(([name, label]) => (
              <option key={name} value={name} disabled={name === "cose" && large}>{label}</option>
            ))}
          </select>
        </label>
        <form className="graph-box graph-search" onSubmit={event => { event.preventDefault(); void runSearch(); }}>
          <button title="搜索" disabled={stale || searching || !searchText.trim()}><Search size={15} /></button>
          <input placeholder="搜索全库实体..." aria-label="搜索全库实体" value={searchText} disabled={stale || searching}
            onChange={e => { setSearchText(e.target.value); setMatches([]); setSearchMsg(""); }} />
          {searchText && (
            <button type="button" title="清除搜索" disabled={stale || searching} onClick={() => {
              setSearchText(""); setMatches([]); setSearchMsg(""); fit(graph.current!);
            }}><X size={14} /></button>
          )}
          {(searching || searchMsg) && <output>{searching ? "搜索中…" : searchMsg}</output>}
        </form>
        <button className="graph-box" onClick={exportImage} disabled={stale || !data.nodes.length} title="导出为PNG">
          <ImageDown size={17} />
        </button>
      </div>
      {!!data.nodes.length && <div className="graph-box graph-viewport">
        <button title="放大" onClick={() => zoom(1.25)}><ZoomIn size={17} /></button>
        <button title="缩小" onClick={() => zoom(0.8)}><ZoomOut size={17} /></button>
        <button title="适应屏幕" onClick={() => fit(graph.current!)}><Focus size={17} /></button>
      </div>}
    </>
  );
}
