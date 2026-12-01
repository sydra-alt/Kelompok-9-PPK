import { StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';
import type { StyleProp, TextInputProps, TextProps, TextStyle } from 'react-native';

import { AppFonts } from '@/constants/app-theme';

const fontFamilies: Record<string, string> = {
  '100': AppFonts.regular,
  '200': AppFonts.extraLight,
  '300': AppFonts.light,
  '400': AppFonts.regular,
  '500': AppFonts.medium,
  '600': AppFonts.semiBold,
  '700': AppFonts.bold,
  '800': AppFonts.extraBold,
  '900': AppFonts.extraBold,
  normal: AppFonts.regular,
  bold: AppFonts.bold,
};

function fontForStyle(style: StyleProp<TextStyle>) {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  return fontFamilies[String(weight ?? '400')] ?? AppFonts.regular;
}

export function AppText({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[style, { fontFamily: fontForStyle(style) }]} />;
}

export function AppTextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={[style, { fontFamily: fontForStyle(style) }]} />;
}
