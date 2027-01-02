import type { PoseLandmarker } from "@mediapipe/tasks-vision";
let pending: Promise<PoseLandmarker> | undefined;
async function create() {
  const { FilesetResolver, PoseLandmarker } = await import(
    "@mediapipe/tasks-vision"
  );
  return PoseLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(
      new URL("/vision", location.href).href,
    ),
    {
      baseOptions: {
        delegate: "GPU",
        modelAssetPath: new URL("/vision/pose.task", location.href).href,
      },
      numPoses: 2,
      outputSegmentationMasks: true,
    },
  );
}
// Estimate relative silhouette widths only, never absolute measurements.
export async function bodyFit(
  c: HTMLCanvasElement,
  color: (x: number, y: number) => string,
) {
  pending ??= create().catch((e) => {
    pending = undefined;
    throw e;
  });
  const result = (await pending).detect(c);
  try {
    const [p] = result.landmarks,
      m = result.segmentationMasks?.[0];
    if (
      !m ||
      result.landmarks.length !== 1 ||
      [11, 12, 23, 24, 25, 26, 27, 28].some(
        (i) => p[i].visibility < 0.55 || p[i].y >= 1,
      )
    )
      throw Error("请使用单人正面站姿全身图，露出双脚，手臂离开腰部");
    const a = m.getAsFloat32Array(),
      w = m.width,
      h = m.height;
    const pt = (i: number) => [p[i].x * w, p[i].y * h];
    const mix = (x: number[], y: number[], t: number) =>
      x.map((v, i) => v + (y[i] - v) * t);
    const shoulder = mix(pt(11), pt(12), 0.5),
      hip = mix(pt(23), pt(24), 0.5),
      foot = mix(pt(27), pt(28), 0.5);
    const L = hip[1] - shoulder[1],
      legs = foot[1] - hip[1],
      unit = (L + legs) / 130;
    if (
      L < h * 0.13 ||
      legs < h * 0.18 ||
      Math.abs(pt(11)[0] - pt(12)[0]) < 16 * unit
    )
      throw Error("请用清晰正面站姿，避免侧身或坐姿");
    const spec: Record<string, string | number> = {};
    const width = ([x, y]: number[]) => {
      const i = Math.round(x),
        j = Math.round(y);
      if (j < 0 || j >= h || i <= 0 || i >= w || a[j * w + i] < 0.5) return 0;
      let l = i,
        r = i;
      while (l > 0 && a[j * w + l - 1] > 0.5) l--;
      while (r < w - 1 && a[j * w + r + 1] > 0.5) r++;
      return (r - l + 1) / unit;
    };
    function add(key: string, value: number, normal: number) {
      const r = value / normal;
      if (r > 0.55 && r < 1.55) spec[key] = Math.round(100 * r);
    }
    add("shoulder", Math.abs(pt(11)[0] - pt(12)[0]) / unit, 33);
    add("leg", legs / unit, 78);
    add("hip", Math.abs(pt(23)[0] - pt(24)[0]) / unit, 21);
    for (const [key, t, n] of [
      ["chest", 0.28, 33],
      ["waist", 0.66, 27],
      ["waistSize", 0.69, 27],
      ["seat", 1.04, 35],
    ] as const)
      add(key, width(mix(shoulder, hip, t)), n);
    for (const [key, i, t, n] of [
      ["arm", 11, 0.65, 9],
      ["thigh", 23, 0.47, 14],
      ["calf", 25, 0.45, 10],
    ] as const) {
      const widths = [0, 1]
        .map((s) => width(mix(pt(i + s), pt(i + s + 2), t)))
        .filter((x) => x > n * 0.55 && x < n * 1.55);
      if (widths.length)
        add(key, widths.reduce((a, b) => a + b) / widths.length, n);
    }
    const [x, y] = mix(shoulder, hip, 0.42);
    spec.cloth = color((x * c.width) / w, (y * c.height) / h);
    const cut = document.createElement("canvas");
    cut.width = w;
    cut.height = h;
    const ctx = cut.getContext("2d")!;
    ctx.drawImage(c, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < a.length; i++)
      pixels.data[4 * i + 3] =
        255 * Math.max(0, Math.min(1, (a[i] - 0.28) * 2.5));
    ctx.putImageData(pixels, 0, 0);
    const dst = c.getContext("2d")!;
    dst.clearRect(0, 0, c.width, c.height);
    dst.drawImage(cut, 0, 0, c.width, c.height);
    return {
      points: p.map((q) => ({
        x: q.x * c.width,
        y: q.y * c.height,
        z: q.z * c.width,
      })),
      params: spec,
    };
  } finally {
    result.close();
  }
}
