import sample from "./characterSample.webp";
import { roleLibrary } from "./roleLibrary";
import "./paidStudio.css";
const env = import.meta.env;
const api = (env.VITE_PRO_API || "").replace(/\/$/, "");
const test = env.DEV && api === "http://127.0.0.1:8765";
const enabled = test || /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(api);
const buy = env.VITE_PRO_BUY || "";
const selling =
  enabled &&
  !test &&
  /^https:\/\//.test(buy) &&
  env.VITE_PRO_TERMS &&
  env.VITE_PRO_PRICE;
const media = (env.VITE_PRO_CASES || "")
  .split(",")
  .filter((x: string) => /^[a-z0-9_-]+$/i.test(x));
function b64(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
async function device() {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("ly-pro-device", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("keys");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  try {
    const fresh = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    return await new Promise<CryptoKeyPair>((ok, no) => {
      const tx = db.transaction("keys", "readwrite"),
        s = tx.objectStore("keys"),
        r = s.get("device");
      r.onsuccess = () => {
        if (!r.result) s.put(fresh, "device");
      };
      tx.oncomplete = () => ok(r.result || fresh);
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}
async function call(
  path: string,
  secret: string,
  data: FormData | Record<string, unknown>,
) {
  if (!enabled) throw Error("私有服务尚未配置，暂未开售");
  const keys = await device();
  const n = await fetch(api + "/nonce", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
  });
  if (!n.ok) throw Error("服务不可用，请检查连接及客户端来源");
  const nonce = (await n.json()).nonce;
  const sign = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keys.privateKey,
    new TextEncoder().encode(nonce + "|" + path),
  );
  const headers = new Headers({
    Authorization: "Bearer " + secret,
    "X-Pro-Nonce": nonce,
    "X-Pro-Key": b64(await crypto.subtle.exportKey("raw", keys.publicKey)),
    "X-Pro-Sig": b64(sign),
  });
  if (!(data instanceof FormData))
    headers.set("Content-Type", "application/json");
  const r = await fetch(api + path, {
    method: "POST",
    headers,
    body: data instanceof FormData ? data : JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "处理失败，请检查服务",
    );
  return r;
}

type Account = { id: string; label: string };
type Segment = { start: number; end: number; text: string };
export function mountPro(
  body: HTMLElement,
  accounts: () => Account[],
  send: (id: string, text: string) => Promise<boolean>,
  open: (url: string) => void,
) {
  const free = document.createElement("section");
  free.append(...Array.from(body.childNodes));
  body.innerHTML = `<nav class="ps-tabs"><button>开源推荐</button><button>精品付费</button><button>我的已购</button></nav>
  <div class="ps-main"><button class="ps-link" id="ps-tease">光影工作室 Pro　·　${media.length ? "看 17 秒演示" : "了解功能"}　→</button>
  <section id="ps-shop" hidden><div class="ps-hero">
  <div class="ps-reel"><video controls playsinline preload="metadata"></video><p id="ps-empty">演示待配置</p><button id="ps-retry" hidden>重新加载</button><div id="ps-cases"></div></div>
  <div class="ps-detail"><small>CREATOR STUDIO　 /　 3.4 Beta 内测</small><h1>光影工作室 <em>Pro</em></h1>
  <p>一张 CDK，开通全部付费功能。两个工作台共用角色库。</p>
  <div class="cf-products"><button id="ps-avatar-card"><b>角色工坊 Pro</b>真人摄影与仿真人漫剧，自定义五官、体型和妆发。<br>去创作 →</button><button id="ps-video-card"><b>视频复刻 Pro</b>逐帧分析动作，制作定妆参考，复核与增强成片。<br>去复刻 →</button></div>
  <p id="ps-terms"></p><strong id="ps-price"></strong>
  <div class="ly-row"><button class="ly-btn" id="ps-buy">购买全功能 CDK</button><button class="ly-btn ghost" id="ps-have">激活 / 我的已购</button></div>
  <small>案例仅供参考。Muse 分段生成需另付平台额度，不能保证逐帧一致。服务需联网。</small></div></div></section>
  <section id="ps-mine" hidden><div class="ps-card">
  <h2>光影工作室 Pro　<span id="ps-tag"></span></h2>
  <div id="ps-auth"><p>输入一张全功能 CDK 即可激活或恢复。旧版凭证可配合原激活码继续使用。</p>
  <div class="ly-row"><input class="ly-input" type="password" id="ps-user" placeholder="请输入全功能 CDK" autocomplete="off">
  <details id="ps-legacy"><summary>使用旧版凭证</summary>上方填写原买家凭证，下方填写原激活码。
  <input class="ly-input" type="password" id="ps-code" placeholder="仅旧版首次使用填写激活码" autocomplete="off"></details></div>
  <p id="ps-keyhelp" hidden>macOS 可能请求访问 WebCrypto Master Key。确认弹窗来自本应用后，仅在系统框输入 Mac 登录密码。可选「允许」，信任此安装时可选「始终允许」减少重复提示，更新后可能再次询问。激活会重新打开工坊，请先保存离线设计。</p><div class="ly-row"><button class="ly-btn" id="ps-enter">激活 / 恢复购买</button><button class="ly-btn ghost" id="ps-offline">离线预览 · 不含生图</button></div></div>
  <div hidden id="ps-owned"><p id="ps-info"></p><div class="ly-row"><button class="ly-btn" id="ps-design">角色工坊 Pro</button><button class="ly-btn" id="ps-go">视频复刻 Pro</button><button class="ly-btn ghost" id="ps-check">检查更新</button><button class="ly-btn ghost" id="ps-release">解绑设备</button><button class="ly-btn ghost" id="ps-exit">退出购买身份</button></div></div>
  <div id="ps-work"></div><p role="status" aria-live="polite" id="ps-msg"></p></div></section></div>`;
  body.append(free);
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    body.querySelector<T>("#ps-" + id)!;
  const tabs = Array.from(
    body.querySelectorAll<HTMLButtonElement>(".ps-tabs button"),
  );
  const film = body.querySelector<HTMLVideoElement>(".ps-reel video")!;
  const pause = () => body.querySelectorAll("video").forEach((v) => v.pause());
  let secret = "",
    serial = 0,
    busy = false;
  const urls: string[] = [];
  const clean = () => {
    serial++;
    busy = false;
    pause();
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    el("work").replaceChildren();
  };
  const clear = () => {
    clean();
    secret = "";
    el("auth").hidden = false;
    el("owned").hidden = true;
    el("info").textContent = "";
    el("msg").textContent = "";
    for (const k of ["code", "user"]) el<HTMLInputElement>(k).value = "";
  };
  const observer = new MutationObserver(() => {
    if (!body.isConnected) {
      clear();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true });
  function page(i: number) {
    pause();
    free.hidden = el("tease").hidden = i !== 0;
    el("shop").hidden = i !== 1;
    el("mine").hidden = i !== 2;
    tabs.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    body.scrollTop = 0;
  }
  tabs.forEach((b, i) => (b.onclick = () => page(i)));
  page(0);
  el("tease").onclick = () => page(1);
  el("have").onclick = () => page(2);
  let desired = "";
  for (const [id, which] of [
    ["avatar-card", "design"],
    ["video-card", "go"],
  ]) {
    el(id).onclick = () => {
      page(2);
      desired = which;
      if (secret) {
        el(which).click();
        desired = "";
      }
    };
  }
  function show(id: string) {
    film.pause();
    film.hidden = false;
    el("empty").hidden = true;
    el("retry").hidden = true;
    film.poster = "/pro/" + id + ".jpg";
    film.src = "/pro/" + id + ".mp4";
  }
  film.onerror = () => {
    el("empty").textContent = "案例暂不可用";
    el("empty").hidden = false;
    el("retry").hidden = false;
  };
  el("retry").onclick = () => film.load();
  film.hidden = !media.length;
  if (media.length) show(media[0]);
  else {
    const picture = new Image();
    picture.src = sample;
    picture.alt = "原创写实与短剧风格对照";
    picture.style.cssText = "max-width:100%;max-height:52vh;border-radius:16px";
    el("empty").before(picture);
    el("empty").textContent = "左 · 真人摄影　右 · 仿真人漫剧";
  }
  if (media.length > 1)
    media.forEach((m: string, i: number) => {
      const btn = document.createElement("button");
      btn.textContent = "案例 " + (i + 1);
      btn.onclick = () => show(m);
      el("cases").append(btn);
    });
  el("price").textContent = selling
    ? env.VITE_PRO_PRICE
    : test
      ? "本地联调 · 不收款"
      : "暂未开售";
  el("terms").textContent = selling
    ? env.VITE_PRO_TERMS
    : "单买家 · 一台活动设备 · 本机多个 Muse 账号可选";
  el("buy").hidden = !selling;
  el("buy").onclick = () => {
    if (selling) open(buy);
  };
  el("tag").textContent = test
    ? "本地测试"
    : enabled
      ? "在线授权"
      : "未配置服务";
  const msg = (m: string) => (el("msg").textContent = m);
  function bind(id: string, fn: () => Promise<void>) {
    const btn = el<HTMLButtonElement>(id);
    btn.onclick = async () => {
      if (busy) return;
      const rev = serial;
      busy = true;
      btn.disabled = true;
      msg("处理中，请稍候…");
      try {
        await fn();
      } catch (e) {
        if (rev === serial)
          msg(
            e instanceof TypeError
              ? "无法连接，请检查网络和服务配置"
              : String(e),
          );
      } finally {
        btn.disabled = false;
        if (rev === serial) busy = false;
      }
    };
  }
  el("keyhelp").hidden = !/Mac/i.test(navigator.platform);
  const guide = () => {
    page(2);
    desired = "design";
    el("auth").hidden = false;
    const input = el<HTMLInputElement>("user");
    input.classList.add("ps-highlight");
    input.scrollIntoView({ block: "center" });
    input.focus();
    input.oninput = () => input.classList.remove("ps-highlight");
  };
  bind("enter", async () => {
    const raw = el<HTMLInputElement>("user").value.trim();
    const [u, extra] = raw.startsWith("PRO1.")
      ? raw.slice(5).split(".")
      : [raw, ""];
    const code = extra || el<HTMLInputElement>("code").value.trim();
    if (!u) throw Error("请输入 CDK 或旧版凭证");
    const r = await (await call("/access", u, { code })).json();
    if (!body.isConnected) return;
    clear();
    secret = u;
    el("auth").hidden = true;
    el("owned").hidden = false;
    el("info").textContent =
      `${r.features?.includes("avatar") ? "全部功能已激活" : "已激活，角色工坊需升级服务"} · v${r.version} · 订单 ${r.order} · 设备 ${r.device} · ${r.expires ? new Date(r.expires * 1000).toLocaleString() + " 到期" : "未设到期日"}`;
    if (desired) {
      const target = desired;
      desired = "";
      el(target).click();
    }
  });
  el("exit").onclick = clear;
  bind("release", async () => {
    if (!confirm("解绑后需重新使用买家凭证恢复，确定继续？")) {
      msg("");
      return;
    }
    const rev = serial;
    await call("/access", secret, { release: true });
    if (serial === rev) {
      clear();
      msg("设备已解绑");
    }
  });
  bind("check", async () => {
    const rev = serial;
    const r = await (await call("/status", secret, {})).json();
    if (serial === rev) msg("服务可用版本 v" + r.version);
  });
  el("offline").onclick = () => el("design").click();
  for (const action of ["design", "go"])
    bind(action, async () => {
      const rev = serial;
      const guest = action === "design" && !secret;
      const info = guest
        ? { features: ["avatar"], order: "local-guest" }
        : await (await call("/status", secret, {})).json();
      if (serial !== rev) return;
      clean();
      msg("");
      el("work").innerHTML =
        `<hr><div class="ly-row"><b>角色风格</b><select id="ps-format" class="ly-select"><option value="photo">写实真人 · 摄影</option><option value="drama">仿真人漫剧 · 竖屏短剧</option></select><small>切换会清除当前未保存的参考图，保留设计参数。</small></div><section id="ps-creator" hidden></section><section id="ps-video"><h2>视频复刻 Pro</h2><p>每次从当前素材开始。请上传单人单镜头，最长 30 秒，提交总计不超过 90 MB。</p>
    </section><details id="ps-library"></details><div class="ps-files" id="ps-files"></div><section id="ps-tools"><label><input type="checkbox" id="ps-upper"> 半身舞蹈</label>
    <div class="ly-row"><input class="ly-input" id="ps-scene" maxlength="300" placeholder="场景、光线、镜头方向"><input class="ly-input" id="ps-clothes" maxlength="300" placeholder="服装、配饰、妆发"></div>
    <p><label><input type="checkbox" id="ps-ok"> 在本机处理素材。联网仅核验授权与获取任务参数，不上传照片和视频。</label></p>
    <div class="ly-row"><button class="ly-btn" id="ps-plan">分析并建模</button><button class="ly-btn ghost" id="ps-look">先检查定妆图</button><button class="ly-btn ghost" id="ps-review">复核导入成片</button><button class="ly-btn ghost" id="ps-finish">增强并导出</button></div>
    <div id="ps-output"></div></section>`;
      const files = new Map<string, File>(),
        inputs = new Map<string, HTMLInputElement>();
      let revision = 0;
      const url = (b: Blob) => {
        const x = URL.createObjectURL(b);
        urls.push(x);
        return x;
      };
      const output = el("output");
      for (const [key, name] of Object.entries({
        "face.jpg": "角色主图",
        "source.mp4": "舞蹈原片",
        "left.jpg": "左侧照（可选）",
        "right.jpg": "右侧照（可选）",
        "body.jpg": "全身照（可选）",
        "look.jpg": "导入定妆图",
        "raw.mp4": "导入成片",
      })) {
        const label = document.createElement("label"),
          input = document.createElement("input"),
          video = key.endsWith("mp4");
        label.textContent = name;
        label.hidden = action === "design" && (video || key === "look.jpg");
        input.type = "file";
        input.accept = video ? "video/mp4" : "image/jpeg,image/png,image/webp";
        inputs.set(key, input);
        label.append(input);
        el("files").append(label);
        input.onchange = () => {
          revision++;
          files.delete(key);
          label.querySelector("video,img")?.remove();
          output.replaceChildren();
          msg("");
          const f = input.files?.[0];
          if (!f) return;
          files.set(key, f);
          const v = document.createElement(video ? "video" : "img");
          v.src = url(f);
          if (v instanceof HTMLVideoElement) v.controls = true;
          label.append(v);
        };
      }
      const zipBox = document.createElement("div");
      zipBox.className = "ps-zip";
      el("files").prepend(zipBox);
      const { mountZip } = await import("./roleZip");
      if (!zipBox.isConnected) return;
      const resetZip = mountZip(zipBox, inputs);
      const format = el<HTMLSelectElement>("format");
      let styles: Record<string, string> = {};
      const direction = () => styles[format.value] || "";
      async function permit(mode: string) {
        if (!secret) throw Error("请先激活。离线可预览并保存。");
        const ticket = await (
          await call("/studio/policy", secret, { mode })
        ).json();
        const policy = JSON.parse(
          new TextDecoder().decode(
            Uint8Array.from(atob(ticket.payload), (c) => c.charCodeAt(0)),
          ),
        );
        if (
          policy.mode !== mode ||
          policy.order !== info.order ||
          policy.exp * 1000 <= Date.now()
        )
          throw Error("授权不匹配或已过期");
        styles = policy.styles;
        return { ticket, policy };
      }
      async function sendWithPhotos(
        id: string,
        text: string,
        files: File[],
        active: number,
        valid = () => true,
      ) {
        await call("/status", secret, {});
        if (serial !== active || !valid()) return false;
        if (!files.length) return send(id, text);
        const attachments = await Promise.all(
          files.map(async (file) => {
            const dataBase64 = await new Promise<string>((ok, no) => {
              const reader = new FileReader();
              reader.onload = () => ok(String(reader.result).split(",")[1]);
              reader.onerror = () => no(reader.error);
              reader.readAsDataURL(file);
            });
            return {
              name: file.name,
              mimeType: file.type,
              dataBase64,
              size: file.size,
            };
          }),
        );
        if (serial !== active || !valid()) return false;
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("send_direct_message", {
          providerId: "muse",
          uuid: id,
          content: text,
          attachments,
        });
        return true;
      }
      function library() {
        const next = document.createElement("details");
        next.id = "ps-library";
        next.hidden = el("library").hidden;
        el("library").replaceWith(next);
        void roleLibrary(
          next,
          info.order + (format.value === "drama" ? ":drama" : ""),
          files,
          (k, file) => {
            const input = inputs.get(k)!;
            const transfer = new DataTransfer();
            if (file) transfer.items.add(file);
            input.files = transfer.files;
            input.dispatchEvent(new Event("change"));
            for (const field of ["scene", "clothes"])
              el<HTMLInputElement>(field).value = "";
          },
        ).catch(() => {
          if (output.isConnected) msg("本机角色库不可用，仍可临时选择素材");
        });
      }
      library();
      format.onchange = () => {
        resetZip();
        for (const [k, input] of inputs)
          if (k !== "source.mp4") {
            input.value = "";
            input.dispatchEvent(new Event("change"));
          }
        library();
        el("creator").dispatchEvent(new Event("stylechange"));
        msg(
          "已切换画风。请使用当前风格的定妆图，初次转换时可在 Muse 附原主图保留人物特征。",
        );
      };
      if (action === "design") {
        el("files").hidden =
          el("library").hidden =
          el("tools").hidden =
          el("video").hidden =
            true;
        el("creator").hidden = false;
        const active = serial,
          container = el("creator");
        if (!info.features?.includes("avatar")) {
          msg("当前授权缺少角色工坊权限，请检查 3.2 授权服务。");
          return;
        }
        try {
          const { designer } = await import("./characterStudio");
          if (serial !== active) return;
          designer(
            container,
            format,
            direction,
            info.order,
            accounts,
            () => {
              if (!secret || serial !== active)
                throw Error("离线可预览和本地保存，导出与发送需先激活");
              return permit("avatar").then((x) => Response.json(x.policy));
            },
            (id, text, files) => sendWithPhotos(id, text, files, active),
            (style, refs) => {
              if (guest) {
                msg("请先登录以使用视频复刻");
                return;
              }
              el("files").hidden =
                el("library").hidden =
                el("tools").hidden =
                el("video").hidden =
                  false;
              for (const label of el("files").querySelectorAll("label"))
                label.hidden = false;
              for (const key of ["face", "body", "left", "right", "look"]) {
                const input = inputs.get(key + ".jpg")!;
                const transfer = new DataTransfer();
                if (refs[key]) transfer.items.add(refs[key]);
                input.files = transfer.files;
                input.dispatchEvent(new Event("change"));
              }
              el<HTMLInputElement>("clothes").value = style;
              el("clothes").dispatchEvent(new Event("input"));
              el("video").scrollIntoView({ block: "start" });
              msg("已同步造型和参照图。请核对角色照，重新选择定妆图与原片。");
            },
            { guest, expires: info.expires, guide },
          );
        } catch (e) {
          if (active === serial) msg("角色工坊加载失败 " + String(e));
        }
      }
      el("upper").onchange = () => {
        revision++;
        output.replaceChildren();
      };
      for (const k of ["scene", "clothes"])
        el(k).oninput = () => {
          revision++;
          output.replaceChildren();
        };
      for (const mode of ["plan", "review", "finish", "look"])
        bind(mode, async () => {
          const turn = serial,
            version = revision;
          if (!el<HTMLInputElement>("ok").checked)
            throw Error("请先确认本次素材处理范围");
          const keys =
            mode === "look"
              ? ["face.jpg", "look.jpg"]
              : mode === "finish"
                ? ["raw.mp4"]
                : [
                    "face.jpg",
                    "source.mp4",
                    ...(mode === "review" ? ["look.jpg", "raw.mp4"] : []),
                  ];
          for (const key of keys)
            if (!files.has(key)) throw Error("缺少 " + key);
          if (mode !== "finish")
            for (const k of ["body.jpg", "left.jpg", "right.jpg"])
              if (files.has(k) && !(mode === "look" && k === "body.jpg"))
                keys.push(k);
          const selected = keys.map((k) => [k, files.get(k)!] as const);
          if (
            selected.reduce((total, [, file]) => total + file.size, 0) >
            90 * 1024 * 1024
          )
            throw Error("素材总计超过 90 MiB");
          msg("准备本机素材…");
          const packed: Record<string, string> = {};
          for (const [name, file] of selected) {
            packed[name] = await new Promise<string>((ok, no) => {
              const reader = new FileReader();
              reader.onload = () => ok(String(reader.result).split(",")[1]);
              reader.onerror = () => no(reader.error);
              reader.readAsDataURL(file);
            });
          }
          if (serial !== turn || version !== revision) return;
          msg("核验本次授权…");
          const { ticket } = await permit(mode);
          if (serial !== turn || version !== revision) return;
          const { invoke } = await import("@tauri-apps/api/core");
          const payload = JSON.stringify({
            ticket,
            files: packed,
            upper: el<HTMLInputElement>("upper").checked,
            scene: el<HTMLInputElement>("scene").value,
            clothes: el<HTMLInputElement>("clothes").value,
          });
          const started = Date.now();
          const progress = window.setInterval(() => {
            if (serial === turn && version === revision)
              msg(
                "本机计算中 · " +
                  Math.round((Date.now() - started) / 1000) +
                  " 秒",
              );
          }, 1000);
          let timer = 0,
            result;
          try {
            const raw = await Promise.race([
              invoke<string>("studio_compute", { payload }),
              new Promise<never>((_, no) => {
                timer = window.setTimeout(
                  () => no(Error("本机处理超时，请检查任务后重试")),
                  1250000,
                );
              }),
            ]);
            result = JSON.parse(raw);
          } finally {
            clearInterval(progress);
            clearTimeout(timer);
          }
          if (result.error) throw Error(result.error);
          await call("/status", secret, {});
          const data =
            mode === "finish"
              ? new Blob(
                  [Uint8Array.from(atob(result.mp4), (c) => c.charCodeAt(0))],
                  { type: "video/mp4" },
                )
              : result;
          if (turn !== serial || version !== revision) return;
          output.replaceChildren();
          if (mode === "finish") {
            const a = document.createElement("a");
            a.href = url(data);
            a.download = "enhanced.mp4";
            a.textContent = "下载增强版 MP4";
            output.append(a);
            msg("已完成，请复查画质与音画同步");
            return;
          }
          const line = (s: string) => {
            const p = document.createElement("p");
            p.textContent = s;
            output.append(p);
          };
          if (mode === "look") {
            line("定妆图 · " + data.status);
            for (const note of data.notes) line(note);
            if (data.delta)
              line(
                "相近角度投影变化（并非身份评分） " +
                  Object.entries(data.delta)
                    .map(
                      ([k, v]) =>
                        ((
                          ({
                            eye_span: "眼距",
                            jaw_width: "下颌宽度",
                            face_length: "脸长",
                          }) as Record<string, string>
                        )[k] || k) +
                        " " +
                        Math.round(Number(v) * 100) +
                        "%",
                    )
                    .join("，"),
              );
            msg("对照主图，核对脸型、手指、穿搭与构图后再生成视频。");
            return;
          }
          if (data.diagnostics) {
            const beat = data.diagnostics.rhythm;
            line(
              beat.status +
                (beat.bpm
                  ? " · 约 " + beat.bpm + " BPM · 周期相关 " + beat.correlation
                  : ""),
            );
            if (beat.offsetMs?.length)
              line(
                beat.offsetMs
                  .slice(0, 12)
                  .map(([t, d]: number[]) => t + " 秒 " + d + " ms")
                  .join(" / "),
              );
            for (const [t, reason] of data.diagnostics.review || [])
              line(t + " 秒　" + reason + "（待回看）");
          }
          line(
            "有效面部视角 " +
              data.views +
              " · 仅用于检查，三维预演不作为定妆图",
          );
          for (const warning of data.warnings) line(warning);
          const labels: Record<string, string> = {
            "face.jpg": "角色主图",
            "left.jpg": "左侧照",
            "right.jpg": "右侧照",
          };
          if (data.suggestion)
            line(
              "建议优先检查 " + labels[data.suggestion] + "，不自动更换主图。",
            );
          for (const x of data.photos)
            line(
              labels[x.file] +
                " · 面宽约 " +
                x.width +
                " px · " +
                (x.flags.join("，") || "仍需目视核验"),
            );
          if (data.preview) {
            const img = new Image();
            img.src = "data:image/jpeg;base64," + data.preview;
            output.append(img);
          }
          if (data.playback) {
            const v = document.createElement("video");
            v.controls = true;
            v.src = "data:video/mp4;base64," + data.playback;
            output.append(v);
          }
          if (data.timing) {
            line(data.timing);
            line("可比较采样点（非通过率） " + JSON.stringify(data.coverage));
          }
          const acc = document.createElement("select"),
            part = document.createElement("select"),
            task = document.createElement("textarea"),
            sendBtn = document.createElement("button");
          acc.add(new Option("选择 Muse 账号", ""));
          accounts().forEach((a) => acc.add(new Option(a.label, a.id)));
          data.parts.forEach((s: Segment, i: number) =>
            part.add(new Option(s.start + " – " + s.end + " 秒", String(i))),
          );
          const purpose = document.createElement("select");
          const options = () => {
            purpose.replaceChildren();
            const card = data.cards.find(
              (c: { start: number }) =>
                Math.abs(c.start - data.parts[Number(part.value)]?.start) <
                0.002,
            );
            if (card) {
              purpose.add(new Option("场景定妆图", card.prompts.look));
              purpose.add(new Option("本段首帧", card.prompts.first));
              card.prompts.recovery.forEach((v: string, i: number) =>
                purpose.add(new Option("恢复参考 " + (i + 1), v)),
              );
            }
            purpose.add(new Option("视频分段任务", ""));
            if (mode === "review") purpose.value = "";
          };
          const update = () => {
            if (purpose.value) {
              task.value =
                direction() +
                "严格沿用所附角色参照图的身份和比例。" +
                purpose.value;
              return;
            }
            const s = data.parts[Number(part.value)];
            task.value = s
              ? direction() +
                `${data.videoPrompt}仅处理原片 ${s.start}–${s.end} 秒，保持角色与服装连续。段内动作参考：${s.text}。缺少素材先等我上传。`
              : "请先核对原片动作。";
          };
          part.onchange = () => {
            options();
            update();
          };
          purpose.onchange = update;
          options();
          update();
          task.rows = 6;
          sendBtn.className = "ly-btn";
          sendBtn.id = "ps-send";
          sendBtn.textContent =
            mode === "review" ? "发送选段修正要求" : "发送当前段任务";
          line(
            "图片任务经确认会附角色参照图，视频任务只发文字。原片及其余素材请在 Muse 对话另附。",
          );
          output.append(part, purpose, acc, task, sendBtn);
          bind("send", async () => {
            const a = accounts().find((x) => x.id === acc.value),
              text = task.value;
            if (!a) throw Error("先选择可用的 Muse 账号");
            if (
              purpose.value &&
              (text.includes("本次确认的场景描述") ||
                text.includes("本次确认的造型"))
            )
              throw Error("请在任务文本中补全具体场景和造型");
            const photos = purpose.value
              ? ["face.jpg", "body.jpg", "left.jpg", "right.jpg"]
                  .map((k) => files.get(k))
                  .filter((v): v is File => !!v)
              : [];
            if (purpose.value && !files.has("face.jpg"))
              throw Error("请先导入角色正脸照");
            if (
              !confirm(
                "发送给 " +
                  a.label +
                  "？" +
                  (photos.length
                    ? "文字及参照图：" + photos.map((f) => f.name).join("、")
                    : "仅文字"),
              )
            ) {
              msg("");
              return;
            }
            const sent = await sendWithPhotos(
              a.id,
              text,
              photos,
              turn,
              () => version === revision,
            );
            if (turn === serial)
              msg(
                sent
                  ? "已提交，请在 Muse 核对附件和任务状态"
                  : "未确认发送，请查看所选账号",
              );
          });
          msg("本地界面已收到结果，请核对后继续");
        });
    });
}
