import { IconSpinner, IconPlug } from "./icons";
import Neo4jForm from "./engines/Neo4jForm";
import LbugForm from "./engines/LbugForm";
import KuzuForm from "./engines/KuzuForm";
import { useDBStore } from "../store/dbStore";
import { useGraphStore } from "../store/graphStore";
import { initialize, useDatabaseActions } from "../hooks/useDatabaseActions";

const engines = { neo4j:"Neo4j", lbug:"Ladybug", kuzu:"Kuzu" };

export default function ConnectView() {
  const {
    supportedDbs, dbType, mode, uri, setUri, user, setUser, password, setPassword,
    lbugPath, setLbugPath, kuzuPath, setKuzuPath, engineStates, updateEngineState,
  } = useDBStore();
  const { loading, error, setError } = useGraphStore();
  const { handleConnect, handleDbSwitch, switchEngine } = useDatabaseActions();
  const { connected, connecting, autoCreatedDb, openReadOnly, connectMsg, databases, selectedDb } = engineStates[dbType];
  const busy = connecting || loading;
  const desktop = mode === "desktop";
  const viewer = mode === "viewer";
  const setOpenReadOnly = (val: boolean) => updateEngineState(dbType, { openReadOnly: val });
  const setSelectedDb = (val: string) => updateEngineState(dbType, { selectedDb: val });
  if (mode === "loading") return error
    ? <button className="secondary-btn" onClick={() => {setError(""); void initialize();}}>重新加载配置</button>
    : <span>正在读取配置…</span>;

  return <>
    {desktop && <div className="form-section">
      <div className="form-section-title">连接引擎</div>
      <div className="toggle-group">
        {supportedDbs.map(key => <button key={key} disabled={busy} className={`toggle-button ${dbType === key ? "is-active" : ""}`}
          onClick={() => switchEngine(key)}>{engines[key as keyof typeof engines]}{engineStates[key]?.connected ? " •" : ""}</button>)}
      </div>
    </div>}
    <form className="form-section" onSubmit={e => {e.preventDefault(); if (!busy) void handleConnect();}}>
      {viewer ? <div className="viewer-intro">
        {import.meta.env.MODE === "demo" ? <>
          <strong>谁参与了星图？</strong>
          <p>点「星图」看项目详情，展开邻居找到项目成员。试试搜索林夏，看看她擅长什么。</p>
          <div className="demo-links">
            <a href="https://github.com/xjfyt/AtlasGraph/blob/master/docs/07-user-guide/01-manual.md" target="_blank" rel="noopener noreferrer">操作手册 ↗</a>
            <a href="https://github.com/xjfyt/AtlasGraph" target="_blank" rel="noopener noreferrer">项目源码 ↗</a>
          </div>
        </> : <>
          <strong>只读浏览</strong>
          <p>选择标签或关系查看样本。点击节点查看属性，展开邻居可沿关系继续探索。</p>
        </>}
      </div> : !connected && <fieldset disabled={busy}>
        <legend className="form-section-title">{desktop ? "连接参数" : "使用 Neo4j 账号登录"}</legend>
        {dbType === "neo4j" && <Neo4jForm uri={uri} setUri={desktop ? setUri : undefined} user={user} setUser={setUser}
          password={password} setPassword={setPassword} selectedDb={selectedDb} setSelectedDb={desktop ? setSelectedDb : undefined} />}
        {dbType === "lbug" && <LbugForm lbugPath={lbugPath} setLbugPath={setLbugPath} openReadOnly={openReadOnly} setOpenReadOnly={setOpenReadOnly} />}
        {dbType === "kuzu" && <KuzuForm kuzuPath={kuzuPath} setKuzuPath={setKuzuPath} openReadOnly={openReadOnly} setOpenReadOnly={setOpenReadOnly} />}
      </fieldset>}
      {desktop && connected && databases.length > 1 && <div className="form-group">
        <label className="form-label" htmlFor="db-select">选择数据库</label>
        <select id="db-select" className="form-input" value={selectedDb} onChange={e => handleDbSwitch(e.target.value)} disabled={busy}>
          {databases.map(item => <option key={item.name} value={item.name}>{item.name} {item.is_default ? "(默认)" : ""} · {item.status}</option>)}
        </select>
      </div>}
      {(!viewer || !connected) && <button type="submit" className={connected ? "secondary-btn" : "primary-btn"} disabled={busy}>
        {connecting ? <IconSpinner /> : !connected && <IconPlug />}
        {connecting ? "正在连接…" : viewer ? "重试连接" : desktop ? connected ? "断开" : "连接" : connected ? "退出登录" : "登录"}
      </button>}
      {mode === "login" && <p className="form-hint">查询和编辑使用当前账号权限。退出后清除本页凭据和查询历史。</p>}
      {connectMsg && <div role="status" className="status-banner mt-2.5 bg-error-bg text-error-text border-error-border">{connectMsg.text}</div>}
      {autoCreatedDb && <div className="status-banner mt-2.5">已创建空库，请先执行建表语句。</div>}
    </form>
  </>;
}
