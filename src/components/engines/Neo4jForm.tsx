import { EngineFormProps } from "./types";

export default function Neo4jForm({ uri, setUri, user, setUser, password, setPassword, selectedDb, setSelectedDb }: EngineFormProps) {
  return <>
    {setUri && <div className="form-group">
      <label className="form-label" htmlFor="uri">连接 URI</label>
      <input id="uri" className="form-input" value={uri} onChange={e => setUri(e.target.value)} placeholder="bolt://localhost:7687" required />
    </div>}
    <div className="form-group">
      <label className="form-label" htmlFor="username">用户名</label>
      <input id="username" className="form-input" autoComplete="username" value={user} onChange={e => setUser?.(e.target.value)} required />
    </div>
    <div className="form-group">
      <label className="form-label" htmlFor="password">密码</label>
      <input id="password" className="form-input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword?.(e.target.value)} required />
    </div>
    {setSelectedDb && <div className="form-group">
      <label className="form-label" htmlFor="db-name">数据库名</label>
      <input id="db-name" className="form-input" value={selectedDb} onChange={e => setSelectedDb(e.target.value)} placeholder="neo4j" />
    </div>}
  </>;
}
