import neo4j from "neo4j-driver";

// A graph value is included twice, once in its result row and once on the
// canvas. Bound the serialized rows as well as their count (e.g. collect(n)).
const MAX_ROW_BYTES = 4 * 1024 * 1024;
const ROW_TOO_LARGE = Symbol("row too large");

// Reject obviously oversized arrays and strings before allocating a second
// copy or expanding a byte array to JSON. The exact UTF-8 check follows below.
function convert(value, row) {
  row.remaining -= typeof value === "string" ? value.length + 2 : 1;
  if (row.remaining < 0) throw ROW_TOO_LARGE;
  if (typeof value === "number" && !Number.isFinite(value)) return String(value);
  if (typeof value === "bigint") return value.toString();
  if (value === null || typeof value !== "object") return value;
  const nested = (item) => convert(item, row);
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    if (value.length * 2 > row.remaining) throw ROW_TOO_LARGE;
    row.remaining -= value.length;
    return Array.from(value, nested);
  }
  // User maps can contain keys that look like driver type markers.
  const prototype = Object.getPrototypeOf(value);
  if (prototype === Object.prototype || prototype === null) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => {
      row.remaining -= k.length + 3;
      return [k, nested(v)];
    }));
  }
  if (neo4j.isInt(value)) return value.inSafeRange() ? value.toNumber() : value.toString();
  if (neo4j.isNode(value)) {
    const id = value.elementId;
    const node = { id, properties: { ...nested(value.properties), _labels: nested(value.labels) } };
    row.nodes.set(id, node);
    return node;
  }
  if (neo4j.isRelationship(value)) {
    const edge = {
      id: value.elementId,
      source: value.startNodeElementId,
      target: value.endNodeElementId,
      label: value.type,
      properties: nested(value.properties),
    };
    row.edges.set(edge.id, edge);
    return edge;
  }
  if (neo4j.isPath(value)) {
    // Segment traversal order can be opposite to the stored edge direction.
    return {
      nodes: [nested(value.start), ...value.segments.map((s) => nested(s.end))],
      edges: value.segments.map((s) => nested(s.relationship)),
    };
  }
  if (neo4j.isVector(value)) return nested(value.asTypedArray());
  // Neo4j temporal, spatial and UUID values have canonical string forms.
  return value.toString();
}

export async function graphResult(result, limit) {
  const nodes = new Map();
  const edges = new Map();
  const rows = [];
  let truncated = false;
  let bytes = 0;
  // Iterating lazily lets the driver discard remaining records on break.
  for await (const record of result) {
    if (rows.length >= limit) {
      truncated = true;
      break;
    }
    const pending = { nodes: new Map(), edges: new Map(), remaining: MAX_ROW_BYTES - bytes };
    try {
      const row = record.map((value) => convert(value, pending));
      bytes += Buffer.byteLength(JSON.stringify(row));
      if (bytes > MAX_ROW_BYTES) throw ROW_TOO_LARGE;
      rows.push(row);
    } catch (error) {
      if (error !== ROW_TOO_LARGE) throw error;
      truncated = true;
      break;
    }
    pending.nodes.forEach((node, id) => nodes.set(id, node));
    pending.edges.forEach((edge, id) => edges.set(id, edge));
  }
  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    columns: await result.keys(),
    rows,
    truncated,
  };
}
