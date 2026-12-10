// Install on a clean Playwright page before navigation. Captures Chromium's master
// bus during actual UI actions, including rests and effects, without changing gain.
import { writeFile } from 'node:fs/promises';

export async function installAudioRecorder(page) {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    let recorder, stream, chunks = [];
    AudioNode.prototype.connect = function (destination, ...args) {
      const result = connect.call(this, destination, ...args);
      if (destination === this.context.destination && !recorder) {
        stream = this.context.createMediaStreamDestination();
        connect.call(this, stream);
        recorder = new MediaRecorder(stream.stream, {mimeType:'audio/webm;codecs=opus', audioBitsPerSecond:96000});
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.start(1000);
      }
      return result;
    };
    window.finishBellRecording = async () => {
      if (!recorder) throw Error('Game has not opened an audio output');
      const stopped = new Promise(resolve => recorder.addEventListener('stop', resolve, {once:true}));
      recorder.stop(); await stopped;
      const blob = new Blob(chunks, {type:recorder.mimeType});
      return new Promise(resolve => {const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
    };
  });
}
export async function saveAudioRecording(page, path) {
  const base64 = await page.evaluate(() => window.finishBellRecording());
  await writeFile(path, Buffer.from(base64, 'base64'));
}
