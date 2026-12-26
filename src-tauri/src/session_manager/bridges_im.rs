// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use super::*;


impl SessionManager {
  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn list_bridge_accounts(&self) -> Vec<crate::browser_bridge::BridgeAccountItem> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn execute_bridge_ai_turn(
      self: &Arc<Self>,
      app: &AppHandle,
      provider_id: &ProviderId,
      raw_uuid: &str,
      prompt: &str,
      attachments: &[crate::protocol_client::DirectUploadAttachment],
      progress_tx: Option<tokio::sync::mpsc::UnboundedSender<String>>,
      cancel_rx: tokio::sync::oneshot::Receiver<()>,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn execute_bridge_ai_turn_with_options(
      self: &Arc<Self>,
      app: &AppHandle,
      provider_id: &ProviderId,
      raw_uuid: &str,
      prompt: &str,
      attachments: &[crate::protocol_client::DirectUploadAttachment],
      muse_side_chat_title: Option<&str>,
      progress_tx: Option<tokio::sync::mpsc::UnboundedSender<String>>,
      cancel_rx: tokio::sync::oneshot::Receiver<()>,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn get_browser_bridge_status(&self) -> crate::storage::BrowserBridgeStatus {
    crate::storage::BrowserBridgeStatus {
          supported: false, enabled: false, running: false, port: 0,
          connected_clients: 0, last_error: Some("该功能已禁用".to_string()),
          extension_dir: None,
        }
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn update_browser_bridge_config(
      self: &Arc<Self>,
      app: &AppHandle,
      enabled: bool,
      port: u16,
      max_agent_steps: u8,
      require_approval_for_sensitive: bool,
      regenerate_token: bool,
    ) -> Result<(ManagerSnapshot, crate::storage::BrowserBridgeStatus), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn open_browser_extension_dir(&self) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn get_im_channel_statuses(&self) -> Vec<crate::storage::ImChannelRuntimeStatus> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn get_im_channel_config(
      &self,
      channel_id: &str,
    ) -> Option<crate::storage::ImChannelConfig> {
    None
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn lookup_account_display(&self, key: &AccountKey) -> Option<String> {
    None
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn list_im_group_summaries(&self) -> Vec<(String, String, &'static str)> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn update_im_wechat_cursor(&self, channel_id: &str, updates_buf: &str) {}

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn rebind_im_channel_group(
      &self,
      app: &AppHandle,
      channel_id: &str,
      keyword: &str,
    ) -> Result<(String, String), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn list_im_account_summaries(
      &self,
    ) -> Vec<(AccountKey, String, String, bool)> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn rebind_im_channel_account(
      &self,
      app: &AppHandle,
      channel_id: &str,
      keyword: &str,
    ) -> Result<(AccountKey, String), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn list_im_group_members(
      &self,
      group_id: &str,
    ) -> Result<(String, GroupWorkflowMode, Vec<(usize, AccountKey, String, String, bool, bool)>), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn set_im_group_workflow(
      &self,
      app: &AppHandle,
      group_id: &str,
      mode: GroupWorkflowMode,
    ) -> Result<(String, &'static str), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn set_im_group_commander(
      &self,
      app: &AppHandle,
      group_id: &str,
      selector: &str,
    ) -> Result<(String, String), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn dispatch_im_inbound_to_group(
      self: &Arc<Self>,
      app: &AppHandle,
      group_id: &str,
      sender_label: &str,
      content: &str,
      target_members: Option<Vec<AccountKey>>,
      reply_mode: crate::storage::ImChannelReplyMode,
      cancel_rx: tokio::sync::oneshot::Receiver<()>,
    ) -> Result<String, String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn save_im_channel(
      self: &Arc<Self>,
      app: &AppHandle,
      channel: crate::storage::ImChannelConfig,
    ) -> Result<(ManagerSnapshot, Vec<crate::storage::ImChannelRuntimeStatus>), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub async fn delete_im_channel(
      self: &Arc<Self>,
      app: &AppHandle,
      channel_id: String,
    ) -> Result<(ManagerSnapshot, Vec<crate::storage::ImChannelRuntimeStatus>), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn list_bridge_notes(&self) -> Vec<(String, String, Vec<String>, bool, u64)> {
    Vec::new()
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn save_bridge_note(
      &self,
      app: &AppHandle,
      note_id: Option<&str>,
      title: &str,
      content: &str,
      tags: Vec<String>,
      append: bool,
      source_label: Option<&str>,
    ) -> Result<(String, String), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn build_bridge_note_prompt_section(
      &self,
      provider_id: &ProviderId,
    ) -> Option<String> {
    None
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn apply_bridge_note_actions(
      &self,
      app: &AppHandle,
      raw_reply: &str,
      orig_prompt: &str,
      source_label: &str,
      allow_read_followup: bool,
    ) -> (Vec<AiNoteActionRecord>, Option<String>) {
    (Vec::new(), None)
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn resolve_bridge_note_action(
      &self,
      app: &AppHandle,
      record: &mut AiNoteActionRecord,
      approve: bool,
    ) -> Result<(), String> {
    Err("该功能已禁用".to_string())
  }

  #[allow(unused_variables, dead_code)]
  #[cfg(desktop)]
    pub(crate) async fn undo_bridge_note_action(
      &self,
      app: &AppHandle,
      record: &mut AiNoteActionRecord,
    ) -> Result<(), String> {
    Err("该功能已禁用".to_string())
  }
}
