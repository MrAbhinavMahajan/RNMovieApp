import {Easing} from 'react-native';

// The times, curves and distances of each animation of the app. An
// animation changes a transform or an opacity only, on the native thread.

export const duration = {fast: 120, base: 300, slow: 320};

export const easing = {
  enter: Easing.out(Easing.cubic),
  exit: Easing.in(Easing.cubic),
};

export const spring = {press: {stiffness: 300, damping: 20, mass: 1}};

// How far an element moves when it comes in, and how high a button that
// asks for attention goes.
export const distance = {enter: 25, bounce: 15};

export const scale = {pressed: 0.9, gone: 0.8};
