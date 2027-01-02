import * as T from "three";
import type { Fit, Params } from "./liveModel";
// One depth surface per calibrated photograph. No geometry is inferred behind the subject.
export function surface(
  c: HTMLCanvasElement,
  fit: Fit | undefined,
  spec: Params,
) {
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const aspect = c.width / c.height;
  const g = new T.PlaneGeometry(aspect, 1, 112, 152);
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      map,
      vertexColors: true,
      side: T.DoubleSide,
      alphaTest: 0.3,
    }),
  );
  const pos = g.attributes.position,
    uv = g.attributes.uv;
  const shades = new T.BufferAttribute(
    new Float32Array(pos.count * 3).fill(1),
    3,
  );
  g.setAttribute("color", shades);
  let palette = "";
  const p = fit?.points || [],
    face = p.length > 300,
    body = p.length === 33;
  const x = (i: number) => p[i].x / c.width,
    y = (i: number) => p[i].y / c.height;
  const eye = face ? (y(33) + y(263)) / 2 : body ? y(0) : 0.29;
  const cx = face ? (x(33) + x(263)) / 2 : body ? x(0) : 0.5;
  const fw = face ? Math.abs(x(454) - x(234)) : body ? 0.115 / aspect : 0.31;
  const fh = face ? Math.abs(y(10) - y(152)) : body ? 0.113 : 0.3;
  const shoulder = body ? (y(11) + y(12)) / 2 : eye + fh * 0.95;
  const hip = body ? (y(23) + y(24)) / 2 : shoulder + fh * 2.65;
  const knee = body ? (y(25) + y(26)) / 2 : hip + fh * 2;
  const unit = Math.max(0.1, hip - shoulder);
  const center = body ? (x(23) + x(24)) / 2 : cx;
  const span = body ? Math.max(0.12, Math.abs(x(11) - x(12))) : fw * 2.25;
  const base = { ...spec, ...fit?.params };
  for (const k of ["cloth", "skin", "hairColor"]) base[k] = spec[k];
  const gaussian = (a: number) => Math.exp(-a * a);
  const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  const rows = Array.from({ length: pos.count }, (_, i) => {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    const a = (u - cx) / fw,
      b = (v - eye) / fh,
      q = (v - shoulder) / unit,
      l = (u - center) / span;
    const delta = (u - center) * gaussian(l * 1.8);
    const left = l < 0;
    const limb = (i: number, j: number) =>
      body
        ? x(i + (left ? 1 : 0)) +
          (x(j + (left ? 1 : 0)) - x(i + (left ? 1 : 0))) *
            Math.max(0, Math.min(1, (v - y(i)) / (y(j) - y(i) || 1)))
        : center + Math.sign(l) * span * (i === 11 ? 0.61 : 0.21);
    const leg = limb(v < knee ? 23 : 25, v < knee ? 25 : 27);
    const arm = limb(11, 13);
    const radial = (z: number, r: number) =>
      (u - z) * gaussian((u - z) / (r * span));
    const skull = gaussian(a * 2) * gaussian(b * 1.6),
      nose = gaussian(a * 7) * gaussian((b - 0.18) * 8);
    const offset =
      4 *
      (Math.min(c.height - 1, Math.floor(v * c.height)) * c.width +
        Math.min(c.width - 1, Math.floor(u * c.width)));
    const hair =
      (b < -0.17 || Math.abs(a) > 0.35) &&
      b > -0.93 &&
      b < 0.87 &&
      Math.abs(a) < 0.83 &&
      pixels[offset] + pixels[offset + 1] + pixels[offset + 2] < 310;
    const region = hair
      ? "hairColor"
      : q > -0.07 && q < 1.18 && Math.abs(l) < 0.5
        ? "cloth"
        : skull > 0.45
          ? "skin"
          : "";
    return {
      region,
      u,
      v,
      a,
      b,
      skull,
      nose,
      depth:
        0.12 * fw * skull +
        0.07 * fw * nose +
        0.12 * span * gaussian(l * 2) * gaussian((q - 0.6) * 1.3),
      jaw: (u - cx) * gaussian(a * 1.7) * gaussian((b - 0.4) * 4),
      eyes:
        Math.sign(a) *
        fw *
        0.22 *
        gaussian((Math.abs(a) - 0.21) * 6) *
        gaussian(b * 7),
      mouth: (u - cx) * gaussian(a * 4) * gaussian((b - 0.34) * 10),
      chest: delta * gaussian((q - 0.29) * 5),
      waist: delta * gaussian((q - 0.68) * 5),
      seat: delta * gaussian((q - 1) * 5),
      shoulder: (u - center) * gaussian(l * 1.55) * gaussian(q * 5),
      arm: radial(arm, 0.19) * gaussian((q - 0.54) * 1.65),
      thigh: radial(leg, 0.25) * gaussian((q - 1.48) * 2.4),
      calf: radial(leg, 0.19) * gaussian((q - 2.34) * 2.5),
      stretch: Math.max(0, Math.min(v - hip, unit * 1.85)),
    };
  });
  function update(d: Params) {
    const r = (k: string) => Number(d[k]) / Number(base[k] || 100) - 1;
    const jaw = r("jaw"),
      eyes = r("eyes"),
      nose = r("nose"),
      mouth = r("mouth"),
      length = r("length"),
      chest = r("chest"),
      waist = r("waistSize") + r("waist"),
      seat = r("seat") + r("hip"),
      arm = r("arm"),
      thigh = r("thigh"),
      calf = r("calf"),
      height = r("height"),
      leg = r("leg"),
      sh = r("shoulder");
    const next = [d.hairColor, d.cloth, d.skin].join();
    if (palette !== next) {
      palette = next;
      const tones: Record<string, T.Color> = {};
      for (const k of ["hairColor", "cloth", "skin"]) {
        const old = new T.Color(String(base[k])),
          n = new T.Color(String(d[k]));
        const scale = (x: number, y: number) =>
          T.MathUtils.clamp((x + 0.05) / (y + 0.05), 0.08, 8);
        tones[k] = new T.Color(
          scale(n.r, old.r),
          scale(n.g, old.g),
          scale(n.b, old.b),
        );
      }
      rows.forEach((o, i) => {
        if (o.region) {
          const t = tones[o.region];
          shades.setXYZ(i, t.r, t.g, t.b);
        }
      });
      shades.needsUpdate = true;
    }
    rows.forEach((o, i) => {
      const dx =
        o.jaw * jaw +
        o.eyes * eyes +
        o.mouth * mouth +
        o.shoulder * sh +
        o.chest * chest +
        o.waist * waist +
        o.seat * seat +
        o.arm * arm +
        o.thigh * thigh +
        o.calf * calf;
      const dy =
        o.b * fh * length * o.skull +
        o.nose * fh * nose * 0.16 +
        o.stretch * leg;
      pos.setXYZ(
        i,
        (o.u + dx - 0.5) * aspect,
        (0.5 - o.v - dy) * (body ? 1 + height : 1),
        aspect *
          (o.depth +
            o.nose * fw * nose * 0.08 +
            Math.abs(o.chest) * chest * 0.4),
      );
    });
    pos.needsUpdate = true;
    g.computeBoundingSphere();
  }
  return {
    mesh,
    aspect,
    canvas: c,
    fit,
    base,
    update,
    dispose() {
      map.dispose();
      mesh.material.dispose();
      g.dispose();
    },
  };
}
