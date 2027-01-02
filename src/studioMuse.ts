import { invoke } from "@tauri-apps/api/core";
import type { ManagerSnapshot, CachedMediaPayload } from "./types";
export async function generate(
  id: string,
  text: string,
  files: File[],
  alive: () => boolean,
  progress: (s: string) => void,
) {
  const attachments = await Promise.all(
    files.map(async (f) => {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = () => reject(Error("参照图读取失败"));
        r.readAsDataURL(f);
      });
      return { name: f.name, mimeType: f.type, size: f.size, dataBase64 };
    }),
  );
  const chat = (s: ManagerSnapshot) =>
    s.cueDirectChats?.find(
      (c) => c.providerId === "muse" && c.accountUuid === id,
    );
  const check = () => {
    if (!alive()) throw Error("已停止等待");
  };
  check();
  const snapshot = await invoke<ManagerSnapshot>("send_direct_message", {
    providerId: "muse",
    uuid: id,
    content: text,
    attachments,
  });
  const record = chat(snapshot);
  const items = record?.messages ?? [];
  const user = items.at(-2),
    reply = items.at(-1);
  if (
    user?.role !== "user" ||
    user.content !== text ||
    reply?.role !== "assistant"
  )
    throw Error("未确认任务编号，请先核对 Muse 会话，避免重复提交");
  const start = Date.now();
  let current = reply;
  while (true) {
    check();
    if (["error", "needs_auth", "waiting_approval"].includes(current.status))
      throw Error(
        current.status === "waiting_approval"
          ? "Muse 请求人工确认，请查看会话"
          : "Muse 任务失败，请核对账号和会话",
      );
    if (current.status === "done") {
      const images = current.media?.filter((f) => f.kind === "image") ?? [];
      if (images.length !== 1 || !images[0].localPath)
        throw Error("未取得唯一的本机缓存图片，请核对 Muse 回复");
      const image = await invoke<CachedMediaPayload>("load_cached_media", {
        cacheFile: images[0].localPath,
      });
      check();
      if (
        !/^image\/(png|jpeg|webp)$/.test(image.mimeType) ||
        image.dataBase64.length > 16 * 1024 ** 2
      )
        throw Error("回图需为 12MB 内的 PNG、JPEG 或 WebP");
      return new File(
        [Uint8Array.from(atob(image.dataBase64), (c) => c.charCodeAt(0))],
        image.filename,
        { type: image.mimeType },
      );
    }
    progress("等待回图 · " + Math.floor((Date.now() - start) / 1000) + " 秒");
    await new Promise((r) => setTimeout(r, 2000));
    check();
    const next = chat(await invoke<ManagerSnapshot>("get_manager_state"));
    const match = next?.messages.find(
      (m) => m.id === reply.id && m.role === "assistant",
    );
    if (!match || record?.activeTopicId !== next?.activeTopicId)
      throw Error("会话已切换或任务不可用，已停止后续提交");
    current = match;
  }
}
