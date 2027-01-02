import * as T from "three";
import type { surface } from "./photoSurface";
import type { Params } from "./liveModel";
type Sheet = ReturnType<typeof surface>;
function sample(sheet: Sheet) {
  const c = sheet.canvas,
    w = c.width,
    h = c.height,
    p = sheet.fit!.points;
  const pixels = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const row = (v: number) => Math.max(0, Math.min(h - 1, Math.round(v * h)));
  const at = (x: number, y: number) =>
    4 * (y * w + Math.max(0, Math.min(w - 1, Math.round(x))));
  function runs(y: number) {
    const result: number[][] = [];
    for (let x = 0; x < w; ) {
      if (pixels[at(x, y) + 3] < 130) {
        x++;
        continue;
      }
      const start = x++;
      while (x < w && pixels[at(x, y) + 3] >= 130) x++;
      if (x - start >= w * 0.008) result.push([start, x - 1]);
    }
    return result;
  }
  const color = (x: number, y: number) => {
    const i = at(x, row(y));
    return new T.Color().setRGB(
      pixels[i] / 255,
      pixels[i + 1] / 255,
      pixels[i + 2] / 255,
      T.SRGBColorSpace,
    );
  };
  const anchors =
    p.length === 33
      ? [
          0,
          p[0].y / h,
          (p[11].y + p[12].y) / (2 * h),
          (p[23].y + p[24].y) / (2 * h),
          (p[25].y + p[26].y) / (2 * h),
          (p[27].y + p[28].y) / (2 * h),
          1,
        ]
      : [];
  return { p, w, h, color, runs, row, anchors };
}
// Cross sections follow the actual segmentation rather than a fixed mannequin.
// Surfaces stop at the silhouette. There is no reliable back texture.
export function volume(sheets: Map<string, Sheet>) {
  const front = sheets.get("body");
  if (front?.fit?.points.length !== 33) return;
  const ref = sample(front),
    base = front.base;
  const side = (key: string) => {
    const s = sheets.get(key);
    return s?.fit?.points.length === 33 ? sample(s) : undefined;
  };
  const sides = [side("right"), side("left")];
  const portrait = sheets.get("face");
  const face =
    portrait?.fit && portrait.fit.points.length > 300
      ? sample(portrait)
      : undefined;
  const verts: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const steps = 36;
  const srcPos = front.mesh.geometry.getAttribute("position");
  const coords: {
    i: number;
    u: number;
    v: number;
    x: number;
    y: number;
    z: number;
    chest: number;
    seat: number;
    waist: number;
    leg: number;
    calf: number;
    arm: number;
    head: number;
  }[] = [];
  let prev: { x: number; size: number; id: number }[] = [];
  const bump = (x: number) => Math.exp(-x * x);
  const [, eye, shoulder, hip, knee, foot] = ref.anchors;
  const faceH = Math.max(0.06, (shoulder - eye) * 1.25);
  for (let j = 0; j <= 320; j++) {
    const v = j / 320;
    const spans = ref.runs(ref.row(v)).flatMap(([a, b]) => {
      if (v <= hip + 0.032 || v > foot + 0.05) return [[a, b]];
      const cut = (ref.p[23].x + ref.p[24].x) / 2;
      return a < cut - 3 && b > cut + 3
        ? [
            [a, Math.floor(cut)],
            [Math.floor(cut) + 1, b],
          ]
        : [[a, b]];
    });
    const next: typeof prev = [];
    const profiles = sides.map((s) => {
      if (!s) return;
      const i = Math.max(
        1,
        ref.anchors.findIndex((a) => a >= v),
      );
      const t =
        (v - ref.anchors[i - 1]) /
        Math.max(0.001, ref.anchors[i] - ref.anchors[i - 1]);
      const y = T.MathUtils.lerp(s.anchors[i - 1], s.anchors[i], t);
      const region = s
        .runs(s.row(y))
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
      return region ? { s, y, region } : undefined;
    });
    for (const [lo, hi] of spans) {
      const mid = (hi + lo) / 2,
        r = (hi - lo) / 2;
      const id = verts.length / 3;
      const previous = prev.find(
        (a) =>
          Math.abs(a.x - mid) < Math.min(a.size, r) * 0.95 &&
          Math.max(a.size, r) < Math.min(a.size, r) * 1.85,
      );
      next.push({ x: mid, size: r, id });
      const limb =
        spans.length > 1 && Math.abs(mid - ref.w * 0.5) > 0.09 * ref.h;
      const q = (v - shoulder) / Math.max(0.12, hip - shoulder);
      const skull = v < shoulder - 0.018;
      const depth = skull ? 0.94 : limb || v > hip + 0.09 ? 1 : 0.67;
      const profileWidths = profiles.flatMap((s) =>
        s ? [(s.region[1] - s.region[0]) / s.s.h] : [],
      );
      const factor =
        profileWidths.length && !limb && v < hip
          ? T.MathUtils.clamp(
              ((profileWidths.reduce((a, b) => a + b) / profileWidths.length) *
                ref.h) /
                (2 * r),
              0.7,
              1.18,
            )
          : 1;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps - 0.5) * Math.PI,
          si = Math.sin(a),
          co = Math.cos(a);
        const x = mid + si * r * 0.97,
          u = x / ref.w;
        const z = (r / ref.h) * co * depth * factor;
        const c = ref.color(x, v);
        const profile = profiles[si > 0 ? 1 : 0];
        if (profile && !limb && v < hip + 0.035) {
          const [l, h] = profile.region;
          const sx = T.MathUtils.lerp(
            l,
            h,
            0.5 + 0.47 * Math.sin(a - Math.sign(si) * 0.78),
          );
          c.lerp(
            profile.s.color(sx, profile.y),
            T.MathUtils.smoothstep(Math.abs(a), 0.5, 1.45),
          );
        }
        if (face && skull) {
          const fx = (face.p[33].x + face.p[263].x) / 2;
          const fy = (face.p[33].y + face.p[263].y) / 2;
          const scale = face.p[152].y - face.p[10].y;
          const ny = (v - eye) / faceH + 0.16;
          const sx = fx + si * scale * 0.49,
            sy = fy + ny * scale;
          if (sx >= 0 && sx < face.w && sy > 0 && sy < face.h)
            c.lerp(
              face.color(sx, sy / face.h),
              1 -
                T.MathUtils.smoothstep(
                  Math.hypot(si, (ny - 0.06) * 1.63),
                  0.65,
                  1,
                ),
            );
        }
        verts.push((u - 0.5) * front.aspect, 0.5 - v, z);
        colors.push(c.r, c.g, c.b);
        uv.push(u, 1 - v);
        const col = Math.min(111, Math.floor(u * 112)),
          row = Math.min(151, Math.floor(v * 152));
        coords.push({
          i: row * 113 + col,
          u: u * 112 - col,
          v: v * 152 - row,
          x: u,
          y: v,
          z,
          chest: bump((q - 0.29) * 5),
          seat: bump(q - 1) * bump((q - 1) * 5),
          waist: bump((q - 0.68) * 5),
          leg: bump((v - (hip + knee) / 2) * 14),
          calf: bump((v - (foot + knee) / 2) * 15),
          arm: limb ? bump((q - 0.55) * 1.7) : 0,
          head: skull ? bump(si * 5) * bump((v - eye) * 45) : 0,
        });
        if (previous && i) {
          const m = previous.id + i,
            b = id + i;
          indices.push(m - 1, b - 1, b, m - 1, b, m);
        }
      }
    }
    // Stitch each overlapping interval when a limb separates from the torso.
    for (const a of prev)
      for (const b of next) {
        if (
          Math.abs(a.x - b.x) < Math.min(a.size, b.size) * 0.95 &&
          Math.max(a.size, b.size) < Math.min(a.size, b.size) * 1.85
        )
          continue;
        const lo = Math.max(a.x - a.size, b.x - b.size),
          hi = Math.min(a.x + a.size, b.x + b.size);
        if (hi <= lo) continue;
        const ix = (r: typeof a, x: number) =>
          r.id +
          Math.round(
            steps *
              (0.5 +
                Math.asin(T.MathUtils.clamp((x - r.x) / r.size, -1, 1)) /
                  Math.PI),
          );
        let ai = ix(a, lo),
          bi = ix(b, lo);
        for (let l = 1; l <= steps * 2; l++) {
          const x = lo + ((hi - lo) * l) / (steps * 2),
            aj = ix(a, x),
            bj = ix(b, x);
          if (ai !== aj) indices.push(ai, bi, aj);
          if (bi !== bj) indices.push(aj, bi, bj);
          ai = aj;
          bi = bj;
        }
      }
    prev = next;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.name = "Photo hull · visible surfaces";
  const pos = g.getAttribute("position"),
    shade = g.getAttribute("color");
  const tones = front.mesh.geometry.getAttribute("color") as T.BufferAttribute;
  let revision = -1;
  function update(spec: Params) {
    const ratio = (k: string) => Number(spec[k]) / Number(base[k] || 100) - 1;
    const chest = ratio("chest"),
      waist = ratio("waistSize"),
      seat = ratio("seat"),
      leg = ratio("thigh"),
      calf = ratio("calf"),
      arm = ratio("arm"),
      nose = ratio("nose");
    for (let j = 0; j < coords.length; j++) {
      const p = coords[j],
        a = srcPos.array,
        i = p.i * 3;
      if (revision !== tones.version)
        shade.setXYZ(
          j,
          colors[j * 3] * tones.getX(p.i),
          colors[j * 3 + 1] * tones.getY(p.i),
          colors[j * 3 + 2] * tones.getZ(p.i),
        );
      const at = (k: number) =>
        (a[i + k] * (1 - p.u) + a[i + 3 + k] * p.u) * (1 - p.v) +
        (a[i + 339 + k] * (1 - p.u) + a[i + 342 + k] * p.u) * p.v;
      pos.setXYZ(
        j,
        at(0),
        at(1),
        p.z *
          (1 +
            p.chest * chest +
            p.waist * waist +
            p.seat * seat +
            p.leg * leg +
            p.calf * calf +
            p.arm * arm) +
          p.head * 0.012 * (1 + nose),
      );
    }
    if (revision !== tones.version) {
      revision = tones.version;
      shade.needsUpdate = true;
    }
    pos.needsUpdate = true;
    g.computeBoundingSphere();
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.material.dispose();
      g.dispose();
    },
  };
}
