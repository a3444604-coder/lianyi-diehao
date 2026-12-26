// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use crate::session_manager::SessionManager;
use crate::storage::{
  LocalMcpServerConfig, LocalMcpStatus, McpDiscoveredToolInfo, McpServerConfig,
};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Arc;
use tauri::AppHandle;


#[derive(Debug, Clone)]
pub struct DiscoveredMcpBinding {
  pub server: McpServerConfig,
  pub remote_name: String,
}

#[allow(unused_variables, dead_code)]
pub fn sanitize_mcp_input_schema(raw: Value) -> Value {
  raw
}

#[allow(unused_variables, dead_code)]
pub fn build_namespaced_tool_name(
  server_id: &str,
  tool_name: &str,
  used: &mut HashMap<String, DiscoveredMcpBinding>,
) -> String {
  tool_name.to_string()
}

#[allow(unused_variables, dead_code)]
pub async fn list_server_tools(cfg: &McpServerConfig) -> Result<Vec<McpDiscoveredToolInfo>, String> {
  Err("该功能已禁用".to_string())
}

#[derive(Debug, Default)]
pub struct McpClientPool;

impl McpClientPool {
  #[allow(unused_variables, dead_code)]
  pub fn new() -> Self {
    Self
  }

  #[allow(unused_variables, dead_code)]
  pub async fn discover_enabled_tools(
      &self,
      servers: &[McpServerConfig],
    ) -> (Vec<Value>, HashMap<String, DiscoveredMcpBinding>, Vec<String>) {
    (Vec::new(), std::collections::HashMap::new(), Vec::new())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn call_tool(
      &self,
      binding: &DiscoveredMcpBinding,
      arguments: Value,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }
}

#[allow(unused_variables, dead_code)]
pub fn build_openai_tool_schemas_with_mcp(
  base_schemas: &[Value],
  mcp_schemas: &[Value],
) -> Vec<Value> {
  base_schemas.to_vec()
}

#[allow(unused_variables, dead_code)]
pub fn desktop_tools_to_mcp_list() -> Vec<Value> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn diehao_studio_tools_to_mcp_list() -> Vec<Value> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn diehao_tools_to_mcp_list() -> Vec<Value> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn is_brain_orchestration_tool(name: &str) -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn brain_orchestration_tool_schemas() -> Vec<Value> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn summarize_brain_orchestration_tool(name: &str, args: &Value) -> String {
  String::new()
}

#[allow(unused_variables, dead_code)]
pub async fn execute_brain_orchestration_tool(
  app: &AppHandle,
  mgr: &Arc<SessionManager>,
  tool_name: &str,
  args: &Value,
  exclude_key: Option<&crate::storage::AccountKey>,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn parse_brain_dispatch_blocks(text: &str) -> Vec<(String, Value)> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn strip_brain_dispatch_blocks_for_display(text: &str) -> String {
  text.to_string()
}

#[derive(Debug, Default)]
pub struct LocalMcpServerRuntime;

impl LocalMcpServerRuntime {
  #[allow(unused_variables, dead_code)]
  pub fn new(initial_cfg: LocalMcpServerConfig) -> Arc<Self> {
    Arc::new(Self)
  }

  #[allow(unused_variables, dead_code)]
  pub fn status(&self) -> LocalMcpStatus {
    LocalMcpStatus {
          supported: false, enabled: false, running: false, port: 0,
          token: String::new(), endpoint: String::new(),
          last_error: Some("该功能已禁用".to_string()),
        }
  }

  #[allow(unused_variables, dead_code)]
  pub fn stop(&self) {}

  #[allow(unused_variables, dead_code)]
  pub async fn sync_with_config(
      self: &Arc<Self>,
      app: tauri::AppHandle,
      mgr: Arc<SessionManager>,
      next_cfg: LocalMcpServerConfig,
    ) {}
}
