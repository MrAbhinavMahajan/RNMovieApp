import {useColorScheme, useWindowDimensions} from 'react-native';
import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {getZustandStateStorage} from '@shared/lib/storage';
import {ThemeMode, themeColors, themeElevation, typographyFor} from './themes';

export type ThemePreference = ThemeMode | 'system';

interface ThemeStore {
  mode: ThemePreference;
  setMode: (mode: ThemePreference) => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    set => ({
      mode: 'system',
      setMode: mode => set({mode}),
    }),
    {
      name: 'theme-store',
      storage: createJSONStorage(() => getZustandStateStorage()),
    },
  ),
);

// 'system' follows the light or dark setting of the device.
export const resolveMode = (
  preference: ThemePreference,
  scheme: string | null | undefined,
): ThemeMode => {
  if (preference !== 'system') {
    return preference;
  }
  return scheme === 'dark' ? 'dark-cinema' : 'light-editorial';
};

export const useTheme = () => {
  const preference = useThemeStore(state => state.mode);
  const mode = resolveMode(preference, useColorScheme());
  const {width, height} = useWindowDimensions();
  return {
    mode,
    preference,
    isDark: mode !== 'light-editorial',
    colors: themeColors[mode],
    elevation: themeElevation[mode],
    typography: typographyFor(width, height),
  };
};
