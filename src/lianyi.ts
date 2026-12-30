// 涟漪自有功能：Skill 大全（GitHub 开源 skill 搜索 + 一键应用到账号）、
// 半自动批量邮箱导入（依次打开登录页，验证码由用户自己填，不自动提取）。
import "./lianyi.css";
import type { AccountRecord, GroupChatRecord, ManagerSnapshot, ProviderInfo } from "./types";

export interface LianyiDeps {
  getSnapshot: () => ManagerSnapshot | null;
  callCommand: (cmd: string, args?: Record<string, unknown>) => Promise<boolean>;
}

interface SkillRepo {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  html_url: string;
  default_branch: string;
  language: string | null;
}

interface QueueItem { email: string; providerId: string; uuid?: string; state: "pending" | "current" | "done" | "skipped" | "failed"; note?: string }

const QUEUE_KEY = "lianyi_batch_email_queue";
const SKILL_KEY = "lianyi_account_skills";
// 置顶推荐：自己的 skill，Skill 大全里永远排第一
const PINNED_SKILL: SkillRepo = {
  full_name: "a3444604-coder/muse-video-match",
  description: "穿搭视频复刻：换角定妆图预览、构图网格、三栏逐帧复核、清晰度增强与补帧",
  stargazers_count: 0,
  html_url: "https://github.com/a3444604-coder/muse-video-match",
  default_branch: "main",
  language: "Python",
};
let deps: LianyiDeps;
let panel: HTMLElement | null = null;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

function closePanel(): void { panel?.remove(); panel = null; }

function openPanel(title: string, sub: string): HTMLElement {
  closePanel();
  panel = document.createElement("div");
  panel.className = "ly-panel";
  panel.innerHTML = `<div class="ly-head"><div><h2>${esc(title)}</h2><div class="ly-sub">${esc(sub)}</div></div>
    <button class="ly-close" type="button">×</button></div><div class="ly-body"></div>`;
  panel.querySelector(".ly-close")?.addEventListener("click", closePanel);
  document.body.appendChild(panel);
  return panel.querySelector(".ly-body") as HTMLElement;
}

function accounts(): AccountRecord[] { return deps.getSnapshot()?.accounts ?? []; }
function providers(): ProviderInfo[] { return (deps.getSnapshot()?.providers ?? []).filter((p) => p.enabled); }
function accountLabel(a: AccountRecord): string { return `${a.alias || a.accountEmail || a.uuid}（${a.providerId}）`; }

/* ---------------- Skill 大全 ---------------- */

async function searchSkills(query: string): Promise<SkillRepo[]> {
  const q = query.trim()
    ? `${query.trim()} skill in:name,description,readme`
    : "topic:claude-skills OR topic:agent-skills OR SKILL.md skill";
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`;
  const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub 搜索失败 ${res.status}（未登录限流时稍后再试）`);
  const data = (await res.json()) as { items?: SkillRepo[] };
  const items = (data.items ?? []).filter((r) => r.full_name !== PINNED_SKILL.full_name);
  // 置顶自己的 skill：拉最新星标/简介，失败用内置信息，永远排第一
  let pinned = PINNED_SKILL;
  try {
    const pr = await fetch(`https://api.github.com/repos/${PINNED_SKILL.full_name}`, { headers: { Accept: "application/vnd.github+json" } });
    if (pr.ok) pinned = { ...PINNED_SKILL, ...((await pr.json()) as SkillRepo) };
  } catch { /* 用内置置顶信息 */ }
  return [pinned, ...items];
}

async function fetchSkillContent(repo: SkillRepo): Promise<string> {
  const paths = ["SKILL.md", "skill.md", "skills/SKILL.md", "README.md"];
  for (const p of paths) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch}/${p}`);
      if (res.ok) return await res.text();
    } catch { /* try next */ }
  }
  return repo.description ?? repo.full_name;
}

async function applySkill(repo: SkillRepo, accountKey: string, status: HTMLElement): Promise<void> {
  const [providerId, uuid] = accountKey.split(":");
  const account = accounts().find((a) => a.providerId === providerId && a.uuid === uuid);
  if (!account) { status.textContent = "先选一个账号"; return; }
  status.textContent = `正在拉取 ${repo.full_name} …`;
  const content = await fetchSkillContent(repo);
  // 1) 存到该账号的本地 skill 列表
  let store: Record<string, Array<{ name: string; repo: string; content: string; appliedAtMs: number }>> = {};
  try { store = JSON.parse(localStorage.getItem(SKILL_KEY) || "{}"); } catch { store = {}; }
  const list = store[accountKey] ?? [];
  if (!list.some((s) => s.repo === repo.full_name)) {
    list.push({ name: repo.full_name.split("/").pop() || repo.full_name, repo: repo.full_name, content, appliedAtMs: Date.now() });
  }
  store[accountKey] = list;
  localStorage.setItem(SKILL_KEY, JSON.stringify(store));
  // 2) 账号所在群聊同步为共享技能（真注入群聊成员）
  const groups: GroupChatRecord[] = deps.getSnapshot()?.groupChats ?? [];
  let groupCount = 0;
  for (const g of groups) {
    if (!g.members.some((m) => m.providerId === providerId && m.uuid === uuid)) continue;
    if ((g.sharedSkills ?? []).some((s) => s.name === repo.full_name)) continue;
    const ok = await deps.callCommand("update_group_knowledge", {
      groupId: g.id,
      sharedContext: g.sharedContext ?? "",
      sharedSkills: [...(g.sharedSkills ?? []), {
        id: `ly-${Date.now()}-${groupCount}`,
        name: repo.full_name,
        description: repo.description ?? "",
        content: content.slice(0, 8000),
        enabled: true,
      }],
      museSessionMode: g.museSessionMode ?? "side_chat",
      memberRoles: g.memberRoles ?? [],
    });
    if (ok) groupCount += 1;
  }
  // 3) 复制安装文本，打开账号后粘贴即可让该账号的 AI 装上
  const installText = `请把下面这个开源 skill 安装到你的技能库并启用（来源 https://github.com/${repo.full_name}）：\n\n${content}`;
  try { await navigator.clipboard.writeText(installText); } catch { /* clipboard may be unavailable */ }
  status.textContent = `已应用到 ${accountLabel(account)}：本地 skill 列表已保存${groupCount ? `，同步到 ${groupCount} 个群聊共享技能` : ""}，安装文本已复制，打开该账号粘贴发送即可。`;
}

function openSkillHub(): void {
  const body = openPanel("Skill 大全", "搜索 GitHub 开源 skill，一键应用到账号");
  const accs = accounts();
  body.innerHTML = `
    <div class="ly-row">
      <input class="ly-input" id="ly-skill-q" placeholder="搜 skill，如 video / writing / 股票，留空看热门" />
      <select class="ly-select" id="ly-skill-account">
        ${accs.length ? accs.map((a) => `<option value="${esc(a.providerId)}:${esc(a.uuid)}">${esc(accountLabel(a))}</option>`).join("") : `<option value="">（还没有账号）</option>`}
      </select>
      <button class="ly-btn" id="ly-skill-search" type="button">搜索</button>
    </div>
    <div class="ly-status" id="ly-skill-status"></div>
    <div class="ly-grid" id="ly-skill-grid"></div>`;
  const status = body.querySelector("#ly-skill-status") as HTMLElement;
  const grid = body.querySelector("#ly-skill-grid") as HTMLElement;
  const run = async (): Promise<void> => {
    const q = (body.querySelector("#ly-skill-q") as HTMLInputElement).value;
    status.textContent = "搜索中…";
    grid.innerHTML = "";
    try {
      const repos = await searchSkills(q);
      status.textContent = repos.length ? `找到 ${repos.length} 个` : "没找到，换个关键词";
      grid.innerHTML = repos.map((r, i) => `
        <div class="ly-card">
          <h3>${r.full_name === PINNED_SKILL.full_name ? "📌 置顶 · 我的 " : ""}${esc(r.full_name)}</h3>
          <p>${esc(r.description ?? "无简介")}</p>
          <div class="ly-meta">★ ${r.stargazers_count}${r.language ? ` · ${esc(r.language)}` : ""}</div>
          <div class="ly-row" style="margin:0">
            <button class="ly-btn" data-apply="${i}" type="button">一键应用到账号</button>
            <button class="ly-btn ghost" data-open="${esc(r.html_url)}" type="button">GitHub</button>
          </div>
        </div>`).join("");
      grid.querySelectorAll<HTMLButtonElement>("[data-apply]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const repo = repos[Number(btn.dataset.apply)];
          const key = (body.querySelector("#ly-skill-account") as HTMLSelectElement).value;
          void applySkill(repo, key, status);
        });
      });
      grid.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((btn) => {
        btn.addEventListener("click", () => window.open(btn.dataset.open, "_blank"));
      });
    } catch (err) {
      status.textContent = String(err instanceof Error ? err.message : err);
    }
  };
  body.querySelector("#ly-skill-search")?.addEventListener("click", () => void run());
  body.querySelector("#ly-skill-q")?.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") void run();
  });
  void run();
}

/* ---------------- 半自动批量邮箱 ---------------- */

function loadQueue(): QueueItem[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]") as QueueItem[]; } catch { return []; }
}
function saveQueue(q: QueueItem[]): void { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }

/** 只提取邮箱本身，粘贴内容里的链接/密码一律丢弃不保存。 */
function parseEmails(text: string): string[] {
  const found = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
  return [...new Set(found.map((e) => e.toLowerCase()))];
}

function openBatchEmail(): void {
  const body = openPanel("批量导入邮箱", "半自动：依次打开登录页，验证码你自己填");
  const provs = providers();
  const defaultPid = provs.find((p) => p.id === "cue")?.id ?? provs[0]?.id ?? "cue";
  let queue = loadQueue();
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
    status.textContent = `已打开 ${item.email} 的登录页，在页面里填邮箱和验证码，好了点“下一个”`;
    if (item.uuid) await deps.callCommand("switch_account", { providerId: item.providerId, uuid: item.uuid });
  };

  const advance = async (mark: "done" | "skipped"): Promise<void> => {
    const cur = queue.find((i) => i.state === "current");
    if (cur) cur.state = mark;
    saveQueue(queue); renderQueue();
    const next = queue.find((i) => i.state === "pending");
    if (next) await openItem(next);
    else status.textContent = "全部处理完";
  };

  body.querySelector("#ly-batch-import")?.addEventListener("click", async () => {
    const text = (body.querySelector("#ly-batch-text") as HTMLTextAreaElement).value;
    const pid = (body.querySelector("#ly-batch-provider") as HTMLSelectElement).value;
    const emails = parseEmails(text);
    if (!emails.length) { status.textContent = "没识别到邮箱"; return; }
    status.textContent = `导入 ${emails.length} 个…`;
    queue = emails.map((email) => ({ email, providerId: pid, state: "pending" as const }));
    saveQueue(queue); renderQueue();
    for (const item of queue) {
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
  });
  body.querySelector("#ly-batch-clear")?.addEventListener("click", () => {
    queue = []; saveQueue(queue); renderQueue(); status.textContent = "队列已清空";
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
  if (document.querySelector(".ly-dock")) return;
  const dock = document.createElement("div");
  dock.className = "ly-dock";
  dock.innerHTML = `
    <button type="button" id="ly-dock-skills">Skill 大全</button>
    <button type="button" id="ly-dock-batch">批量邮箱</button>`;
  document.body.appendChild(dock);
  dock.querySelector("#ly-dock-skills")?.addEventListener("click", openSkillHub);
  dock.querySelector("#ly-dock-batch")?.addEventListener("click", openBatchEmail);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
}
