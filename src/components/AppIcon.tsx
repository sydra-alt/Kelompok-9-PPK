import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';
import { StyleSheet, View, useWindowDimensions, type ColorValue, type ViewStyle } from 'react-native';

/** Shared Google Material Symbols vocabulary with SF Symbols equivalents on iOS. */
const ICONS = {
  home: ['house.fill', 'home'],
  notifications: ['bell.fill', 'notifications'],
  schedule: ['calendar', 'calendar_month'],
  calendar: ['calendar', 'calendar_month'],
  time: ['clock.fill', 'schedule'],
  location: ['mappin.and.ellipse', 'location_on'],
  location_on: ['mappin.and.ellipse', 'location_on'],
  school: ['building.2.fill', 'school'],
  class: ['tag.fill', 'label'],
  book: ['book.fill', 'menu_book'],
  topic: ['text.book.closed.fill', 'topic'],
  person: ['person.fill', 'person'],
  group: ['person.2.fill', 'group'],
  assistant: ['person.crop.rectangle.stack.fill', 'support_agent'],
  upload: ['tray.and.arrow.up', 'upload'],
  search: ['magnifyingglass', 'search'],
  map: ['map.fill', 'map'],
  receipt: ['receipt.fill', 'receipt_long'],
  history: ['clock.arrow.circlepath', 'history'],
  checklist: ['checklist', 'assignment'],
  qr: ['qrcode', 'qr_code_2'],
  close: ['xmark', 'close'],
  delete: ['trash', 'delete'],
  warning: ['exclamationmark.triangle.fill', 'warning'],
  error: ['xmark.octagon.fill', 'error'],
  success: ['checkmark.circle.fill', 'check_circle'],
  info: ['info.circle.fill', 'info'],
  lock: ['lock.fill', 'lock'],
  pending: ['hourglass', 'hourglass_top'],
  permission: ['note.text', 'edit_note'],
  connection: ['wifi', 'wifi'],
  robot: ['sparkles', 'smart_toy'],
  settings: ['gearshape.fill', 'settings'],
  folder: ['folder.fill', 'folder'],
  inbox: ['tray.fill', 'inbox'],
  add: ['plus', 'add'],
  remove: ['minus', 'remove'],
  edit: ['pencil', 'edit'],
  logout: ['rectangle.portrait.and.arrow.right', 'logout'],
  login: ['arrow.right', 'login'],
  eye: ['eye.fill', 'visibility'],
  eyeOff: ['eye.slash.fill', 'visibility_off'],
  flashOn: ['bolt.fill', 'flash_on'],
  flashOff: ['bolt.slash.fill', 'flash_off'],
  refresh: ['arrow.clockwise', 'refresh'],
  arrowRight: ['chevron.right', 'chevron_right'],
  arrowLeft: ['chevron.left', 'chevron_left'],
  swap: ['arrow.left.arrow.right', 'swap_horiz'],
  check: ['checkmark', 'check'],
} as const satisfies Record<string, readonly [SFSymbol, string]>;

export type AppIconName = keyof typeof ICONS;

const LEGACY_NAMES: Record<string, keyof typeof ICONS> = {
  '🗓️': 'schedule', '📅': 'calendar', '⏰': 'time', '◷': 'time', '📍': 'location',
  '🏫': 'school', '🏷️': 'class', '🎓': 'person', '🧑‍🏫': 'assistant', '🔎': 'search',
  '🔍': 'search', '🗺️': 'map', '📋': 'checklist', '🧾': 'receipt', '📝': 'permission',
  '🔒': 'lock', '⌛': 'pending', '⚠️': 'warning', '✅': 'success', '❌': 'error',
  '⛔': 'error', 'ℹ️': 'info', '📡': 'connection', '🤖': 'robot', '⚙️': 'settings',
  '🗂️': 'folder', '📭': 'inbox', '🗑️': 'delete', '✓': 'check', '✕': 'close', '▦': 'qr',
  '⏱': 'time', '…': 'pending', '🟢': 'success',
};

interface AppIconProps {
  name: keyof typeof ICONS | string;
  size?: number;
  color: ColorValue;
  style?: ViewStyle;
}

function getResponsiveIconSize(baseSize: number, width: number): number {
  if (width < 360) return Math.max(12, Math.round(baseSize * 0.9));
  if (width >= 600) return Math.round(baseSize * 1.12);
  return baseSize;
}

export function AppIcon({ name, size = 20, color, style }: AppIconProps) {
  const { width } = useWindowDimensions();
  const responsiveSize = getResponsiveIconSize(size, width);
  const key = (name in ICONS ? name : LEGACY_NAMES[name]) as keyof typeof ICONS | undefined;
  if (!key) return <View style={[styles.iconBox, { width: responsiveSize, height: responsiveSize }, style]} />;
  const [ios, material] = ICONS[key];
  return (
    <View style={[styles.iconBox, { width: responsiveSize, height: responsiveSize }, style]}>
      <SymbolView
        name={{ ios, android: material as never, web: material as never }}
        size={responsiveSize}
        tintColor={color}
      />
    </View>
  );
}

const styles = StyleSheet.create({ iconBox: { alignItems: 'center', justifyContent: 'center' } });
