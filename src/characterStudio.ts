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
) {
  host.innerHTML = `<div class="cf-wrap"><div class="cf-stage"><div class="cf-view"></div>
<div class="ly-row"><button data-id="face">面部</button><button data-id="full">全身</button><button data-id="glb">导出 GLB</button><button data-id="json">参数 JSON</button></div>
<small>拖动旋转 · 滚轮缩放 · 本机比例预览</small>
<p role="status" class="cf-status"></p></div>
<section class="cf-settings"><b>本机参照图</b><p>点击、拖入或聚焦后粘贴。只存本机，确认发送才附给 Muse。</p><div class="cf-refs"></div>
<div class="ly-row"><select data-id="saved" class="ly-select"></select><input class="ly-input" maxlength="35" data-id="name" placeholder="角色名或造型版本"></div>
    <div class="ly-row"><button data-id="save">保存本机版本</button><button data-id="delete">删除选中版本</button></div>
    <details open><summary>01　面部特征</summary><div class="cf-grid"></div></details>
    <details><summary>02　身材比例</summary><div class="cf-grid"></div></details>
    <label><input type="checkbox" data-id="lock"> 固定脸部和身材，只修改造型</label>
    <details open><summary>03　发型、妆容与服饰</summary><div class="cf-grid"></div></details>
    <label>剧情场景与情绪<input data-id="scene" class="ly-input" maxlength="120" placeholder="例如都市晚宴，听到秘密后回眸"></label>
    <label>生图细节（只影响 Muse 文本）<input class="ly-input" data-id="detail" placeholder="如空气刘海、金色耳环、牛仔外套" maxlength="160"></label>
    <button class="ly-btn" data-id="build">获取授权生图指令</button>
    <small>仅请求授权和生成模板。仅主动保存的设计保留在本机。</small>
    </section></div>
    
    <section class="cf-prompt" hidden><h3>制作角色参考图</h3><div class="ly-row"><select class="ly-select" data-id="shot"></select><select class="ly-select" data-id="account"></select></div>
    <textarea rows="5" class="ly-textarea"></textarea><div class="ly-row"><button class="ly-btn" data-id="send">确认附件并发送至 Muse</button><button data-id="use">将造型用于视频复刻</button></div>
    <small>附图和文字将发至所选账号。生成后在下方导入主图、侧照和全身照，保存到本机角色库。</small></section>`;
  const get = (k: string) =>
    host.querySelector<HTMLInputElement>('[data-id="' + k + '"]')!;
  const sel = (k: string) =>
    host.querySelector<HTMLSelectElement>('[data-id="' + k + '"]')!;
  const view = host.querySelector<HTMLElement>(".cf-view")!,
    prompt = host.querySelector<HTMLElement>(".cf-prompt")!,
    task = host.querySelector("textarea")!;
  const status = (v: string) =>
    (host.querySelector(".cf-status")!.textContent = v);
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
  field(2, "hair", "发型", ["短发", "齐肩发", "高丸子头", "长发"]);
  field(2, "hairColor", "发色", "#342634");
  field(2, "makeup", "妆容", ["素颜", "暖桃妆", "玫瑰妆"]);
  field(2, "outfit", "衣着", ["休闲套装", "连衣裙", "长袖套装", "西装"]);
  field(2, "cloth", "服装主色", "#397a79");
  const read = () =>
    Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [
        k,
        v.type === "range" ? Number(v.value) : v.value,
      ]),
    );
  const lock = () => {
    for (const grid of [grids[0], grids[1]])
      grid
        .querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select")
        .forEach((n) => (n.disabled = get("lock").checked));
  };
  get("lock").onchange = lock;
  const shots = [
    "全新角色，正面平视半身定妆照",
    "同一角色正面站姿全身照，手臂与腰分离，双脚入画",
    "同一角色向画面左侧转约35度",
    "同一角色向画面右侧转约35度",
    "同一角色剧情近景，欲言又止，视线移向画外人，嘴角和眉眼自然联动",
    "同一角色反打镜头，保持发缝、耳饰侧别和衣领款式，延续上一镜情绪",
    "按所附主图把同一个角色转为当前画风，保持所有身份锚点",
    "同一角色更换造型，仅改所指定的妆发和服饰",
  ];
  shots.forEach((s, i) => sel("shot").add(new Option(s, String(i))));
  sel("account").add(new Option("选择 Muse 账号", ""));
  accounts().forEach((a) => sel("account").add(new Option(a.label, a.id)));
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
  };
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
      get(id).disabled = true;
      status("处理中…");
      try {
        await fn();
      } catch (e) {
        status(String(e) + "，可重试");
      } finally {
        get(id).disabled = false;
      }
    };
  }
  function refresh() {
    engine.update(read(), format.value === "drama");
    prompt.hidden = true;
  }
  function modify() {
    status("已修改");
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
  get("face").onclick = () => engine.focus(true);
  get("full").onclick = () => engine.focus(false);
  function apply(spec: Spec) {
    for (const [k, val] of Object.entries(spec)) {
      const field = fields[k];
      if (field && !field.disabled) {
        field.value = String(val);
        field.dispatchEvent(new Event("input"));
      }
    }
  }
  const tiles = new Map<string, HTMLButtonElement>();
  function thumbs() {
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
  async function loadRef(k: string, file?: File) {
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
          : null;
      if (id !== sequence || closed) return;
      refs[k] = file;
      if (k === "face" && info) {
        measured = info;
        engine.photo(c, info);
        engine.focus(true);
      }
      if (info) apply(info.params);
      thumbs();
      refresh();
      status(
        info
          ? "已估算 · 请核对比例和颜色，锁定项保持原值"
          : "侧照已附入，只用于生成参考",
      );
    } catch (e) {
      if (id === sequence) status(String(e) + "，请重新选择。");
    }
  }
  const labels: Record<string, string> = {
    face: "正脸",
    body: "全身",
    left: "左侧",
    right: "右侧",
  };
  for (const [k, label] of Object.entries(labels)) {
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
      delete refs[k];
      if (k === "face") {
        measured = undefined;
        engine.photo();
      }
      thumbs();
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
    const image = e?.refs?.face
      ? await timeout(decode(e.refs.face))
      : undefined;
    if (id !== sequence || closed) return;
    refs = { ...e?.refs };
    measured = e?.fit;
    engine.photo(image, measured);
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
    engine.focus(false);
    status(e ? "版本已恢复" : "新设计");
  }
  sel("saved").onchange = () => void restore().catch((e) => status(String(e)));
  action("save", async () => {
    await ready;
    const entry = current();
    if (!entry.name) throw Error("请填写版本名");
    refresh();
    const snapshot = { ...entry, refs: { ...refs }, fit: measured };
    const thumb = await new Promise<Blob | undefined>((ok) =>
      engine.canvas.toBlob((b) => ok(b ?? undefined), "image/jpeg", 0.78),
    );
    await write([...entries, { ...snapshot, thumb }]);
    menu(entries.length - 1);
    status("已保存到本机");
  });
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
    await permit();
    refresh();
    const bytes = await timeout(
      new GLTFExporter().parseAsync(engine.model, { binary: true }),
    );
    if (!closed) download(new Blob([bytes as ArrayBuffer]), "character.glb");
  });
  const description = () =>
    Object.entries(read())
      .map(
        ([k, v]) =>
          fields[k].parentElement?.firstChild?.textContent + String(v),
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
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      closed = true;
      observer.disconnect();
      engine.dispose();
      urls.forEach((u) => URL.revokeObjectURL(u));
      void db.then((d) => d.close()).catch(() => {});
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  refresh();
}
