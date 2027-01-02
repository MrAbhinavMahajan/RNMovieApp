// The touch feedback of the app, by what it means and not by how it feels:
// the engine of each platform maps a meaning to its own pattern.
export type Haptic = 'selection' | 'success' | 'warning' | 'error';

type HapticEngine = (event: Haptic) => void;

let engine: HapticEngine | undefined;
let isOn = true;

// The app has no feedback until it sets an engine.
export const setHapticEngine = (value: HapticEngine | undefined): void => {
  engine = value;
};

// The setting of the user. The setting of the OS is the work of the engine.
export const setHapticsOn = (value: boolean): void => {
  isOn = value;
};

export const haptic = (event: Haptic): void => {
  if (isOn) {
    engine?.(event);
  }
};
