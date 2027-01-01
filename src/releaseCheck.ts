import type { UpdateCheckResult } from "./types";
const repo = "a3444604-coder/lianyi-diehao";
function parts(value: string) {
  const m =
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[a-z0-9.-]+)?$/i.exec(
      value,
    );
  if (!m || !m.slice(1).map(Number).every(Number.isSafeInteger))
    throw Error("无法识别发布版本号");
  return m.slice(1).map(Number);
}
export async function checkRelease(
  current: string,
): Promise<UpdateCheckResult> {
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 10000);
  try {
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/releases/latest",
      {
        signal: abort.signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
      },
    );
    if (!response.ok)
      throw Error("GitHub 发布信息不可用 (" + response.status + ")");
    const release = await response.json();
    if (
      release.draft ||
      release.prerelease ||
      typeof release.tag_name !== "string"
    )
      throw Error("暂无正式版信息");
    const local = parts(current),
      remote = parts(release.tag_name);
    const newer =
      (remote.map((v, i) => v - local[i]).find((n) => n !== 0) ?? 0) > 0;
    const body = typeof release.body === "string" ? release.body.trim() : "";
    return {
      currentVersion: current,
      latestVersion: remote.join("."),
      hasUpdate: newer,
      releaseNotes: newer
        ? body || "发布者暂未填写更新公告，详情请查看发布页。"
        : "当前已是最新正式版本或更高版本。",
      pubDate:
        typeof release.published_at === "string" ? release.published_at : null,
      downloadUrl: null,
      sha256: null,
      filename: null,
      size: null,
      releasePageUrl:
        "https://github.com/" +
        repo +
        "/releases/tag/" +
        encodeURIComponent(release.tag_name),
    };
  } finally {
    clearTimeout(timer);
  }
}
