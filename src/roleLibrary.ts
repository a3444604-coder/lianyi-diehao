// Opt-in storage, scoped to an order. No bearer secrets or original videos.
type Role = { name: string; notes: string; pictures: [string, File][] };
export async function roleLibrary(
  host: HTMLElement,
  order: string,
  files: Map<string, File>,
  load: (photo: string, file?: File) => void,
) {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("ly-pro-roles", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("profiles");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const read = () =>
    new Promise<Role[]>((ok, no) => {
      const r = db.transaction("profiles").objectStore("profiles").get(order);
      r.onsuccess = () => ok(r.result ?? []);
      r.onerror = () => no(r.error);
    });
  let roles = await read();
  if (!host.isConnected) {
    db.close();
    return;
  }
  host.innerHTML = `<summary>本机角色库与拍摄笔记</summary><p>仅在主动保存后，在本机此应用中保留角色照片与笔记。共用设备请勿保存。不会保存视频或自动套用角色。</p>
  <div class="ly-row"><select class="ly-select"></select><input class="ly-input" placeholder="角色名称" maxlength="50"></div>
  <textarea class="ly-textarea" rows="2" maxlength="1000" placeholder="记录核验过的角度、光线、时长、参考图组合或失败原因"></textarea>
  <div class="ly-row"><button class="ly-btn">保存当前角色</button><button class="ly-btn ghost">删除选中</button><button class="ly-btn ghost">清空本订单角色库</button></div><p role="status"></p>`;
  const name = host.querySelector("input")!,
    notes = host.querySelector("textarea")!,
    select = host.querySelector("select")!;
  const msg = host.querySelector<HTMLElement>("[role=status]")!;
  const buttons = host.querySelectorAll("button");
  const keys = ["face.jpg", "left.jpg", "right.jpg", "body.jpg"];
  function refresh(index: number) {
    select.replaceChildren(new Option("新角色", "-1"));
    roles.forEach((v, i) => select.add(new Option(v.name, String(i))));
    select.value = String(index);
  }
  refresh(-1);
  select.onchange = () => {
    const role = roles[Number(select.value)];
    name.value = role?.name || "";
    notes.value = role?.notes || "";
    const map = new Map(role?.pictures);
    for (const k of keys) load(k, map.get(k));
    load("look.jpg");
    load("raw.mp4");
    msg.textContent = "已清除旧定妆图与成片。请核对当前原片、造型和场景。";
  };
  buttons.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        const index = Number(select.value);
        let next = [...roles],
          target = -1;
        if (!i) {
          if (!files.has("face.jpg") || !name.value.trim()) {
            msg.textContent = "请先选择主图并填写角色名称";
            return;
          }
          target = index < 0 ? roles.length : index;
          if (index >= 0 && !confirm("确定替换选中的本机角色和笔记？")) return;
          next[target] = {
            name: name.value.trim(),
            notes: notes.value,
            pictures: keys
              .filter((k) => files.has(k))
              .map((k) => [k, files.get(k)!]),
          };
        } else {
          if (i === 1 && index < 0) {
            msg.textContent = "先选择要删除的角色";
            return;
          }
          if (
            !confirm(
              i === 1 ? "删除本机选中角色？" : "清空当前订单下全部本机角色？",
            )
          )
            return;
          if (i === 1) next.splice(index, 1);
          else next = [];
        }
        const tx = db.transaction("profiles", "readwrite");
        tx.objectStore("profiles").put(next, order);
        tx.onabort = () => (msg.textContent = "未能保存，请检查本机存储空间");
        tx.oncomplete = () => {
          roles = next;
          refresh(target);
          if (i) select.dispatchEvent(new Event("change"));
          msg.textContent = i ? "已删除" : "已保存到本机";
        };
      }),
  );
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      db.close();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
