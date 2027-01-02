import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
} from "node:fs";
const out = "public/vision";
mkdirSync(out, { recursive: true });
const model = out + "/face.task";
const verify = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex") ===
  "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff";
if (!existsSync(model) || !verify(model)) {
  execFileSync(
    "curl",
    [
      "-fLSs",
      "--max-time",
      "120",
      "--retry",
      "2",
      "-o",
      model + ".tmp",
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    ],
    { stdio: "inherit" },
  );
  if (!verify(model + ".tmp")) throw Error("Face model checksum mismatch");
  renameSync(model + ".tmp", model);
}
cpSync("node_modules/@mediapipe/tasks-vision/wasm", out, { recursive: true });
const pose = out + "/pose.task";
const validPose = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex") ===
  "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a";
if (!existsSync(pose) || !validPose(pose)) {
  execFileSync(
    "curl",
    [
      "-fLSs",
      "--max-time",
      "120",
      "--retry",
      "2",
      "-o",
      pose + ".tmp",
      "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    ],
    { stdio: "inherit" },
  );
  if (!validPose(pose + ".tmp")) throw Error("Pose model checksum mismatch");
  renameSync(pose + ".tmp", pose);
}
