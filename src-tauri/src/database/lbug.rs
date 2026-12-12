use super::{embedded, AppError, AppState, ConnectRequest, ConnectResponse};

pub use super::embedded::{execute, get_schema_stats};

pub async fn connect(state: &AppState, req: &ConnectRequest) -> Result<ConnectResponse, AppError> {
    embedded::connect(
        state,
        "Ladybug",
        req.lbug_path.as_deref(),
        req.read_only.unwrap_or(false),
    )
    .await
}
