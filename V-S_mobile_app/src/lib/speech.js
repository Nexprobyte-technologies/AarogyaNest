import * as Speech from 'expo-speech';

/**
 * Speak text with the device's text-to-speech engine in the requested locale.
 * Handlers mirror expo-speech callbacks so screens can update play/stop state.
 */
export function speakText(text, language = 'en-IN', handlers = {}) {
  const value = String(text || '').trim();
  if (!value) return;
  Speech.stop().catch(() => {});
  try {
    Speech.speak(value, {
      language,
      pitch: 1.0,
      rate: 0.9,
      onStart: () => handlers.onStart?.(),
      onDone: () => handlers.onDone?.(),
      onStopped: () => handlers.onStopped?.(),
      onError: () => handlers.onError?.(),
    });
  } catch {
    handlers.onError?.();
  }
}

export function stopSpeaking() {
  try {
    Speech.stop().catch(() => {});
  } catch {
    /* ignore */
  }
}
