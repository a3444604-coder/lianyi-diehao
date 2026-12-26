// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use super::*;


impl SessionManager {
  #[allow(unused_variables, dead_code)]
  #[allow(dead_code)]
    pub(super) fn collect_provider_cookie_urls(spec: &ProviderSpec) -> Vec<Url> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  pub(super) async fn build_sync_bundle_payload(
      &self,
      app: &AppHandle,
      include_proxy: bool,
      account_keys: Option<&[String]>,
      include_history: bool,
      include_full_config: bool,
      allow_cold_webview_cookies: bool,
    ) -> Result<(crate::sync_bundle::SyncBundlePayload, usize), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  fn merge_chat_messages(local: &mut Vec<GroupChatMessage>, incoming: Vec<GroupChatMessage>) {}

  #[allow(unused_variables, dead_code)]
  fn merge_chat_topic(chat: &mut CueDirectChatRecord, topic: DirectChatTopic) {}

  #[allow(unused_variables, dead_code)]
  pub(super) async fn apply_sync_bundle(
      self: &Arc<Self>,
      app: &AppHandle,
      payload: crate::sync_bundle::SyncBundlePayload,
      include_proxy: bool,
      include_full_config: bool,
    ) -> Result<ImportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn export_sync_bundle(
      &self,
      app: &AppHandle,
      passphrase: String,
      include_proxy: bool,
      account_keys: Option<Vec<String>>,
      include_full_config: bool,
    ) -> Result<crate::sync_bundle::ExportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn import_sync_bundle(
      self: &Arc<Self>,
      app: &AppHandle,
      bundle_json: String,
      passphrase: String,
      include_proxy: bool,
      include_full_config: bool,
    ) -> Result<ImportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn start_lan_sync_share(
      &self,
      app: &AppHandle,
      passphrase: Option<String>,
      include_proxy: bool,
      account_keys: Option<Vec<String>>,
      include_full_config: bool,
    ) -> Result<crate::sync_bundle::LanSyncShareInfo, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn start_relay_sync_share(
      &self,
      app: &AppHandle,
      relay_url: Option<String>,
      include_proxy: bool,
      account_keys: Option<Vec<String>>,
      include_full_config: bool,
    ) -> Result<crate::sync_bundle::LanSyncShareInfo, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn stop_lan_sync_share(&self, app: &AppHandle) -> Result<(), String> {
    Ok(())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn pull_lan_sync_share(
      self: &Arc<Self>,
      app: &AppHandle,
      address: String,
      passphrase: String,
      include_proxy: bool,
      include_full_config: bool,
    ) -> Result<ImportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn scan_sync_qr_code(&self, app: &AppHandle) -> Result<ScanQrResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub(super) async fn persist_cloud_sync_config(
      &self,
      app: &AppHandle,
      req_cfg: &crate::sync_bundle::CloudSyncRequestConfig,
      resolved_gist_id: Option<&str>,
      sync_passphrase: Option<&str>,
      exported_at_ms: Option<u64>,
      status_note: Option<&str>,
    ) -> Result<(), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn test_cloud_sync(
      &self,
      app: &AppHandle,
      cfg: crate::sync_bundle::CloudSyncRequestConfig,
    ) -> Result<crate::sync_bundle::CloudSyncTestResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn push_cloud_sync(
      &self,
      app: &AppHandle,
      cfg: crate::sync_bundle::CloudSyncRequestConfig,
      passphrase: String,
      include_proxy: bool,
      account_keys: Option<Vec<String>>,
      include_full_config: bool,
    ) -> Result<crate::sync_bundle::CloudSyncPushResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn pull_cloud_sync(
      self: &Arc<Self>,
      app: &AppHandle,
      cfg: crate::sync_bundle::CloudSyncRequestConfig,
      passphrase: String,
      include_proxy: bool,
      include_full_config: bool,
    ) -> Result<ImportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn update_cloud_sync_config(
      self: &Arc<Self>,
      app: &AppHandle,
      cfg: crate::sync_bundle::CloudSyncRequestConfig,
      sync_passphrase: &str,
      auto_sync_enabled: bool,
      auto_pull_on_startup: bool,
      auto_push_on_auth: bool,
      auto_pull_on_resume: bool,
      auto_push_interval_mins: u16,
      auto_include_proxy: bool,
      auto_include_full_config: Option<bool>,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn export_cloud_sync_config_qr(
      &self,
      cfg: crate::sync_bundle::CloudSyncRequestConfig,
      sync_passphrase: String,
      auto_sync_enabled: bool,
      auto_pull_on_startup: bool,
      auto_push_on_auth: bool,
      auto_pull_on_resume: bool,
      auto_push_interval_mins: u16,
      auto_include_proxy: bool,
    ) -> Result<crate::sync_bundle::CloudSyncConfigQrResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn import_cloud_sync_config_uri(
      self: &Arc<Self>,
      app: &AppHandle,
      raw_uri: String,
      pull_now: bool,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn test_webdav_sync(
      &self,
      app: &AppHandle,
      url: String,
      username: String,
      password: String,
      filename: Option<String>,
    ) -> Result<crate::sync_bundle::WebDavTestResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn push_webdav_sync(
      &self,
      app: &AppHandle,
      url: String,
      username: String,
      password: String,
      filename: Option<String>,
      passphrase: String,
      include_proxy: bool,
      account_keys: Option<Vec<String>>,
      include_full_config: bool,
    ) -> Result<crate::sync_bundle::WebDavPushResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn pull_webdav_sync(
      self: &Arc<Self>,
      app: &AppHandle,
      url: String,
      username: String,
      password: String,
      filename: Option<String>,
      passphrase: String,
      include_proxy: bool,
      include_full_config: bool,
    ) -> Result<ImportSyncBundleResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn update_webdav_auto_sync(
      self: &Arc<Self>,
      app: &AppHandle,
      url: &str,
      username: &str,
      password: &str,
      filename: Option<&str>,
      sync_passphrase: &str,
      auto_sync_enabled: bool,
      auto_pull_on_startup: bool,
      auto_push_interval_mins: u16,
      auto_include_proxy: bool,
      auto_include_full_config: Option<bool>,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  async fn encrypt_sync_bundle_async(
      payload: crate::sync_bundle::SyncBundlePayload,
      passphrase: String,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  async fn decrypt_sync_bundle_async(
      bundle_json: String,
      passphrase: String,
    ) -> Result<crate::sync_bundle::SyncBundlePayload, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub(super) async fn update_webdav_sync_meta(
      &self,
      app: &AppHandle,
      sync_at_ms: Option<u64>,
      remote_exported_at_ms: Option<u64>,
      status: String,
      resolved_gist_id: Option<&str>,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) fn schedule_auth_cloud_push(self: &Arc<Self>, app: &AppHandle) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) fn trigger_cloud_pull_on_resume(
      self: &Arc<Self>,
      app: &AppHandle,
      cooldown_ms: u64,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn run_cloud_auto_pull(self: &Arc<Self>, app: &AppHandle, is_startup: bool) -> bool {
    false
  }

  #[allow(unused_variables, dead_code)]
  pub(super) async fn run_cloud_auto_push(
      self: &Arc<Self>,
      app: &AppHandle,
      trigger: CloudAutoPushTrigger,
    ) -> CloudAutoPushOutcome {
    CloudAutoPushOutcome::Skipped
  }

  #[allow(unused_variables, dead_code)]
  pub(super) fn group_metadata_event_payload(
      g: &GroupChatRecord,
    ) -> crate::self_hosted_sync::SyncEventPayload {
    let mut slim = g.clone();
        slim.messages.clear();
        crate::self_hosted_sync::SyncEventPayload::GroupUpsert { group: slim }
  }

  #[allow(unused_variables, dead_code)]
  pub(super) fn sanitize_sync_message_for_event(msg: &GroupChatMessage) -> GroupChatMessage {
    msg.clone()
  }

  #[allow(unused_variables, dead_code)]
  pub(super) fn merge_message_media_sync_blobs(
      existing: &mut GroupChatMessage,
      incoming: &GroupChatMessage,
    ) -> bool {
    false
  }

  #[allow(unused_variables, dead_code)]
  pub(super) async fn ensure_self_hosted_media_blobs_uploaded(
      &self,
      app: &AppHandle,
      url: &str,
      token: &str,
      passphrase: &str,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) fn spawn_self_hosted_event_push(
      app: &AppHandle,
      cfg: &crate::storage::WebDavConfig,
      rt: &Arc<crate::self_hosted_sync::SelfHostedRealtimeRuntime>,
      kind: &'static str,
      entity_id: String,
      payload: crate::self_hosted_sync::SyncEventPayload,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub(super) fn spawn_self_hosted_event_push_with_media(
      app: &AppHandle,
      cfg: &crate::storage::WebDavConfig,
      rt: &Arc<crate::self_hosted_sync::SelfHostedRealtimeRuntime>,
      app_data_dir: Option<PathBuf>,
      kind: &'static str,
      entity_id: String,
      payload: crate::self_hosted_sync::SyncEventPayload,
    ) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn enqueue_group_upsert_by_id(&self, app: &AppHandle, group_id: &str) {}

  #[allow(unused_variables, dead_code)]
  pub(super) fn resolve_remote_target_for_external(
      locked: &InnerState,
      ext: &ExternalAgentRecord,
    ) -> Option<String> {
    None
  }

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn push_local_host_presence(&self, app: &AppHandle) {}

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn current_self_hosted_cursor(&self) -> u64 {
    0
  }

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn apply_self_hosted_sync_events(
      self: &Arc<Self>,
      app: &AppHandle,
      envelopes: Vec<crate::self_hosted_sync::SelfHostedEventEnvelope>,
    ) -> Result<usize, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub(crate) async fn self_hosted_sync_pull_events_internal(
      self: &Arc<Self>,
      app: &AppHandle,
    ) -> Result<usize, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[allow(clippy::too_many_arguments)]
    pub async fn self_hosted_sync_auth(
      self: &Arc<Self>,
      app: &AppHandle,
      url: String,
      username: String,
      password: String,
      invite_code: Option<String>,
      turnstile_token: Option<String>,
      sync_passphrase: String,
      is_register: bool,
      sync_realtime_enabled: bool,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_change_password(
      &self,
      app: &AppHandle,
      old_password: String,
      new_password: String,
    ) -> Result<(), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  async fn resolve_account_server_url(&self, server_url: Option<String>) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_send_password_reset_code(
      &self,
      app: &AppHandle,
      server_url: Option<String>,
      email: String,
      turnstile_token: Option<String>,
    ) -> Result<u64, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_confirm_password_reset(
      &self,
      app: &AppHandle,
      server_url: Option<String>,
      email: String,
      code: String,
      new_password: String,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn reset_cloud_e2ee_passphrase(
      self: &Arc<Self>,
      app: &AppHandle,
      new_passphrase: String,
      push_local_now: bool,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn self_hosted_sync_list_devices(
      &self,
      app: &AppHandle,
    ) -> Result<Vec<crate::self_hosted_sync::SelfHostedDeviceInfo>, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn self_hosted_sync_revoke_device(
      self: &Arc<Self>,
      app: &AppHandle,
      device_id: &str,
    ) -> Result<Vec<crate::self_hosted_sync::SelfHostedDeviceInfo>, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn self_hosted_sync_logout(
      &self,
      app: &AppHandle,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn self_hosted_sync_pull_events_now(
      self: &Arc<Self>,
      app: &AppHandle,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg_attr(not(has_local_extensions), allow(dead_code))]
    pub async fn self_hosted_auth_token_for_server(&self, server_url: &str) -> Option<String> {
    None
  }

  #[allow(unused_variables, dead_code)]
  async fn resolve_logged_account_credentials(&self) -> Result<(String, String, String), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_auth(
      self: &Arc<Self>,
      app: &AppHandle,
      server_url: Option<String>,
      username: String,
      password: String,
      invite_code: Option<String>,
      turnstile_token: Option<String>,
      is_register: bool,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_list_devices(
      &self,
      app: &AppHandle,
    ) -> Result<crate::self_hosted_sync::SelfHostedDevicesResponse, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_refresh_profile(
      &self,
      app: &AppHandle,
    ) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_revoke_device(
      self: &Arc<Self>,
      app: &AppHandle,
      device_id: &str,
    ) -> Result<Vec<crate::self_hosted_sync::SelfHostedDeviceInfo>, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn account_logout(&self, app: &AppHandle) -> Result<ManagerSnapshot, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  async fn resolve_optional_welfare_server_and_token(&self) -> (Option<String>, Option<String>) {
    (None, None)
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_sponsors(&self, force: bool) -> crate::welfare::SponsorsPayload {
    crate::welfare::SponsorsPayload::disabled()
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_announcements(&self, force: bool) -> crate::welfare::AnnouncementsPayload {
    crate::welfare::AnnouncementsPayload::empty()
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_current_lottery(&self, force: bool) -> crate::welfare::LotteryCurrentPayload {
    crate::welfare::LotteryCurrentPayload::empty()
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_my_wins(&self) -> crate::welfare::MyWinsPayload {
    crate::welfare::MyWinsPayload::empty()
  }

  #[allow(unused_variables, dead_code)]
  pub async fn claim_lottery_win(
      &self,
      win_id: String,
    ) -> Result<crate::welfare::LotteryWinItem, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn join_lottery(
      &self,
      round_id: Option<String>,
    ) -> Result<crate::welfare::LotteryJoinResult, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn get_server_turnstile_config(
      &self,
      server_url: Option<String>,
    ) -> Result<crate::welfare::TurnstilePublicConfig, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn send_account_email_code(
      &self,
      email: String,
      turnstile_token: Option<String>,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  pub async fn bind_account_email(&self, email: String, code: String) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }
}
