import { getLabelColor } from "../utils/colors.ts";
import type { GraphData } from "../store/graphStore";

// Neo4j's numeric node and relationship IDs occupy separate namespaces.
// Never use a database ID as a Cytoscape selector or as the ID of both kinds.
export function graphElements(graph: GraphData) {
  const visible = new Set(graph.nodes.map(node => String(node.id)));
  return {
    nodes: graph.nodes.map(node => {
      const props = node.properties || {};
      const label = props._labels?.[0];
      const name = props.name ?? props.title ?? props.filename ?? props.value ?? props.code ?? props.id;
      const caption = String(name ?? label ?? `#${node.id}`);
      return {
        data: {
          id: `node:${node.id}`, dbId: String(node.id),
          caption, color: getLabelColor(label),
        },
        classes: node.isTemp ? "draft" : "",
      };
    }),
    edges: graph.edges
      .filter(edge => visible.has(String(edge.source)) && visible.has(String(edge.target)))
      .map(edge => {
        const id = String(edge.id ?? `${edge.source}-${edge.target}`);
        return {
          data: {
            id: `edge:${id}`, dbId: id,
            source: `node:${edge.source}`, target: `node:${edge.target}`,
            caption: String(edge.label ?? ""),
          },
          classes: edge.isTemp ? "draft" : "",
        };
      }),
  };
}
