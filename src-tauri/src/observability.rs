// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticPreview {
  pub report_server_configured: bool,
  pub platform: String,
  pub app_version: String,
  pub os_info: String,
  pub log_lines: usize,
  pub byte_size: usize,
  pub meta: Value,
  pub logs_preview: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticSubmitResult {
  pub report_id: Option<String>,
  pub uploaded: bool,
  pub saved_local_path: Option<String>,
  pub log_lines: usize,
  pub byte_size: usize,
  pub message: String,
}

#[allow(unused_variables, dead_code)]
pub fn sanitize_diagnostic_text(input: &str) -> String {
  String::new()
}

#[allow(unused_variables, dead_code)]
pub fn init(app_data_dir: PathBuf) {}

#[allow(unused_variables, dead_code)]
pub fn get_install_id() -> String {
  String::new()
}

#[allow(unused_variables, dead_code)]
pub fn set_telemetry_enabled(enabled: bool) {}

#[allow(unused_variables, dead_code)]
pub fn is_telemetry_enabled() -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn log_event(level: &str, category: &str, message: &str) {}

#[allow(unused_variables, dead_code)]
pub fn log_account_audit(provider: &str, uuid: &str, action: &str, outcome: &str, detail: &str) {}

#[allow(unused_variables, dead_code)]
pub fn read_sanitized_logs(max_bytes: usize) -> (String, usize) {
  (String::new(), 0)
}

#[allow(unused_variables, dead_code)]
pub fn is_valid_feature_name(raw: &str) -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn record_feature(feature: &str) {}

#[allow(unused_variables, dead_code)]
pub fn normalized_platform_name() -> &'static str {
  if cfg!(target_os = "macos") { "macos" } else if cfg!(target_os = "windows") { "windows" } else if cfg!(target_os = "android") { "android" } else if cfg!(target_os = "ios") { "ios" } else { "linux" }
}

#[allow(unused_variables, dead_code)]
pub fn os_info_label() -> String {
  String::new()
}

#[allow(unused_variables, dead_code)]
pub async fn flush_telemetry_once(
  base_url: &str,
  locale: &str,
) -> Result<usize, String> {
  Ok(0)
}

#[allow(unused_variables, dead_code)]
pub async fn submit_diagnostic_report_to_server(
  base_url: &str,
  access_token: Option<&str>,
  summary: &str,
  meta: &Value,
  logs: &str,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}
