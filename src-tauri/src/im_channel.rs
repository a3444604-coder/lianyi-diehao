// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use crate::session_manager::SessionManager;
use crate::storage::{
  AccountKey, GroupWorkflowMode, ImChannelConfig, ImChannelKind, ImChannelRuntimeStatus,
  ImWechatQrPollResult, ImWechatQrStartResult,
};
use serde_json::Value;
use std::sync::Arc;
use tauri::AppHandle;


#[allow(unused_variables, dead_code)]
pub fn validate_wechat_base_url(raw: &str) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn strip_note_action_blocks(text: &str) -> String {
  text.to_string()
}

#[allow(unused_variables, dead_code)]
pub fn split_text_chunks(text: &str, max_chars: usize, max_chunks: usize) -> Vec<String> {
  if text.is_empty() { Vec::new() } else { vec![text.to_string()] }
}

#[allow(unused_variables, dead_code)]
pub fn is_sender_allowed(cfg: &ImChannelConfig, sender_id: &str) -> bool {
  false
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InboundMessage {
  pub channel_id: String,
  pub channel_name: String,
  pub kind: ImChannelKind,
  pub sender_id: String,
  pub sender_label: String,
  pub peer_id: String,
  pub is_group_peer: bool,
  pub reply_token: String,
  pub text: String,
}

#[derive(Debug, Clone, Default)]
pub struct QqTokenCache;

impl QqTokenCache {
  #[allow(unused_variables, dead_code)]
  pub fn new(app_id: String, client_secret: String, client: reqwest::Client) -> Self {
    Self
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_token(&self, force_refresh: bool) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }
}

#[derive(Debug, Clone, Default)]
pub enum OutboundSink { #[default] Disabled }

impl OutboundSink {
  #[allow(unused_variables, dead_code)]
  pub async fn send_typing(&self) {}

  #[allow(unused_variables, dead_code)]
  pub async fn send_text(&self, raw_text: &str) -> Result<(), String> {
    Err("该功能已禁用".to_string())
  }
}

#[allow(unused_variables, dead_code)]
pub fn build_wechat_send_payload(to_user_id: &str, context_token: &str, text: &str) -> Value {
  Value::Null
}

#[allow(unused_variables, dead_code)]
pub async fn start_wechat_qr_login(raw_base_url: &str) -> Result<ImWechatQrStartResult, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn poll_wechat_qr_login(
  raw_base_url: &str,
  qrcode: &str,
) -> Result<ImWechatQrPollResult, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn parse_wechat_inbound_msgs(
  channel_id: &str,
  channel_name: &str,
  val: &Value,
) -> Vec<(String, InboundMessage)> {
  Vec::new()
}

#[allow(unused_variables, dead_code)]
pub fn parse_qq_dispatch_event(
  channel_id: &str,
  channel_name: &str,
  event_type: &str,
  data: &Value,
) -> Option<InboundMessage> {
  None
}

pub enum ImCommand {
  Help,
  ListGroups,
  ListMembers,
  ListAccounts,
  Status,
  Mode(String),
  Commander(String),
  UseTarget(String),
  UseGroup(String),
  UseAccount(String),
  Unknown(String),
}

#[allow(unused_variables, dead_code)]
pub fn parse_workflow_mode_arg(raw: &str) -> Option<GroupWorkflowMode> {
  None
}

#[allow(unused_variables, dead_code)]
pub fn workflow_mode_label(mode: GroupWorkflowMode) -> &'static str {
  ""
}

#[allow(unused_variables, dead_code)]
pub fn resolve_im_group_mentions(
  content: &str,
  members: &[(usize, AccountKey, String, String, bool, bool)],
) -> (bool, Vec<AccountKey>) {
  (false, Vec::new())
}

#[allow(unused_variables, dead_code)]
pub fn parse_im_command(raw_text: &str) -> Option<ImCommand> {
  None
}

#[allow(unused_variables, dead_code)]
pub fn is_im_admin(cfg: &ImChannelConfig, sender_id: &str) -> bool {
  false
}

#[derive(Debug, Default)]
pub struct ImChannelRuntime;

impl ImChannelRuntime {
  #[allow(unused_variables, dead_code)]
  pub fn new() -> Arc<Self> {
    Arc::new(Self)
  }

  #[allow(unused_variables, dead_code)]
  pub fn statuses(&self, configs: &[ImChannelConfig]) -> Vec<ImChannelRuntimeStatus> {
    configs.iter().map(|cfg| ImChannelRuntimeStatus {
          id: cfg.id.clone(), running: false, connected: false,
          state_label: "已禁用".to_string(), last_error: None,
          last_inbound_at_ms: None, last_sender_id: None, handled_count: 0,
        }).collect()
  }

  #[allow(unused_variables, dead_code)]
  pub fn stop_all(&self) {}

  #[allow(unused_variables, dead_code)]
  pub async fn push_to_bound_group_channels(
      &self,
      configs: &[ImChannelConfig],
      group_id: &str,
      text: &str,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub fn sync_channels(
      self: &Arc<Self>,
      mgr: Arc<SessionManager>,
      app: AppHandle,
      channels: Vec<ImChannelConfig>,
    ) {}
}
