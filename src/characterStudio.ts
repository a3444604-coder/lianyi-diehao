import { generate } from "./studioMuse";
import { decode, fit, live, type Fit } from "./liveModel";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
type Spec = Record<string, string | number>;
export function designer(
  host: HTMLElement,
  format: HTMLSelectElement,
  direction: () => string,
  order: string,
  accounts: () => { label: string; id: string }[],
  authorize: () => Promise<Response>,
  send: (id: string, text: string, files: File[]) => Promise<boolean>,
  useStyle: (s: string, refs: Record<string, File>) => void,
  access: { guest: boolean; expires?: number; guide: () => void },
) {
  host.innerHTML = `<header class="cf-access"><strong data-id="badge"></strong><button data-id="activate">前往激活</button></header><div class="cf-wrap"><div class="cf-stage"><div class="cf-view"></div>
<div class="ly-row cf-views"><button data-id="inspect" hidden>立体查看</button><button data-id="multi">四视联动</button><button data-id="front">正面</button><button data-id="left">左侧</button><button data-id="right">右侧</button><button data-id="back">背面</button></div>
<div class="cf-proof" hidden><figure><img alt="当前参照"><figcaption>当前参照 · 原图</figcaption></figure><figure hidden><img alt="对比版本"><figcaption>对比版本</figcaption></figure></div>
<div class="ly-row"><select class="ly-select" data-id="angle"></select><select class="ly-select" data-id="compare"></select></div>
<div class="ly-row"><button data-id="face">面部</button><button data-id="full">全身</button><button data-id="glb">导出 GLB</button><button data-id="json">参数 JSON</button></div>
<small class="cf-model-note" data-id="note">无照片 · 比例占位模型</small>
<p role="status" class="cf-status"></p></div>
<section class="cf-settings">
<div class="ly-row"><button data-id="new">＋ 新建角色</button><button data-id="existing">选择现有角色调整</button></div>
<div class="cf-loop"><b>Muse 定妆</b><div class="ly-row"><select class="ly-select" data-id="account"></select><select class="ly-select" data-id="target"><option value="face">正脸</option><option value="body">全身</option><option value="left">左侧</option><option value="right">右侧</option><option value="all">四视图 · 依次生成</option></select></div>
<p role="status" class="cf-status2">请选择角度，再确认生成。</p><div data-id="meter"></div><button data-id="resume" hidden>续跑剩余角度</button><div class="ly-row"><button class="ly-btn" data-id="go">生成并回填</button><button data-id="stop" hidden>停止后续任务</button></div>
<small>确认后可能消耗额度。每张回图保存为新版本，原图留存。比例实时联动。妆发和换装细节需重新生成。</small></div>
<b>本机参照图</b><p>点击、拖入或聚焦后粘贴。只存本机，确认发送才附给 Muse。</p><div class="cf-refs"></div>
<div class="ly-row"><select data-id="saved" class="ly-select"></select><input class="ly-input" maxlength="35" data-id="name" placeholder="角色名或造型版本"></div>
    <div class="ly-row"><button data-id="save">保存本机版本</button><button data-id="delete">删除选中版本</button></div>
    <details open><summary>01　面部特征</summary><div class="cf-grid"></div></details>
    <details open><summary>02　身材比例</summary><small>全身照估算可见轮廓。围度为造型百分比，宽松服装、遮挡会影响结果，绝对身高需手填。</small><div class="cf-grid"></div></details>
    <label><input type="checkbox" data-id="lock"> 固定脸部和身材，只修改造型</label>
    <details open><summary>03　发型、妆容与服饰</summary><div class="cf-grid"></div></details>
    <label>剧情场景与情绪<input data-id="scene" class="ly-input" maxlength="120" placeholder="例如都市晚宴，听到秘密后回眸"></label>
    <label>生图细节（只影响 Muse 文本）<input class="ly-input" data-id="detail" placeholder="如空气刘海、金色耳环、牛仔外套" maxlength="160"></label>
    <button class="ly-btn" data-id="build">获取授权生图指令</button>
    <small>仅请求授权和生成模板。生成回图自动另存。</small>
    </section></div>
    
    <section class="cf-prompt" hidden><h3>制作角色参考图</h3><div class="ly-row"><select class="ly-select" data-id="shot"></select></div>
    <textarea rows="5" class="ly-textarea"></textarea><div class="ly-row"><button class="ly-btn" data-id="send">确认附件并发送至 Muse</button><button data-id="use">将造型用于视频复刻</button></div>
    <small>附图和文字将发至所选账号。自定义指令只发送。使用顶部「生成并回填」可自动接图。</small></section>`;
  const get = (k: string) =>
    host.querySelector<HTMLInputElement>('[data-id="' + k + '"]')!;
  const sel = (k: string) =>
    host.querySelector<HTMLSelectElement>('[data-id="' + k + '"]')!;
  const view = host.querySelector<HTMLElement>(".cf-view")!,
    prompt = host.querySelector<HTMLElement>(".cf-prompt")!,
    task = host.querySelector("textarea")!;
  function badge() {
    const expired = !!access.expires && access.expires * 1000 <= Date.now();
    get("badge").textContent = access.guest
      ? "未激活 · 仅本机预览和保存"
      : expired
        ? "已到期 · 重新激活后可生成"
        : "已激活 · " +
          (access.expires
            ? new Date(access.expires * 1000).toLocaleString() + " 到期"
            : "未设到期日");
    get("activate").hidden = !access.guest && !expired;
    return !access.guest && !expired;
  }
  badge();
  const tick = window.setInterval(badge, 15000);
  get("activate").onclick = access.guide;
  const status = (v: string, error = false) => {
    for (const node of host.querySelectorAll(".cf-status,.cf-status2"))
      node.classList.toggle("cf-error", error);

    host.querySelector(".cf-status")!.textContent = v;
    const s2 = host.querySelector(".cf-status2");
    if (s2) s2.textContent = v;
  };
  const fields: Record<string, HTMLInputElement | HTMLSelectElement> = {};
  const grids = host.querySelectorAll(".cf-grid");
  const defaults: Spec = {};
  function field(
    i: number,
    key: string,
    label: string,
    values: number[] | string[] | string,
  ) {
    const box = document.createElement("label");
    box.textContent = label;
    let input: HTMLInputElement | HTMLSelectElement;
    if (typeof values === "string") {
      input = document.createElement("input");
      input.type = "color";
      input.value = values;
    } else if (typeof values[0] === "number") {
      input = document.createElement("input");
      input.type = "range";
      input.min = String(values[0]);
      input.max = String(values[1]);
      input.value = String(values[2]);
      const out = document.createElement("output");
      const refresh = () =>
        (out.textContent = input.value + (key === "height" ? " cm" : "%"));
      input.addEventListener("input", refresh);
      refresh();
      box.append(out);
    } else {
      const select = document.createElement("select");
      values.forEach((v) => select.add(new Option(String(v), String(v))));
      input = select;
    }
    fields[key] = input;
    input.name = key;
    defaults[key] = input.value;
    box.append(input);
    grids[i].append(box);
  }
  field(0, "presentation", "成年角色", ["女性", "男性", "中性"]);
  field(0, "skin", "肤色", "#e5ac8b");
  field(0, "length", "脸长", [82, 120, 100]);
  field(0, "jaw", "下颌宽度", [75, 115, 93]);
  field(0, "eyes", "眼距", [85, 115, 100]);
  field(0, "nose", "鼻梁高度", [70, 130, 100]);
  field(0, "mouth", "唇宽", [75, 125, 100]);
  field(1, "height", "身高", [150, 195, 170]);
  field(1, "shoulder", "肩宽", [84, 120, 100]);
  field(1, "waist", "腰宽", [80, 120, 100]);
  field(1, "hip", "髋宽", [85, 120, 100]);
  field(1, "leg", "腿长", [90, 108, 100]);
  for (const [k, n] of Object.entries({
    chest: "胸围",
    waistSize: "腰围",
    seat: "臀围",
    thigh: "大腿粗细",
    calf: "小腿粗细",
    arm: "手臂粗细",
  }))
    field(1, k, n, [72, 128, 100]);
  field(2, "hair", "发型", ["短发", "齐肩发", "高丸子头", "长发"]);
  field(2, "hairColor", "发色", "#342634");
  field(2, "makeup", "妆容", ["素颜", "暖桃妆", "玫瑰妆"]);
  field(2, "outfit", "衣着", ["低领紧身毛衣+包臀裙+黑丝", "休闲套装", "连衣裙", "长袖套装", "西装"]);
  field(2, "cloth", "毛衣颜色", "#efe6da");
  const read = () =>
    Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [
        k,
        v.type === "range" ? Number(v.value) : v.value,
      ]),
    );
  const lock = () => {
    // 锁定保护自动回填，手动改变角色比例时明确解除。
    for (const grid of [grids[0], grids[1]])
      grid
        .querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select")
        .forEach((n) => (n.disabled = false));
  };
  get("lock").onchange = () => {
    lock();
    planned = "";
  };
  const shots = [
    "全新角色，正面平视半身定妆照",
    "同一角色正面站姿全身照，手臂与腰分离，双脚入画",
    "同一角色向画面左侧转约45度的站姿全身照，头脚完整，双臂与腰分离",
    "同一角色向画面右侧转约45度的站姿全身照，头脚完整，双臂与腰分离",
    "同一角色剧情近景，欲言又止，视线移向画外人，嘴角和眉眼自然联动",
    "同一角色反打镜头，保持发缝、耳饰侧别和衣领款式，延续上一镜情绪",
    "按所附主图把同一个角色转为当前画风，保持所有身份锚点",
    "同一角色更换造型，仅改所指定的妆发和服饰",
  ];
  shots.forEach((s, i) => sel("shot").add(new Option(s, String(i))));
  sel("account").add(new Option("选择 Muse 账号", ""));
  accounts().forEach((a) => sel("account").add(new Option(a.label, a.id)));
  if (accounts().length === 1) sel("account").value = accounts()[0].id;
  const engine = live(view),
    urls = new Map<string, string>();
  type Entry = {
    name: string;
    mode: string;
    spec: Spec;
    detail: string;
    scene: string;
    refs: Record<string, File>;
    fit?: Fit;
    thumb?: Blob;
    remaining?: string[];
    planned?: string;
    baselines?: Record<string, Spec>;
  };
  let baselines: Record<string, Spec> = {};
  let refs: Record<string, File> = {},
    measured: Fit | undefined,
    sequence = 0,
    dirty = false,
    entries: Entry[] = [],
    closed = false,
    template = "";
  const refGrid = host.querySelector(".cf-refs")!;
  const key = "design:" + order;
  const current = () => ({
    name: get("name").value.trim(),
    mode: format.value,
    spec: read(),
    detail: get("detail").value,
    scene: get("scene").value,
  });
  const timeout = async <T>(job: Promise<T>, ms = 25000) => {
    let timer = 0;
    try {
      return await Promise.race([
        job,
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(
            () => reject(Error("超时，请重试；发送状态不明时先核对账号")),
            ms,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  function action(id: string, fn: () => Promise<unknown>) {
    get(id).onclick = async () => {
      if (["go", "send", "build", "glb", "json"].includes(id) && !badge()) {
        status("请先激活全功能 CDK", true);
        access.guide();
        return;
      }
      get(id).disabled = true;
      status("处理中…");
      try {
        await fn();
      } catch (e) {
        status(String(e), true);
      } finally {
        get(id).disabled = false;
      }
    };
  }
  let rest: string[] = [],
    resume = false,
    planned = "";
  let compareUrl = "",
    run = 0,
    working = false;
  const proof = host.querySelector<HTMLElement>(".cf-proof")!;
  function showProof() {
    const k = sel("angle").value,
      prev = entries[Number(sel("compare").value)];
    const old = prev?.refs?.[k] || prev?.thumb;
    if (compareUrl) URL.revokeObjectURL(compareUrl);
    const imgs = proof.querySelectorAll("img");
    proof.hidden = !refs[k] && !old;
    imgs[0].parentElement!.hidden = !refs[k];
    imgs[1].parentElement!.hidden = !old;
    if (refs[k]) imgs[0].src = urls.get(k)!;
    if (old) {
      compareUrl = URL.createObjectURL(old);
      imgs[1].src = compareUrl;
      imgs[1].nextElementSibling!.textContent =
        prev.name + (prev.refs?.[k] ? "" : " · 模型");
    }
  }
  sel("compare").onchange = showProof;
  function angle(k: string) {
    sel("angle").value = k;
    if (!working && sel("target").value !== "all") sel("target").value = k;
    queueUI();
    engine.focus(k === "face", k === "left" ? 0.76 : k === "right" ? -0.76 : 0);
    showProof();
  }
  sel("angle").onchange = () => angle(sel("angle").value);
  get("inspect").onclick = () => engine.inspect3D();
  get("multi").onclick = () => engine.multi();
  get("front").onclick = () => angle("body");
  get("left").onclick = () => angle("left");
  get("right").onclick = () => angle("right");
  get("back").onclick = () => engine.focus(false, Math.PI);
  function refresh() {
    engine.update(read(), format.value === "drama");
    get("inspect").hidden = !engine.hasVolume;
    if (engine.hasVolume)
      get("note").textContent =
        "立体查看可左右拖动 · GLB 导出可见面，背面未采集";
    prompt.hidden = true;
  }
  function modify() {
    if (!working) {
      if (!applying) planned = "";
      status("已修改");
    }
    if (dirty) return;
    dirty = true;
    requestAnimationFrame(() => {
      dirty = false;
      if (!closed) refresh();
    });
  }
  for (const f of [...Object.values(fields), get("detail"), get("scene")])
    f.addEventListener("input", modify);
  host.addEventListener("stylechange", modify);
  get("face").onclick = () => angle("face");
  get("full").onclick = () => angle("body");
  let applying = false;
  for (const g of [grids[0], grids[1]])
    g.addEventListener("input", () => {
      if (get("lock").checked && !applying) {
        get("lock").checked = false;
        status("已手动修改，自动解除脸部与身材锁定");
      }
    });
  function apply(spec: Spec) {
    applying = true;
    for (const [k, val] of Object.entries(spec)) {
      const field = fields[k];
      if (
        field &&
        !field.disabled &&
        !(
          get("lock").checked &&
          (grids[0].contains(field) || grids[1].contains(field))
        )
      ) {
        field.value = String(val);
        field.dispatchEvent(new Event("input"));
      }
    }
    applying = false;
  }
  const tiles = new Map<string, HTMLButtonElement>();
  function thumbs() {
    const has = Object.keys(refs).length > 0;
    get("note").textContent = has
      ? "照片深度曲面 · 缺失视角留空 · GLB 仅含当前视角"
      : "无照片 · 比例占位模型";
    get("back").hidden = has;
    get("glb").disabled = !has;
    queueUI();
    for (const [k, b] of tiles) {
      const old = urls.get(k);
      if (old) URL.revokeObjectURL(old);
      b.querySelector("img")?.remove();
      if (refs[k]) {
        const img = new Image();
        img.src = URL.createObjectURL(refs[k]);
        urls.set(k, img.src);
        b.prepend(img);
      }
    }
  }
  async function loadRef(k: string, file?: File, auto = false) {
    if (working && !auto) return;
    if (auto && !file) throw Error("缺少回图");
    if (!file) return;
    const id = ++sequence;
    status("本机识别中…");
    try {
      if (
        !/^image\/(jpeg|png|webp)$/.test(file.type) ||
        file.size > 12 * 1024 ** 2
      )
        throw Error("请用 12 MB 以内 JPG、PNG 或 WebP");
      const c = await timeout(decode(file));
      const info =
        k === "face" || k === "body"
          ? await timeout(fit(c, k === "body"))
          : await timeout(fit(c, true)).catch(() =>
              fit(c).catch(() => undefined),
            );
      if (id !== sequence || closed) {
        if (auto) throw Error("本轮已停止");
        return;
      }
      if (!auto) {
        planned = "";
        rest = rest.filter((x) => x !== k);
      }
      refs[k] = file;
      if (k === "face" && info) {
        measured = info;
        engine.photo(c, info);
        engine.focus(true);
      }
      if (
        info &&
        (k === "face" || k === "body") &&
        (!auto || !get("lock").checked)
      )
        apply(info.params);
      baselines[k] = read();
      engine.setImage(k, c, info, baselines[k]);
      thumbs();
      refresh();
      angle(k);
      status(
        info
          ? "已估算 · 请核对比例和颜色，锁定项保持原值"
          : "已附侧照 · 模型使用统一参数",
      );
    } catch (e) {
      if (auto) throw e;
      if (id === sequence) status(String(e) + "，请重新选择。", true);
    }
  }
  const labels: Record<string, string> = {
    face: "正脸",
    body: "全身",
    left: "左侧",
    right: "右侧",
  };
  for (const [k, label] of Object.entries(labels)) {
    sel("angle").add(new Option(label + "参照", k));
    const b = document.createElement("button"),
      input = document.createElement("input"),
      clear = document.createElement("button"),
      group = document.createElement("div");
    b.textContent = label;
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";
    input.hidden = true;
    clear.textContent = "移除";
    clear.onclick = () => {
      sequence++;
      rest = [];
      planned = "";
      delete refs[k];
      delete baselines[k];
      engine.setImage(k);
      if (k === "face") {
        measured = undefined;
        engine.photo();
      }
      thumbs();
      showProof();
      modify();
    };
    b.onclick = () => input.click();
    input.onchange = () => {
      void loadRef(k, input.files?.[0]);
      input.value = "";
    };
    b.ondragover = (e) => e.preventDefault();
    b.ondrop = (e) => {
      e.preventDefault();
      void loadRef(k, e.dataTransfer?.files[0]);
    };
    b.onpaste = (e) => {
      e.preventDefault();
      void loadRef(k, e.clipboardData?.files[0]);
    };
    tiles.set(k, b);
    group.append(b, input, clear);
    refGrid.append(group);
  }
  thumbs();
  const db = new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("ly-versions-32", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("designs");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  function menu(index = -1) {
    sel("saved").replaceChildren(new Option("新建设计", "-1"));
    entries.forEach((e, i) =>
      sel("saved").add(
        new Option(
          (e.mode === "drama" ? "漫剧 · " : "真人 · ") + e.name,
          String(i),
        ),
      ),
    );
    sel("saved").value = String(index);
    const compare = sel("compare");
    compare.replaceChildren(new Option("选择版本对比", "-1"));
    entries.forEach((e, i) => compare.add(new Option(e.name, String(i))));
    if (index > 0) compare.value = String(index - 1);
    showProof();
  }
  const ready = db.then(
    (d) =>
      new Promise<void>((ok, no) => {
        const q = d.transaction("designs").objectStore("designs").get(key);
        q.onsuccess = () => {
          try {
            entries =
              q.result ??
              JSON.parse(localStorage.getItem("ly-design-v1-" + order) || "[]");
            menu();
            ok();
          } catch (e) {
            no(e);
          }
        };
        q.onerror = () => no(q.error);
      }),
  );
  ready.catch(() => status("本机存储不可用，仍可预览"));
  async function write(next: Entry[]) {
    const d = await db;
    await new Promise<void>((ok, no) => {
      const tx = d.transaction("designs", "readwrite");
      tx.objectStore("designs").put(next, key);
      tx.oncomplete = () => ok();
      tx.onabort = () => no(tx.error);
    });
    entries = next;
  }
  async function restore() {
    const id = ++sequence,
      e = entries[Number(sel("saved").value)];
    status("正在恢复本机图像…");
    const decoded = new Map<string, { c: HTMLCanvasElement; info?: Fit }>();
    for (const [k, file] of Object.entries(e?.refs ?? {})) {
      const c = await timeout(decode(file));
      const info =
        k === "face"
          ? e?.fit
          : await timeout(fit(c, true)).catch(() =>
              fit(c).catch(() => undefined),
            );
      decoded.set(k, { c, info });
    }
    if (id !== sequence || closed) return;
    refs = { ...e?.refs };
    baselines = { ...e?.baselines };
    rest = e?.remaining?.slice() ?? [];
    planned = "";
    get("meter").textContent = "";
    measured = e?.fit;
    engine.photo();
    for (const k of Object.keys(labels)) {
      const v = decoded.get(k);
      engine.setImage(
        k,
        v?.c,
        v?.info,
        baselines[k] ?? { ...defaults, ...e?.spec },
      );
    }
    thumbs();
    if (e && e.mode !== format.value) {
      format.value = e.mode;
      format.dispatchEvent(new Event("change"));
    }
    get("name").value = e?.name || "";
    get("detail").value = e?.detail || "";
    get("scene").value = e?.scene || "";
    get("lock").checked = false;
    lock();
    apply({ ...defaults, ...e?.spec });
    get("lock").checked = !!e;
    lock();
    refresh();
    if (engine.hasVolume) engine.inspect3D();
    else engine.focus(false);
    sel("angle").value = "face";
    sel("target").value = "face";
    showProof();
    planned = e?.planned ?? "";
    queueUI();
    status(e ? "版本已恢复" : "新设计");
  }
  sel("saved").onchange = () => void restore().catch((e) => status(String(e)));
  action("new", async () => {
    await ready;
    sel("saved").value = "-1";
    await restore();
  });
  action("existing", async () => {
    await ready;
    if (!entries.length) throw Error("本机暂无已保存角色");
    if (sel("saved").value === "-1")
      sel("saved").value = String(entries.length - 1);
    await restore();
    sel("saved").focus();
  });
  async function saveVersion(name?: string) {
    await ready;
    const entry = current();
    if (name) entry.name = name;
    if (!entry.name) throw Error("请填写版本名");
    refresh();
    const snapshot = {
      ...entry,
      remaining: [...rest],
      baselines: { ...baselines },
      planned: rest.length ? planned : "",
      refs: { ...refs },
      fit: measured,
    };
    const thumb = await new Promise<Blob | undefined>((ok) =>
      engine.canvas.toBlob((b) => ok(b ?? undefined), "image/jpeg", 0.78),
    );
    await write([...entries, { ...snapshot, thumb }]);
    menu(entries.length - 1);
    status("已保存到本机");
  }
  action("save", () => saveVersion());
  action("delete", async () => {
    const i = Number(sel("saved").value);
    if (i < 0 || !confirm("删除本机选中版本？")) return status("已取消");
    await write(entries.filter((_, j) => j !== i));
    menu();
    await restore();
  });
  function download(blob: Blob, name: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    status("已请求导出 " + name);
  }
  const permit = async () => {
    const r = await timeout(authorize());
    if (closed) throw Error("面板已关闭");
    return r.json();
  };
  action("json", async () => {
    await permit();
    download(
      new Blob([JSON.stringify(current(), null, 2)], {
        type: "application/json",
      }),
      "design.json",
    );
  });
  action("glb", async () => {
    if (!Object.keys(refs).length) throw Error("占位模型不能作为成果导出");
    await permit();
    refresh();
    const bytes = await timeout(
      new GLTFExporter().parseAsync(engine.model, { binary: true }),
    );
    if (!closed) download(new Blob([bytes as ArrayBuffer]), "character.glb");
  });
  const description = () =>
    "穿着" + fields.outfit.value + "，毛衣颜色" + fields.cloth.value + "，胸围" + fields.chest.value + "%、腰围" + fields.waistSize.value + "%、臀围" + fields.seat.value + "%、大腿" + fields.thigh.value + "%，身材曲线按这些比例明显呈现，" +
    Object.entries(read())
      .map(
        ([k, v]) =>
          fields[k].parentElement?.firstChild?.textContent +
          String(v) +
          (fields[k].type === "range" ? (k === "height" ? "厘米" : "%") : ""),
      )
      .join("，");
  const update = () => {
    task.value = [
      template,
      direction(),
      shots[Number(sel("shot").value)],
      refs.face
        ? "严格沿用所附正脸与同人辅助照，保持本人的身份和身材比例。"
        : "",
      description(),
      get("detail").value,
      get("scene").value,
    ].join("。");
  };
  sel("shot").onchange = update;
  action("build", async () => {
    const info = await permit();
    if (!info.character) throw Error("需升级 3.2 授权服务");
    template = info.character;
    update();
    prompt.hidden = false;
    status("指令已准备，请核对附件");
  });
  get("use").onclick = () =>
    useStyle(
      [
        fields.hair.value,
        fields.makeup.value,
        fields.outfit.value,
        fields.cloth.value,
        get("detail").value,
      ].join("，"),
      { ...refs },
    );
  action("send", async () => {
    const a = accounts().find((x) => x.id === sel("account").value);
    if (!a) throw Error("请选择 Muse 账号");
    const keys = Object.keys(labels).filter((k) => refs[k]),
      files = keys.map((k) => refs[k]),
      text = task.value;
    if (files.length && !refs.face) throw Error("请先选择正脸图");
    if (
      !confirm(
        "发送至 " +
          a.label +
          " 的文字及附件：" +
          (keys.map((k) => labels[k] + " " + refs[k].name).join("、") || "无") +
          "？",
      )
    )
      return status("已取消");
    await permit();
    status(
      (await timeout(send(a.id, text, files), 60000))
        ? "已提交，请在 Muse 核对"
        : "请核对发送状态",
    );
  });
  function queueUI() {
    const all = Object.keys(labels),
      missing = all.filter((k) => !refs[k]);
    get("resume").hidden =
      working ||
      !(rest.length || (missing.length && missing.length < all.length));
    get("go").textContent =
      sel("target").value !== "all"
        ? "生成并回填"
        : missing.length === 0
          ? "重新生成全部"
          : missing.length < all.length
            ? "续跑剩余角度"
            : "生成四视图";
  }
  sel("target").onchange = queueUI;
  get("resume").onclick = () => {
    sel("target").value = "all";
    resume = true;
    get("go").click();
    resume = false;
  };
  const stop = () => {
    run++;
    sequence++;
    status("已停止后续提交。已送出的任务可能仍会计费，请在 Muse 核对。");
  };
  get("stop").onclick = stop;
  function busy(on: boolean) {
    working = on;
    get("stop").hidden = !on;
    format.disabled = on;
    for (const el of host.querySelectorAll<HTMLElement>(
      ".cf-settings > :not(.cf-loop), .cf-loop select,.cf-prompt,[data-id=glb],[data-id=json]",
    ))
      el.inert = on;
  }
  action("go", async () => {
    if (working) return;
    get("meter").textContent = "";
    const a = accounts().find((item) => item.id === sel("account").value);
    if (!a) throw Error("请先选择 Muse 账号");
    const target = sel("target").value,
      keys = Object.keys(labels);
    let queue = target === "all" ? keys : [target];
    // 四视图中断后再次生成：从第一个缺失角度续跑，不重复生成已有角度
    if (
      target === "all" &&
      keys.some((k) => refs[k]) &&
      keys.some((k) => !refs[k])
    )
      queue = keys.filter((k) => !refs[k]);
    if (resume && rest.length) queue = rest.slice();
    if (
      target === "all" &&
      queue.length === keys.length &&
      keys.every((k) => refs[k]) &&
      !confirm("已有全部四张。确定重新生成全部？将逐张另存，最多提交四次。")
    )
      return status("已取消，未提交");
    if (!refs.face && queue[0] !== "face") throw Error("请先生成或载入正脸");
    const initial = keys
      .filter((k) => refs[k])
      .map((k) => labels[k] + " · " + refs[k].name);
    if (
      !confirm(
        [
          "向 " +
            a.label +
            " 发送 " +
            queue.length +
            " 次生图请求，可能消耗额度。",
          queue.map((k) => labels[k]).join(" → "),
          "附图：" + (initial.join("、") || "无"),
          queue.length > 1
            ? "后续每张会附上前面新生成的参考图，替换对应旧图。"
            : "",
          "参照图会进入该账号会话，适用其同步设置。确认继续？",
        ]
          .filter(Boolean)
          .join("\n"),
      )
    )
      return status("已取消，未提交");
    let submitted = 0,
      received = 0,
      label = "准备",
      idx = 0;
    const report = () => {
      get("meter").textContent =
        "本轮 " +
        idx +
        "/" +
        queue.length +
        " · " +
        label +
        " · 已提交 " +
        submitted +
        " 次，已回图 " +
        received +
        " 张。实际扣费以 Muse 为准";
    };
    const plan =
      (resume || (target === "all" && rest.length > 0)) && planned
        ? planned
        : description();
    planned = plan;
    rest = [...queue];
    report();
    sequence++;
    busy(true);
    queueUI();
    const token = ++run,
      alive = () => token === run && !closed && host.isConnected;
    const name =
      get("name")
        .value.trim()
        .replace(/ · (正脸|全身|左侧|右侧) #\d+$/, "") ||
      "角色 " + new Date().toLocaleTimeString();
    get("name").value = name;
    try {
      await timeout(ready);
      if (Object.keys(refs).length && sel("saved").value === "-1")
        await timeout(saveVersion(name + " · 初始"));
      for (const [i, k] of queue.entries()) {
        if (!alive()) return;
        idx = i + 1;
        label = labels[k];
        report();
        const progress = (s: string) => {
          if (alive())
            status(i + 1 + "/" + queue.length + " · " + labels[k] + " · " + s);
        };
        progress("核验授权");
        const info = await permit();
        if (!alive()) return;
        if (!info.character) throw Error("请检查授权服务版本");
        const attached = keys.filter((key) => refs[key]);
        const text = [
          info.character,
          direction(),
          "请直接生成且只返回一张独立图片，不要拼图或文字。",
          k === "face" && refs.face
            ? "同一人物正面平视半身定妆照"
            : shots[keys.indexOf(k)],
          attached.length
            ? "附件顺序：" +
              attached.map((x) => labels[x]).join("、") +
              "。严格沿用同一人物身份，造型按本轮参数。"
            : "按以下参数新建原创成年角色。",
          get("lock").checked
            ? "固定脸部和身材，保持原比例，只改造型。"
            : "依据参数调整形象。",
          "全组共用同一比例，100% 为基准，角度改变不改变身材。" + plan,
          get("scene").value,
          get("detail").value,
        ]
          .join("\n")
          .trim();
        progress("提交中");
        const file = await timeout(
          generate(
            a.id,
            text,
            attached.map((key) => refs[key]),
            alive,
            progress,
            () => {
              if (alive()) {
                submitted++;
                report();
              }
            },
          ),
          600000,
        );
        if (!alive()) return;
        received++;
        report();
        let failure = "";
        try {
          await loadRef(k, file, true);
        } catch (e) {
          if (!alive()) return;
          const fallback = await timeout(decode(file));
          if (!alive()) return;
          failure = String(e);
          if (k === "face") {
            measured = undefined;
            engine.photo();
          }
          baselines[k] = read();
          engine.setImage(k, fallback, undefined, baselines[k]);
          refs[k] = file;
          thumbs();
          refresh();
          angle(k);
        }
        if (!alive()) return;
        rest = queue.slice(i + 1);
        await timeout(
          saveVersion(name + " · " + labels[k] + " #" + (entries.length + 1)),
        );
        if (failure)
          throw Error(
            "参数识别失败，回图已保存，参数未回填，已停止后续任务。" + failure,
          );
      }
      planned = "";
      if (alive() && target === "all") engine.multi();
      if (alive())
        status("已回填并保存 " + queue.length + " 张 · 可微调后再次生成");
    } catch (e) {
      if (alive())
        status(
          "停在 " +
            idx +
            "/" +
            queue.length +
            " · " +
            label +
            " · " +
            String(e) +
            "。未自动重发，续跑前请核对会话与扣费。",
          true,
        );
    } finally {
      run++;
      busy(false);
      queueUI();
    }
  });

  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      closed = true;
      clearInterval(tick);
      run++;
      if (compareUrl) URL.revokeObjectURL(compareUrl);
      observer.disconnect();
      engine.dispose();
      urls.forEach((u) => URL.revokeObjectURL(u));
      void db.then((d) => d.close()).catch(() => {});
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  refresh();
}
