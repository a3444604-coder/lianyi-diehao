// 涟漪自有功能：Skill 大全（GitHub 开源 skill 搜索 + 一键应用到账号）、
// 半自动批量邮箱导入（依次打开登录页，验证码由用户自己填，不自动提取）。
import "./lianyi.css";
import { mountPro } from "./paidStudio";
import type { AccountRecord, GroupChatRecord, ManagerSnapshot, ProviderInfo } from "./types";

export interface LianyiDeps {
  getSnapshot: () => ManagerSnapshot | null;
  callCommand: (cmd: string, args?: Record<string, unknown>) => Promise<boolean>;
  // 面板开/关通知主界面，由主界面统一同步原生网页层显隐（避免两边状态打架）
  onPanelChange?: (open: boolean) => void;
  openExternal?: (url: string) => Promise<void>;
  // 后端免费翻译（走中转代理，绕开网页直连被墙）；只走免费接口，不耗账号额度
  translateText?: (text: string) => Promise<string>;
}

interface SkillRepo {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  html_url: string;
  default_branch: string;
  language: string | null;
  topics?: string[];
  cn_name?: string;
  cn_desc?: string;
  cn_cat?: string;
}

interface QueueItem { email: string; providerId: string; uuid?: string; state: "pending" | "current" | "done" | "skipped" | "failed"; note?: string }

const QUEUE_KEY = "lianyi_batch_email_queue";
const SKILL_KEY = "lianyi_account_skills";
// 置顶推荐：自己的 skill，Skill 大全里永远排第一
const PINNED_SKILL: SkillRepo = {
  full_name: "a3444604-coder/muse-video-match",
  description: "穿搭视频复刻：换角定妆图预览、构图网格、三栏逐帧复核、清晰度增强与补帧",
  cn_desc: "穿搭视频复刻：换角定妆图预览、构图网格、三栏逐帧复核、清晰度增强与补帧",
  stargazers_count: 0,
  html_url: "https://github.com/a3444604-coder/muse-video-match",
  default_branch: "main",
  language: "Python",
};

// 中文分类：点分类直接出推荐，不用懂英文；query 是给 GitHub 的英文检索词
const SKILL_CATEGORIES: Array<{ label: string; query: string }> = [
  { label: "全部推荐", query: "" },
  { label: "视频创作", query: "video generation editing skill" },
  { label: "图片设计", query: "image design generation skill" },
  { label: "写作运营", query: "writing content marketing skill" },
  { label: "编程开发", query: "coding development skill" },
  { label: "数据股票", query: "data analysis finance stock skill" },
  { label: "办公效率", query: "office productivity documents skill" },
  { label: "抖音小红书", query: "social media short video content skill" },
];
// 中文搜索词自动翻译成英文检索词，用户只打中文也能搜到
const ZH_TERMS: Record<string, string> = {
  "视频": "video", "剪辑": "video editing", "复刻": "video remake", "穿搭": "outfit fashion",
  "图片": "image", "生图": "image generation", "设计": "design", "海报": "poster design",
  "写作": "writing", "文案": "copywriting", "小说": "novel writing", "运营": "content marketing",
  "编程": "coding", "代码": "code", "开发": "development", "网站": "website", "爬虫": "web scraping",
  "数据": "data analysis", "股票": "stock finance", "炒股": "stock trading", "币": "crypto trading",
  "办公": "office productivity", "表格": "spreadsheet excel", "文档": "documents", "翻译": "translation",
  "抖音": "short video social media", "小红书": "social media content", "直播": "livestream",
  "音乐": "music", "配音": "voice tts", "客服": "customer service", "电商": "ecommerce",
  "学习": "learning tutor", "英语": "english learning", "简历": "resume", "面试": "interview",
  "游戏": "game", "提示词": "prompt engineering", "自动化": "automation workflow",
};
function translateQuery(q: string): string {
  let out = q;
  for (const [zh, en] of Object.entries(ZH_TERMS)) out = out.split(zh).join(` ${en} `);
  return out.replace(/\s+/g, " ").trim();
}
// 内置中文推荐：打开就有内容，GitHub 限流/断网时也不空白
const CURATED_SKILLS: SkillRepo[] = [
  { full_name: "anthropics/skills", cn_name: "官方技能库", cn_cat: "全部推荐", cn_desc: "Anthropic 官方开源技能合集，文档、表格、演示等常用技能都在这里", description: "Public repository for Agent Skills", stargazers_count: 0, html_url: "https://github.com/anthropics/skills", default_branch: "main", language: null },
  { full_name: "ComposioHQ/awesome-claude-skills", cn_name: "技能精选合集", cn_cat: "全部推荐", cn_desc: "社区精选的 Claude 技能大全，按用途分类，适合先逛一圈找灵感", description: "A curated list of awesome Claude Skills", stargazers_count: 0, html_url: "https://github.com/ComposioHQ/awesome-claude-skills", default_branch: "main", language: null },
  { full_name: "obra/superpowers", cn_name: "编程超能力", cn_cat: "编程开发", cn_desc: "让 AI 编程更靠谱的一套技能：先规划、写测试、再动手", description: "An agentic skills framework & software development methodology", stargazers_count: 0, html_url: "https://github.com/obra/superpowers", default_branch: "main", language: null },
];
let deps: LianyiDeps;
let panel: HTMLElement | null = null;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export function isLianyiPanelOpen(): boolean { return panel !== null; }

function closePanel(): void {
  if (!panel) return;
  panel.querySelectorAll("video").forEach((v) => v.pause());
  panel.remove(); panel = null;
  deps.onPanelChange?.(false);
}

function openPanel(title: string, sub: string): HTMLElement {
  panel?.remove(); panel = null;
  panel = document.createElement("div");
  panel.className = "ly-panel";
  panel.innerHTML = `<div class="ly-head"><div><h2>${esc(title)}</h2><div class="ly-sub">${esc(sub)}</div></div>
    <button class="ly-close" type="button">×</button></div><div class="ly-body"></div>`;
  panel.querySelector(".ly-close")?.addEventListener("click", closePanel);
  document.body.appendChild(panel);
  // 必须先把 panel 建好挂上，再通知主界面：主界面靠 isLianyiPanelOpen()
  // 判断是否隐藏原生网页层，先通知时 panel 还是 null，会误判没打开、
  // 原生网页层不隐藏并盖住弹窗。每次打开都通知，顺带自愈状态漂移。
  deps.onPanelChange?.(true);
  return panel.querySelector(".ly-body") as HTMLElement;
}

async function fetchTimeout(url: string, ms = 15000, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); }
  finally { clearTimeout(timer); }
}

function accounts(): AccountRecord[] { return deps.getSnapshot()?.accounts ?? []; }
const UNSUPPORTED_PROVIDER_IDS = new Set(["grok", "instinct", "gemini", "api"]);
function providers(): ProviderInfo[] {
  return (deps.getSnapshot()?.providers ?? []).filter((p) => p.enabled && (p.isCustom || !UNSUPPORTED_PROVIDER_IDS.has(p.id)));
}
function accountLabel(a: AccountRecord): string { return `${a.alias || a.accountEmail || a.uuid}（${a.providerId}）`; }

/* ---------------- Skill 大全 ---------------- */


/* 英文简介自动译中文：免费接口（谷歌翻译 + MyMemory 兜底），结果本地缓存 */
const TRANSLATE_CACHE_KEY = "lianyi_skill_desc_zh";
function loadTranslateCache(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(TRANSLATE_CACHE_KEY) || "{}"); } catch { return {}; }
}
let msTranslateToken = "";
function validZh(out: string, src: string): boolean {
  const t = out.trim();
  return Boolean(t) && t !== src && /[\u4e00-\u9fff]/.test(t)
    && !/MYMEMORY WARNING|INVALID|QUERY LENGTH LIMIT|YOU USED ALL AVAILABLE/i.test(t);
}
async function translateToZh(text: string): Promise<string> {
  const src = text.trim().slice(0, 500);
  if (!src || /[\u4e00-\u9fff]/.test(src)) return src;
  const cache = loadTranslateCache();
  if (cache[src]) return cache[src];
  let out = "";
  // 0) 国内直连通道（有道/腾讯）：不依赖代理，国内网络最稳
  try {
    const res = await fetchTimeout(`https://fanyi.youdao.com/translate?&doctype=json&type=EN2ZH_CN&i=${encodeURIComponent(src)}`, 8000);
    if (res.ok) {
      const data = (await res.json()) as { translateResult?: Array<Array<{ tgt?: string }>> };
      out = (data.translateResult ?? []).flat().map((seg) => seg.tgt ?? "").join("");
    }
  } catch { /* 走下一通道 */ }
  if (!validZh(out, src)) out = "";
  if (!out) {
    try {
      const res = await fetchTimeout("https://transmart.qq.com/api/imt", 8000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          header: { fn: "auto_translation", client_key: `browser-chrome-120-Windows 10-${Math.random().toString(36).slice(2)}-${Date.now()}` },
          type: "plain", model_category: "normal", text_domain: "",
          source: { lang: "en", text_list: [src] }, target: { lang: "zh" },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { auto_translation?: string[] };
        out = (data.auto_translation ?? []).join("");
      }
    } catch { /* 走下一通道 */ }
    if (!validZh(out, src)) out = "";
  }
  // 1) 后端免费翻译：请求从原生层发出并走中转代理，
  //    网页直连谷歌翻译在国内常被墙，这条最稳
  if (deps.translateText) {
    try { out = await deps.translateText(src); } catch { out = ""; }
    if (!validZh(out, src)) out = "";
  }
  // 2) 谷歌翻译直连
  if (!out) {
    try {
      const res = await fetchTimeout(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=${encodeURIComponent(src)}`, 8000);
      if (res.ok) {
        const data = (await res.json()) as unknown[][][];
        out = (data[0] ?? []).map((seg) => String((seg as unknown[])[0] ?? "")).join("");
      }
    } catch { /* 走兜底 */ }
    if (!validZh(out, src)) out = "";
  }
  // 3) 微软翻译（Edge 免费通道，国内可直连）
  if (!out) {
    try {
      if (!msTranslateToken) {
        const auth = await fetchTimeout("https://edge.microsoft.com/translate/auth", 8000);
        if (auth.ok) msTranslateToken = (await auth.text()).trim();
      }
      if (msTranslateToken) {
        const res = await fetchTimeout("https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=zh-Hans", 8000, {
          method: "POST",
          headers: { Authorization: `Bearer ${msTranslateToken}`, "Content-Type": "application/json" },
          body: JSON.stringify([{ Text: src }]),
        });
        if (res.status === 401) msTranslateToken = "";
        if (res.ok) {
          const data = (await res.json()) as Array<{ translations?: Array<{ text?: string }> }>;
          out = data[0]?.translations?.[0]?.text ?? "";
        }
      }
    } catch { /* 走兜底 */ }
    if (!validZh(out, src)) out = "";
  }
  // 4) MyMemory 兜底
  if (!out) {
    try {
      const res = await fetchTimeout(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(src)}&langpair=en|zh-CN`, 8000);
      if (res.ok) {
        const data = (await res.json()) as { responseData?: { translatedText?: string }; responseStatus?: number | string };
        if (String(data.responseStatus ?? 200) === "200") out = data.responseData?.translatedText ?? "";
      }
    } catch { /* 走兜底 */ }
    if (!validZh(out, src)) out = "";
  }
  // 5) Lingva 兜底
  if (!out) {
    try {
      const res = await fetchTimeout(`https://lingva.ml/api/v1/en/zh/${encodeURIComponent(src)}`, 8000);
      if (res.ok) {
        const data = (await res.json()) as { translation?: string };
        out = data.translation ?? "";
      }
    } catch { /* 翻译失败保留英文 */ }
    if (!validZh(out, src)) out = "";
  }
  if (out && out !== src) {
    cache[src] = out;
    const keys = Object.keys(cache);
    if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) delete cache[k];
    try { localStorage.setItem(TRANSLATE_CACHE_KEY, JSON.stringify(cache)); } catch { /* 缓存满忽略 */ }
    return out;
  }
  return src;
}

async function ghSearch(q: string, perPage = 24): Promise<SkillRepo[]> {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${perPage}`;
  const res = await fetchTimeout(url, 8000, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub 搜索失败 ${res.status}（未登录限流时稍后再试）`);
  const data = (await res.json()) as { items?: SkillRepo[] };
  return data.items ?? [];
}

/* 只留真 skill：仓库里真有 SKILL.md 才算，工具/框架类滤掉。
   用 jsDelivr 的文件树接口核查（免登录不限流），结果本地缓存 7 天。 */
const SKILL_CHECK_KEY = "lianyi_skill_check";
interface JsdelivrNode { name: string; files?: JsdelivrNode[] }
function treeHasSkill(nodes: JsdelivrNode[] | undefined, depth: number): boolean {
  if (!nodes || depth > 6) return false;
  for (const n of nodes) {
    if (/^skill\.md$/i.test(n.name)) return true;
    if (n.files && treeHasSkill(n.files, depth + 1)) return true;
  }
  return false;
}
async function hasSkillFile(repo: SkillRepo): Promise<boolean | null> {
  let cache: Record<string, { ok: boolean; at: number }> = {};
  try { cache = JSON.parse(localStorage.getItem(SKILL_CHECK_KEY) || "{}"); } catch { cache = {}; }
  const hit = cache[repo.full_name];
  if (hit && Date.now() - hit.at < 7 * 24 * 3600 * 1000) return hit.ok;
  try {
    const branch = encodeURIComponent(repo.default_branch || "main");
    const res = await fetchTimeout(
      `https://data.jsdelivr.com/v1/packages/gh/${repo.full_name}@${branch}`, 8000);
    if (!res.ok) return null;
    const data = (await res.json()) as { files?: JsdelivrNode[] };
    const ok = treeHasSkill(data.files, 0);
    cache[repo.full_name] = { ok, at: Date.now() };
    const keys = Object.keys(cache);
    if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete cache[k];
    try { localStorage.setItem(SKILL_CHECK_KEY, JSON.stringify(cache)); } catch { /* 忽略 */ }
    return ok;
  } catch { return null; }
}
async function filterRealSkills(items: SkillRepo[]): Promise<SkillRepo[]> {
  const keepNames = new Set([PINNED_SKILL.full_name, ...CURATED_SKILLS.map((c) => c.full_name)]);
  const out: SkillRepo[] = [];
  for (let i = 0; i < items.length; i += 30) {
    const batch = items.slice(i, i + 30);
    const checks = await Promise.all(batch.map(async (r) => {
      if (keepNames.has(r.full_name) || r.cn_desc) return true;
      const ok = await hasSkillFile(r);
      if (ok !== null) return ok;
      // 核查接口不通时退回文字判断：名字/简介/话题里带 skill 才留
      return /skill/i.test(`${r.full_name} ${r.description ?? ""} ${(r.topics ?? []).join(" ")}`);
    }));
    batch.forEach((r, j) => { if (checks[j]) out.push(r); });
  }
  return out;
}

async function searchSkills(query: string): Promise<SkillRepo[]> {
  const raw = query.trim();
  const cacheKey = `lianyi_skill_search:${raw}`;
  try {
    const hit = JSON.parse(localStorage.getItem(cacheKey) || "null") as { at: number; items: SkillRepo[] } | null;
    if (hit && Date.now() - hit.at < 30 * 60 * 1000 && hit.items.length) return hit.items;
  } catch { /* 忽略 */ }
  const result = await searchSkillsFresh(raw);
  try { localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), items: result })); } catch { /* 忽略 */ }
  return result;
}
async function searchSkillsFresh(raw: string): Promise<SkillRepo[]> {
  let items: SkillRepo[] = [];
  if (!raw) {
    // 默认推荐：多路热门合并，保证打开就有满满内容，不只置顶一条
    const batches = await Promise.allSettled([
      ghSearch("topic:claude-skills"),
      ghSearch("awesome claude skills in:name,description"),
      ghSearch("agent skills SKILL.md in:name,description,readme"),
    ]);
    const seen = new Set<string>();
    for (const b of batches) {
      if (b.status !== "fulfilled") continue;
      for (const r of b.value) {
        if (seen.has(r.full_name)) continue;
        seen.add(r.full_name); items.push(r);
      }
    }
    items.sort((a, b) => b.stargazers_count - a.stargazers_count);
    items = (await filterRealSkills(items.slice(0, 60))).slice(0, 30);
    // 内置中文推荐垫底补齐（去重），断网/限流时也有内容
    for (const c of CURATED_SKILLS) if (!seen.has(c.full_name)) items.push(c);
    if (!items.length) items = [...CURATED_SKILLS];
  } else {
    const en = translateQuery(raw);
    items = await ghSearch(`${en} skill in:name,description,readme`);
    if (!items.length && en !== raw) items = await ghSearch(`${raw} skill in:name,description,readme`);
    items = await filterRealSkills(items);
    // 中文分类/关键词命中内置推荐时也带上
    for (const c of CURATED_SKILLS) {
      if ((c.cn_cat && raw.includes(c.cn_cat)) || (c.cn_desc && c.cn_desc.includes(raw))) {
        if (!items.some((r) => r.full_name === c.full_name)) items.unshift(c);
      }
    }
  }
  items = items.filter((r) => r.full_name !== PINNED_SKILL.full_name);
  const pinned = PINNED_SKILL;
  return [pinned, ...items];
}

async function fetchSkillContent(repo: SkillRepo): Promise<string> {
  const paths = ["SKILL.md", "skill.md", "skills/SKILL.md", "README.md"];
  const branch = (repo.default_branch || "main").split("/").map(encodeURIComponent).join("/");
  for (const p of paths) {
    try {
      const res = await fetchTimeout(`https://raw.githubusercontent.com/${repo.full_name}/${branch}/${p}`, 15000);
      if (res.ok) {
        const text = await res.text();
        if (text.trim()) return text.slice(0, 120000);
      }
    } catch { /* try next */ }
  }
  return repo.description ?? repo.full_name;
}

async function applySkill(repo: SkillRepo, accountKey: string, status: HTMLElement): Promise<void> {
  const sep = accountKey.indexOf(":");
  const providerId = sep > 0 ? accountKey.slice(0, sep) : "";
  const uuid = sep > 0 ? accountKey.slice(sep + 1) : "";
  const account = accounts().find((a) => a.providerId === providerId && a.uuid === uuid);
  if (!account) { status.textContent = "先选一个账号"; return; }
  status.textContent = `正在拉取 ${repo.full_name} …`;
  try {
    const content = await fetchSkillContent(repo);
    // 1) 存到该账号的本地 skill 列表（配额满时降级存截断版，仍不中断）
    let savedLocal = true;
    try {
      let store: Record<string, Array<{ name: string; repo: string; content: string; appliedAtMs: number }>> = {};
      try { store = JSON.parse(localStorage.getItem(SKILL_KEY) || "{}"); } catch { store = {}; }
      const list = (store[accountKey] ?? []).filter((x) => x.repo !== repo.full_name);
      list.push({ name: repo.full_name.split("/").pop() || repo.full_name, repo: repo.full_name, content, appliedAtMs: Date.now() });
      store[accountKey] = list;
      try { localStorage.setItem(SKILL_KEY, JSON.stringify(store)); }
      catch {
        list[list.length - 1].content = content.slice(0, 8000);
        localStorage.setItem(SKILL_KEY, JSON.stringify(store));
      }
    } catch { savedLocal = false; }
    // 2) 账号所在群聊同步为共享技能
    const groups: GroupChatRecord[] = deps.getSnapshot()?.groupChats ?? [];
    let groupCount = 0; let groupFail = 0;
    for (const g of groups) {
      if (!g.members.some((m) => m.providerId === providerId && m.uuid === uuid)) continue;
      if ((g.sharedSkills ?? []).some((x) => x.name === repo.full_name)) continue;
      const ok = await deps.callCommand("update_group_knowledge", {
        groupId: g.id,
        sharedContext: g.sharedContext ?? "",
        sharedSkills: [...(g.sharedSkills ?? []), {
          id: `ly-${Date.now()}-${groupCount + groupFail}`,
          name: repo.full_name,
          description: repo.cn_desc ?? repo.description ?? "",
          content: content.slice(0, 8000),
          enabled: true,
        }],
        museSessionMode: g.museSessionMode ?? "side_chat",
        memberRoles: g.memberRoles ?? [],
      }).catch(() => false);
      if (ok) groupCount += 1; else groupFail += 1;
    }
    // 3) 直接发到该账号聊天（切过去填输入框点发送），同时复制一份兜底
    const installText = `请把下面这个开源 skill 安装到你的技能库并启用（来源 https://github.com/${repo.full_name}）：\n\n${content.slice(0, 30000)}`;
    let copied = true;
    try { await navigator.clipboard.writeText(installText); } catch { copied = false; }
    status.textContent = `正在发送到 ${accountLabel(account)} …`;
    closePanel();
    const sent = await deps.callCommand("send_text_to_account", {
      providerId, uuid, text: installText,
    }).catch(() => false);
    if (sent) closePanel();
    status.textContent = sent
      ? `已发送到 ${accountLabel(account)}，切过去就能看到；本地列表${savedLocal ? "已保存" : "保存失败"}${groupCount ? `，同步 ${groupCount} 个群聊` : ""}。`
      : `发送到 ${accountLabel(account)} 失败：${copied ? "安装文本已复制，打开该账号粘贴发送" : "请点 GitHub 打开仓库手动复制 SKILL.md"}。`;
  } catch (err) {
    status.textContent = `应用失败：${err instanceof Error ? err.message : String(err)}`;
  }
}

function openSkillHub(): void {
  const body = openPanel("Skill 大全", "开源工具与创作工作台");
  const accs = accounts();
  body.innerHTML = `
    <div class="ly-target-row">
      <span class="ly-target-label">🎯 应用到账号</span>
      <select class="ly-select ly-target-select" id="ly-skill-account">
        ${accs.length ? accs.map((a) => `<option value="${esc(a.providerId)}:${esc(a.uuid)}">${esc(accountLabel(a))}</option>`).join("") : `<option value="">（还没有账号）</option>`}
      </select>
      <span class="ly-target-lock" id="ly-skill-lock"></span>
    </div>
    <div class="ly-row">
      <input class="ly-input" id="ly-skill-q" placeholder="中文搜就行，如：视频 / 文案 / 股票 / 抖音，留空看推荐" />
      <button class="ly-btn" id="ly-skill-search" type="button">搜索</button>
    </div>
    <div class="ly-row ly-cats" id="ly-skill-cats">${SKILL_CATEGORIES.map((c, i) => `<button class="ly-cat ${i === 0 ? "active" : ""}" data-cat="${i}" type="button">${esc(c.label)}</button>`).join("")}</div>
    <div class="ly-status" id="ly-skill-status"></div>
    <div class="ly-grid" id="ly-skill-grid"></div>`;
  const status = body.querySelector("#ly-skill-status") as HTMLElement;
  const grid = body.querySelector("#ly-skill-grid") as HTMLElement;
  const accSel = body.querySelector("#ly-skill-account") as HTMLSelectElement;
  const lockEl = body.querySelector("#ly-skill-lock") as HTMLElement;
  const savedAcc = localStorage.getItem("lianyi_skill_target_account");
  if (savedAcc && [...accSel.options].some((o) => o.value === savedAcc)) accSel.value = savedAcc;
  const syncLock = (): void => {
    const name = accSel.selectedOptions[0]?.textContent ?? "";
    lockEl.textContent = name ? `🔒 已锁定：${name}，点应用就发到这个账号` : "";
    try { localStorage.setItem("lianyi_skill_target_account", accSel.value); } catch { /* 忽略 */ }
    grid.querySelectorAll<HTMLButtonElement>("[data-apply]").forEach((b) => {
      if (!b.disabled) b.textContent = `应用到 ${name.split("（")[0]}`;
    });
  };
  accSel.addEventListener("change", syncLock);
  syncLock();
  const renderRepos = (repos: SkillRepo[]): void => {
    status.textContent = repos.length ? `找到 ${repos.length} 个` : "没找到，换个关键词";
    syncLock();
    grid.innerHTML = repos.map((r, i) => `
      <div class="ly-card">
        <h3>${r.full_name === PINNED_SKILL.full_name ? "📌 置顶 " : ""}${esc(r.cn_name ?? r.full_name)}</h3>
        ${r.cn_name ? `<div class="ly-meta">${esc(r.full_name)}${r.cn_cat ? ` · ${esc(r.cn_cat)}` : ""}</div>` : ""}
        <p data-desc="${i}">${esc(r.cn_desc ?? r.description ?? "无简介")}</p>
        ${r.full_name === PINNED_SKILL.full_name ? `<div class="ly-author">作者自研</div>` : ""}
        <div class="ly-meta">★ ${r.stargazers_count}${r.language ? ` · ${esc(r.language)}` : ""}</div>
        <div class="ly-row" style="margin:0">
          <button class="ly-btn" data-apply="${i}" type="button">一键应用到账号</button>
          <button class="ly-btn ghost" data-open="${esc(r.html_url)}" type="button">GitHub</button>
          ${!r.cn_desc && r.description ? `<button class="ly-btn ghost" data-translate="${i}" type="button">翻译</button>` : ""}
        </div>
      </div>`).join("");
    grid.querySelectorAll<HTMLButtonElement>("[data-apply]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          const repo = repos[Number(btn.dataset.apply)];
          const key = (body.querySelector("#ly-skill-account") as HTMLSelectElement).value;
          await applySkill(repo, key, status);
        } finally { btn.disabled = false; }
      });
    });
    grid.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const url = btn.dataset.open ?? "";
        if (deps.openExternal) void deps.openExternal(url).catch(() => window.open(url, "_blank"));
        else window.open(url, "_blank");
      });
    });
    grid.querySelectorAll<HTMLButtonElement>("[data-translate]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const i = Number(btn.dataset.translate);
        const repo = repos[i];
        if (!repo?.description) return;
        btn.disabled = true; btn.textContent = "翻译中…";
        const zh = await translateToZh(repo.description);
        const el = grid.querySelector(`[data-desc="${i}"]`);
        if (el && zh && zh !== repo.description) { el.textContent = zh; btn.textContent = "已翻译"; }
        else { btn.disabled = false; btn.textContent = "翻译失败重试"; }
      });
    });
  };
  let searchSeq = 0;
  const run = async (override?: string): Promise<void> => {
    const mySeq = ++searchSeq;
    const q = override ?? (body.querySelector("#ly-skill-q") as HTMLInputElement).value;
    // 先秒出内置推荐，不等网络；热门回来再替换
    if (!grid.innerHTML) renderRepos([PINNED_SKILL, ...CURATED_SKILLS]);
    status.textContent = "加载热门中…（下面可直接用）";
    try {
      const repos = await searchSkills(q);
      if (mySeq !== searchSeq || !panel) return;
      renderRepos(repos);
    } catch (err) {
      if (mySeq !== searchSeq || !panel) return;
      status.textContent = `热门加载失败，先用下面推荐：${err instanceof Error ? err.message : String(err)}`;
    }
  };
  body.querySelectorAll<HTMLButtonElement>("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      body.querySelectorAll(".ly-cat").forEach((el) => el.classList.remove("active"));
      btn.classList.add("active");
      const cat = SKILL_CATEGORIES[Number(btn.dataset.cat)];
      (body.querySelector("#ly-skill-q") as HTMLInputElement).value = cat.label === "全部推荐" ? "" : cat.label;
      void run(cat.query);
    });
  });
  body.querySelector("#ly-skill-search")?.addEventListener("click", () => void run());
  body.querySelector("#ly-skill-q")?.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") void run();
  });
  mountPro(body, () => accounts().filter(a => a.providerId === "muse").map(a => ({id:a.uuid,label:accountLabel(a)})),
    (uuid, text) => deps.callCommand("send_text_to_account", {providerId:"muse",uuid,text}),
    url => { if (deps.openExternal) void deps.openExternal(url); else window.open(url,"_blank","noopener"); });
  void run();
}

/* ---------------- 半自动批量邮箱 ---------------- */

function loadQueue(): QueueItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((i): i is QueueItem => Boolean(i) && typeof (i as QueueItem).email === "string" && typeof (i as QueueItem).providerId === "string");
  } catch { return []; }
}
function saveQueue(q: QueueItem[]): void {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch { /* 空间不足时仅内存队列 */ }
}

/** 只提取邮箱本身，粘贴内容里的链接/密码一律丢弃不保存。 */
function parseEmails(text: string): string[] {
  const found = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
  return [...new Set(found.map((e) => e.toLowerCase()))];
}

function openBatchEmail(): void {
  const body = openPanel("批量导入邮箱", "半自动：依次打开登录页，验证码你自己填");
  const provs = providers();
  const defaultPid = provs.find((p) => p.id === "muse")?.id ?? provs[0]?.id ?? "muse";
  let queue = loadQueue();
  let importing = false;
  body.innerHTML = `
    <div class="ly-row">
      <select class="ly-select" id="ly-batch-provider">
        ${provs.map((p) => `<option value="${esc(p.id)}" ${p.id === defaultPid ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
      </select>
      <span class="ly-meta">粘贴一堆邮箱（每行一个，或整段卡密文本，只取邮箱、其余丢弃不存）</span>
    </div>
    <textarea class="ly-textarea" id="ly-batch-text" placeholder="a@example.com&#10;b@example.com"></textarea>
    <div class="ly-row" style="margin-top:12px">
      <button class="ly-btn" id="ly-batch-import" type="button">批量导入并开始</button>
      <button class="ly-btn ghost" id="ly-batch-clear" type="button">清空队列</button>
      <span class="ly-status" id="ly-batch-status" style="margin:0"></span>
    </div>
    <div class="ly-progress"><div id="ly-batch-bar" style="width:0%"></div></div>
    <div id="ly-batch-list"></div>
    <div class="ly-row">
      <button class="ly-btn" id="ly-batch-next" type="button">这个登录好了，下一个</button>
      <button class="ly-btn ghost" id="ly-batch-skip" type="button">跳过这个</button>
    </div>
    <div class="ly-meta" style="margin-top:18px">批量改账号备注（对上面选的平台生效）</div>
    <textarea class="ly-textarea" id="ly-rename-text" placeholder="每行一个：邮箱=备注&#10;a@example.com=主力号&#10;b@example.com=备用号"></textarea>
    <div class="ly-row" style="margin-top:10px">
      <button class="ly-btn" id="ly-rename-apply" type="button">按对照表改备注</button>
      <span class="ly-status" id="ly-rename-status" style="margin:0"></span>
    </div>
    <div class="ly-row" style="margin-top:10px">
      <input class="ly-input" id="ly-rename-prefix" value="账号" placeholder="备注前缀，如 内容" style="max-width:180px" />
      <input class="ly-input" id="ly-rename-start" type="number" value="1" min="1" style="max-width:90px" />
      <button class="ly-btn ghost" id="ly-rename-number" type="button">全部账号按顺序编号备注</button>
    </div>`;
  const status = body.querySelector("#ly-batch-status") as HTMLElement;
  const listEl = body.querySelector("#ly-batch-list") as HTMLElement;
  const bar = body.querySelector("#ly-batch-bar") as HTMLElement;

  const renderQueue = (): void => {
    const done = queue.filter((i) => i.state === "done" || i.state === "skipped").length;
    bar.style.width = queue.length ? `${Math.round((done / queue.length) * 100)}%` : "0%";
    listEl.innerHTML = queue.map((i, idx) => `
      <div class="ly-queue-item ${i.state === "current" ? "current" : ""}">
        <span>${idx + 1}. ${esc(i.email)}</span>
        <span class="ly-state">${{ pending: "待登录", current: "登录中，填验证码", done: "已完成", skipped: "已跳过", failed: `失败 ${esc(i.note ?? "")}` }[i.state]}</span>
      </div>`).join("") || `<div class="ly-status">队列为空</div>`;
  };

  const openItem = async (item: QueueItem): Promise<void> => {
    queue.forEach((i) => { if (i.state === "current") i.state = "pending"; });
    item.state = "current";
    saveQueue(queue); renderQueue();
    if (item.uuid) {
      const ok = await deps.callCommand("switch_account", { providerId: item.providerId, uuid: item.uuid }).catch(() => false);
      if (!ok) {
        item.state = "failed"; item.note = "打开账号失败";
        saveQueue(queue); renderQueue();
        status.textContent = `${item.email} 打开失败，点“下一个”跳过继续`;
        return;
      }
    }
    // 关面板恢复原生网页层，不然登录页被面板盖住填不了验证码
    closePanel();
    // 自动把邮箱填进登录页并点继续/发码，用户只填验证码
    if (item.uuid) {
      for (const delay of [800, 2500, 6000]) {
        setTimeout(() => {
          void deps.callCommand("autofill_login_email", {
            providerId: item.providerId, uuid: item.uuid, email: item.email,
          }).catch(() => undefined);
        }, delay);
      }
    }
  };

  const advance = async (mark: "done" | "skipped"): Promise<void> => {
    if (importing) return;
    const cur = queue.find((i) => i.state === "current");
    if (cur) cur.state = mark;
    saveQueue(queue); renderQueue();
    const next = queue.find((i) => i.state === "pending");
    if (next) await openItem(next);
    else status.textContent = "全部处理完";
  };

  body.querySelector("#ly-batch-import")?.addEventListener("click", async () => {
    if (importing) return;
    const text = (body.querySelector("#ly-batch-text") as HTMLTextAreaElement).value;
    const pid = (body.querySelector("#ly-batch-provider") as HTMLSelectElement).value;
    const emails = parseEmails(text);
    if (!pid) { status.textContent = "没有可用平台"; return; }
    if (!emails.length) { status.textContent = "没识别到邮箱"; return; }
    importing = true;
    status.textContent = `导入 ${emails.length} 个…`;
    // 合并已有队列：已完成的不重做，新邮箱追加，避免误点导入丢进度
    const kept = queue.filter((i) => i.providerId === pid && (i.state === "done" || i.state === "skipped"));
    const keptEmails = new Set(kept.map((i) => i.email));
    queue = [...kept, ...emails.filter((e) => !keptEmails.has(e)).map((email) => ({ email, providerId: pid, state: "pending" as const }))];
    saveQueue(queue); renderQueue();
    try {
    for (const item of queue) {
      if (item.state !== "pending") continue;
      const existing = accounts().find((a) => a.providerId === pid && (a.alias === item.email || a.accountEmail === item.email));
      if (existing) { item.uuid = existing.uuid; continue; }
      const ok = await deps.callCommand("add_account", { providerId: pid, alias: item.email, proxyUrl: "", timezone: undefined });
      const created = accounts().find((a) => a.providerId === pid && (a.alias === item.email || a.accountEmail === item.email));
      if (ok && created) item.uuid = created.uuid;
      else { item.state = "failed"; item.note = "创建账号失败"; }
      saveQueue(queue); renderQueue();
    }
    const first = queue.find((i) => i.state === "pending");
    if (first) await openItem(first);
    else status.textContent = "没有可登录的账号";
    } finally { importing = false; }
  });
  body.querySelector("#ly-batch-clear")?.addEventListener("click", () => {
    if (importing) return;
    queue = []; saveQueue(queue); renderQueue(); status.textContent = "队列已清空";
  });
  const renameStatus = body.querySelector("#ly-rename-status") as HTMLElement;
  const renameOne = async (providerId: string, uuid: string, alias: string): Promise<boolean> =>
    deps.callCommand("rename_account", { providerId, uuid, alias }).catch(() => false);
  body.querySelector("#ly-rename-apply")?.addEventListener("click", async () => {
    const pid = (body.querySelector("#ly-batch-provider") as HTMLSelectElement).value;
    const text = (body.querySelector("#ly-rename-text") as HTMLTextAreaElement).value;
    const pairs = text.split(/\r?\n/).map((line) => {
      const m = line.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*[=：:\t ]\s*(.+)/);
      return m ? { email: m[1].toLowerCase(), alias: m[2].trim() } : null;
    }).filter((p): p is { email: string; alias: string } => Boolean(p?.alias));
    if (!pairs.length) { renameStatus.textContent = "没识别到「邮箱=备注」"; return; }
    let okCount = 0; const missed: string[] = [];
    for (const p of pairs) {
      const acc = accounts().find((a) => a.providerId === pid
        && ((a.accountEmail ?? "").toLowerCase() === p.email || (a.alias ?? "").toLowerCase() === p.email));
      if (acc && await renameOne(pid, acc.uuid, p.alias)) okCount++;
      else missed.push(p.email);
    }
    renameStatus.textContent = `改好 ${okCount} 个${missed.length ? `，没找到 ${missed.length} 个：${missed.join("、")}` : ""}`;
  });
  body.querySelector("#ly-rename-number")?.addEventListener("click", async () => {
    const pid = (body.querySelector("#ly-batch-provider") as HTMLSelectElement).value;
    const prefix = (body.querySelector("#ly-rename-prefix") as HTMLInputElement).value.trim() || "账号";
    const start = Math.max(1, Number((body.querySelector("#ly-rename-start") as HTMLInputElement).value) || 1);
    const list = accounts().filter((a) => a.providerId === pid);
    if (!list.length) { renameStatus.textContent = "这个平台还没有账号"; return; }
    // 按 前缀1、前缀2、前缀3… 顺序编号；已有的相同备注跳过顺延，不重名
    const taken = new Set(accounts()
      .filter((a) => !(a.providerId === pid && list.some((x) => x.uuid === a.uuid)))
      .map((a) => (a.alias ?? "").trim())
      .filter(Boolean));
    let okCount = 0; let num = start; const used: string[] = [];
    for (const acc of list) {
      while (taken.has(`${prefix}${num}`)) num++;
      const alias = `${prefix}${num}`;
      taken.add(alias); used.push(alias); num++;
      if (await renameOne(pid, acc.uuid, alias)) okCount++;
    }
    renameStatus.textContent = `编号备注完成 ${okCount}/${list.length} 个：${used.join("、")}`;
  });
  body.querySelector("#ly-batch-next")?.addEventListener("click", () => void advance("done"));
  body.querySelector("#ly-batch-skip")?.addEventListener("click", () => void advance("skipped"));
  renderQueue();
  if (queue.some((i) => i.state === "pending" || i.state === "current")) {
    status.textContent = "有未完成的队列，点“下一个”继续";
  }
}

/* ---------------- 入口 ---------------- */

export function initLianyiFeatures(d: LianyiDeps): void {
  deps = d;
  if ((window as unknown as { __lyInit?: boolean }).__lyInit) return;
  (window as unknown as { __lyInit?: boolean }).__lyInit = true;
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("#ly-top-skills, #ly-me-skills")) openSkillHub();
    else if (t.closest("#ly-top-batch, #ly-me-batch")) openBatchEmail();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panel) { e.preventDefault(); e.stopPropagation(); closePanel(); }
  }, true);
}
