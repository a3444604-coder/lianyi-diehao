// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use crate::storage::{ProxyPool, SubscriptionNode};
use serde_json::Value;
use url::Url;


#[allow(unused_variables, dead_code)]
pub(crate) fn sanitize_singbox_outbound(ob: &mut serde_json::Map<String, Value>) {}

#[allow(unused_variables, dead_code)]
pub fn parse_subscription_content(raw: &str) -> Result<Vec<SubscriptionNode>, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn fetch_subscription_nodes(source: &str) -> Result<Vec<SubscriptionNode>, String> {
  Err("该功能已禁用".to_string())
}

#[cfg(any(all(desktop, target_os = "macos"), test))]
#[allow(unused_variables, dead_code)]
pub fn parse_macos_bypass_interface(netstat_output: &str) -> Option<String> {
  None
}

#[cfg(any(all(desktop, target_os = "windows"), test))]
#[allow(unused_variables, dead_code)]
pub fn parse_windows_bypass_interface(json_output: &str) -> Option<String> {
  None
}

#[cfg(any(desktop, mobile, test))]
#[allow(unused_variables, dead_code)]
pub(crate) fn has_ipv4_route() -> bool {
  false
}

#[derive(Debug, Clone)]
#[cfg_attr(not(desktop), allow(dead_code))]
pub struct RelayOutboundSpec {
  pub outbound: Value,
  pub bypass_tun: bool,
  pub label: String,
}

#[derive(Debug, Clone)]
#[cfg_attr(not(desktop), allow(dead_code))]
pub struct ChainedAccountSpec {
  pub account_uuid: String,
  pub landing_url: String,
  pub relay_override: Option<RelayOutboundSpec>,
}

#[allow(unused_variables, dead_code)]
pub fn parse_manual_relay_outbound(raw: &str, tag: &str) -> Result<(Value, String), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn normalize_manual_relay_input(raw: &str) -> Result<String, String> {
  Ok(raw.trim().to_string())
}

#[allow(unused_variables, dead_code)]
pub fn build_manual_proxy_outbound(
  raw_url: &str,
  tag: &str,
  detour: Option<&str>,
  bind_interface: Option<&str>,
) -> Result<Value, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn resolve_relay_outbound(
  relay: &crate::storage::RelayProxyConfig,
  pools: &[ProxyPool],
) -> Option<RelayOutboundSpec> {
  None
}

#[cfg(any(desktop, test))]
#[allow(dead_code)]
#[allow(unused_variables, dead_code)]
pub fn build_singbox_config(
  entries: &[(u16, &SubscriptionNode, bool)],
  bypass_iface: Option<&str>,
) -> Value {
  Value::Null
}

#[cfg(any(desktop, mobile, test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SingboxBypassTarget<'a> {
  Interface(&'a str),
  ProtectPath(&'a str),
}

#[cfg(any(desktop, mobile, test))]
#[allow(unused_variables, dead_code)]
pub fn build_singbox_config_full(
  entries: &[(u16, &SubscriptionNode, bool)],
  relay: Option<&RelayOutboundSpec>,
  relay_port: Option<u16>,
  chained: &[(u16, &ChainedAccountSpec)],
  bypass_iface: Option<&str>,
  enable_ipv6: bool,
) -> Value {
  Value::Null
}

#[cfg(any(desktop, mobile, test))]
#[allow(unused_variables, dead_code)]
pub fn build_singbox_config_with_bypass(
  entries: &[(u16, &SubscriptionNode, bool)],
  relay: Option<&RelayOutboundSpec>,
  relay_port: Option<u16>,
  chained: &[(u16, &ChainedAccountSpec)],
  bypass_target: Option<SingboxBypassTarget<'_>>,
  enable_ipv6: bool,
) -> Value {
  Value::Null
}

#[cfg(any(desktop, test))]
#[allow(unused_variables, dead_code)]
pub fn build_singbox_test_config(
  nodes: &[&SubscriptionNode],
  clash_api_port: u16,
  bypass_iface: Option<&str>,
  enable_ipv6: bool,
) -> Value {
  Value::Null
}

#[allow(unused_variables, dead_code)]
pub fn parse_manual_singbox_node(raw_line: &str) -> Option<SubscriptionNode> {
  None
}

#[allow(unused_variables, dead_code)]
pub fn collect_active_pool_nodes_for_accounts<'a>(
  pool: &'a ProxyPool,
  accounts: &[crate::storage::AccountRecord],
) -> Vec<&'a SubscriptionNode> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn collect_active_pool_nodes_owned(
  pool: &ProxyPool,
  accounts: &[crate::storage::AccountRecord],
) -> Vec<SubscriptionNode> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub(crate) fn apply_probe_route_info(
  result: crate::platform::ProxyTestResult,
  route_tag: &str,
  exit_info: Option<(String, Option<String>)>,
) -> crate::platform::ProxyTestResult {
  result
}

#[derive(Debug, Clone)]
pub struct PoolLocalNode {
  pub node_id: String,
  pub name: String,
  pub url: Url,
}


#[allow(unused_variables, dead_code)]
pub fn shutdown_all() {}

#[allow(unused_variables, dead_code)]
pub async fn sync_pools(
  app: &tauri::AppHandle,
  pools: &[ProxyPool],
) -> Result<(), String> {
  Ok(())
}

#[allow(unused_variables, dead_code)]
pub async fn sync_runtime(
  app: &tauri::AppHandle,
  pools: &[ProxyPool],
  relay: &crate::storage::RelayProxyConfig,
  accounts: &[crate::storage::AccountRecord],
) -> Result<(), String> {
  Ok(())
}

#[allow(unused_variables, dead_code)]
pub async fn test_subscription_nodes_temp(
  app: &tauri::AppHandle,
  nodes: &[SubscriptionNode],
  bypass_tun: bool,
  enable_ipv6: bool,
  target_url: Option<&str>,
) -> Result<Vec<(String, String, Result<(u64, String), String>)>, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn validate_subscription_nodes(
  nodes: &[SubscriptionNode],
  enable_ipv6: bool,
) -> Result<(), String> {
  Ok(())
}

#[allow(unused_variables, dead_code)]
pub fn update_android_bypass_network(network_handle: u64) {}

#[allow(unused_variables, dead_code)]
pub fn get_pool_local_nodes(pool_id: &str) -> Vec<PoolLocalNode> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn get_pool_local_proxies(pool_id: &str) -> Vec<Url> {
  Vec::new()
}


#[allow(unused_variables, dead_code)]
pub fn is_runtime_alive() -> bool { false }

#[allow(unused_variables, dead_code)]
pub fn is_managed_local_port(port: u16) -> bool { false }

#[allow(unused_variables, dead_code)]
pub fn recent_runtime_stderr_hint() -> Option<String> { None }

#[allow(unused_variables, dead_code)]
pub fn last_sync_error() -> Option<String> { None }

#[allow(unused_variables, dead_code)]
pub fn get_chained_account_proxy(account_uuid: &str) -> Option<Url> { None }

#[allow(unused_variables, dead_code)]
pub fn get_relay_local_proxy() -> Option<Url> { None }

#[allow(unused_variables, dead_code)]
pub async fn probe_chained_proxy_temp(
  app: &tauri::AppHandle,
  relay_spec: &RelayOutboundSpec,
  landing_url: &str,
  entry_url: &str,
  enable_ipv6: bool,
) -> Result<crate::platform::ProxyTestResult, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn get_skipped_pool_node_reason(pool_id: &str, node_id: &str) -> Option<String> { None }

#[allow(unused_variables, dead_code)]
pub async fn probe_subscription_node_temp(
  app: &tauri::AppHandle,
  node: &SubscriptionNode,
  entry_url: &str,
  bypass_tun: bool,
  enable_ipv6: bool,
  route_tag: &str,
) -> Result<crate::platform::ProxyTestResult, String> {
  Err("该功能已禁用".to_string())
}
