import {StyleSheet} from 'react-native';
import {fpx, hpx, vpx} from '@libraries/responsive-pixels';
import {FONTS} from '@constants/Fonts';
import {COLORS} from '@constants/Colors';
import {STD_HORIZONTAL_SPACING, STD_SCREEN_COLOR} from '@constants/Styles';

export const styles = StyleSheet.create({
  headerView: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: vpx(16),
    justifyContent: 'space-between',
    backgroundColor: STD_SCREEN_COLOR,
    zIndex: 1,
  },
  headerViewTransparent: {
    backgroundColor: COLORS.transparent,
  },
  headerViewSafePadding: {
    paddingHorizontal: STD_HORIZONTAL_SPACING,
  },
  headerViewFloating: {
    position: 'absolute',
  },
  headerInfoView: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: STD_HORIZONTAL_SPACING,
  },
  headerInfoViewLeft: {
    alignItems: 'flex-start',
  },
  headerTitle: {
    marginLeft: hpx(8),
    fontFamily: FONTS.SemiBold,
    fontSize: fpx(18),
    color: COLORS.fullBlack,
  },
  headerDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: COLORS.fullBlack,
  },
  gradientView: {
    position: 'absolute',
    zIndex: -1,
    bottom: 0,
  },
});
