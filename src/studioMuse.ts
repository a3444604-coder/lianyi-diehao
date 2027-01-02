import { invoke } from "@tauri-apps/api/core";
import type { ManagerSnapshot, CachedMediaPayload } from "./types";
export async function generate(
  id: string,
  text: string,
  files: File[],
  alive: () => boolean,
  progress: (s: string) => void,
  submitted: () => void,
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
  submitted();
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
  let current = reply,
    doneAt = 0;
  while (true) {
    check();
    if (["error", "needs_auth", "waiting_approval"].includes(current.status))
      throw Error(
        current.status === "waiting_approval"
          ? "Muse 请求人工确认，请查看会话"
          : current.status === "needs_auth"
            ? "Muse 账号需要登录"
            : "Muse 任务返回失败，请核对会话",
      );
    if (current.status === "done") {
      const images = current.media?.filter((f) => f.kind === "image") ?? [];
      if (images.length > 1)
        throw Error("回复包含多张图片，请选定一张后手动导入");
      doneAt ||= Date.now();
      const path = images[0]?.localPath;
      let image: CachedMediaPayload | undefined;
      if (path)
        try {
          image = await invoke<CachedMediaPayload>("load_cached_media", {
            cacheFile: path,
          });
        } catch {
          /* read-only retry below */
        }
      if (!image) {
        if (Date.now() - doneAt >= 12000)
          throw Error(
            images.length
              ? "本机图片缓存未就绪，请检查会话附件"
              : "回复已结束，但没有图片附件",
          );
        progress(
          images.length
            ? "等待本机缓存 · 未重复提交"
            : "等待图片附件 · 未重复提交",
        );
      } else {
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
    }
    if (!doneAt)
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
