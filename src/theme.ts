/** The "My window" look. */
export const colors = {
  ink: '#1F3530',
  muted: '#4A6059',
  background: '#EDF2EF',
  surface: '#FFFFFF',
  green: '#2C5A49',
  clay: '#8E4227',
  lamp: '#F8E8C4',
  lampText: '#5A4B2A',
  line: '#C5D2CC',
  border: '#6E857C',
  white: '#FFFFFF',
} as const;

export const fonts = {
  heading: 'TiroBangla_400Regular',
  body: 'HindSiliguri_400Regular',
  medium: 'HindSiliguri_500Medium',
  strong: 'HindSiliguri_600SemiBold',
} as const;

/** The Hindi partner of each font above. */
export const hindiFonts = {
  [fonts.heading]: 'TiroDevanagariHindi_400Regular',
  [fonts.body]: 'Hind_400Regular',
  [fonts.medium]: 'Hind_500Medium',
  [fonts.strong]: 'Hind_600SemiBold',
} as const;

/** Phone-width column, so the web version stays readable on a computer. */
export const MAX_WIDTH = 480;
