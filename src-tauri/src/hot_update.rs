// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::AppHandle;


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FrontendBundleFile {
  pub path: String,
  pub sha256: String,
  #[serde(default)]
  pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FrontendBundleManifest {
  pub bundle_version: String,
  pub min_core_version: String,
  pub max_core_version: String,
  pub entry_js: String,
  #[serde(default)]
  pub entry_css: Vec<String>,
  #[serde(default)]
  pub notes: String,
  #[serde(default)]
  pub pub_date: String,
  pub files: Vec<FrontendBundleFile>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FrontendHotUpdateCheck {
  pub available: bool,
  pub bundle_version: Option<String>,
  pub notes: Option<String>,
  pub changed_files: usize,
  pub total_files: usize,
  pub changed_bytes: u64,
  pub active_version: Option<String>,
}

#[allow(unused_variables, dead_code)]
pub fn clear_active_hot_bundle(app_data_dir: &Path) {}

#[allow(unused_variables, dead_code)]
pub fn mark_hot_bundle_boot_ok(app_data_dir: &Path) {}

#[allow(unused_variables, dead_code)]
pub fn active_hot_bundle_version(app: &AppHandle) -> Option<String> {
  None
}

#[allow(unused_variables, dead_code)]
pub fn serve_hotdist_request(
  app_data_dir: &Path,
  raw_path: &str,
) -> tauri::http::Response<Vec<u8>> {
  tauri::http::Response::builder().status(404).body(Vec::new()).expect("static 404 response")
}

#[allow(unused_variables, dead_code)]
pub async fn check_frontend_hot_update(app: &AppHandle) -> Option<FrontendHotUpdateCheck> {
  None
}

#[allow(unused_variables, dead_code)]
pub async fn apply_frontend_hot_update(
  app: &AppHandle,
) -> Result<crate::updater::InstallUpdateOutcome, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn rollback_frontend_hot_update(app: &AppHandle) -> Result<(), String> {
  Err("该功能已禁用".to_string())
}
