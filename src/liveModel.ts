import { volume } from "./volume";
import { surface as photoMesh } from "./photoSurface";
import { bodyFit } from "./bodyFit";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
export type Params = Record<string, string | number>;
type Pt = { x: number; y: number; z: number };
export type Fit = { points: Pt[]; params: Params };
let engine:
  | Promise<import("@mediapipe/tasks-vision").FaceLandmarker>
  | undefined;
async function detector() {
  const { FaceLandmarker, FilesetResolver } = await import(
    "@mediapipe/tasks-vision"
  );
  return FaceLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(
      new URL("/vision", location.href).href,
    ),
    {
      baseOptions: {
        modelAssetPath: new URL("/vision/face.task", location.href).href,
        delegate: "CPU",
      },
      numFaces: 2,
    },
  );
}
export async function decode(file: Blob) {
  const img = new Image(),
    src = URL.createObjectURL(file);
  try {
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas"),
      s = Math.min(1, 1200 / Math.max(img.width, img.height));
    c.width = img.width * s;
    c.height = img.height * s;
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(src);
  }
}
export async function fit(c: HTMLCanvasElement, body = false): Promise<Fit> {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  function color(x: number, y: number) {
    const pixels = ctx.getImageData(
      Math.max(0, Math.min(c.width - 9, x - 4)),
      Math.max(0, Math.min(c.height - 9, y - 4)),
      9,
      9,
    ).data;
    return (
      "#" +
      [0, 1, 2]
        .map((i) =>
          Array.from(pixels.filter((_, j) => j % 4 === i))
            .sort((a, b) => a - b)[40]
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  if (body) return bodyFit(c, color);
  engine ??= detector().catch((e) => {
    engine = undefined;
    throw e;
  });
  const faces = (await engine).detect(c).faceLandmarks;
  if (faces.length !== 1) {
    throw Error("请选清晰、无遮挡的单人正脸照");
  }
  const p = faces[0].map((q) => ({
    x: q.x * c.width,
    y: q.y * c.height,
    z: q.z * c.width,
  }));
  const dist = (a: number, b: number) =>
      Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y),
    w = dist(234, 454),
    h = dist(10, 152);
  const ratio = (v: number, n: number) => Math.round((v / n) * 100);
  const hairColor = [-0.4, -0.22, 0, 0.22, 0.4]
      .flatMap((q) =>
        [0.09, 0.19, 0.27].map((t) => color(p[10].x + q * w, p[10].y - h * t)),
      )
      .sort()[2],
    skin = color(p[205].x, p[205].y);
  const near = (x: number, y: number) =>
    Math.abs(
      parseInt(color(x, y).slice(1, 3), 16) -
        parseInt(hairColor.slice(1, 3), 16),
    ) < 36;
  const locks = [-1, 1].map(
    (s) =>
      [0, 0.25, 0.54].filter((t) =>
        near(p[1].x + s * w * 0.59, p[152].y + h * t),
      ).length,
  );
  return {
    points: p,
    params: {
      jaw: ratio(dist(172, 397) / w, 0.91),
      eyes: ratio(dist(33, 263) / w, 0.68),
      nose: ratio(Math.abs(p[1].z - p[168].z) / w, 0.16),
      mouth: ratio(dist(61, 291) / w, 0.36),
      length: ratio(h / w, 1.25),
      skin,
      hairColor,
      hair:
        Math.max(...locks) > 1
          ? "长发"
          : Math.max(...locks)
            ? "齐肩发"
            : "短发",
    },
  };
}
export function live(view: HTMLElement) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  view.replaceChildren(renderer.domElement);
  const scene = new T.Scene(),
    model = new T.Group(),
    camera = new T.PerspectiveCamera(32, 1, 0.1, 2000);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enablePan = false;
  orbit.minDistance = 38;
  orbit.maxDistance = 630;
  const sun = new T.DirectionalLight(0xffebda, 2);
  sun.position.set(3, 4, 6);
  scene.add(model, sun, new T.HemisphereLight(0xffffff, 0xe8d4cc, 1.7));
  const sphere = new T.SphereGeometry(1, 32, 24);
  const meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  let index = 0,
    drama = false,
    texture: T.CanvasTexture | undefined,
    base: Fit | undefined;
  const patch = new T.PlaneGeometry(1, 1, 48, 56);
  const multiCamera = camera.clone(),
    size = new T.Vector2();
  const photos = new Map<string, ReturnType<typeof photoMesh>>();
  const pc = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  pc.position.z = 3;
  let hull: ReturnType<typeof volume>,
    inspect = false,
    rotation = 0,
    drag: number | undefined,
    needsBuild = false;
  let selected = "face";
  const pane = renderer.domElement;
  pane.addEventListener("pointerdown", (e) => {
    if (inspect) {
      drag = e.clientX;
      pane.setPointerCapture(e.pointerId);
    }
  });
  pane.addEventListener("pointermove", (e) => {
    if (inspect && drag !== undefined) {
      rotation = T.MathUtils.clamp(
        rotation + (e.clientX - drag) * 0.009,
        -1.14,
        1.14,
      );
      drag = e.clientX;
      draw();
    }
  });
  pane.addEventListener("lostpointercapture", () => {
    drag = undefined;
  });
  function inspect3D() {
    if (!hull) return;
    grid = false;
    inspect = true;
    rotation = 0.27;
    draw();
  }
  function setImage(
    key: string,
    c?: HTMLCanvasElement,
    info?: Fit,
    params?: Params,
  ) {
    inspect = false;
    needsBuild = true;
    hull?.dispose();
    hull = undefined;
    photos.get(key)?.dispose();
    photos.delete(key);
    if (c && params) photos.set(key, photoMesh(c, info, params));
    orbit.enabled = photos.size === 0;
  }
  let grid = false;
  const draw = () => {
    if (photos.size) {
      renderer.getSize(size);
      if (inspect && hull && size.x && size.y) {
        pc.top = 0.57;
        pc.bottom = -0.57;
        pc.left = (-0.57 * size.x) / size.y;
        pc.right = -pc.left;
        pc.updateProjectionMatrix();
        hull.mesh.rotation.y = rotation;
        renderer.render(hull.mesh, pc);
        hull.mesh.rotation.y = 0;
        return;
      }
      const w = size.x / (grid ? 2 : 1),
        h = size.y / (grid ? 2 : 1);
      if (!w || !h) return;
      renderer.clear();
      renderer.setScissorTest(true);
      const list = grid
        ? ["face", "body", "left", "right"]
        : [photos.has(selected) ? selected : photos.keys().next().value!];
      list.forEach((k, i) => {
        const item = photos.get(k);
        if (!item) return;
        const x = (i % 2) * w,
          y = grid && i < 2 ? h : 0;
        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, y, w, h);
        const half = 0.54 * Math.max(1, (item.aspect * h) / w);
        pc.top = half;
        pc.bottom = -half;
        pc.left = (-half * w) / h;
        pc.right = -pc.left;
        pc.updateProjectionMatrix();
        renderer.render(item.mesh, pc);
      });
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, size.x, size.y);
      return;
    }
    if (orbit.enabled) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getSize(size);
    const w = Math.floor(size.x / 2),
      h = Math.floor(size.y / 2);
    if (w <= 0 || h <= 0) return;
    multiCamera.aspect = w / h;
    multiCamera.updateProjectionMatrix();
    renderer.clear();
    renderer.setScissorTest(true);
    [0, 0, 0.95, -0.95].forEach((angle, i) => {
      const x = (i % 2) * w,
        y = i < 2 ? h : 0;
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      const r = i === 0 ? 85 : 395,
        cy = i === 0 ? 155 * model.scale.y : 89;
      multiCamera.position.set(Math.sin(angle) * r, cy, Math.cos(angle) * r);
      multiCamera.lookAt(0, cy, 0);
      renderer.render(scene, multiCamera);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
  };
  function multi() {
    inspect = false;
    grid = true;
    orbit.enabled = false;
    draw();
  }
  orbit.addEventListener("change", draw);
  function focus(close: boolean, angle = 0) {
    inspect = false;
    grid = false;
    selected = close
      ? "face"
      : angle > 0
        ? "left"
        : angle < 0
          ? "right"
          : "body";
    if (photos.size) {
      draw();
      return;
    }
    orbit.enabled = true;
    const y = close ? 155 * model.scale.y : 89;
    const r = close ? 78 : 385;
    camera.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    orbit.target.set(0, y, 0);
    orbit.update();
    draw();
  }
  const resize = new ResizeObserver(() => {
    if (view.clientWidth && view.clientHeight) {
      renderer.setSize(view.clientWidth, view.clientHeight);
      camera.aspect = view.clientWidth / view.clientHeight;
      camera.updateProjectionMatrix();
      draw();
    }
  });
  resize.observe(view);
  focus(false);
  function part(
    color: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    rot = 0,
    g: T.BufferGeometry = sphere,
  ) {
    let m = meshes[index++];
    if (!m) {
      m = new T.Mesh(g, new T.MeshStandardMaterial());
      meshes.push(m);
      model.add(m);
    }
    m.visible = true;
    m.geometry = g;
    m.position.set(x, y, z);
    m.scale.set(a, b, c);
    m.rotation.set(0, 0, rot);
    const mat = m.material;
    mat.color.set(color);
    mat.roughness = drama ? 0.42 : 0.85;
    const map = g === patch ? texture! : null;
    if (mat.map !== map) {
      mat.map = map;
      mat.needsUpdate = true;
    }
    mat.alphaTest = 0.15;
    return m;
  }
  function photo(img?: HTMLCanvasElement, fit?: Fit) {
    texture?.dispose();
    texture = undefined;
    base = fit;
    if (!img || !fit) return;
    const p = fit.points,
      mid = (p[33].x + p[263].x) / 2,
      w = Math.abs(p[454].x - p[234].x),
      h = p[152].y - p[10].y;
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 480;
    const ctx = c.getContext("2d")!;
    ctx.beginPath();
    ctx.ellipse(192, 240, 189, 238, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(192, 224);
    ctx.scale(347 / w, 412 / h);
    ctx.rotate(-Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x));
    ctx.drawImage(img, -mid, -(p[33].y + p[263].y) / 2);
    texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
  }
  // Smooth elliptical cross-sections share a fixed vertex buffer between edits.
  function surface() {
    const g = new T.PlaneGeometry(1, 1, 40, 40);
    const pos = g.attributes.position;
    return {
      g,
      shape: (rows: number[][]) => {
        const curve = new T.CatmullRomCurve3(
          rows.map(([y, w, z]) => new T.Vector3(y, w, z)),
        );
        const point = new T.Vector3();
        for (let j = 0; j <= 40; j++) {
          curve.getPoint(j / 40, point);
          for (let i = 0; i <= 40; i++) {
            const a = (i * Math.PI) / 20;
            pos.setXYZ(
              j * 41 + i,
              Math.sin(a) * point.y,
              point.x,
              Math.cos(a) * point.z,
            );
          }
        }
        pos.needsUpdate = true;
        g.computeVertexNormals();
        g.computeBoundingSphere();
        return g;
      },
    };
  }
  const torso = surface(),
    lower = surface(),
    sleeve = surface(),
    skirtMesh = surface();
  function update(d: Params, comic: boolean) {
    for (const item of photos.values()) item.update(d);
    if (needsBuild) {
      needsBuild = false;
      hull = volume(photos);
    }
    hull?.update(d);
    if (photos.size) {
      draw();
      return;
    }
    drama = comic;
    index = 0;
    const v = (key: string) => Number(d[key]) / 100,
      s = (key: string) => String(d[key]),
      skin = s("skin"),
      hair = s("hairColor"),
      cloth = s("cloth"),
      suit = d.outfit === "西装",
      skirt = d.outfit === "连衣裙",
      male = d.presentation === "男性";
    const shoulder = 16 * v("shoulder") * (male ? 1.12 : 1),
      hip = 13 * v("hip"),
      waist = 11 * v("waist") * Math.sqrt(v("waistSize")),
      leg = 80 * v("leg"),
      jaw = v("jaw"),
      fl = v("length");
    const lip =
      d.makeup === "玫瑰妆"
        ? "#a42143"
        : d.makeup === "暖桃妆"
          ? "#df7157"
          : "#b57568";
    model.scale.setScalar(Number(d.height) / 170);
    sun.color.set(drama ? 0xffce99 : 0xfff7ec);
    sun.intensity = drama ? 2.8 : 1.8;
    sun.position.x = drama ? -6 : 3;
    view.style.background = drama
      ? "radial-gradient(ellipse at 20% 18%,#895c48,#192438 75%)"
      : "radial-gradient(#c7ced2,#516578)";
    const seat = (hip + 3) * Math.sqrt(v("seat")),
      bust = (shoulder - 1) * Math.sqrt(v("chest")),
      depth = 10 * v("chest");
    part(
      cloth,
      0,
      0,
      0,
      1,
      1,
      1,
      0,
      torso.shape([
        [141, 0.1, 0.1],
        [140, 6, 6],
        [137, shoulder, 7],
        [132, shoulder + 1, 8],
        [124, bust, depth],
        [117, bust * 0.94, depth * 0.92],
        [108, waist, 8 * v("waistSize")],
        [leg + 13, seat * 0.94, 9 * v("seat")],
        [leg + 7, seat, 10 * v("seat")],
        [leg + 3, seat * 0.96, 9.8 * v("seat")],
        [leg + 2, 0.1, 0.1],
      ]),
    );
    if (skirt)
      part(
        cloth,
        0,
        0,
        0,
        1,
        1,
        1,
        0,
        skirtMesh.shape([
          [108, waist + 0.2, 8.2 * v("waistSize")],
          [leg + 9, seat + 1, 11 * v("seat")],
          [leg - 7, seat + 5, 13],
          [leg - 20, seat + 8, 15],
          [leg - 20.1, 0.1, 0.1],
        ]),
      );
    part(skin, 0, 144, 0, 4.8, 9, 5);
    if (suit) part("#f7f5ef", 0, 130, depth * 0.88, 5, 10, 1);
    const t = v("thigh"),
      c = v("calf"),
      arm = v("arm");
    const legShape = lower.shape([
      [leg + 6, 0.1, 0.1],
      [leg + 4, 6 * t, 7 * t],
      [leg - 4, 7.4 * t, 8 * t],
      [leg * 0.75, 6.8 * t, 7 * t],
      [leg * 0.52, 4.6 * Math.sqrt(t), 5],
      [leg * 0.35, 5.2 * c, 5.8 * c],
      [12, 3.3 * c, 3.7 * c],
      [4, 3, 3],
      [3, 0.1, 0.1],
    ]);
    const armShape = sleeve.shape([
      [24, 0.1, 0.1],
      [21, 4.4 * arm, 4.6 * arm],
      [18, 4.6 * arm, 4.8 * arm],
      [1, 3.4 * arm, 3.5 * arm],
      [-6, 3.7 * arm, 3.9 * arm],
      [-27, 2.4 * arm, 2.4 * arm],
      [-28, 0.1, 0.1],
    ]);
    for (const side of [-1, 1]) {
      const x = side * shoulder;
      part(
        skirt ? skin : "#343945",
        side * hip * 0.56,
        0,
        0,
        1,
        1,
        1,
        0,
        legShape,
      );
      part("#ece9e4", side * hip * 0.56, 4, 3, 5, 4, 10);
      part(
        d.outfit === "休闲套装" || skirt ? skin : cloth,
        x + side * 6,
        108,
        0,
        1,
        1,
        1,
        side * 0.19,
        armShape,
      );
      part(
        cloth,
        x + side * 1.2,
        129,
        0,
        5.85 * arm,
        10.5,
        6.25 * arm,
        side * 0.19,
      );
      part(skin, x + side * 12, 76, 0, 2.8, 6.6, 2.4, side * 0.15);
      if (suit)
        part("#272f43", side * 4, 129, depth * 0.95, 1.9, 11, 1, -side * 0.37);
    }
    const head = (
      col: string,
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      c: number,
      r = 0,
    ) => part(col, x, 156 + (y - 156) * fl, z, a, b * fl, c, r);
    head(skin, 0, 157, -1, 8.9, 11.5, 8.6);
    head(skin, 0, 151, -0.1, 7.6 * jaw, 6.9, 8);
    head(hair, 0, 162, -3, 9.75, 9.5, 11.6);
    if (d.hair === "高丸子头") head(hair, 0, 171, -4, 5.8, 5.5, 5.8);
    for (const i of [-1, 1]) {
      head(hair, i * 5.1, 165.8, 5.1, 5.7, 2.1, 3, -i * 0.53);
      const len = d.hair === "长发" ? 20 : d.hair === "齐肩发" ? 11 : 4;
      head(hair, i * 8.3, 162 - len, -1.3, 2.4, len + 1, 5.6);
      if (!texture) {
        const ex = i * 3.48 * v("eyes");
        head("#fff5e9", ex, 156.5, 6.9, 1.95, comic ? 1.25 : 0.96, 1);
        head("#392a27", ex, 156.5, 7.8, 0.82, comic ? 1.05 : 0.88, 0.32);
        head("#ffffff", ex - 0.23, 156.8, 8.1, 0.18, 0.18, 0.1);
        head(hair, ex, 159, 7.1, 2, 0.31, 0.53, -i * 0.09);
      }
    }
    if (texture && base) {
      const diff = (k: string) => v(k) - Number(base!.params[k]) / 100;
      const pos = patch.attributes.position,
        uv = patch.attributes.uv;
      for (let j = 0; j < pos.count; j++) {
        const x = uv.getX(j) * 2 - 1,
          y = uv.getY(j) * 2 - 1;
        const g = (a: number, b: number, r: number) =>
          Math.exp(-((Math.abs(x) - a) ** 2 + (y - b) ** 2) / r);
        const dx =
          x *
            (1 +
              diff("jaw") * Math.max(0, -y) * 1.65 +
              diff("mouth") * g(0.14, -0.53, 0.06)) +
          Math.sign(x) * diff("eyes") * 0.46 * g(0.38, 0.04, 0.065);
        const bump = g(0, -0.19, 0.035);
        pos.setXYZ(
          j,
          dx * 9,
          y * 11.8 * fl + diff("nose") * bump * 3,
          Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 6 + v("nose") * bump * 2,
        );
      }
      pos.needsUpdate = true;
      patch.computeVertexNormals();
      const tint = new T.Color(skin),
        orig = new T.Color(String(base.params.skin));
      const m = part("#ffffff", 0, 156, 3, 1, 1, 1, 0, patch);
      m.material.color.setRGB(
        tint.r / Math.max(0.04, orig.r),
        tint.g / Math.max(0.04, orig.g),
        tint.b / Math.max(0.04, orig.b),
      );
      if (d.makeup !== "素颜")
        head(lip, 0, 149.8, 8.35, 2.15 * v("mouth"), 0.53, 0.36);
    } else {
      head(skin, 0, 154, 7.65, 1, 1.94, v("nose") * 1.55);
      head(lip, 0, 150, 7.98, 2.22 * v("mouth"), 0.51, 0.45);
    }
    for (let i = index; i < meshes.length; i++) meshes[i].visible = false;
    if (orbit.target.y > 120) {
      const y = 155 * model.scale.y;
      camera.position.y += y - orbit.target.y;
      orbit.target.y = y;
      orbit.update();
      draw();
    } else draw();
  }
  function dispose() {
    hull?.dispose();
    for (const item of photos.values()) item.dispose();
    resize.disconnect();
    orbit.dispose();
    renderer.dispose();
    sphere.dispose();
    for (const surface of [torso, lower, sleeve, skirtMesh])
      surface.g.dispose();
    patch.dispose();
    texture?.dispose();
    meshes.forEach((m) => m.material.dispose());
  }
  return {
    get hasVolume() {
      return !!hull;
    },
    inspect3D,
    get model() {
      return (
        hull?.mesh ??
        photos.get(selected)?.mesh ??
        photos.values().next().value?.mesh ??
        model
      );
    },
    setImage,
    update,
    focus,
    multi,
    photo,
    dispose,
    canvas: renderer.domElement,
  };
}
