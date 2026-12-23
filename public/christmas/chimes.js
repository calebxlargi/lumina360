// “Silent Night” by Franz Xaver Gruber, arranged for bell piano.
// No downloads or audio before a user gesture.
(() => {
  'use strict';
  let context, piano, bass, jingle, room, current;
  let enabled = false;
  let revision = 0;

  // Synthesize each instrument once. A few slightly detuned overtones
  // soften the attack and give sustained notes a little movement.
  function instrument(seconds, attack, partials) {
    const rate = 24000;
    const sound = context.createBuffer(1, seconds * rate, rate);
    const data = sound.getChannelData(0);
    for (const [frequency, volume, decay] of partials) {
      const step = frequency * Math.PI * 2 / rate;
      const falloff = Math.exp(-decay / rate);
      let amplitude = volume;
      for (let i = 0; i < data.length; i++) {
        data[i] += amplitude * Math.sin(i * step);
        amplitude *= falloff;
      }
    }
    for (let i = 0; i < data.length; i++) {
      data[i] *= Math.min(1, i / (attack * rate), (data.length - i) / 2400);
    }
    return sound;
  }

  function prepare() {
    piano = instrument(2.7, .011, [
      [392, .59, 2.1], [392.65, .12, 2.6], [784, .2, 3.2],
      [785.6, .1, 3.5], [1178, .1, 7], [2105, .09, 18]
    ]);
    bass = instrument(2.1, .025, [
      [130.81, .56, 2.9], [261.67, .32, 3.6], [392.75, .16, 5.5], [524, .03, 8]
    ]);
    jingle = instrument(.45, .003, [
      [2440, .26, 21], [2503, .24, 24], [3562, .28, 19],
      [4611, .18, 28], [6177, .21, 36]
    ]);
    room = context.createBuffer(2, Math.floor(context.sampleRate * 1.1), context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = room.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      }
    }
  }

  function reset() {
    revision++;
    if (!current) return;
    const { output, voices } = current;
    clearInterval(current.timer);
    const now = context.currentTime;
    output.gain.setTargetAtTime(0, now, .009);
    for (const voice of voices) voice.stop(now + .06);
    current = null;
  }

  function makePlayer() {
    const input = context.createGain();
    const output = context.createGain();
    const space = context.createConvolver();
    const wet = context.createGain();
    space.buffer = room;
    wet.gain.value = .34;
    input.connect(space).connect(wet).connect(output);
    input.connect(output).connect(context.destination);
    const voices = new Set();
    current = { output, voices };
    return (sample, time, semitones, volume, pan = 0, sustain = 3) => {
      const voice = context.createBufferSource();
      const amp = context.createGain();
      const position = context.createStereoPanner();
      voice.buffer = sample;
      voice.playbackRate.value = 2 ** (semitones / 12);
      amp.gain.value = volume;
      amp.gain.setTargetAtTime(0, time + sustain, .06);
      position.pan.value = pan;
      voice.connect(amp).connect(position).connect(input);
      voices.add(voice);
      voice.onended = () => voices.delete(voice);
      voice.start(time);
    };
  }

  async function enable() {
    if (enabled && context.state === 'running') return true;
    const request = ++revision;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        prepare();
      }
      await context.resume();
      if (request !== revision) return false;
      enabled = true;
      return true;
    } catch {
      if (request === revision) enabled = false;
      return false;
    }
  }

  function disable() {
    enabled = false;
    reset();
  }

  // Each row holds the melody (MIDI pitch, duration) and broken chord.
  // A dotted quarter lasts six units. The last line slows into silence.
  const verse = [
    [[67,3, 69,1, 67,2, 64,6],       [48,55,60,52,55,60]],
    [[67,3, 69,1, 67,2, 64,6],       [48,55,64,52,55,60]],
    [[74,4, 74,2, 71,6],             [43,50,55,53,55,62]],
    [[72,4, 72,2, 67,6],             [48,55,64,48,55,60]],
    [[69,4, 69,2, 72,3, 71,1, 69,2], [41,48,57,53,57,60]],
    [[67,3, 69,1, 67,2, 64,6],       [48,55,60,52,55,60]],
    [[69,4, 69,2, 72,3, 71,1, 69,2], [53,57,60,50,53,57]],
    [[67,3, 69,1, 67,2, 64,6],       [48,55,60,52,55,60]],
    [[74,4, 74,2, 77,3, 74,1, 71,2], [43,50,55,53,55,62]],
    [[72,6, 76,6],                   [48,55,64,52,55,60]],
    [[72,2, 67,2, 64,2, 67,3, 65,1, 62,2], [48,55,60,43,50,59]],
    [[60,12],                        [48,55,64]]
  ];

  function playBar(play, bar, start) {
    const [melody, chord] = verse[bar];
    const unit = bar >= 10 ? .265 : .235;
    let beat = 0;
    for (let i = 0; i < melody.length; i += 2) {
      const pitch = melody[i] - 67;
      const duration = melody[i + 1];
      const level = beat === 0 ? .19 : duration < 2 ? .12 : .16;
      play(piano, start + beat * unit + .035, pitch, level, .09, duration * unit - .06);
      beat += duration;
    }
    chord.forEach((midi, i) => {
      const level = [.14, .08, .065, .105, .066, .055][i];
      play(bass, start + i * 2 * unit, midi - 48, level, -.16);
    });
    // Shimmer on alternate downbeats, then let the cadence ring out.
    if (bar % 2 === 0 && bar < 10) {
      play(jingle, start, -2, .021, -.4);
      play(jingle, start + .064, 1, .036, .25);
      play(jingle, start + .11, 0, .015, -.18);
      play(piano, start + .16, melody[0] - 55, .036, .35);
    }
    if (bar === 11) play(piano, start + 1.5, 5, .042, .24);
    return unit * 12;
  }

  function syncVisibility() {
    if (!current) return;
    const action = document.hidden ? context.suspend() : context.resume();
    action.catch(() => {});
  }
  document.addEventListener('visibilitychange', syncVisibility);

  function reveal() {
    if (!enabled) return;
    reset();
    const play = makePlayer();
    syncVisibility();
    let bar = 0;
    let next = context.currentTime + .025;
    // Keep only the next few seconds queued, timed by the audio clock.
    function schedule() {
      const now = context.currentTime;
      if (next < now) next = now + .025;
      while (next < now + 3) {
        next += playBar(play, bar, next);
        bar = (bar + 1) % verse.length;
        if (bar === 0) next += 2.8;
      }
    }
    schedule();
    current.timer = setInterval(schedule, 1000);
  }

  window.chimes = { enable, disable, reveal, reset };
})();
