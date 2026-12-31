import {Dimensions, PixelRatio} from 'react-native';

// The sizes in the design are for a window of this size.
const BASE_WIDTH = 375;
const BASE_HEIGHT = 835;
// A tablet must not show text at twice the design size.
const MAX_FONT_SCALE = 1.3;

export const fontScale = (width: number, height: number): number =>
  Math.min(Math.max(width / BASE_WIDTH, height / BASE_HEIGHT), MAX_FONT_SCALE);

export const fpx = (pixels: number): number => {
  const {width, height} = Dimensions.get('window');
  return PixelRatio.roundToNearestPixel(fontScale(width, height) * pixels);
};
