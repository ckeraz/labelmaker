"use client";

import { useSettings } from "@/state/settingsStore";

/**
 * Short synthesized cues for scanner work, where people watch the box rather
 * than the screen. Off unless enabled in Settings. Generated with WebAudio so
 * there are no sound files to ship.
 */
export type Cue = "scan-ok" | "scan-error" | "printed" | "print-error";

const CUES: Record<Cue, ReadonlyArray<{ freq: number; ms: number; gapMs?: number }>> = {
  "scan-ok": [{ freq: 1320, ms: 70 }],
  "scan-error": [{ freq: 220, ms: 160, gapMs: 70 }, { freq: 196, ms: 220 }],
  printed: [{ freq: 880, ms: 80, gapMs: 30 }, { freq: 1175, ms: 110 }],
  "print-error": [{ freq: 220, ms: 300 }],
};

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context ??= new Ctor();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** Play a cue if sounds are on. Never throws; silence is always an acceptable outcome. */
export function playCue(cue: Cue, force = false): void {
  if (!force && !useSettings.getState().settings.sounds) return;
  const ctx = audio();
  if (!ctx) return;
  let t = ctx.currentTime;
  for (const tone of CUES[cue]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = tone.freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + tone.ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + tone.ms / 1000 + 0.02);
    t += (tone.ms + (tone.gapMs ?? 0)) / 1000;
  }
}
