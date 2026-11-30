class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._targetChunkSize = 2048;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;

    const channelData = input[0];
    let sumSq = 0;
    for (let i = 0; i < channelData.length; i++) {
      const sample = channelData[i];
      sumSq += sample * sample;
      this._buffer.push(sample);
    }

    if (this._buffer.length >= this._targetChunkSize) {
      const floatChunk = new Float32Array(this._buffer.splice(0, this._buffer.length));
      const rms = Math.sqrt(sumSq / channelData.length);
      this.port.postMessage({ pcm: floatChunk, rms }, [floatChunk.buffer]);
    }

    return true;
  }
}

registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
