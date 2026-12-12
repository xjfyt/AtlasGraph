pub mod database;

use database::{
    AppError, AppState, ConnectRequest, ConnectResponse, DatabaseInfo, GraphData, QueryRequest,
    SchemaStats,
};
use tauri::State;

#[tauri::command]
async fn get_supported_dbs() -> Result<Vec<String>, String> {
    Ok(vec![
        #[cfg(feature = "neo4j")]
        "neo4j".to_string(),
        #[cfg(feature = "lbug")]
        "lbug".to_string(),
        #[cfg(feature = "kuzu")]
        "kuzu".to_string(),
    ])
}

// ===== Tauri Commands =====

/// 连接数据库
#[tauri::command]
async fn connect_db(
    _webview: tauri::Webview,
    state: State<'_, AppState>,
    request: ConnectRequest,
) -> Result<ConnectResponse, AppError> {
    #[cfg(target_os = "android")]
    init_android_verifier(_webview).await?;
    database::connect(&state, &request).await
}

#[cfg(target_os = "android")]
async fn init_android_verifier(webview: tauri::Webview) -> Result<(), AppError> {
    let (send, receive) = tokio::sync::oneshot::channel();
    webview
        .with_webview(move |view| {
            view.jni_handle().exec(move |env, activity, _| {
                let result = env
                    .call_method(
                        activity,
                        "getApplicationContext",
                        "()Landroid/content/Context;",
                        &[],
                    )
                    .and_then(|value| value.l())
                    .and_then(|context| {
                        rustls_platform_verifier::android::init_with_env(env, context)
                    });
                let _ = send.send(result.map_err(|e| e.to_string()));
            });
        })
        .map_err(|e| AppError::SystemError(e.to_string()))?;
    receive
        .await
        .map_err(|e| AppError::SystemError(e.to_string()))?
        .map_err(|e| AppError::SystemError(format!("Android 证书组件初始化失败: {e}")))
}

/// 列出当前连接可用的数据库
#[tauri::command]
async fn list_databases(
    state: State<'_, AppState>,
    db_type: String,
) -> Result<Vec<DatabaseInfo>, AppError> {
    database::list_databases(&state, &db_type).await
}

/// 切换到指定数据库
#[tauri::command]
async fn switch_database(
    state: State<'_, AppState>,
    db_type: String,
    db_name: String,
) -> Result<String, AppError> {
    database::switch_database(&state, &db_type, &db_name).await
}

/// 执行 Cypher 查询
#[tauri::command]
async fn execute_cypher(
    state: State<'_, AppState>,
    request: QueryRequest,
) -> Result<GraphData, AppError> {
    let db_type = request.db_type.unwrap_or_else(|| "lbug".to_string());
    database::execute(&state, &db_type, &request.query).await
}

#[tauri::command]
async fn show_window(_window: tauri::Window) {
    // On Android the Activity is already visible. Window::show is desktop-only.
    #[cfg(desktop)]
    let _ = _window.show();
}

#[tauri::command]
async fn get_schema_stats(
    state: State<'_, AppState>,
    db_type: String,
) -> Result<SchemaStats, AppError> {
    database::get_schema_stats(&state, &db_type).await
}

#[tauri::command]
async fn disconnect_db(state: State<'_, AppState>, db_type: String) -> Result<String, AppError> {
    database::disconnect(&state, &db_type).await
}

// ===== 应用入口 =====

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            connect_db,
            list_databases,
            switch_database,
            execute_cypher,
            show_window,
            get_schema_stats,
            disconnect_db,
            get_supported_dbs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
