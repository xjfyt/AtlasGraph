// Keep the sidebar legend and the graph in sync even when the result order changes.
const palette = [
  "#f99eaf", "#74dbc6", "#c0df85", "#88d6ec", "#c3b1fa",
  "#fac46e", "#97c5fb", "#ffad88", "#f0a7df",
];

export function getLabelColor(label: string): string {
  if (!label || label === "Unknown") return "#cbd5e1";
  let hash = 0;
  for (let i = 0; i < label.length; i++) hash = (31 * hash + label.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}
