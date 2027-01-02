import { Unzip, UnzipInflate } from "fflate";
import { fit, decode } from "./liveModel";
const names: Record<string, string> = {
  face: "正脸",
  body: "全身",
  left: "朝画面左",
  right: "朝画面右",
};
const mb = 1024 ** 2;
export async function photos(file: File) {
  if (file.size > 90 * mb) throw Error("压缩包上限 90 MB");
  const list: File[] = [];
  let bytes = 0,
    count = 0,
    images = 0;
  const archive = new Unzip((entry) => {
    if (++count > 300) throw Error("压缩包条目过多");
    const name = entry.name.split(/[\\/]/).pop() || "";
    if (
      !/\.(png|webp|jpe?g)$/i.test(name) ||
      name.startsWith(".") ||
      entry.name.includes("__MACOSX")
    )
      return;
    if (++images > 24) throw Error("单包最多 24 张照片");
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let total = 0;
    entry.ondata = (err, data, end) => {
      if (err) throw Error("无法解压，请用普通未加密 ZIP");
      bytes += data.length;
      total += data.length;
      if (bytes > 90 * mb || total > 12 * mb)
        throw Error("解压后合计上限 90 MB，单图上限 12 MB");
      chunks.push(new Uint8Array(data));
      if (end)
        list.push(
          new File(chunks, name, {
            type: /png$/i.test(name)
              ? "image/png"
              : /webp$/i.test(name)
                ? "image/webp"
                : "image/jpeg",
          }),
        );
    };
    entry.start();
  });
  archive.register(UnzipInflate);
  const data = new Uint8Array(await file.arrayBuffer());
  for (let i = 0; i < data.length; i += 8192)
    archive.push(data.subarray(i, i + 8192), i + 8192 >= data.length);
  if (
    !list.length ||
    list.length !== images ||
    data.length < 22 ||
    !data
      .subarray(Math.max(0, data.length - 65557))
      .some(
        (v, i, a) =>
          v === 80 &&
          a[i + 1] === 75 &&
          a[i + 2] === 5 &&
          a[i + 3] === 6 &&
          i + 22 <= a.length,
      )
  )
    throw Error("未读到完整照片，请检查 ZIP 内的 JPG、PNG 或 WebP");
  return list;
}
async function classify(file: File) {
  const c = await decode(file);
  const label = file.name.toLowerCase().replace(/\.[^.]+$/, "");
  const hint = /左|left/.test(label)
    ? "left"
    : /右|right/.test(label)
      ? "right"
      : /全身|full|body/.test(label)
        ? "body"
        : /正面|正脸|face|front/.test(label)
          ? "face"
          : "";
  const points = (await fit(c).catch(() => null))?.points;
  let key = "",
    why = "",
    score = 0;
  if (points?.length) {
    const p = points;
    const dist = (i: number) => Math.hypot(p[1].x - p[i].x, p[1].y - p[i].y);
    const width = Math.hypot(p[234].x - p[454].x, p[234].y - p[454].y);
    const turn = (dist(234) - dist(454)) / width;
    const yaw = (a: number, b: number) =>
      (Math.atan2(
        p[b].z - p[a].z,
        Math.hypot(p[b].x - p[a].x, p[b].y - p[a].y),
      ) *
        180) /
      Math.PI;
    const eyes = yaw(33, 263),
      outline = yaw(234, 454);
    const degrees = (eyes + outline) / 2;
    const consistent = Math.abs(eyes - outline) < 8;
    if (consistent && Math.abs(degrees) >= 17 && turn * degrees > 0) {
      key = degrees < 0 ? "left" : "right";
      why = "脸部朝向约 " + Math.round(Math.abs(degrees)) + "°";
      score = 1 - Math.abs(Math.abs(degrees) - 35) / 60;
    } else if (
      consistent &&
      (p[152].y - p[10].y) / c.height > 0.18 &&
      Math.abs(degrees) < 15 &&
      Math.abs(turn) < 0.41
    ) {
      key = "face";
      why = "近正面 · 偏转约 " + Math.round(Math.abs(degrees)) + "°";
      score = 1 - Math.abs(degrees) / 60;
    }
  }
  if (!key) {
    const body = await fit(c, true).catch(() => null);
    if (body) {
      key = "body";
      why = "全身站姿";
      score = 0.75;
    }
  }
  const conflict = !!hint && !!key && key !== hint;
  return {
    file,
    key: key || hint,
    why: conflict
      ? "文件名与画面不符"
      : why || (hint ? "仅按文件名" : "待判断"),
    score,
    review: conflict || !key,
  };
}
export function mountZip(
  host: HTMLElement,
  inputs: Map<string, HTMLInputElement>,
) {
  host.innerHTML =
    '<b>角色照片包</b> <button type="button" class="ly-btn">导入 ZIP</button><input type="file" accept=".zip,application/zip" hidden><p role="status">每包一位角色，按画面左右分配。仅在本机解压，未确认前不会覆盖已有角色。</p><section></section>';
  const btn = host.querySelector("button")!,
    picker = host.querySelector("input")!,
    status = host.querySelector("p")!,
    grid = host.querySelector("section")!;
  let revision = 0;
  const targets = Object.keys(names);
  const clears = ["look", "raw"].filter((k) =>
    inputs.has(k + (k === "raw" ? ".mp4" : ".jpg")),
  );
  const current = () => targets.map((k) => inputs.get(k + ".jpg")!.files?.[0]);
  const urls: string[] = [];
  const reset = () => {
    revision++;
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    grid.replaceChildren();
    btn.disabled = false;
    status.textContent = "选择一位角色的照片压缩包";
  };
  const obs = new MutationObserver(() => {
    if (!host.isConnected) {
      obs.disconnect();
      reset();
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  btn.onclick = () => picker.click();
  picker.onchange = async () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file) return;
    reset();
    const token = revision,
      prior = current();
    btn.disabled = true;
    try {
      status.textContent = "正在本机解压…";
      const files = await photos(file),
        results: Awaited<ReturnType<typeof classify>>[] = [];
      for (const [i, f] of files.entries()) {
        if (token !== revision) return;
        status.textContent = "正在识别 " + (i + 1) + "/" + files.length;
        try {
          results.push(await classify(f));
        } catch {
          /* corrupt entry */
        }
      }
      if (token !== revision) return;
      if (token !== revision) return;
      if (!results.length) throw Error("照片无法解码");
      results.sort((a, b) => b.score - a.score);
      const used = new Set<string>();
      let review = !!prior.some(Boolean) || files.length !== results.length;
      const rows = results.map((r) => {
        const box = document.createElement("label"),
          img = new Image(),
          sel = document.createElement("select");
        img.src = URL.createObjectURL(r.file);
        urls.push(img.src);
        sel.add(new Option("跳过", ""));
        targets.forEach((k) => sel.add(new Option(names[k], k)));
        if (!used.has(r.key) && r.key) {
          sel.value = r.key;
          used.add(r.key);
        } else review = true;
        if (r.review) review = true;
        box.append(
          img,
          document.createTextNode(r.file.name + " · " + r.why),
          sel,
        );
        grid.append(box);
        return { file: r.file, sel };
      });
      const submit = document.createElement("button");
      submit.textContent = "确认分配";
      grid.append(submit);
      const apply = () => {
        const assigned = new Map<string, File>();
        for (const { file, sel } of rows)
          if (sel.value) {
            if (assigned.has(sel.value)) {
              status.textContent = "每个角度只能选一张照片";
              return;
            }
            assigned.set(sel.value, file);
          }
        if (!assigned.size) {
          status.textContent = "请先给照片选择角度";
          return;
        }
        if (
          (current().some(Boolean) ||
            clears.some(
              (k) =>
                inputs.get(k + (k === "raw" ? ".mp4" : ".jpg"))?.files?.length,
            )) &&
          !confirm(
            "将替换整组角色照片并清除旧定妆图和成片。未分配的角度会留空，保留原视频。继续吗？",
          )
        )
          return;
        for (const k of [...targets, ...clears]) {
          const input = inputs.get(k + (k === "raw" ? ".mp4" : ".jpg"))!,
            transfer = new DataTransfer(),
            f = assigned.get(k);
          if (f) transfer.items.add(f);
          input.files = transfer.files;
          input.dispatchEvent(new Event("change"));
        }
        status.textContent =
          "已导入 " +
          assigned.size +
          " 张。" +
          (assigned.has("face") ? "请核对角度与人物。" : "还需要一张正脸照。");
        submit.textContent = "更新分配";
      };
      submit.onclick = apply;
      if (review)
        status.textContent =
          "请核对分配后确认。重复或不确定的照片可改选或跳过。" +
          (files.length - results.length ? "有无法解码的图片。" : "");
      else apply();
    } catch (e) {
      if (token === revision) status.textContent = String(e) + "，请重新选包。";
    } finally {
      if (token === revision) btn.disabled = false;
    }
  };
  return reset;
}
