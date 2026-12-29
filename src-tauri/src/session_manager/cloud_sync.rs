// 已桩化：原实现（网络/遥测/更新/云同步/通道/外部进程等）已删除，仅保留接口签名。
// 桩内无网络请求、下载、外部进程执行、遥测上报或原作者服务器地址。
use super::*;

use super::*;

fn should_accept_incoming_sync_cookie(
  existing_state: AuthState,
  existing_ts: u64,
  incoming_authenticated: bool,
  incoming_ts: u64,
  blocked_by_active_login: bool,
  has_local_cached_cookies: bool,
) -> bool {
  if blocked_by_active_login || !incoming_authenticated {
    return false;
  }
  match existing_state {
    AuthState::Authenticated => {
      incoming_ts > existing_ts
        || (incoming_ts == 0 && existing_ts == 0 && !has_local_cached_cookies)
    }
    AuthState::LoggedOut => {
      incoming_ts > existing_ts || (incoming_ts == 0 && existing_ts == 0)
    }
    AuthState::Unknown => incoming_ts >= existing_ts || existing_ts == 0,
  }
}

fn should_reload_live_view_after_cookie_sync(
  was_authenticated_before_sync: bool,
  has_live_view: bool,
  skip_direct_reload: bool,
) -> bool {
  has_live_view && !skip_direct_reload && !was_authenticated_before_sync
}



impl SessionManager {
  pub(super) fn collect_provider_cookie_urls(spec: &ProviderSpec) -> Vec<Url> {
    let mut urls = Vec::new();
    let mut seen = HashSet::new();
    if let Ok(u) = Url::parse(&spec.info.entry_url) {
      if seen.insert(u.as_str().to_string()) {
        urls.push(u);
      }
    }
    for origin in &spec.info.callback_origins {
      let trimmed = origin.trim().trim_end_matches('/');
      if trimmed.is_empty() {
        continue;
      }
      if let Ok(u) = Url::parse(&format!("{trimmed}/")) {
        if seen.insert(u.as_str().to_string()) {
          urls.push(u);
        }
      }
    }
    for host in spec.cookie_hosts() {
      let clean = host.trim().trim_start_matches('.').to_ascii_lowercase();
      if clean.is_empty() {
        continue;
      }
      if let Ok(u) = Url::parse(&format!("https://{clean}/")) {
        if seen.insert(u.as_str().to_string()) {
          urls.push(u);
        }
      }
    }
    if spec.info.id.is_muse() {
      const MUSE_META_SUBDOMAIN_URLS: &[&str] = &[
        "https://www.muse.ai/",
        "https://app.muse.ai/",
        "https://auth.meta.com/",
        "https://accountscenter.meta.com/",
        "https://www.meta.com/",
        "https://www.meta.ai/",
        "https://www.facebook.com/",
        "https://m.facebook.com/",
        "https://www.instagram.com/",
      ];
      for raw in MUSE_META_SUBDOMAIN_URLS {
        if let Ok(u) = Url::parse(raw) {
          if seen.insert(u.as_str().to_string()) {
            urls.push(u);
          }
        }
      }
    }
    urls
  }

  pub(super) async fn build_sync_bundle_payload(
    &self,
    app: &AppHandle,
    include_proxy: bool,
    account_keys: Option<&[String]>,
    include_history: bool,
    include_full_config: bool,
    allow_cold_webview_cookies: bool,
  ) -> Result<(crate::sync_bundle::SyncBundlePayload, usize), String> {
    #[cfg(not(windows))]
    let _ = allow_cold_webview_cookies;
    let effective_include_proxy = include_proxy || include_full_config;
    let (
      accounts,
      group_chats,
      external_agents,
      cue_direct_chats,
      custom_providers,
      prompt_templates,
      notes,
      proxy_pools,
      provider_order,
      app_config,
    ) = {
      let locked = self.inner.lock().await;
      if !locked.conflicts.is_empty() {
        return Err("存在 UUID 归属冲突，请先处理冲突后再导出".to_string());
      }
      let all_accounts = locked
        .store
        .accounts
        .iter()
        .filter(|a| {
          !locked
            .store
            .pending_cleanup
            .iter()
            .any(|p| p.provider_id == a.provider_id && p.uuid == a.uuid)
        })
        .cloned()
        .collect::<Vec<_>>();
      let total_count = all_accounts.len();
      let selected_set = account_keys.map(|keys| {
        keys
          .iter()
          .map(|k| k.trim().to_ascii_lowercase())
          .collect::<HashSet<String>>()
      });
      let accounts = all_accounts
        .into_iter()
        .filter(|a| {
          if let Some(ref set) = selected_set {
            let key = format!(
              "{}:{}",
              a.provider_id.as_str().to_ascii_lowercase(),
              a.uuid.to_ascii_lowercase()
            );
            set.contains(&key)
          } else {
            true
          }
        })
        .map(|mut cloned| {
          if !effective_include_proxy {
            cloned.proxy_url = None;
            cloned.proxy_via_relay = false;
            cloned.proxy_relay_url = None;
            cloned.proxy_skip_system_proxy = false;
            cloned.proxy_pool_id = None;
            cloned.proxy_pool_node_id = None;
            cloned.proxy_session_nonce = None;
          }
          cloned
        })
        .collect::<Vec<_>>();
      if selected_set.is_some() && total_count > 0 && accounts.is_empty() {
        return Err("请至少选择一个要同步的账号".to_string());
      }
      let proxy_pools = if !effective_include_proxy {
        Vec::new()
      } else if accounts.len() < total_count {
        let referenced_pool_ids = accounts
          .iter()
          .filter_map(|a| a.proxy_pool_id.as_deref())
          .map(str::trim)
          .filter(|id| !id.is_empty())
          .collect::<HashSet<&str>>();
        locked
          .store
          .proxy_pools
          .iter()
          .filter(|pool| referenced_pool_ids.contains(pool.id.as_str()))
          .cloned()
          .collect::<Vec<_>>()
      } else {
        locked.store.proxy_pools.clone()
      };
      let mut group_chats = if accounts.len() < total_count {
        let kept_keys = accounts
          .iter()
          .map(|a| (a.provider_id.clone(), a.uuid.to_ascii_lowercase()))
          .collect::<HashSet<(ProviderId, String)>>();
        locked
          .store
          .group_chats
          .iter()
          .cloned()
          .filter_map(|mut grp| {
            let member_kept = |m: &AccountKey| -> bool {
              let base = base_account_key(m);
              base.provider_id.is_external()
                || kept_keys.contains(&(base.provider_id, base.uuid.to_ascii_lowercase()))
            };
            grp.members.retain(&member_kept);
            grp.member_roles.retain(|r| member_kept(&r.member));
            grp.thread_bindings.retain(|tb| member_kept(&tb.member));
            if grp.commander.as_ref().is_some_and(|c| !grp.members.contains(c)) {
              grp.commander = grp.members.first().cloned();
            }
            if grp.members.iter().any(|m| !m.provider_id.is_external()) {
              Some(grp)
            } else {
              None
            }
          })
          .collect::<Vec<_>>()
      } else {
        locked.store.group_chats.clone()
      };
      let mut cue_direct_chats = if accounts.len() < total_count {
        let kept_keys = accounts
          .iter()
          .map(|a| (a.provider_id.clone(), a.uuid.to_ascii_lowercase()))
          .collect::<HashSet<(ProviderId, String)>>();
        locked
          .store
          .cue_direct_chats
          .iter()
          .cloned()
          .filter(|c| {
            let pid = c.provider_id.clone().unwrap_or_else(ProviderId::cue);
            pid.is_external() || kept_keys.contains(&(pid, c.account_uuid.to_ascii_lowercase()))
          })
          .collect::<Vec<_>>()
      } else {
        locked.store.cue_direct_chats.clone()
      };
      if include_history {
        locked.storage.include_history(&mut group_chats, &mut cue_direct_chats)?;
        let strip_heavy_inline_media = |messages: &mut [GroupChatMessage]| {
          for msg in messages.iter_mut() {
            for m in msg.media.iter_mut() {
              if m.url.trim_start().starts_with("data:") && m.url.len() > 64 * 1024 {
                m.url.clear();
              }
            }
          }
        };
        for grp in group_chats.iter_mut() {
          strip_heavy_inline_media(&mut grp.messages);
        }
        for dc in cue_direct_chats.iter_mut() {
          strip_heavy_inline_media(&mut dc.messages);
          for topic in dc.archived_topics.iter_mut() {
            strip_heavy_inline_media(&mut topic.messages);
          }
        }
      }
      let app_config = if include_full_config {
        let s = &locked.store.settings;
        Some(crate::sync_bundle::SyncAppConfigBundle {
          computer_use: Some(s.computer_use.clone()),
          mcp_servers: s.mcp_servers.clone(),
          local_mcp: Some(s.local_mcp.clone()),
          local_gateway: Some(s.local_gateway.clone()),
          im_channels: s.im_channels.clone(),
          browser_bridge: Some(s.browser_bridge.clone()),
          relay_proxy: Some(s.relay_proxy.clone()),
          preferences: Some(crate::sync_bundle::SyncAppPreferences {
            minimize_to_tray: Some(s.minimize_to_tray),
            prevent_sleep: Some(s.prevent_sleep),
            global_shortcut: Some(s.global_shortcut.clone()),
            ui_zoom_percent: Some(s.ui_zoom_percent),
            auto_approve: Some(s.auto_approve),
            isolate_same_proxy_keep_alive: Some(s.isolate_same_proxy_keep_alive),
            shared_ip_warning_enabled: Some(s.shared_ip_warning_enabled),
            max_warm_desktop_views: Some(s.max_warm_desktop_views),
            idle_reclaim_mins: Some(s.idle_reclaim_mins),
            silent_sync_interval_mins: Some(s.silent_sync_interval_mins),
            enable_protocol_transport: Some(s.enable_protocol_transport),
            reply_notification_enabled: Some(s.reply_notification_enabled),
            reply_sound_enabled: Some(s.reply_sound_enabled),
            reply_sound_preset: Some(s.reply_sound_preset.clone()),
            reply_sound_volume: Some(s.reply_sound_volume),
            notify_only_when_background: Some(s.notify_only_when_background),
            ai_note_access_enabled: Some(s.ai_note_access_enabled),
            translation_engine: Some(s.translation_engine.clone()),
            translation_target_lang: Some(s.translation_target_lang.clone()),
            translation_secondary_lang: Some(s.translation_secondary_lang.clone()),
            translation_muse_uuids: s.translation_muse_uuids.clone(),
            muse_video_auto_switch_enabled: Some(s.muse_video_auto_switch_enabled),
            muse_video_switch_scope: Some(s.muse_video_switch_scope.clone()),
            muse_video_switch_group: s.muse_video_switch_group.clone(),
            muse_video_cooldown_hours: Some(s.muse_video_cooldown_hours),
            muse_video_max_switches: Some(s.muse_video_max_switches),
            user_avatar_url: s.user_avatar_url.clone(),
          }),
        })
      } else {
        None
      };
      (
        accounts,
        group_chats,
        locked.store.external_agents.clone(),
        cue_direct_chats,
        locked.store.custom_providers.clone(),
        locked.store.prompt_templates.clone(),
        locked.store.notes.clone(),
        proxy_pools,
        locked.store.settings.provider_order.clone(),
        app_config,
      )
    };

    let mut account_cookies: std::collections::BTreeMap<String, Vec<platform::ImportedCookieSpec>> =
      std::collections::BTreeMap::new();
    let mut dot_oauth_credentials: std::collections::BTreeMap<
      String,
      crate::protocol_dot::DotOAuthCredentials,
    > = std::collections::BTreeMap::new();
    let mut cookie_account_count = 0usize;
    let profiles_root = {
      let locked = self.inner.lock().await;
      locked.app_data_dir.join("profiles")
    };

    for acc in &accounts {
      let Some(spec) = resolve_provider(&acc.provider_id) else {
        continue;
      };
      if !spec.info.enabled {
        continue;
      }
      if !acc.provider_id.is_custom() && acc.auth_state == AuthState::LoggedOut {
        continue;
      }
      let key_str = format!("{}:{}", acc.provider_id.as_str(), acc.uuid);
      let mut cookie_specs: Vec<platform::ImportedCookieSpec> = Vec::new();

      #[cfg(target_os = "macos")]
      {
        let _ = app;
        if let Ok(parsed_uuid) = Uuid::parse_str(&acc.uuid) {
          if let Ok(list) = platform::read_macos_cookie_specs_for_hosts(
            app,
            parsed_uuid,
            spec.cookie_hosts(),
          )
          .await
          {
            cookie_specs = list;
          }
        }
      }

      #[cfg(windows)]
      {
        let key = AccountKey {
          provider_id: acc.provider_id.clone(),
          uuid: acc.uuid.clone(),
        };
        let in_warm_pool = {
          let locked = self.inner.lock().await;
          locked.warm_pool.contains_key(&key)
        };
        if !in_warm_pool {
          if let Some(deferred) =
            Self::load_deferred_windows_cookies(&profiles_root.join(&acc.uuid))
          {
            cookie_specs = deferred.specs;
          }
        }
        if cookie_specs.is_empty() {
          if let Ok(list) = self
            .read_windows_cookie_specs_for_hosts_with_spawn(
              app,
              &key,
              spec.cookie_hosts(),
              allow_cold_webview_cookies,
            )
            .await
          {
            cookie_specs = list;
          }
        }
      }

      #[cfg(mobile)]
      {
        let urls = Self::collect_provider_cookie_urls(&spec)
          .into_iter()
          .map(|u| u.to_string())
          .collect::<Vec<_>>();
        if let Ok(list) = platform::mobile::export_profile_cookies(
          app,
          &acc.uuid,
          spec.cookie_hosts(),
          urls,
        )
        .await
        {
          cookie_specs = list
            .into_iter()
            .map(|c| platform::ImportedCookieSpec {
              name: c.name,
              value: c.value,
              domain: c.domain,
              path: c.path,
              secure: c.secure,
              http_only: c.http_only,
              same_site: c.same_site,
              max_age_secs: c.max_age_secs,
            })
            .collect();
        }
      }

      #[cfg(not(any(target_os = "macos", windows, mobile)))]
      {
        let _ = (app, &spec);
      }

      let mut has_account_auth = false;
      if !cookie_specs.is_empty() {
        {
          let mut cache = self
            .sync_cookie_cache
            .lock()
            .unwrap_or_else(|e| e.into_inner());
          cache.insert(key_str.clone(), cookie_specs.clone());
        }
        account_cookies.insert(key_str.clone(), cookie_specs);
        has_account_auth = true;
      }
      if acc.provider_id.is_dot() {
        let dot_profile_dir = profiles_root.join(&acc.uuid);
        if let Some(creds) = crate::protocol_dot::load_oauth_credentials(&dot_profile_dir) {
          dot_oauth_credentials.insert(key_str, creds);
          has_account_auth = true;
        }
      }
      if has_account_auth {
        cookie_account_count += 1;
      }
    }

    let payload = crate::sync_bundle::SyncBundlePayload {
      schema_version: 1,
      exported_at_ms: now_ms(),
      source_platform: platform::current_platform_name().to_string(),
      accounts,
      account_cookies,
      dot_oauth_credentials,
      group_chats,
      external_agents,
      cue_direct_chats,
      custom_providers,
      prompt_templates,
      notes,
      proxy_pools,
      provider_order,
      app_config,
    };
    Ok((payload, cookie_account_count))
  }

  fn merge_chat_messages(local: &mut Vec<GroupChatMessage>, incoming: Vec<GroupChatMessage>) {
    let mut positions: HashMap<_, _> = local.iter().enumerate()
      .map(|(index, message)| (message.id.clone(), index)).collect();
    let previous = local.len();
    for message in incoming {
      if let Some(&index) = positions.get(&message.id) {
        Self::merge_message_media_sync_blobs(&mut local[index], &message);
      } else {
        positions.insert(message.id.clone(), local.len());
        local.push(message);
      }
    }
    if local.len() != previous {
      local.sort_by_key(|message| message.created_at_ms);
    }
  }

  fn merge_chat_topic(chat: &mut CueDirectChatRecord, topic: DirectChatTopic) {
    if chat.active_topic_id.as_ref() == Some(&topic.id) {
      Self::merge_chat_messages(&mut chat.messages, topic.messages);
    } else if let Some(local) = chat.archived_topics.iter_mut().find(|item| item.id == topic.id) {
      Self::merge_chat_messages(&mut local.messages, topic.messages);
    } else {
      chat.archived_topics.push(topic);
    }
  }

  pub(super) async fn apply_sync_bundle(
    self: &Arc<Self>,
    app: &AppHandle,
    payload: crate::sync_bundle::SyncBundlePayload,
    include_proxy: bool,
    include_full_config: bool,
  ) -> Result<ImportSyncBundleResponse, String> {
    let include_proxy = include_proxy || include_full_config;
    let mut added_accounts = 0usize;
    let mut updated_accounts = 0usize;
    let mut merged_groups = 0usize;
    let mut merged_external_agents = 0usize;
    let mut merged_proxy_pools = 0usize;
    let mut unbound_invalid_proxy_accounts = 0usize;
    let mut merged_mcp_servers = 0usize;
    let mut restored_app_config = false;
    let mut proxy_changed_keys: Vec<AccountKey> = Vec::new();
    let mut pending_cookie_writes: Vec<(
      AccountKey,
      ProviderSpec,
      PathBuf,
      Vec<platform::ImportedCookieSpec>,
    )> = Vec::new();
    let mut pending_dot_writes: Vec<(
      AccountKey,
      PathBuf,
      crate::protocol_dot::DotOAuthCredentials,
    )> = Vec::new();
    let mut accepted_cookie_ts: HashMap<(ProviderId, String), u64> = HashMap::new();
    let was_authenticated_before_sync: HashSet<AccountKey>;

    {
      let mut locked = self.inner.lock().await;
      if !locked.conflicts.is_empty() {
        return Err("存在 UUID 归属冲突，请先处理冲突后再导入".to_string());
      }
      let previous = locked.store.clone();

      if !payload.custom_providers.is_empty() {
        for cp in payload.custom_providers {
          let Some(pid) = ProviderId::parse(&cp.id).filter(|p| p.is_custom()) else {
            continue;
          };
          let Ok(parsed) = Url::parse(cp.entry_url.trim()) else {
            continue;
          };
          if parsed.scheme() != "https" || cp.name.trim().is_empty() {
            continue;
          }
          if !locked
            .store
            .custom_providers
            .iter()
            .any(|existing| existing.id == pid.as_str())
            && locked.store.custom_providers.len() < 30
          {
            locked.store.custom_providers.push(cp);
          }
        }
        crate::providers::sync_custom_providers(&locked.store.custom_providers);
      }

      for tpl in payload.prompt_templates {
        if tpl.id.trim().is_empty()
          || tpl.shortcut.trim().is_empty()
          || tpl.title.trim().is_empty()
          || tpl.content.trim().is_empty()
        {
          continue;
        }
        let exists = locked.store.prompt_templates.iter().any(|existing| {
          existing.id == tpl.id || existing.shortcut.eq_ignore_ascii_case(&tpl.shortcut)
        });
        if !exists {
          locked.store.prompt_templates.push(tpl);
        }
      }

      for incoming_note in payload.notes {
        if incoming_note.id.trim().is_empty()
          || (incoming_note.title.trim().is_empty() && incoming_note.content.trim().is_empty())
        {
          continue;
        }
        if let Some(existing) = locked.store.notes.iter_mut().find(|n| n.id == incoming_note.id) {
          if incoming_note.updated_at_ms > existing.updated_at_ms {
            *existing = incoming_note;
          }
        } else {
          locked.store.notes.push(incoming_note);
        }
      }
      locked.store.notes.sort_by(|a, b| {
        b.pinned
          .cmp(&a.pinned)
          .then_with(|| b.updated_at_ms.cmp(&a.updated_at_ms))
      });
      if locked.store.notes.len() > 500 {
        locked.store.notes.truncate(500);
      }

      if include_proxy && platform::SUPPORTS_ACCOUNT_PROXY {
        for mut pool in payload.proxy_pools {
          let pool_id = pool.id.trim().to_string();
          let pool_name = pool.name.trim().to_string();
          if pool_id.is_empty() || pool_name.is_empty() {
            continue;
          }
          pool.id = pool_id;
          pool.name = pool_name;

          let mut seen_proxies = HashSet::new();
          let mut clean_proxies = Vec::new();
          for raw_proxy in pool.proxies {
            if let Some(formatted) = platform::parse_account_proxy(&raw_proxy)
              .ok()
              .flatten()
              .map(|u| platform::format_account_proxy(&u))
            {
              if seen_proxies.insert(formatted.clone()) {
                clean_proxies.push(formatted);
              }
            }
          }
          pool.proxies = clean_proxies;
          pool.timezone = pool
            .timezone
            .as_deref()
            .and_then(|t| platform::parse_account_timezone(t).ok().flatten());
          pool.subscription_url = pool
            .subscription_url
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && crate::protocol_client::is_safe_public_url(s, false))
            .map(ToString::to_string);
          pool.node_filter = pool
            .node_filter
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string);
          pool
            .subscription_nodes
            .retain(|n| !n.id.trim().is_empty());

          let has_active_sub = pool.subscription_nodes.iter().any(|n| n.enabled);
          if pool.proxies.is_empty() && !has_active_sub && pool.subscription_url.is_none() {
            continue;
          }

          if let Some(existing) = locked.store.proxy_pools.iter_mut().find(|p| p.id == pool.id) {
            if pool.updated_at_ms > existing.updated_at_ms {
              *existing = pool;
              merged_proxy_pools += 1;
            } else if pool.updated_at_ms == 0 && existing.updated_at_ms == 0 {
              let mut changed = false;
              if existing.subscription_url.is_none() && pool.subscription_url.is_some() {
                existing.subscription_url = pool.subscription_url;
                if existing.node_filter.is_none() {
                  existing.node_filter = pool.node_filter;
                }
                changed = true;
              }
              for proxy in pool.proxies {
                if !existing.proxies.iter().any(|p| p == &proxy) {
                  existing.proxies.push(proxy);
                  changed = true;
                }
              }
              for node in pool.subscription_nodes {
                if !existing.subscription_nodes.iter().any(|n| n.id == node.id) {
                  existing.subscription_nodes.push(node);
                  changed = true;
                }
              }
              if changed {
                merged_proxy_pools += 1;
              }
            }
          } else {
            locked.store.proxy_pools.push(pool);
            merged_proxy_pools += 1;
          }
        }
      }

      let validate_pool_binding = |pools: &[ProxyPool],
                                   raw_pool_id: Option<&str>,
                                   raw_node_id: Option<&str>|
       -> (Option<String>, Option<String>) {
        let Some(pid) = raw_pool_id.map(str::trim).filter(|s| !s.is_empty()) else {
          return (None, None);
        };
        let Some(pool) = pools.iter().find(|p| p.id == pid) else {
          return (None, None);
        };
        // Pool imported from another device may carry only a subscription
        // URL with no fetched/enabled nodes yet (e.g. iOS before 拉取解析).
        // Binding accounts to it makes every auth request fail with
        // 代理异常, so treat it as invalid and let caller unbind to direct.
        let has_usable_node = !pool.proxies.is_empty()
          || pool.subscription_nodes.iter().any(|n| n.enabled);
        if !has_usable_node {
          return (None, None);
        }
        let node_id = raw_node_id
          .map(str::trim)
          .filter(|s| !s.is_empty())
          .filter(|nid| {
            if let Some(raw_manual) = nid.strip_prefix("manual:") {
              pool.proxies.iter().any(|p| p == raw_manual)
            } else {
              pool
                .subscription_nodes
                .iter()
                .any(|n| n.enabled && n.id == *nid)
            }
          })
          .map(ToString::to_string);
        (Some(pid.to_string()), node_id)
      };

      was_authenticated_before_sync = locked
        .store
        .accounts
        .iter()
        .filter(|a| a.auth_state == AuthState::Authenticated)
        .map(|a| AccountKey {
          provider_id: a.provider_id.clone(),
          uuid: a.uuid.clone(),
        })
        .collect();
      let mut incoming_account_order: HashMap<(ProviderId, String), usize> = HashMap::new();
      let mut incoming_provider_counts: HashMap<ProviderId, usize> = HashMap::new();
      for (idx, incoming) in payload.accounts.iter().enumerate() {
        if let Some(norm_uuid) = normalize_uuid(&incoming.uuid) {
          let key = (incoming.provider_id.clone(), norm_uuid);
          if let std::collections::hash_map::Entry::Vacant(e) = incoming_account_order.entry(key) {
            e.insert(idx);
            *incoming_provider_counts
              .entry(incoming.provider_id.clone())
              .or_insert(0) += 1;
          }
        }
      }

      for mut incoming in payload.accounts {
        let Some(norm_uuid) = normalize_uuid(&incoming.uuid) else {
          continue;
        };
        if resolve_provider(&incoming.provider_id).is_none() {
          continue;
        }
        incoming.uuid = norm_uuid.clone();
        if locked.store.accounts.iter().any(|existing| {
          existing.uuid == norm_uuid && existing.provider_id != incoming.provider_id
        }) {
          continue;
        }
        let proxy_valid = if include_proxy && platform::SUPPORTS_ACCOUNT_PROXY {
          incoming
            .proxy_url
            .as_deref()
            .and_then(|p| platform::parse_account_proxy(p).ok().flatten())
            .map(|u| platform::format_account_proxy(&u))
        } else {
          None
        };
        let (pool_id_valid, pool_node_id_valid) =
          if include_proxy && platform::SUPPORTS_ACCOUNT_PROXY {
            validate_pool_binding(
              &locked.store.proxy_pools,
              incoming.proxy_pool_id.as_deref(),
              incoming.proxy_pool_node_id.as_deref(),
            )
          } else {
            (None, None)
          };
        let incoming_had_pool_binding = incoming
          .proxy_pool_id
          .as_deref()
          .is_some_and(|pid| !pid.trim().is_empty());
        let invalid_pool_binding = include_proxy
          && platform::SUPPORTS_ACCOUNT_PROXY
          && incoming_had_pool_binding
          && pool_id_valid.is_none()
          && proxy_valid.is_none();
        let tz_valid = incoming
          .timezone
          .as_deref()
          .and_then(|t| platform::parse_account_timezone(t).ok().flatten());

        let acc_key = AccountKey {
          provider_id: incoming.provider_id.clone(),
          uuid: incoming.uuid.clone(),
        };
        #[cfg(desktop)]
        let active_login_guard_ms: Option<u64> = if locked
          .active_slot
          .as_ref()
          .is_some_and(|s| s.account_key == acc_key)
        {
          locked.warm_pool.get(&acc_key).and_then(|e| {
            if e.captured_identity_hint.is_some()
              || now_ms().saturating_sub(e.last_used_ms) < 120_000
            {
              Some(e.last_used_ms)
            } else {
              None
            }
          })
        } else {
          None
        };
        #[cfg(not(desktop))]
        let active_login_guard_ms: Option<u64> = None;

        if let Some(existing) = locked.store.accounts.iter_mut().find(|a| {
          a.provider_id == incoming.provider_id && a.uuid == incoming.uuid
        }) {
          let incoming_key_str = format!("{}:{}", incoming.provider_id.as_str(), incoming.uuid);
          let has_local_cached_cookies = self
            .sync_cookie_cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&incoming_key_str)
            .is_some_and(|list| !list.is_empty());
          let incoming_authenticated =
            incoming.auth_state == AuthState::Authenticated || incoming.provider_id.is_custom();
          let blocked_by_active_login = existing.auth_state != AuthState::Authenticated
            && active_login_guard_ms.is_some_and(|login_ts| {
              incoming.auth_updated_at_ms == 0 || incoming.auth_updated_at_ms < login_ts
            });
          let accept_cookie = should_accept_incoming_sync_cookie(
            existing.auth_state,
            existing.auth_updated_at_ms,
            incoming_authenticated,
            incoming.auth_updated_at_ms,
            blocked_by_active_login,
            has_local_cached_cookies,
          );
          if accept_cookie {
            accepted_cookie_ts.insert(
              (incoming.provider_id.clone(), incoming.uuid.clone()),
              incoming.auth_updated_at_ms,
            );
          }
          if !incoming.alias.trim().is_empty()
            && (accept_cookie
              || existing.auto_alias
              || !incoming.auto_alias
              || incoming.auth_updated_at_ms >= existing.auth_updated_at_ms)
          {
            existing.alias = incoming.alias.clone();
            existing.auto_alias = incoming.auto_alias;
          }
          if incoming.account_email.is_some()
            && (existing.account_email.is_none()
              || accept_cookie
              || incoming.auth_updated_at_ms >= existing.auth_updated_at_ms)
          {
            existing.account_email = incoming.account_email.clone();
          }
          let incoming_group = incoming
            .group_name
            .as_deref()
            .and_then(crate::storage::normalize_account_group_name);
          if incoming_group.is_some()
            && (existing.group_name.is_none()
              || accept_cookie
              || incoming.auth_updated_at_ms >= existing.auth_updated_at_ms)
          {
            existing.group_name = incoming_group;
          }
          if incoming.created_at_ms > 0
            && (existing.created_at_ms == 0 || incoming.created_at_ms < existing.created_at_ms)
          {
            existing.created_at_ms = incoming.created_at_ms;
          }
          let merged_cooldown = existing
            .video_quota_cooldown_until_ms
            .unwrap_or(0)
            .max(incoming.video_quota_cooldown_until_ms.unwrap_or(0));
          let now_ts = now_ms();
          existing.video_quota_cooldown_until_ms =
            if merged_cooldown > now_ts { Some(merged_cooldown) } else { None };
          if include_proxy && platform::SUPPORTS_ACCOUNT_PROXY {
            let prev_proxy_state = (
              existing.proxy_url.clone(),
              existing.proxy_via_relay,
              existing.proxy_relay_url.clone(),
              existing.proxy_skip_system_proxy,
              existing.proxy_pool_id.clone(),
              existing.proxy_pool_node_id.clone(),
            );
            if pool_id_valid.is_some() {
              existing.proxy_pool_id = pool_id_valid;
              existing.proxy_pool_node_id = pool_node_id_valid;
              existing.proxy_url = None;
              existing.proxy_via_relay = false;
              existing.proxy_relay_url = None;
              existing.proxy_skip_system_proxy = false;
            } else if proxy_valid.is_some() {
              existing.proxy_url = proxy_valid;
              existing.proxy_via_relay = incoming.proxy_via_relay;
              existing.proxy_relay_url = if existing.proxy_via_relay {
                incoming
                  .proxy_relay_url
                  .as_deref()
                  .and_then(|r| crate::singbox_sidecar::normalize_manual_relay_input(r).ok())
              } else {
                None
              };
              existing.proxy_skip_system_proxy =
                incoming.proxy_skip_system_proxy && !existing.proxy_via_relay;
              existing.proxy_pool_id = None;
              existing.proxy_pool_node_id = None;
            } else if invalid_pool_binding {
              // Backup bound this account to a pool with no usable node on
              // this device: auto-unbind to direct instead of keeping a
              // stale broken proxy that fails every auth request.
              existing.proxy_url = None;
              existing.proxy_via_relay = false;
              existing.proxy_relay_url = None;
              existing.proxy_skip_system_proxy = false;
              existing.proxy_pool_id = None;
              existing.proxy_pool_node_id = None;
              unbound_invalid_proxy_accounts += 1;
            }
            if existing.proxy_session_nonce.is_none() && incoming.proxy_session_nonce.is_some() {
              existing.proxy_session_nonce = incoming.proxy_session_nonce;
            }
            let next_proxy_state = (
              existing.proxy_url.clone(),
              existing.proxy_via_relay,
              existing.proxy_relay_url.clone(),
              existing.proxy_skip_system_proxy,
              existing.proxy_pool_id.clone(),
              existing.proxy_pool_node_id.clone(),
            );
            if next_proxy_state != prev_proxy_state {
              proxy_changed_keys.push(AccountKey {
                provider_id: existing.provider_id.clone(),
                uuid: existing.uuid.clone(),
              });
            }
          }
          if tz_valid.is_some() {
            existing.timezone = tz_valid;
          }
          if incoming.avatar_url.is_some()
            && (existing.avatar_url.is_none()
              || accept_cookie
              || incoming.auth_updated_at_ms >= existing.auth_updated_at_ms)
          {
            existing.avatar_url = incoming.avatar_url;
          }
          if incoming.lightweight_chat
            && !existing.provider_id.is_dot()
            && !existing.provider_id.is_gemini()
            && !existing.provider_id.is_xiaodou()
          {
            existing.lightweight_chat = true;
          }
          if !incoming.cue_agents.is_empty() {
            for inc_agent in incoming.cue_agents {
              if !existing.cue_agents.iter().any(|a| a.agent_uid == inc_agent.agent_uid) {
                existing.cue_agents.push(inc_agent);
              }
            }
          }
          if existing.active_cue_agent_uid.is_none() && incoming.active_cue_agent_uid.is_some() {
            existing.active_cue_agent_uid = incoming.active_cue_agent_uid;
          }
          updated_accounts += 1;
        } else {
          let mut rec = incoming;
          accepted_cookie_ts.insert(
            (rec.provider_id.clone(), rec.uuid.clone()),
            rec.auth_updated_at_ms,
          );
          if include_proxy && platform::SUPPORTS_ACCOUNT_PROXY {
            if pool_id_valid.is_some() {
              rec.proxy_pool_id = pool_id_valid;
              rec.proxy_pool_node_id = pool_node_id_valid;
              rec.proxy_url = None;
              rec.proxy_via_relay = false;
              rec.proxy_relay_url = None;
              rec.proxy_skip_system_proxy = false;
              proxy_changed_keys.push(AccountKey {
                provider_id: rec.provider_id.clone(),
                uuid: rec.uuid.clone(),
              });
            } else {
              rec.proxy_url = proxy_valid;
              rec.proxy_via_relay = rec.proxy_via_relay && rec.proxy_url.is_some();
              rec.proxy_relay_url = if rec.proxy_via_relay {
                rec
                  .proxy_relay_url
                  .as_deref()
                  .and_then(|r| crate::singbox_sidecar::normalize_manual_relay_input(r).ok())
              } else {
                None
              };
              rec.proxy_skip_system_proxy =
                rec.proxy_skip_system_proxy && rec.proxy_url.is_some() && !rec.proxy_via_relay;
              rec.proxy_pool_id = None;
              rec.proxy_pool_node_id = None;
              if invalid_pool_binding {
                unbound_invalid_proxy_accounts += 1;
              }
              if rec.proxy_url.is_some() {
                proxy_changed_keys.push(AccountKey {
                  provider_id: rec.provider_id.clone(),
                  uuid: rec.uuid.clone(),
                });
              }
            }
          } else {
            rec.proxy_url = None;
            rec.proxy_via_relay = false;
            rec.proxy_relay_url = None;
            rec.proxy_skip_system_proxy = false;
            rec.proxy_pool_id = None;
            rec.proxy_pool_node_id = None;
            rec.proxy_session_nonce = None;
          }
          rec.timezone = tz_valid;
          rec.group_name = rec
            .group_name
            .as_deref()
            .and_then(crate::storage::normalize_account_group_name);
          rec.auth_state = if rec.provider_id.is_custom() {
            AuthState::Authenticated
          } else {
            AuthState::Unknown
          };
          rec.cookie_expires_at_ms = None;
          rec.cookie_session_only = false;
          if rec.alias.trim().is_empty() {
            rec.alias = format!("账号 {}", locked.store.accounts.len() + 1);
            rec.auto_alias = true;
          }
          locked.store.accounts.push(rec);
          added_accounts += 1;
        }
      }

      for (pid, incoming_count) in incoming_provider_counts {
        if incoming_count < 2 {
          continue;
        }
        let slot_indices: Vec<usize> = locked
          .store
          .accounts
          .iter()
          .enumerate()
          .filter_map(|(idx, acc)| (acc.provider_id == pid).then_some(idx))
          .collect();
        if slot_indices.len() > 1 {
          let mut prov_accounts: Vec<_> = slot_indices
            .iter()
            .map(|&idx| locked.store.accounts[idx].clone())
            .collect();
          prov_accounts.sort_by_key(|acc| {
            incoming_account_order
              .get(&(acc.provider_id.clone(), acc.uuid.clone()))
              .copied()
              .unwrap_or(usize::MAX)
          });
          for (slot_idx, acc) in slot_indices.into_iter().zip(prov_accounts.into_iter()) {
            locked.store.accounts[slot_idx] = acc;
          }
        }
      }

      if !payload.provider_order.is_empty() {
        let valid_ids: HashSet<String> = all_provider_infos()
          .into_iter()
          .map(|p| p.id.as_str().to_string())
          .collect();
        let mut seen_order = HashSet::new();
        let mut next_order = Vec::new();
        for raw_id in payload.provider_order {
          let id = raw_id.trim().to_ascii_lowercase();
          if !id.is_empty() && valid_ids.contains(&id) && seen_order.insert(id.clone()) {
            next_order.push(id);
          }
        }
        for existing_id in &locked.store.settings.provider_order {
          let id = existing_id.trim().to_ascii_lowercase();
          if !id.is_empty() && valid_ids.contains(&id) && seen_order.insert(id.clone()) {
            next_order.push(id);
          }
        }
        if !next_order.is_empty() {
          locked.store.settings.provider_order = next_order;
        }
      }

      let local_dev_id = locked.store.settings.webdav.ensure_device_id();
      for ext in payload.external_agents {
        if ext.id.trim().is_empty() || ext.name.trim().is_empty() {
          continue;
        }
        let remote_hosted = ext
          .host_device_id
          .as_deref()
          .map(str::trim)
          .filter(|s| !s.is_empty())
          .is_some_and(|hid| hid != local_dev_id);

        if ext.kind == ExternalAgentKind::LocalCli && !remote_hosted && !include_full_config {
          // 默认不同步本机 CLI 命令；仅在开启「全量备份 / 恢复」总开关时恢复
          continue;
        }

        let validated = if remote_hosted {
          let Some(norm_id) = normalize_uuid(&ext.id) else {
            continue;
          };
          let clean_name: String = ext.name.trim().chars().take(40).collect();
          if clean_name.is_empty() {
            continue;
          }
          ExternalAgentRecord {
            id: norm_id,
            kind: ext.kind,
            name: clean_name,
            base_url: if ext.kind == ExternalAgentKind::LocalCli {
              String::new()
            } else {
              ext.base_url.trim().to_string()
            },
            api_key: String::new(),
            model: ext.model.trim().chars().take(120).collect(),
            command: String::new(),
            args: Vec::new(),
            workdir: None,
            created_at_ms: ext.created_at_ms,
            provider_preset: ext.provider_preset.trim().chars().take(40).collect(),
            supports_vision: ext.supports_vision,
            enable_computer_use: ext.enable_computer_use,
            host_device_id: ext.host_device_id.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
            host_device_name: ext
              .host_device_name
              .map(|s| s.trim().to_string())
              .filter(|s| !s.is_empty()),
            avatar_url: crate::storage::sanitize_custom_avatar_url(ext.avatar_url.as_deref())
              .ok()
              .flatten(),
          }
        } else {
          let Ok(mut norm) = group_transport::normalize_external_agent_input(
            Some(ext.id.as_str()),
            ext.kind,
            &ext.name,
            &ext.base_url,
            &ext.api_key,
            &ext.model,
            &ext.command,
            ext.args,
            ext.workdir.as_deref(),
            &ext.provider_preset,
            ext.supports_vision,
            ext.enable_computer_use,
            ext.avatar_url.as_deref(),
            Some(ext.created_at_ms),
          ) else {
            continue;
          };
          if ext.kind == ExternalAgentKind::OpenaiApi
            && !crate::protocol_client::is_safe_public_url(&norm.base_url, true)
          {
            continue;
          }
          if norm.requires_host_binding() {
            norm.host_device_id = ext
              .host_device_id
              .map(|s| s.trim().to_string())
              .filter(|s| !s.is_empty());
            norm.host_device_name = ext
              .host_device_name
              .map(|s| s.trim().to_string())
              .filter(|s| !s.is_empty());
          }
          norm
        };

        if let Some(existing) = locked
          .store
          .external_agents
          .iter_mut()
          .find(|e| e.id == validated.id)
        {
          if existing
            .host_device_id
            .as_deref()
            .is_none_or(|hid| hid != local_dev_id)
            && (validated.host_device_id.is_some() || existing.host_device_id.is_some())
          {
            let mut changed_ext = false;
            if existing.host_device_id != validated.host_device_id {
              existing.host_device_id = validated.host_device_id;
              existing.host_device_name = validated.host_device_name;
              changed_ext = true;
            }
            if existing.name != validated.name {
              existing.name = validated.name;
              changed_ext = true;
            }
            if existing.model != validated.model && !validated.model.is_empty() {
              existing.model = validated.model;
              changed_ext = true;
            }
            if existing.enable_computer_use != validated.enable_computer_use {
              existing.enable_computer_use = validated.enable_computer_use;
              changed_ext = true;
            }
            if changed_ext {
              merged_external_agents += 1;
            }
          }
        } else {
          locked.store.external_agents.push(validated);
          merged_external_agents += 1;
        }
      }

      let mut incoming_group_order: HashMap<String, usize> = HashMap::new();
      for (idx, grp) in payload.group_chats.iter().enumerate() {
        let gid = grp.id.trim();
        if !gid.is_empty() {
          incoming_group_order.entry(gid.to_string()).or_insert(idx);
        }
      }

      for mut grp in payload.group_chats {
        if grp.id.trim().is_empty() || grp.name.trim().is_empty() {
          continue;
        }
        let accs_snapshot = locked.store.accounts.clone();
        let exts_snapshot = locked.store.external_agents.clone();
        let member_valid = |m: &AccountKey| -> bool {
          let base = base_account_key(m);
          if base.provider_id.is_external() {
            exts_snapshot.iter().any(|e| e.account_key() == base)
          } else {
            accs_snapshot
              .iter()
              .any(|a| a.provider_id == base.provider_id && a.uuid == base.uuid)
          }
        };
        grp.members.retain(&member_valid);
        grp.member_roles.retain(|r| member_valid(&r.member));
        grp.thread_bindings.retain(|tb| member_valid(&tb.member));
        if grp.commander.as_ref().is_some_and(|c| !grp.members.contains(c)) {
          grp.commander = grp.members.first().cloned();
        }
        if let Some(existing) = locked.store.group_chats.iter_mut().find(|g| g.id == grp.id) {
          for m in grp.members {
            if !existing.members.contains(&m) {
              existing.members.push(m);
            }
          }
          for role in grp.member_roles {
            if existing.members.contains(&role.member)
              && !existing.member_roles.iter().any(|r| r.member == role.member)
            {
              existing.member_roles.push(role);
            }
          }
          if existing.workflow_mode == GroupWorkflowMode::Parallel
            && grp.workflow_mode != GroupWorkflowMode::Parallel
          {
            existing.workflow_mode = grp.workflow_mode;
            existing.max_relay_hops = grp.max_relay_hops;
          }
          existing.cross_member_context = grp.cross_member_context;
          if existing.muse_session_mode.is_none() && grp.muse_session_mode.is_some() {
            existing.muse_session_mode = grp.muse_session_mode.clone();
          }
          if existing.commander.is_none() && grp.commander.is_some() {
            existing.commander = grp.commander.filter(|c| existing.members.contains(c));
          }
          if existing.shared_context.trim().is_empty() && !grp.shared_context.trim().is_empty() {
            existing.shared_context = grp.shared_context;
          }
          for sk in grp.shared_skills {
            if !existing.shared_skills.iter().any(|s| s.id == sk.id) {
              existing.shared_skills.push(sk);
            }
          }
          existing.allow_relay_return = grp.allow_relay_return;
          existing.max_revisits_per_member = grp.max_revisits_per_member;
          for card in grp.task_cards {
            if let Some(cur) = existing.task_cards.iter_mut().find(|c| c.id == card.id) {
              if card.updated_at_ms >= cur.updated_at_ms {
                *cur = card;
              }
            } else {
              existing.task_cards.push(card);
            }
          }
          for tpl in grp.relay_templates {
            if let Some(cur) = existing.relay_templates.iter_mut().find(|t| t.id == tpl.id) {
              if tpl.updated_at_ms >= cur.updated_at_ms {
                *cur = tpl;
              }
            } else {
              existing.relay_templates.push(tpl);
            }
          }
          let merged_report_date = match (
            existing.automation.last_daily_report_date.take(),
            grp.automation.last_daily_report_date.clone(),
          ) {
            (Some(a), Some(b)) => Some(if a >= b { a } else { b }),
            (Some(a), None) => Some(a),
            (None, b) => b,
          };
          existing.automation = grp.automation;
          existing.automation.last_daily_report_date = merged_report_date;
          Self::merge_chat_messages(&mut existing.messages, grp.messages);
        } else if !grp.members.is_empty() {
          locked.store.group_chats.push(grp);
          merged_groups += 1;
        }
      }

      if !incoming_group_order.is_empty() && locked.store.group_chats.len() > 1 {
        locked.store.group_chats.sort_by_key(|g| {
          incoming_group_order
            .get(g.id.as_str())
            .copied()
            .unwrap_or(usize::MAX)
        });
      }

      for mut dc in payload.cue_direct_chats {
        let Some(norm_uuid) = normalize_uuid(&dc.account_uuid) else {
          continue;
        };
        let target_pid = dc.provider_id.clone().unwrap_or_else(ProviderId::cue);
        let owner_exists = if target_pid.is_external() {
          locked.store.external_agents.iter().any(|e| {
            e.account_key()
              == AccountKey {
                provider_id: target_pid.clone(),
                uuid: norm_uuid.clone(),
              }
          })
        } else {
          locked
            .store
            .accounts
            .iter()
            .any(|a| a.provider_id == target_pid && a.uuid == norm_uuid)
        };
        if !owner_exists {
          continue;
        }
        dc.account_uuid = norm_uuid.clone();
        dc.provider_id = if target_pid.is_cue() {
          None
        } else {
          Some(target_pid.clone())
        };
        for m in &mut dc.messages {
          if matches!(
            m.status,
            GroupReplyStatus::Queued | GroupReplyStatus::Sending | GroupReplyStatus::Streaming
          ) {
            m.stage_label = None;
            if m.content.trim().is_empty() {
              m.status = GroupReplyStatus::Error;
              m.error.get_or_insert_with(|| "同步时上轮回复未完成".to_string());
            } else {
              m.status = GroupReplyStatus::Done;
            }
          }
        }
        if let Some(existing) = locked.store.cue_direct_chats.iter_mut().find(|c| {
          c.provider_id.as_ref().unwrap_or(&ProviderId::cue()) == &target_pid
            && c.account_uuid == norm_uuid
        }) {
          if existing.messages.is_empty() && existing.active_topic_id.is_none() {
            existing.active_topic_id = dc.active_topic_id.clone().filter(|id| {
              !existing.archived_topics.iter().any(|topic| &topic.id == id)
            });
            if existing.active_topic_id.is_some() {
              existing.active_topic_title = dc.active_topic_title.clone();
            }
          }
          let separate_topic = dc.active_topic_id.as_ref().is_some_and(|id| {
            existing.archived_topics.iter().any(|topic| &topic.id == id)
              || (existing.active_topic_id.is_some() && existing.active_topic_id.as_ref() != Some(id)
                && !existing.messages.iter().any(|local| dc.messages.iter().any(|msg| msg.id == local.id)))
          });
          if separate_topic {
            Self::archive_current_direct_topic(&mut dc);
          } else {
            if existing.thread_url.is_none() {
              existing.thread_url = dc.thread_url;
            }
            Self::merge_chat_messages(&mut existing.messages, dc.messages);
          }
          for topic in dc.archived_topics {
            Self::merge_chat_topic(existing, topic);
          }
          if existing.archived_topics.len() > 30 {
            existing.archived_topics.truncate(30);
          }
        } else {
          locked.store.cue_direct_chats.push(dc);
        }
      }

      if include_full_config {
        if let Some(app_cfg) = payload.app_config {
          if let Some(mut cu) = app_cfg.computer_use {
            cu.local_brain_agent_id = cu
              .local_brain_agent_id
              .map(|s| s.trim().to_string())
              .filter(|s| !s.is_empty());
            cu.local_brain_agent_keys =
              crate::storage::normalize_local_brain_agent_keys(&cu.local_brain_agent_keys);
            cu.max_steps = cu.max_steps.clamp(1, 30);
            locked.store.settings.computer_use = cu;
            restored_app_config = true;
          }
          for srv in app_cfg.mcp_servers {
            let clean_id = srv.id.trim().to_string();
            let clean_name = srv.name.trim().to_string();
            if clean_id.is_empty() || clean_name.is_empty() {
              continue;
            }
            if let Some(existing) = locked
              .store
              .settings
              .mcp_servers
              .iter_mut()
              .find(|m| m.id == clean_id || m.name.eq_ignore_ascii_case(&clean_name))
            {
              *existing = srv;
            } else if locked.store.settings.mcp_servers.len() < 60 {
              locked.store.settings.mcp_servers.push(srv);
            }
            merged_mcp_servers += 1;
            restored_app_config = true;
          }
          if let Some(mut lmcp) = app_cfg.local_mcp {
            if lmcp.port < 1024 {
              lmcp.port = crate::storage::default_local_mcp_port();
            }
            locked.store.settings.local_mcp = lmcp;
            restored_app_config = true;
          }
          if let Some(mut gw) = app_cfg.local_gateway {
            if gw.port < 1024 {
              gw.port = crate::storage::default_local_gateway_port();
            }
            locked.store.settings.local_gateway = gw;
            restored_app_config = true;
          }
          for ch in app_cfg.im_channels {
            if ch.id.trim().is_empty() {
              continue;
            }
            if let Some(existing) = locked
              .store
              .settings
              .im_channels
              .iter_mut()
              .find(|c| c.id == ch.id)
            {
              *existing = ch;
            } else if locked.store.settings.im_channels.len() < 30 {
              locked.store.settings.im_channels.push(ch);
            }
            restored_app_config = true;
          }
          if let Some(mut bb) = app_cfg.browser_bridge {
            if bb.port < 1024 {
              bb.port = 19731;
            }
            bb.max_agent_steps = bb.max_agent_steps.clamp(1, 30);
            locked.store.settings.browser_bridge = bb;
            restored_app_config = true;
          }
          if let Some(rp) = app_cfg.relay_proxy {
            locked.store.settings.relay_proxy = rp;
            restored_app_config = true;
          }
          if let Some(prefs) = app_cfg.preferences {
            let s = &mut locked.store.settings;
            if let Some(v) = prefs.minimize_to_tray {
              s.minimize_to_tray = v;
            }
            if let Some(v) = prefs.prevent_sleep {
              s.prevent_sleep = v;
            }
            if let Some(v) = prefs.global_shortcut {
              s.global_shortcut = v;
            }
            if let Some(v) = prefs.ui_zoom_percent {
              s.ui_zoom_percent = v.clamp(70, 150);
            }
            if let Some(v) = prefs.auto_approve {
              s.auto_approve = v;
            }
            if let Some(v) = prefs.isolate_same_proxy_keep_alive {
              s.isolate_same_proxy_keep_alive = v;
            }
            if let Some(v) = prefs.shared_ip_warning_enabled {
              s.shared_ip_warning_enabled = v;
            }
            if let Some(v) = prefs.max_warm_desktop_views {
              s.max_warm_desktop_views = v.clamp(1, 12);
            }
            if let Some(v) = prefs.idle_reclaim_mins {
              s.idle_reclaim_mins = crate::storage::normalize_idle_reclaim_mins(v);
            }
            if let Some(v) = prefs.silent_sync_interval_mins {
              s.silent_sync_interval_mins = v.min(120);
            }
            if let Some(v) = prefs.enable_protocol_transport {
              s.enable_protocol_transport = v;
            }
            if let Some(v) = prefs.reply_notification_enabled {
              s.reply_notification_enabled = v;
            }
            if let Some(v) = prefs.reply_sound_enabled {
              s.reply_sound_enabled = v;
            }
            if let Some(v) = prefs.reply_sound_preset {
              s.reply_sound_preset = v;
            }
            if let Some(v) = prefs.reply_sound_volume {
              s.reply_sound_volume = v.clamp(0, 100);
            }
            if let Some(v) = prefs.notify_only_when_background {
              s.notify_only_when_background = v;
            }
            if let Some(v) = prefs.ai_note_access_enabled {
              s.ai_note_access_enabled = v;
            }
            if let Some(v) = prefs.translation_engine.filter(|e| matches!(e.as_str(), "free" | "muse_side_chat" | "brain")) {
              s.translation_engine = v;
            }
            if let Some(v) = prefs.translation_target_lang.filter(|l| !l.trim().is_empty()) {
              s.translation_target_lang = v.trim().chars().take(24).collect();
            }
            if let Some(v) = prefs.translation_secondary_lang.filter(|l| !l.trim().is_empty()) {
              s.translation_secondary_lang = v.trim().chars().take(24).collect();
            }
            if !prefs.translation_muse_uuids.is_empty() {
              s.translation_muse_uuids = prefs
                .translation_muse_uuids
                .into_iter()
                .map(|x| x.trim().to_ascii_lowercase())
                .filter(|x| !x.is_empty())
                .collect();
            }
            if let Some(v) = prefs.muse_video_auto_switch_enabled {
              s.muse_video_auto_switch_enabled = v;
            }
            if let Some(v) = prefs.muse_video_switch_scope.filter(|sc| {
              matches!(sc.as_str(), "same_group" | "specific_group" | "all")
            }) {
              s.muse_video_switch_scope = v;
            }
            if prefs.muse_video_switch_group.is_some() {
              s.muse_video_switch_group = prefs
                .muse_video_switch_group
                .as_deref()
                .and_then(crate::storage::normalize_account_group_name);
            }
            if let Some(v) = prefs.muse_video_cooldown_hours {
              s.muse_video_cooldown_hours = v.clamp(1, 168);
            }
            if let Some(v) = prefs.muse_video_max_switches {
              s.muse_video_max_switches = v.clamp(1, 10);
            }
            if prefs.user_avatar_url.is_some() {
              s.user_avatar_url = crate::storage::sanitize_custom_avatar_url(
                prefs.user_avatar_url.as_deref(),
              )
              .ok()
              .flatten();
            }
            restored_app_config = true;
          }
        }
      }

      let app_data_dir = locked.app_data_dir.clone();
      for acc in &locked.store.accounts {
        if !accepted_cookie_ts.contains_key(&(acc.provider_id.clone(), acc.uuid.clone())) {
          continue;
        }
        let key_str = format!("{}:{}", acc.provider_id.as_str(), acc.uuid);
        if acc.provider_id.is_dot() {
          if let Some(creds) = payload.dot_oauth_credentials.get(&key_str) {
            pending_dot_writes.push((
              AccountKey {
                provider_id: acc.provider_id.clone(),
                uuid: acc.uuid.clone(),
              },
              app_data_dir.join("profiles").join(&acc.uuid),
              creds.clone(),
            ));
          }
        }
        let Some(specs) = payload.account_cookies.get(&key_str) else {
          continue;
        };
        if specs.is_empty() {
          continue;
        }
        let Some(spec) = resolve_provider(&acc.provider_id) else {
          continue;
        };
        if !spec.info.enabled {
          continue;
        }
        let mut merged_specs = specs.clone();
        if acc.provider_id.is_cue() {
          let extracted_tok = specs
            .iter()
            .find(|c| {
              c.name.trim().eq_ignore_ascii_case("cue_session_id") && !c.value.trim().is_empty()
            })
            .or_else(|| {
              specs.iter().find(|c| {
                c.name.trim().eq_ignore_ascii_case("session_id") && !c.value.trim().is_empty()
              })
            })
            .map(|c| c.value.trim().to_string());
          if let Some(tok) = extracted_tok {
            for extra in crate::protocol_cue::build_cue_cookie_specs(&tok) {
              let already_has = merged_specs.iter().any(|existing| {
                existing.name == extra.name
                  && existing.domain.eq_ignore_ascii_case(&extra.domain)
                  && existing.path == extra.path
              });
              if !already_has {
                merged_specs.push(extra);
              }
            }
          }
        }
        let key = AccountKey {
          provider_id: acc.provider_id.clone(),
          uuid: acc.uuid.clone(),
        };
        pending_cookie_writes.push((
          key,
          spec,
          app_data_dir.join("profiles").join(&acc.uuid),
          merged_specs,
        ));
      }

      for key in &proxy_changed_keys {
        if let Some(acc) = locked
          .store
          .accounts
          .iter()
          .find(|a| a.provider_id == key.provider_id && a.uuid == key.uuid)
        {
          let eff = Self::resolve_account_effective_proxy(&locked.store, acc)
            .ok()
            .flatten();
          crate::protocol_client::evict_protocol_http_client(eff.as_ref());
        }
        #[cfg(desktop)]
        {
          locked.prewarm_failed.remove(key);
          if let Some(entry) = locked.warm_pool.remove(key) {
            Self::close_warm_entry(app, entry);
          }
        }
      }

      if let Err(error) = locked.persist() {
        locked.store = previous;
        crate::providers::sync_custom_providers(&locked.store.custom_providers);
        return Err(error);
      }
    }

    let has_any_proxy_pool = {
      let locked = self.inner.lock().await;
      !locked.store.proxy_pools.is_empty()
    };
    let proxy_sync_error =
      if merged_proxy_pools > 0 || !proxy_changed_keys.is_empty() || (include_proxy && has_any_proxy_pool) {
        self.sync_singbox_runtime(app).await.err()
      } else {
        None
      };

    let mut skipped_cookie_accounts = 0usize;
    let mut first_cookie_err: Option<String> = None;
    let mut refreshed_keys: Vec<AccountKey> = Vec::new();

    let mut cookie_ok_keys: HashSet<AccountKey> = HashSet::new();

    for (key, spec, profile_dir, specs) in pending_cookie_writes {
      let incoming_ts = accepted_cookie_ts
        .get(&(key.provider_id.clone(), key.uuid.clone()))
        .copied()
        .unwrap_or(0);
      let skip_due_to_newer_local_auth = {
        let locked = self.inner.lock().await;
        locked.store.accounts.iter().any(|a| {
          a.provider_id == key.provider_id
            && a.uuid == key.uuid
            && a.auth_state == AuthState::Authenticated
            && a.auth_updated_at_ms > 0
            && a.auth_updated_at_ms >= incoming_ts
        })
      };
      if skip_due_to_newer_local_auth {
        continue;
      }
      if was_authenticated_before_sync.contains(&key) {
        let hosts = spec.cookie_hosts();
        let incoming_hdr = Self::build_cookie_header_for_hosts(&specs, &hosts);
        let cached_hdr = {
          let sc = self.sync_cookie_cache.lock().unwrap_or_else(|e| e.into_inner());
          sc.get(&format!("{}:{}", key.provider_id.as_str(), key.uuid))
            .map(|cached| Self::build_cookie_header_for_hosts(cached, &hosts))
            .unwrap_or_default()
        };
        if !incoming_hdr.is_empty() && incoming_hdr == cached_hdr {
          continue;
        }
      }
      let Ok(url) = Url::parse(&spec.info.entry_url) else {
        skipped_cookie_accounts += 1;
        continue;
      };
      let proxy_raw = {
        let locked = self.inner.lock().await;
        locked
          .store
          .accounts
          .iter()
          .find(|a| a.provider_id == key.provider_id && a.uuid == key.uuid)
          .and_then(|acc| Self::resolve_account_effective_proxy(&locked.store, acc).ok().flatten())
          .and_then(|u| crate::proxy_bridge::resolve_local_http_proxy(&u).ok().or(Some(u)))
          .map(|u| u.to_string())
          .unwrap_or_default()
      };
      let mut clear_hosts = spec.cookie_hosts();
      if key.provider_id.is_muse() {
        let has_meta_cookie = specs.iter().any(|c| {
          let d = c.domain.trim().trim_start_matches('.').to_ascii_lowercase();
          d == "meta.com"
            || d.ends_with(".meta.com")
            || d == "meta.ai"
            || d.ends_with(".meta.ai")
        });
        if !has_meta_cookie {
          const PROTECTED_META_HOSTS: &[&str] = &[
            "meta.com",
            "meta.ai",
            "facebook.com",
            "fb.com",
            "instagram.com",
            "oculus.com",
          ];
          clear_hosts.retain(|h| {
            let norm = h.trim().trim_start_matches('.').to_ascii_lowercase();
            !PROTECTED_META_HOSTS
              .iter()
              .any(|p| norm == *p || norm.ends_with(&format!(".{p}")))
          });
        }
      }
      #[cfg(windows)]
      {
        let in_warm_pool = {
          let locked = self.inner.lock().await;
          locked.warm_pool.contains_key(&key)
        };
        if !in_warm_pool {
          match Self::save_deferred_windows_cookies(&profile_dir, &specs, &clear_hosts) {
            Ok(()) => {
              let seeded_header =
                Self::build_cookie_header_for_hosts(&specs, &spec.cookie_hosts());
              if let Ok(mut cache) = self.windows_protocol_cookie_cache.lock() {
                let cache_key = base_account_key(&key);
                if seeded_header.is_empty() {
                  cache.remove(&cache_key);
                } else {
                  cache.insert(cache_key, (seeded_header, now_ms()));
                }
              }
              if !specs.is_empty() {
                let mut sc = self
                  .sync_cookie_cache
                  .lock()
                  .unwrap_or_else(|e| e.into_inner());
                sc.insert(
                  format!("{}:{}", key.provider_id.as_str(), key.uuid),
                  specs.clone(),
                );
              }
              cookie_ok_keys.insert(key.clone());
              if !refreshed_keys.contains(&key) {
                refreshed_keys.push(key);
              }
            }
            Err(err) => {
              eprintln!(
                "[sync-cookie-import] defer failed {:?} {}: {}",
                key.provider_id, key.uuid, err
              );
              if first_cookie_err.is_none() {
                first_cookie_err = Some(err);
              }
              skipped_cookie_accounts += 1;
            }
          }
          continue;
        }
      }
      match self
        .write_imported_cookies_to_store(app, &key, &url, &proxy_raw, &profile_dir, &specs, &clear_hosts)
        .await
      {
        Ok(_) => {
          if let Ok(mut cache) = self.windows_protocol_cookie_cache.lock() {
            cache.remove(&key);
          }
          if !specs.is_empty() {
            let mut sc = self
              .sync_cookie_cache
              .lock()
              .unwrap_or_else(|e| e.into_inner());
            sc.insert(format!("{}:{}", key.provider_id.as_str(), key.uuid), specs.clone());
          }
          cookie_ok_keys.insert(key.clone());
          if !refreshed_keys.contains(&key) {
            refreshed_keys.push(key);
          }
        }
        Err(err) => {
          eprintln!(
            "[sync-cookie-import] failed {:?} {}: {}",
            key.provider_id, key.uuid, err
          );
          if first_cookie_err.is_none() {
            first_cookie_err = Some(err);
          }
          skipped_cookie_accounts += 1;
        }
      }
    }

    for (key, profile_dir, creds) in pending_dot_writes {
      match crate::protocol_dot::save_oauth_credentials(&profile_dir, &creds) {
        Ok(_) => {
          cookie_ok_keys.insert(key.clone());
          if !refreshed_keys.contains(&key) {
            refreshed_keys.push(key);
          }
        }
        Err(err) => {
          eprintln!("[sync-dot-oauth-import] failed {}: {}", key.uuid, err);
          if first_cookie_err.is_none() {
            first_cookie_err = Some(err);
          }
          if !cookie_ok_keys.contains(&key) {
            skipped_cookie_accounts += 1;
          }
        }
      }
    }
    let imported_cookie_accounts = cookie_ok_keys.len();

    let snap = {
      let mut locked = self.inner.lock().await;
      let sync_mark_ts = now_ms();
      locked
        .recent_synced_cookie_keys
        .retain(|_, ts| sync_mark_ts.saturating_sub(*ts) <= 60_000);
      for key in &refreshed_keys {
        locked.account_page_errors.remove(key);
        locked
          .recent_synced_cookie_keys
          .insert(key.clone(), sync_mark_ts);
        #[cfg(desktop)]
        {
          locked.prewarm_failed.remove(key);
          locked.cookie_checked_at.remove(key);
        }
        if let Some(target) = locked
          .store
          .accounts
          .iter_mut()
          .find(|a| a.provider_id == key.provider_id && a.uuid == key.uuid)
        {
          target.auth_state =
            if target.provider_id.is_custom() || was_authenticated_before_sync.contains(key) {
              AuthState::Authenticated
            } else {
              AuthState::Unknown
            };
          if let Some(&ts) = accepted_cookie_ts.get(&(key.provider_id.clone(), key.uuid.clone())) {
            if ts > target.auth_updated_at_ms {
              target.auth_updated_at_ms = ts;
            }
          }
          target.cookie_expires_at_ms = None;
          target.cookie_session_only = false;
        }
      }
      if restored_app_config {
        self.auto_approve.store(locked.store.settings.auto_approve, Ordering::SeqCst);
        self.ui_zoom_percent.store(locked.store.settings.ui_zoom_percent, Ordering::SeqCst);
        #[cfg(desktop)]
        crate::platform::set_prevent_sleep(locked.store.settings.prevent_sleep);
      }
      locked.persist_metadata()?;
      let mut notice = format!(
        "同步完成：新增 {} 个账号，更新 {} 个账号，写入 {} 个账号登录态",
        added_accounts, updated_accounts, imported_cookie_accounts
      );
      if restored_app_config {
        notice.push_str("，已恢复全量配置（大脑 / MCP / 网关 / 偏好）");
      }
      if merged_proxy_pools > 0 {
        notice.push_str(&format!("，合并 {} 个代理池", merged_proxy_pools));
      }
      if let Some(error) = proxy_sync_error {
        notice.push_str(&format!("，代理池启动失败（{error}）"));
      }
      if skipped_cookie_accounts > 0 {
        let reason = first_cookie_err.unwrap_or_else(|| "未知错误".to_string());
        notice.push_str(&format!(
          "，{} 个账号登录态写入失败（{}）",
          skipped_cookie_accounts, reason
        ));
      }
      locked.notice = Some(notice);
      Self::snapshot_from_locked(&locked)
    };

    self.emit_snapshot(app, &snap);

    #[cfg(desktop)]
    if restored_app_config {
      let (bridge_cfg, local_mcp_cfg, im_cfgs, gateway_enabled) = {
        let locked = self.inner.lock().await;
        (
          locked.store.settings.browser_bridge.clone(),
          locked.store.settings.local_mcp.clone(),
          locked.store.settings.im_channels.clone(),
          locked.store.settings.local_gateway.enabled,
        )
      };
      self
        .browser_bridge
        .sync_with_config(Arc::clone(self), app.clone(), bridge_cfg)
        .await;
      self
        .local_mcp
        .sync_with_config(app.clone(), Arc::clone(self), local_mcp_cfg)
        .await;
      self
        .im_channels
        .sync_channels(Arc::clone(self), app.clone(), im_cfgs);
      crate::extensions::sync_restored_local_gateway(
        app.clone(),
        Arc::clone(self),
        gateway_enabled,
      )
      .await;
    }

    if !refreshed_keys.is_empty() {
      let mgr = Arc::clone(self);
      let app_bg = app.clone();
      let bg_keys = refreshed_keys;
      let prev_auth_keys = was_authenticated_before_sync;
      tauri::async_runtime::spawn(async move {
        let sem = Arc::new(tokio::sync::Semaphore::new(4));
        let mut handles = Vec::with_capacity(bg_keys.len());
        for key in bg_keys {
          let permit = match sem.clone().acquire_owned().await {
            Ok(p) => p,
            Err(_) => break,
          };
          let mgr_item = Arc::clone(&mgr);
          let app_item = app_bg.clone();
          let was_auth = prev_auth_keys.contains(&key);
          handles.push(tauri::async_runtime::spawn(async move {
            let _permit = permit;
            if key.provider_id.is_cue() {
              let _ = tokio::time::timeout(
                std::time::Duration::from_secs(15),
                mgr_item.refresh_cue_account_status(&app_item, &key.uuid),
              )
              .await;
            } else if key.provider_id.is_xiaodou()
              || key.provider_id.is_dot()
              || key.provider_id.is_gemini()
              || key.provider_id.is_hark()
              || key.provider_id.is_muse()
            {
              let _ = tokio::time::timeout(
                std::time::Duration::from_secs(15),
                mgr_item.refresh_lightweight_account_status(&app_item, key.clone(), false),
              )
              .await;
            }
            #[cfg(desktop)]
            {
              let should_reload = {
                let locked = mgr_item.inner.lock().await;
                let has_live_view = locked
                  .active_slot
                  .as_ref()
                  .is_some_and(|s| s.account_key == key)
                  || locked.warm_pool.contains_key(&key);
                let skip_direct_reload = locked
                  .store
                  .accounts
                  .iter()
                  .find(|a| a.provider_id == key.provider_id && a.uuid == key.uuid)
                  .is_some_and(|acc| {
                    (acc.provider_id.is_cue() && acc.auth_state == AuthState::Authenticated)
                      || SessionManager::uses_native_direct_stage(acc)
                  });
                should_reload_live_view_after_cookie_sync(
                  was_auth,
                  has_live_view,
                  skip_direct_reload,
                )
              };
              if should_reload {
                let _ = tokio::time::timeout(
                  std::time::Duration::from_secs(15),
                  mgr_item.reload_account(&app_item, key.provider_id.as_str(), &key.uuid),
                )
                .await;
              }
            }
          }));
        }
        for h in handles {
          let _ = h.await;
        }
      });
    }

    Ok(ImportSyncBundleResponse {
      snapshot: snap,
      summary: crate::sync_bundle::SyncImportSummary {
        added_accounts,
        updated_accounts,
        imported_cookie_accounts,
        skipped_cookie_accounts,
        merged_groups,
        merged_external_agents,
        merged_proxy_pools,
        unbound_invalid_proxy_accounts,
        merged_mcp_servers,
        restored_app_config,
      },
    })
  }

  pub async fn export_sync_bundle(
    &self,
    app: &AppHandle,
    passphrase: String,
    include_proxy: bool,
    account_keys: Option<Vec<String>>,
    include_full_config: bool,
  ) -> Result<crate::sync_bundle::ExportSyncBundleResponse, String> {
    let (payload, cookie_account_count) = self
      .build_sync_bundle_payload(
        app,
        include_proxy,
        account_keys.as_deref(),
        true,
        include_full_config,
        true,
      )
      .await?;
    let account_count = payload.accounts.len();
    let bundle_json = Self::encrypt_sync_bundle_async(payload, passphrase.clone()).await?;
    if bundle_json.len() > crate::sync_bundle::MAX_SYNC_BODY_BYTES {
      return Err("加密备份超过 128 MB 导入上限，请分批选择账号导出".to_string());
    }
    let filename = format!("account-manager-sync-{}.maam", now_ms() / 1000);

    #[cfg(desktop)]
    let (saved_path, download_id) = {
      let base_dir = self
        .configured_download_directory()
        .or_else(|| app.path().download_dir().ok().filter(|p| p.is_dir()))
        .unwrap_or_else(|| app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from(".")));
      if let Ok(dest) = Self::write_download_file(&base_dir, &filename, |output| {
        std::io::Write::write_all(output, bundle_json.as_bytes())
      }) {
        let id = self.download_counter.fetch_add(1, Ordering::SeqCst);
        self
          .recent_downloads
          .lock()
          .unwrap()
          .insert(id, dest.clone());
        (Some(dest.to_string_lossy().to_string()), Some(id))
      } else {
        (None, None)
      }
    };
    #[cfg(mobile)]
    let (saved_path, download_id) = (
      Some(
        Self::save_mobile_export(app, &filename, bundle_json.as_bytes(), "application/octet-stream")
          .await?,
      ),
      None,
    );

    Ok(crate::sync_bundle::ExportSyncBundleResponse {
      filename,
      saved_path,
      download_id,
      bundle_json,
      account_count,
      cookie_account_count,
    })
  }

  pub async fn import_sync_bundle(
    self: &Arc<Self>,
    app: &AppHandle,
    bundle_json: String,
    passphrase: String,
    include_proxy: bool,
    include_full_config: bool,
  ) -> Result<ImportSyncBundleResponse, String> {
    let payload = Self::decrypt_sync_bundle_async(bundle_json, passphrase).await?;
    self
      .apply_sync_bundle(app, payload, include_proxy, include_full_config)
      .await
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

  async fn encrypt_sync_bundle_async(
    payload: crate::sync_bundle::SyncBundlePayload,
    passphrase: String,
  ) -> Result<String, String> {
    tokio::task::spawn_blocking(move || crate::sync_bundle::encrypt_sync_bundle(&payload, &passphrase))
      .await
      .map_err(|e| format!("加密任务中断: {e}"))?
  }

  async fn decrypt_sync_bundle_async(
    bundle_json: String,
    passphrase: String,
  ) -> Result<crate::sync_bundle::SyncBundlePayload, String> {
    tokio::task::spawn_blocking(move || crate::sync_bundle::decrypt_sync_bundle(&bundle_json, &passphrase))
      .await
      .map_err(|e| format!("解密任务中断: {e}"))?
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
