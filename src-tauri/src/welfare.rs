// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use serde::{Deserialize, Serialize};
use serde_json::Value;

fn default_placements() -> Vec<String> { vec!["welfare".to_string()] }
fn default_badge_tone() -> String { "accent".to_string() }
fn default_banner_tone() -> String { "default".to_string() }
fn default_platforms() -> Vec<String> { vec!["all".to_string()] }
fn default_cta_text() -> String { "前往领取".to_string() }
fn default_true() -> bool { true }
fn default_public_visibility() -> String { "public".to_string() }
fn default_sidebar_layout() -> String { "carousel".to_string() }
fn default_carousel_interval_sec() -> u32 { 6 }
fn default_carousel_order() -> String { "weight".to_string() }
fn default_empty_obj() -> Value { serde_json::json!({}) }


#[allow(unused_variables, dead_code)]
pub fn set_ui_language(english: bool) {}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SponsorItem {
  pub id: String,
  pub name: String,
  #[serde(default)]
  pub logo_url: String,
  #[serde(default)]
  pub logo_dark_url: String,
  #[serde(default)]
  pub banner_url: String,
  #[serde(default)]
  pub poster_url: String,
  #[serde(default)]
  pub sidebar_image_url: String,
  #[serde(default)]
  pub mobile_banner_url: String,
  #[serde(default)]
  pub mobile_banner_en_url: String,
  #[serde(default)]
  pub desktop_banner_url: String,
  #[serde(default)]
  pub desktop_banner_en_url: String,
  #[serde(default = "default_banner_tone")]
  pub banner_tone: String,
  #[serde(default)]
  pub category: String,
  #[serde(default)]
  pub tagline: String,
  #[serde(default)]
  pub perks: Vec<String>,
  #[serde(default = "default_placements")]
  pub placements: Vec<String>,
  #[serde(default)]
  pub featured: bool,
  #[serde(default)]
  pub badge: String,
  #[serde(default = "default_badge_tone")]
  pub badge_tone: String,
  #[serde(default)]
  pub coupon_code: String,
  #[serde(default)]
  pub coupon_note: String,
  #[serde(default = "default_platforms")]
  pub platforms: Vec<String>,
  #[serde(default)]
  pub min_version: String,
  #[serde(default)]
  pub max_version: String,
  #[serde(default = "default_cta_text")]
  pub cta_text: String,
  pub link_url: String,
  #[serde(default)]
  pub weight: i64,
  #[serde(default)]
  pub duration_sec: u32,
  #[serde(default = "default_true")]
  pub enabled: bool,
  #[serde(default = "default_public_visibility")]
  pub visibility: String,
  #[serde(default)]
  pub start_at_ms: i64,
  #[serde(default)]
  pub end_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SponsorsPayload {
  pub enabled: bool,
  #[serde(default)]
  pub visibility: String,
  #[serde(default)]
  pub preview_mode: bool,
  #[serde(default)]
  pub banner_dismissible: bool,
  #[serde(default = "default_sidebar_layout")]
  pub sidebar_layout: String,
  #[serde(default = "default_carousel_interval_sec")]
  pub carousel_interval_sec: u32,
  #[serde(default = "default_carousel_order")]
  pub carousel_order: String,
  pub entry_text: String,
  pub entry_badge: String,
  pub title: String,
  pub subtitle: String,
  pub items: Vec<SponsorItem>,
  pub version: i64,
  pub updated_at_ms: i64,
}

impl SponsorsPayload {
  pub fn disabled() -> Self {
    Self {
      enabled: false,
      visibility: "off".to_string(),
      preview_mode: false,
      banner_dismissible: false,
      sidebar_layout: default_sidebar_layout(),
      carousel_interval_sec: default_carousel_interval_sec(),
      carousel_order: default_carousel_order(),
      entry_text: "赞助商".to_string(),
      entry_badge: String::new(),
      title: "赞助商".to_string(),
      subtitle: String::new(),
      items: Vec::new(),
      version: 0,
      updated_at_ms: 0,
    }
  }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryPrize {
  pub name: String,
  #[serde(default)]
  pub name_en: String,
  pub kind: String,
  #[serde(default)]
  pub value: String,
  pub count: usize,
  #[serde(default)]
  pub link_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryRound {
  pub id: String,
  pub title: String,
  #[serde(default)]
  pub title_en: String,
  #[serde(default)]
  pub description: String,
  #[serde(default)]
  pub description_en: String,
  #[serde(default)]
  pub prizes: Vec<LotteryPrize>,
  pub status: String,
  #[serde(default = "default_public_visibility")]
  pub visibility: String,
  #[serde(default)]
  pub require_device: bool,
  #[serde(default)]
  pub require_email: bool,
  #[serde(default)]
  pub min_account_age_hours: i64,
  #[serde(default)]
  pub start_at_ms: i64,
  #[serde(default)]
  pub draw_at_ms: i64,
  #[serde(default)]
  pub drawn_at_ms: i64,
  #[serde(default)]
  pub created_at_ms: i64,
  #[serde(default)]
  pub entry_count: i64,
  #[serde(default)]
  pub winner_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryWinItem {
  pub id: String,
  #[serde(default)]
  pub round_id: String,
  #[serde(default)]
  pub round_title: String,
  #[serde(default)]
  pub round_title_en: String,
  pub prize_name: String,
  #[serde(default)]
  pub prize_name_en: String,
  pub prize_kind: String,
  #[serde(default)]
  pub prize_value: String,
  #[serde(default)]
  pub reward_code: String,
  #[serde(default)]
  pub link_url: String,
  #[serde(default)]
  pub status: String,
  #[serde(default = "default_empty_obj")]
  pub payload: Value,
  #[serde(default)]
  pub admin_note: String,
  #[serde(default)]
  pub created_at_ms: i64,
  #[serde(default)]
  pub issued_at_ms: i64,
  #[serde(default)]
  pub claimed_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryPublicWinner {
  pub username_masked: String,
  pub prize_name: String,
  #[serde(default)]
  pub prize_name_en: String,
  pub prize_kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryCurrentPayload {
  pub logged_in: bool,
  #[serde(default)]
  pub preview_mode: bool,
  pub need_email_bind: bool,
  pub unclaimed_count: i64,
  pub round: Option<LotteryRound>,
  pub joined: bool,
  pub eligible: bool,
  pub ineligible_reason: String,
  pub my_win: Option<LotteryWinItem>,
  pub my_wins: Vec<LotteryWinItem>,
  pub winners: Vec<LotteryPublicWinner>,
}

impl LotteryCurrentPayload {
  pub fn empty() -> Self {
    Self {
      logged_in: false,
      preview_mode: false,
      need_email_bind: false,
      unclaimed_count: 0,
      round: None,
      joined: false,
      eligible: false,
      ineligible_reason: String::new(),
      my_win: None,
      my_wins: Vec::new(),
      winners: Vec::new(),
    }
  }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MyWinsPayload {
  pub logged_in: bool,
  pub unclaimed_count: i64,
  pub items: Vec<LotteryWinItem>,
}

impl MyWinsPayload {
  pub fn empty() -> Self {
    Self {
      logged_in: false,
      unclaimed_count: 0,
      items: Vec::new(),
    }
  }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotteryJoinResult {
  pub round_id: String,
  pub joined: bool,
  pub already_joined: bool,
  pub entry_count: i64,
}

#[allow(unused_variables, dead_code)]
pub fn resolve_welfare_base_url(fallback_url: Option<&str>) -> Option<(String, bool)> {
  None
}

#[allow(unused_variables, dead_code)]
pub async fn fetch_sponsors(
  fallback_url: Option<&str>,
  token: Option<&str>,
  force: bool,
) -> SponsorsPayload {
  SponsorsPayload::disabled()
}

#[allow(unused_variables, dead_code)]
pub async fn invalidate_sponsors_cache() {}

#[allow(unused_variables, dead_code)]
pub async fn invalidate_lottery_cache() {}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementItem {
  #[serde(default)]
  pub id: String,
  #[serde(default)]
  pub title: String,
  #[serde(default)]
  pub title_en: String,
  #[serde(default)]
  pub body: String,
  #[serde(default)]
  pub body_en: String,
  #[serde(default)]
  pub level: String,
  #[serde(default)]
  pub display_mode: String,
  #[serde(default)]
  pub action_text: String,
  #[serde(default)]
  pub action_text_en: String,
  #[serde(default)]
  pub action_url: String,
  #[serde(default)]
  pub pinned: bool,
  #[serde(default)]
  pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnouncementsPayload {
  pub version: i64,
  pub updated_at_ms: i64,
  pub items: Vec<AnnouncementItem>,
}

impl AnnouncementsPayload {
  pub fn empty() -> Self {
    Self {
      version: 0,
      updated_at_ms: 0,
      items: Vec::new(),
    }
  }
}

#[allow(unused_variables, dead_code)]
pub async fn fetch_announcements(
  fallback_url: Option<&str>,
  client_version: &str,
  force: bool,
) -> AnnouncementsPayload {
  AnnouncementsPayload::empty()
}

#[allow(unused_variables, dead_code)]
pub async fn invalidate_announcements_cache() {}

#[allow(unused_variables, dead_code)]
pub async fn invalidate_all_welfare_caches() {}

#[allow(unused_variables, dead_code)]
pub async fn fetch_current_lottery(
  fallback_url: Option<&str>,
  token: Option<&str>,
  force: bool,
) -> LotteryCurrentPayload {
  LotteryCurrentPayload::empty()
}

#[allow(unused_variables, dead_code)]
pub async fn fetch_my_wins(
  fallback_url: Option<&str>,
  token: Option<&str>,
) -> MyWinsPayload {
  MyWinsPayload::empty()
}

#[allow(unused_variables, dead_code)]
pub async fn claim_lottery_win(
  base_url: &str,
  token: &str,
  win_id: &str,
) -> Result<LotteryWinItem, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn join_lottery(
  base_url: &str,
  token: &str,
  round_id: Option<String>,
) -> Result<LotteryJoinResult, String> {
  Err("该功能已禁用".to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TurnstilePublicConfig {
  pub enabled: bool,
  pub site_key: String,
  pub require_email_code: bool,
  pub require_register: bool,
  pub server_origin: String,
  pub widget_base_url: String,
}

#[allow(unused_variables, dead_code)]
pub async fn fetch_server_turnstile_config(base_url: &str) -> Result<TurnstilePublicConfig, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn send_account_email_code(
  base_url: &str,
  token: &str,
  email: &str,
  turnstile_token: Option<&str>,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}

#[allow(unused_variables, dead_code)]
pub async fn bind_account_email(
  base_url: &str,
  token: &str,
  email: &str,
  code: &str,
) -> Result<String, String> {
  Err("该功能已禁用".to_string())
}
