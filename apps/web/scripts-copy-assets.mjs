// Copies Monaco and MediaPipe WASM into /public so nothing loads from a CDN (runs after npm install).
import fs from 'node:fs';
const cp = (a, b) => fs.existsSync(a) && fs.cpSync(a, b, { recursive: true });
cp('node_modules/monaco-editor/min/vs', 'public/monaco/vs');
cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe/wasm');
console.log('static assets copied');
