import {Easing} from 'react-native';

// The times, curves and distances of each animation of the app. An
// animation changes a transform or an opacity only, on the native thread.

// 'quick' is for a small change in place, such as a number. 'emphasis' is
// for the one moment of a flow that the user must see, such as a ticket.
export const duration = {
  fast: 120,
  quick: 200,
  base: 300,
  slow: 320,
  emphasis: 450,
};

export const easing = {
  enter: Easing.out(Easing.cubic),
  exit: Easing.in(Easing.cubic),
  // For a move between two places on screen.
  standard: Easing.inOut(Easing.cubic),
};

// 'press' is a control under the finger. 'gentle' is content that finds
// its place. 'snap' is an element that returns after a gesture.
export const spring = {
  press: {stiffness: 300, damping: 20, mass: 1},
  gentle: {stiffness: 180, damping: 24, mass: 1},
  snap: {stiffness: 420, damping: 32, mass: 1},
};

// How far an element moves when it comes in, and how high a button that
// asks for attention goes.
export const distance = {enter: 25, bounce: 15};

// 'pressed' is a small control, such as an icon. 'pressedSoft' is a wide
// control, such as a button: the same change would move its edges too far.
export const scale = {pressed: 0.9, pressedSoft: 0.97, gone: 0.8};

// The wait between two items of a list that come in one after the other.
// The items after `max` come in with it.
export const stagger = {step: 40, max: 8};

// A skeleton goes between full and `low` opacity while its content loads.
export const pulse = {duration: 800, low: 0.5};
