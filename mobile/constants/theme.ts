export const palette = {
  light: { background: '#f5f7f7', surface: '#ffffff', surfaceAlt: '#eef3f2', text: '#13252b', muted: '#63777b', border: '#dce6e4', primary: '#0f766e', primaryDark: '#115e59', primarySoft: '#d9f1ed', success: '#15803d', successSoft: '#dcfce7', warning: '#b45309', warningSoft: '#fef3c7', danger: '#b91c1c', dangerSoft: '#fee2e2', shadow: '#0b2520' },
  dark: { background: '#101a1c', surface: '#172426', surfaceAlt: '#213235', text: '#eff7f5', muted: '#9eb3b0', border: '#304547', primary: '#5eead4', primaryDark: '#2dd4bf', primarySoft: '#173d3a', success: '#4ade80', successSoft: '#173b28', warning: '#fbbf24', warningSoft: '#45361c', danger: '#f87171', dangerSoft: '#472526', shadow: '#000000' },
} as const;
export type ThemeColors = { [Key in keyof typeof palette.light]: string };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
