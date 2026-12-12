# AtlasGraph

[**Live demo ↗**](https://xjfyt.github.io/AtlasGraph/) · [GitHub Releases](https://github.com/xjfyt/AtlasGraph/releases/latest)

[中文](README.md) · [Illustrated manual](docs/07-user-guide/01-manual.md) · [Docker deployment](docs/07-user-guide/02-web.md) · [Android](docs/07-user-guide/04-android.md) · [Documentation](docs/README.md) · [GitCode mirror](https://gitcode.com/qq_29183811/AtlasGraph)

AtlasGraph connects to graph databases, renders relationships and lets you inspect and edit graph data. Run the desktop client to work with local databases, or deploy the Web service to share a Neo4j graph with a team.

[Try the interactive demo](https://xjfyt.github.io/AtlasGraph/). Select the orange 星图 project and expand its neighbors. Follow the two incoming WORKS_ON edges to see who is involved. All nine nodes and twelve edges are bundled in the page. No credentials are required.

[![Interactive team graph with people, projects and skills](docs/07-user-guide/images/online.png)](https://xjfyt.github.io/AtlasGraph/)

| Client | Data source | Access |
|---|---|---|
| Desktop | Neo4j, Ladybug or Kuzu | Cypher, visual editing, database selection and local read-only access |
| Web viewer | Server-configured Neo4j | Anonymous access to preset queries, search, expansion, label counts and downloads |
| Web login | Server-configured Neo4j | Individual database credentials and database-enforced privileges |
| Android | [Setup and test coverage](docs/07-user-guide/04-android.md) | Signed ARM64 and x86_64 APKs for direct Neo4j access, plus browser touch controls. ARM64 tested on an Android 17 tablet |

Download a [release](https://github.com/xjfyt/AtlasGraph/releases/latest) by platform and database engine. The [installation guide](docs/07-user-guide/05-release.md) covers filenames and SHA-256 verification. The Web ZIP includes Compose files and sample data.

## Run the demo locally

Run the following in Bash or Zsh with Docker Compose installed. A dedicated Neo4j volume is created and populated from [team.cypher](examples/team.cypher).

```bash
git clone https://github.com/xjfyt/AtlasGraph.git
cd AtlasGraph
umask 077
test -f .env || printf 'DEMO_PASSWORD=%s\n' "$(openssl rand -hex 18)" > .env
docker compose -f compose.demo.yaml up -d --build --wait
```

Open [localhost:18080](http://127.0.0.1:18080/). The graph contains 9 nodes and 12 relationships. Select Person, click a node and expand its neighbors. The share button copies a link to the current category. Keep the original password in `.env`. If the file already exists, set `DEMO_PASSWORD` before starting. Run `docker compose -f compose.demo.yaml down` to stop the demo while retaining the volume.

To try editing, switch only the Web service to login mode and refresh. Sign in as `neo4j` with the generated demo password. Run the same command with `ATLAS_MODE=viewer` to restore shared access.

```bash
ATLAS_MODE=login docker compose -f compose.demo.yaml up -d --no-deps --wait atlasgraph
```

## Connect to your own Neo4j server

Copy [.env.example](.env.example) to `.env.web` and set `NEO4J_URI` to a Bolt endpoint reachable from the container. Specify `NEO4J_DATABASE`. In `viewer` mode set `NEO4J_USER` and `NEO4J_PASSWORD` for a restricted account. In `login` mode leave the password empty. Select a different `ATLAS_PORT` if the demo is running.

```bash
docker compose -p atlas-web --env-file .env.web up -d --build --wait
```

The Web listener binds to loopback by default. Use an HTTPS reverse proxy to share it. Forward the entire site including `/api/` and preserve the Authorization header. Anyone with access to the viewer can inspect and download readable properties. Use a sanitized dataset and appropriate access controls. Row limits affect returned records, not the number of affected records in write queries.

## Desktop

Choose a suitable [release](https://github.com/xjfyt/AtlasGraph/releases) or build the current branch for the latest features. Install Node.js 26 LTS, the pinned Rust toolchain and [Tauri prerequisites](docs/02-getting-started/01-build.md). Native embedded engines require CMake, Clang and a C++ toolchain.

```bash
npm ci
npm run app:dev
npm run app:build
```

Select `atlasConfig.features` in `package.json` before building. The default is `["neo4j","lbug"]`. Use `["neo4j"]` for Neo4j only or `["neo4j","kuzu"]` for Kuzu. Ladybug and Kuzu require separate binaries. Output is placed under `src-tauri/target/release/bundle/`.

Connect to the demo at `bolt://127.0.0.1:17687` with the database and user both set to `neo4j`. Run this query with Ctrl + Enter or Cmd + Enter.

```cypher
MATCH p=(:Person)-[:WORKS_ON]->(:Project)
RETURN p LIMIT 25
```

Graph renders unique entities and edges. Table shows the returned columns and rows. RAW displays JSON. Drag nodes, change layouts, search, expand and export PNG, CSV or JSON. Hiding an item only changes the local canvas. Deleting a node removes its incident relationships from the database.

For embedded databases, select an existing file to open it read-only. A writable connection can create a new database. Create tables before inserting data. Project `id(r) AS atlas_rel_id` alongside each relationship to edit parallel edges precisely.

## Development

The React client uses Cytoscape.js. Desktop commands are handled by Rust through Tauri. The Web service uses Node.js and the official Neo4j driver. Install Web dependencies with `npm --prefix web ci`. Use `npm test`, `npm run test:web` and `npm run build` to check the front end and Web server. See [verification notes](docs/07-user-guide/03-verification.md) for live database and browser tests.

[MIT license](LICENSE)
