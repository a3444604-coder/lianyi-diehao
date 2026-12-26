// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use crate::providers::ProviderId;
use crate::session_manager::SessionManager;
use crate::storage::{GroupChatMessage, GroupChatRecord, NoteRecord, WebDavConfig};
use crate::sync_bundle::CloudSyncTestResult;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::AppHandle;


#[allow(unused_variables, dead_code)]
pub fn official_server_url() -> Option<String> {
  None
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfHostedAuthResult {
  pub user_id: String,
  pub username: String,
  pub device_id: String,
  pub access_token: String,
  #[serde(default)]
  pub plan: String,
  #[serde(default)]
  pub plan_expires_at_ms: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfHostedDevicesResponse {
  #[serde(default)]
  pub username: String,
  #[serde(default)]
  pub plan: String,
  #[serde(default)]
  pub plan_expires_at_ms: u64,
  #[serde(default)]
  pub max_devices: u32,
  #[serde(default)]
  pub devices: Vec<SelfHostedDeviceInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfHostedDeviceInfo {
  pub device_id: String,
  pub device_name: String,
  pub platform: String,
  pub created_at_ms: u64,
  pub last_seen_ms: u64,
  pub current: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfHostedEventEnvelope {
  pub seq: u64,
  pub event_id: String,
  pub device_id: String,
  pub kind: String,
  pub entity_id: String,
  pub ciphertext: String,
  pub created_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum SyncEventPayload {
  GroupUpsert {
    group: GroupChatRecord,
  },
  GroupMessageUpsert {
    #[serde(rename = "groupId")]
    group_id: String,
    message: GroupChatMessage,
  },
  GroupDelete {
    #[serde(rename = "groupId")]
    group_id: String,
    #[serde(rename = "deletedAtMs")]
    deleted_at_ms: u64,
  },
  DirectMessageUpsert {
    #[serde(rename = "providerId")]
    provider_id: ProviderId,
    #[serde(rename = "accountUuid")]
    account_uuid: String,
    #[serde(default, rename = "threadUrl")]
    thread_url: Option<String>,
    message: GroupChatMessage,
  },
  NoteUpsert {
    note: NoteRecord,
  },
  NoteDelete {
    #[serde(rename = "noteId")]
    note_id: String,
    #[serde(rename = "deletedAtMs")]
    deleted_at_ms: u64,
  },
  RemoteHostPresence {
    #[serde(rename = "deviceId")]
    device_id: String,
    #[serde(rename = "deviceName")]
    device_name: String,
    platform: String,
    #[serde(rename = "remoteControlEnabled")]
    remote_control_enabled: bool,
    #[serde(default, rename = "hostedAgentIds")]
    hosted_agent_ids: Vec<String>,
    #[serde(rename = "updatedAtMs")]
    updated_at_ms: u64,
  },
  RemoteTaskDispatch {
    #[serde(rename = "targetDeviceId")]
    target_device_id: String,
    #[serde(rename = "sourceDeviceId")]
    source_device_id: String,
    #[serde(rename = "providerId")]
    provider_id: ProviderId,
    #[serde(rename = "accountUuid")]
    account_uuid: String,
    #[serde(rename = "userMsgId")]
    user_msg_id: String,
    #[serde(rename = "assistantMsgId")]
    assistant_msg_id: String,
    content: String,
    #[serde(default)]
    attachments: Vec<crate::protocol_client::DirectUploadAttachment>,
    #[serde(rename = "createdAtMs")]
    created_at_ms: u64,
  },
  RemoteApprovalDecision {
    #[serde(rename = "targetDeviceId")]
    target_device_id: String,
    #[serde(rename = "providerId")]
    provider_id: ProviderId,
    #[serde(rename = "accountUuid")]
    account_uuid: String,
    #[serde(rename = "msgId")]
    msg_id: String,
    #[serde(rename = "approvalId")]
    approval_id: String,
    decision: String,
  },
  RemoteTaskCancel {
    #[serde(rename = "targetDeviceId")]
    target_device_id: String,
    #[serde(rename = "providerId")]
    provider_id: ProviderId,
    #[serde(rename = "accountUuid")]
    account_uuid: String,
    #[serde(rename = "msgId")]
    msg_id: String,
  },
  RemoteToolCall {
    #[serde(rename = "callId")]
    call_id: String,
    #[serde(rename = "targetDeviceId")]
    target_device_id: String,
    #[serde(rename = "sourceDeviceId")]
    source_device_id: String,
    tool: String,
    args: serde_json::Value,
    #[serde(rename = "callerName")]
    caller_name: String,
    #[serde(rename = "approvedByUser")]
    approved_by_user: bool,
  },
  RemoteToolResult {
    #[serde(rename = "callId")]
    call_id: String,
    #[serde(rename = "targetDeviceId")]
    target_device_id: String,
    #[serde(rename = "sourceDeviceId")]
    source_device_id: String,
    ok: bool,
    text: String,
    #[serde(rename = "screenshotJpegB64")]
    screenshot_jpeg_b64: Option<String>,
    #[serde(rename = "outboundFileName")]
    outbound_file_name: Option<String>,
    #[serde(rename = "outboundFileBlobSha256")]
    outbound_file_blob_sha256: Option<String>,
    #[serde(rename = "outboundFileMime")]
    outbound_file_mime: Option<String>,
    #[serde(rename = "outboundFileSizeBytes")]
    outbound_file_size_bytes: Option<u64>,
  },
}

impl SyncEventPayload {
  pub fn expected_kind(&self) -> &'static str {
    match self {
      Self::GroupUpsert { .. } => "group_upsert",
      Self::GroupMessageUpsert { .. } => "group_message_upsert",
      Self::GroupDelete { .. } => "group_delete",
      Self::DirectMessageUpsert { .. } => "direct_message_upsert",
      Self::NoteUpsert { .. } => "note_upsert",
      Self::NoteDelete { .. } => "note_delete",
      Self::RemoteHostPresence { .. } => "remote_host_presence",
      Self::RemoteTaskDispatch { .. } => "remote_task_dispatch",
      Self::RemoteApprovalDecision { .. } => "remote_approval_decision",
      Self::RemoteTaskCancel { .. } => "remote_task_cancel",
      Self::RemoteToolCall { .. } => "remote_tool_call",
      Self::RemoteToolResult { .. } => "remote_tool_result",
    }
  }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SelfHostedSyncStatus {
  pub connected: bool,
  pub connecting: bool,
  pub latest_seq: u64,
  pub last_error: Option<String>,
}

#[allow(unused_variables, dead_code)]
pub fn same_server_origin(a: &str, b: &str) -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn is_legacy_official_server_url(raw: &str) -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn migrate_legacy_official_server_urls(store: &mut crate::storage::AccountsStoreFile) -> bool {
  false
}

#[allow(unused_variables, dead_code)]
pub fn normalize_self_hosted_url(raw_url: &str) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn build_ws_url(base_http_url: &str) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn stable_hardware_device_id() -> Option<String> {
  None
}

#[allow(unused_variables, dead_code)]
pub fn default_device_name() -> String {
  "本地设备".to_string()
}

#[allow(unused_variables, dead_code)]
pub async fn resolve_stable_device_identity(app: &AppHandle, fallback_id: &str) -> (String, String) {
  (fallback_id.to_string(), default_device_name())
}

#[allow(unused_variables, dead_code)]
pub async fn auth_register_or_login(
  app: &AppHandle,
  base_url: &str,
  username: &str,
  password: &str,
  invite_code: Option<&str>,
  turnstile_token: Option<&str>,
  device_id: Option<&str>,
  is_register: bool,
) -> Result<(String, SelfHostedAuthResult), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn list_devices_with_profile(
  app: &AppHandle,
  base_url: &str,
  token: &str,
) -> Result<SelfHostedDevicesResponse, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn list_devices(
  app: &AppHandle,
  base_url: &str,
  token: &str,
) -> Result<Vec<SelfHostedDeviceInfo>, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn revoke_device(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  device_id: &str,
) -> Result<(), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn logout(app: &AppHandle, base_url: &str, token: &str) -> Result<(), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn change_password(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  old_password: &str,
  new_password: &str,
) -> Result<(), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn send_password_reset_code(
  app: &AppHandle,
  base_url: &str,
  email: &str,
  turnstile_token: Option<&str>,
) -> Result<u64, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn confirm_password_reset(
  app: &AppHandle,
  base_url: &str,
  email: &str,
  code: &str,
  new_password: &str,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn reset_cloud_e2ee(
  app: &AppHandle,
  base_url: &str,
  token: &str,
) -> Result<(), String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn test_connection(
  app: &AppHandle,
  base_url: &str,
  token: &str,
) -> Result<CloudSyncTestResult, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn push_snapshot(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  encrypted_json: &str,
  expected_revision: Option<u64>,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn pull_snapshot(
  app: &AppHandle,
  base_url: &str,
  token: &str,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn push_single_event(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  passphrase: &str,
  event_id: &str,
  kind: &str,
  entity_id: &str,
  payload: &SyncEventPayload,
) -> Result<u64, String> {
  Err("该功能已禁用".to_string())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullEventsResult {
  #[serde(default)]
  pub latest_seq: u64,
  #[serde(default)]
  pub has_more: bool,
  #[serde(default)]
  pub events: Vec<SelfHostedEventEnvelope>,
}

#[allow(unused_variables, dead_code)]
pub async fn pull_events(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  since_seq: u64,
  limit: usize,
) -> Result<PullEventsResult, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub fn decrypt_event_payload(
  ciphertext: &str,
  passphrase: &str,
) -> Result<SyncEventPayload, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn upload_encrypted_blob(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  passphrase: &str,
  plaintext: &[u8],
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn download_encrypted_blob(
  app: &AppHandle,
  base_url: &str,
  token: &str,
  passphrase: &str,
  sha256: &str,
) -> Result<Vec<u8>, String> {
  Err("该功能已禁用".to_string())
}

#[derive(Debug, Default)]
pub struct SelfHostedRealtimeRuntime;

impl SelfHostedRealtimeRuntime {
  #[allow(unused_variables, dead_code)]
  pub fn new() -> Arc<Self> {
    Arc::new(Self)
  }

  #[allow(unused_variables, dead_code)]
  pub fn status(&self) -> SelfHostedSyncStatus {
    SelfHostedSyncStatus::default()
  }

  #[allow(unused_variables, dead_code)]
  pub fn stop(&self) {}

  #[allow(unused_variables, dead_code)]
  pub fn advance_seq(&self, seq: u64) {}

  #[allow(unused_variables, dead_code)]
  pub fn sync_with_config(
      self: &Arc<Self>,
      mgr: Arc<SessionManager>,
      app: AppHandle,
      cfg: WebDavConfig,
    ) {}
}
