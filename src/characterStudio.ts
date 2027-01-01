import sample from "./characterSample.webp";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Spec = Record<string, string | number>;
export function designer(
  host: HTMLElement,
  format: HTMLSelectElement,
  direction: () => string,
  order: string,
  accounts: () => { label: string; id: string }[],
  generate: (f: FormData) => Promise<Response>,
  send: (id: string, text: string) => Promise<boolean>,
  useStyle: (s: string) => void,
) {
  host.innerHTML = `<div class="cf-wrap"><div class="cf-stage"><div class="cf-example"><img alt="风格样张，不绑定角色"><p>画风示意 · 不作为人物参考</p></div><details><summary>可选 · 查看三维比例草模</summary><div class="cf-view"><p>调整参数后生成三维草模</p></div>
    <div class="ly-row"><button data-id="face">面部</button><button data-id="full">全身</button><a hidden download="character.glb">下载 GLB</a></div>
    <small>拖动旋转 · 滚轮缩放　/　仅核对比例，与成图风格无关</small></details></div>
    <section class="cf-settings"><div class="ly-row"><select data-id="saved" class="ly-select"></select><input class="ly-input" maxlength="35" data-id="name" placeholder="角色名或造型版本"></div>
    <div class="ly-row"><button data-id="save">另存设计</button><button data-id="delete">删除选中版本</button></div>
    <details open><summary>01　面部特征</summary><div class="cf-grid"></div></details>
    <details><summary>02　身材比例</summary><div class="cf-grid"></div></details>
    <label><input type="checkbox" data-id="lock"> 固定脸部和身材，只修改造型</label>
    <details open><summary>03　发型、妆容与服饰</summary><div class="cf-grid"></div></details>
    <label>剧情场景与情绪<input data-id="scene" class="ly-input" maxlength="120" placeholder="例如都市晚宴，听到秘密后回眸"></label>
    <label>生图细节（只影响 Muse 文本）<input class="ly-input" data-id="detail" placeholder="如空气刘海、金色耳环、牛仔外套" maxlength="160"></label>
    <button class="ly-btn" data-id="build">生成角色方案和生图指令</button>
    <small>只提交所选比例与造型参数，不上传照片。仅主动保存的设计保留在本机。</small>
    </section></div>
    <p class="cf-status" role="status"></p>
    <section class="cf-prompt" hidden><h3>制作角色参考图</h3><div class="ly-row"><select class="ly-select" data-id="shot"></select><select class="ly-select" data-id="account"></select></div>
    <textarea rows="5" class="ly-textarea"></textarea><div class="ly-row"><button class="ly-btn" data-id="send">发送生图文字到 Muse</button><button data-id="use">将造型用于视频复刻</button></div>
    <small>只发送上方文字。换装和补角度时请在 Muse 附上已确认的主图。生成后在下方导入主图、侧照和全身照，保存到本机角色库。</small></section>`;
  const get = (k: string) =>
    host.querySelector<HTMLInputElement>('[data-id="' + k + '"]')!;
  const sel = (k: string) =>
    host.querySelector<HTMLSelectElement>('[data-id="' + k + '"]')!;
  const view = host.querySelector<HTMLElement>(".cf-view")!,
    link = host.querySelector("a")!,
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
  field(2, "outfit", "衣着", ["休闲套装", "连衣裙", "长袖套装"]);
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
  const storage = "ly-design-v1-" + order;
  type Entry = {
    mode?: string;
    scene?: string;
    name: string;
    spec: Spec;
    detail: string;
  };
  const list = (): Entry[] => JSON.parse(localStorage.getItem(storage) || "[]");
  function refresh(i = -1) {
    const saved = sel("saved");
    saved.replaceChildren(new Option("新建设计", "-1"));
    list().forEach((x, j) =>
      saved.add(
        new Option(
          (x.mode === "drama" ? "漫剧 · " : "真人 · ") + x.name,
          String(j),
        ),
      ),
    );
    saved.value = String(i);
  }
  refresh();
  sel("saved").onchange = () => {
    const entry = list()[Number(sel("saved").value)];
    get("scene").value = entry?.scene || "";
    if (entry && format.value !== (entry.mode || "photo")) {
      format.value = entry.mode || "photo";
      format.dispatchEvent(new Event("change"));
    }
    get("name").value = entry?.name || "";
    get("detail").value = entry?.detail || "";
    for (const [key, v] of Object.entries(fields)) {
      v.value = String(entry?.spec[key] ?? defaults[key]);
      v.dispatchEvent(new Event("input"));
    }
    get("lock").checked = !!entry;
    lock();
    invalidate();
  };
  get("save").onclick = () => {
    const name = get("name").value.trim();
    if (!name) return status("先填写名称，再另存为独立版本。");
    const entries = list();
    entries.push({
      name,
      mode: format.value,
      scene: get("scene").value,
      spec: read(),
      detail: get("detail").value,
    });
    try {
      localStorage.setItem(storage, JSON.stringify(entries));
      refresh(entries.length - 1);
      status("设计参数已在本机另存，未覆盖旧版本。");
    } catch {
      status("本机存储不足，未保存。");
    }
  };
  get("delete").onclick = () => {
    const i = Number(sel("saved").value);
    if (i < 0 || !confirm("删除选中的本机设计？")) return;
    const all = list();
    all.splice(i, 1);
    localStorage.setItem(storage, JSON.stringify(all));
    refresh();
    sel("saved").dispatchEvent(new Event("change"));
  };
  let renderer: T.WebGLRenderer | undefined,
    controls: OrbitControls | undefined,
    object: T.Group | undefined,
    linkUrl = "",
    seq = 0,
    scale = 1;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.01, 30);
  const light = new T.DirectionalLight(0xfff4e5, 1.86);
  light.position.set(3, 5, 5);
  scene.add(light, new T.HemisphereLight(0xfffaff, 0xffece2, 1.9));
  const draw = () => renderer?.render(scene, camera);
  const resize = new ResizeObserver(() => {
    if (!renderer || !view.clientWidth || !view.clientHeight) return;
    camera.aspect = view.clientWidth / view.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(view.clientWidth, view.clientHeight);
    draw();
  });
  function focus(face: boolean) {
    if (!controls) return;
    const y = (face ? 1.56 : 0.87) * scale;
    camera.position.set(0, y, (face ? 0.68 : 3.55) * scale);
    controls.target.set(0, y, 0);
    controls.update();
    draw();
  }
  function drop() {
    if (object) {
      scene.remove(object);
      object.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      object = undefined;
    }
    URL.revokeObjectURL(linkUrl);
    link.hidden = true;
    draw();
  }
  function invalidate() {
    seq++;
    drop();
    prompt.hidden = true;
    status("参数已修改，请更新草模。");
  }
  Object.values(fields).forEach((x) => x.addEventListener("input", invalidate));
  get("face").onclick = () => focus(true);
  get("full").onclick = () => focus(false);
  const cleanup = new MutationObserver(() => {
    if (!host.isConnected) {
      seq++;
      cleanup.disconnect();
      resize.disconnect();
      controls?.dispose();
      drop();
      renderer?.dispose();
    }
  });
  cleanup.observe(document.body, { subtree: true, childList: true });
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
  let style = "",
    base = "";
  const styling = () => style + get("detail").value.trim();
  function update() {
    task.value =
      direction() +
      shots[Number(sel("shot").value)] +
      "。" +
      (sel("shot").value === "0"
        ? ""
        : "严格沿用我在本次对话确认的角色参考照，保持五官、肤色与身材比例，缺少主图先等待上传。") +
      base +
      styling() +
      "。" +
      (get("scene").value.trim() ||
        (format.value === "drama"
          ? "竖屏9:16，人物特写，眼神有明确落点，侧逆光勾勒发丝，景深分离人物与环境。"
          : "自然柔光，简洁中性背景。")) +
      "单人单幅，无文字。";
  }
  const example = host.querySelector<HTMLImageElement>(".cf-example img")!;
  example.src = sample;
  function switchStyle() {
    example.style.objectPosition =
      format.value === "drama" ? "right center" : "left center";
    update();
  }
  host.addEventListener("stylechange", switchStyle);
  switchStyle();
  get("scene").oninput = update;
  sel("shot").onchange = update;
  get("detail").oninput = update;
  get("build").onclick = async () => {
    const id = ++seq;
    get("build").disabled = true;
    const spec = read(),
      f = new FormData();
    f.append("design", JSON.stringify(spec));
    f.append("consent", "yes");
    f.append("rid", crypto.randomUUID());
    status("正在生成三维草模…");
    try {
      const result = await (await generate(f)).json();
      if (id !== seq || !host.isConnected) return;
      drop();
      base = result.identity;
      style = result.style;
      update();
      prompt.hidden = false;
      const bin = Uint8Array.from(atob(result.model), (x) => x.charCodeAt(0));
      linkUrl = URL.createObjectURL(
        new Blob([bin], { type: "model/gltf-binary" }),
      );
      link.href = linkUrl;
      link.hidden = false;
      const gltf = await new GLTFLoader().parseAsync(bin.buffer, "");
      if (id !== seq || !host.isConnected) return;
      if (!renderer) {
        renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        view.replaceChildren(renderer.domElement);
        resize.observe(view);
        controls = new OrbitControls(camera, renderer.domElement);
        controls.enablePan = false;
        controls.minDistance = 0.35;
        controls.maxDistance = 7;
        controls.addEventListener("change", draw);
      }
      object = gltf.scene;
      object.traverse((n) => {
        if (n instanceof T.Mesh) {
          n.material.metalness = 0;
          n.material.roughness = 0.82;
          n.geometry.computeVertexNormals();
        }
      });
      scene.add(object);
      scale = Number(spec.height) / 170;
      focus(false);
      status("角色方案已完成。下方可发送定妆图指令，实际生成由 Muse 执行。");
    } catch (e) {
      if (seq === id)
        status(
          !link.hidden
            ? "模型已生成，当前设备无法显示三维预览，可下载 GLB。"
            : String(e),
        );
    } finally {
      get("build").disabled = false;
    }
  };
  get("use").onclick = () => useStyle(styling());
  get("send").onclick = async () => {
    const acc = accounts().find((a) => a.id === sel("account").value);
    if (!acc) return status("请先选择 Muse 账号");
    if (!confirm("仅向 " + acc.label + " 发送当前生图文字？")) return;
    get("send").disabled = true;
    try {
      status(
        (await send(acc.id, task.value))
          ? "已发送文字，生成状态请在 Muse 核对。"
          : "未确认发送，请核对所选账号。",
      );
    } catch (e) {
      status(String(e));
    } finally {
      get("send").disabled = false;
    }
  };
}
