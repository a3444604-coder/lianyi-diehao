import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
const out = 'public/vision'
mkdirSync(out, {recursive:true})
const model = out + '/face.task'
const verify = path => createHash('sha256').update(readFileSync(path)).digest('hex') === '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
if (!existsSync(model) || !verify(model)) {
  execFileSync('curl',['-fLSs','--max-time','120','--retry','2','-o',model+'.tmp','https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'],{stdio:'inherit'})
  if (!verify(model+'.tmp')) throw Error('Face model checksum mismatch')
  renameSync(model+'.tmp',model)
}
cpSync('node_modules/@mediapipe/tasks-vision/wasm',out,{recursive:true})
