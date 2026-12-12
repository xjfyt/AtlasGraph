import { create } from 'zustand';
import { isTauri } from '@tauri-apps/api/core';
import type { HistoryItem } from '../types';

export interface GraphData {
  nodes: any[];
  edges: any[];
  columns?: string[];
  rows?: unknown[][];
  truncated?: boolean;
}

interface GraphStore {
  query: string;
  graphData: GraphData;
  tempData: { nodes: any[]; edges: any[] };
  loading: boolean;
  error: string;
  stale: boolean;
  execTime: number | null;
  drawingEdgeSource: string | null;
  history: HistoryItem[];

  setQuery: (q: string) => void;
  setGraphData: (data: GraphData) => void;
  setTempData: (data: { nodes: any[]; edges: any[] }) => void;
  setLoading: (l: boolean) => void;
  setError: (e: string) => void;
  setExecTime: (t: number | null) => void;
  setDrawingEdgeSource: (s: string | null) => void;
  addHistory: (q: string, nodeCount: number, edgeCount: number) => void;
  clearHistory: () => void;
}

export const useGraphStore = create<GraphStore>((set) => ({
  query: "MATCH (a)-[r]->(b) RETURN a, r, b LIMIT 25",
  graphData: { nodes: [], edges: [] },
  tempData: { nodes: [], edges: [] },
  loading: false,
  error: "",
  stale: false,
  execTime: null,
  drawingEdgeSource: null,
  history: (() => {
    // Shared Web clients keep history in memory only.
    if (!isTauri()) return [];
    try {
      const saved = localStorage.getItem("cypher-history");
      const entries = saved ? JSON.parse(saved) : [];
      return Array.isArray(entries) ? entries.filter(entry => typeof entry?.query === "string").slice(0, 50) : [];
    } catch { return []; }
  })(),

  setQuery: (q) => set({ query: q }),
  setGraphData: (data) => set({ graphData: data }),
  setTempData: (data) => set({ tempData: data }),
  setLoading: (l) => set({ loading: l }),
  setError: (e) => set({ error: e }),
  setExecTime: (t) => set({ execTime: t }),
  setDrawingEdgeSource: (s) => set({ drawingEdgeSource: s }),
  addHistory: (q, nodeCount, edgeCount) => set((state) => {
    if (/\b(password|passwd|secret|token|api[_-]?key)\b/i.test(q)) return state;
    const filtered = state.history.filter(h => h.query !== q);
    const newHistory = [{ query: q, timestamp: Date.now(), nodeCount, edgeCount }, ...filtered].slice(0, 50);
    try { if (isTauri()) localStorage.setItem("cypher-history", JSON.stringify(newHistory)); } catch { /* ignore */ }
    return { history: newHistory };
  }),
  clearHistory: () => {
    try { if (isTauri()) localStorage.removeItem("cypher-history"); } catch { /* ignore */ }
    set({ history: [] });
  }
}));
