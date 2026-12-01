/**
 * Inline SVG icon set (stroke style, 24x24). Hand-drawn geometric glyphs —
 * no emoji, no external icon fonts or CDNs (offline PWA).
 * All icons inherit `currentColor`.
 */

export type IconName =
  | 'home' | 'activity' | 'pie' | 'wallet' | 'grid' | 'plus' | 'bell' | 'eye' | 'eyeOff'
  | 'arrowDown' | 'arrowUp' | 'piggy' | 'swap' | 'book' | 'receipt' | 'target' | 'chart'
  | 'spark' | 'search' | 'chevronRight' | 'back' | 'check' | 'x' | 'calendar' | 'tag'
  | 'camera' | 'fingerprint' | 'lock' | 'user' | 'settings' | 'trash' | 'edit' | 'phone'
  | 'copy' | 'bank' | 'cash' | 'mobile' | 'card' | 'alert' | 'info' | 'clock' | 'shield'
  | 'food' | 'cart' | 'car' | 'fuel' | 'bolt' | 'house' | 'wifi' | 'heart' | 'bookOpen'
  | 'bag' | 'users' | 'dots' | 'filter' | 'download' | 'upload' | 'key' | 'trend'
  | 'mic' | 'chat' | 'flame' | 'scan' | 'share' | 'image' | 'trophy' | 'play' | 'send'
  | 'megaphone' | 'store' | 'handshake' | 'globe' | 'checkDouble' | 'moon' | 'ball'

const PATHS: Record<IconName, React.ReactNode> = {
  home: (<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></>),
  activity: (<><path d="M4 6h16M4 12h16M4 18h10" /></>),
  pie: (<><path d="M12 3a9 9 0 1 0 9 9h-9V3Z" /><path d="M14.5 2.5A9 9 0 0 1 21.5 9.5h-7v-7Z" /></>),
  wallet: (<><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18" /><circle cx="16.5" cy="14.5" r="1" fill="currentColor" stroke="none" /></>),
  grid: (<><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>),
  plus: (<><path d="M12 5v14M5 12h14" /></>),
  bell: (<><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15L6 16Z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>),
  eye: (<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></>),
  eyeOff: (<><path d="M4 4l16 16" /><path d="M9.9 6.2A9.5 9.5 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6 8.5A16.6 16.6 0 0 0 2.5 12S6 18 12 18a9.6 9.6 0 0 0 3.5-.7" /><path d="M9.5 9.6a3 3 0 0 0 4.9 3.9" /></>),
  arrowDown: (<><path d="M12 4v13M6 12l6 6 6-6" /></>),
  arrowUp: (<><path d="M12 20V7M6 12l6-6 6 6" /></>),
  piggy: (<><path d="M5 11a7 6 0 0 1 13.6-1.5A3 3 0 0 1 21 12.5c0 2.6-2 4.6-4.6 5.3L15.5 20h-3l-.7-1.6H9L8.2 20H5.5L5 17.6C3.8 16.6 3 14.9 3 13.2c0-.8.2-1.5.5-2.2" /><circle cx="16" cy="11" r="0.6" fill="currentColor" stroke="none" /><path d="M9 5.5c1-1 2.5-1.5 4-1.5" /></>),
  swap: (<><path d="M7 4 3.5 7.5 7 11" /><path d="M3.5 7.5H20" /><path d="m17 13 3.5 3.5L17 20" /><path d="M20.5 16.5H4" /></>),
  book: (<><path d="M5 4h13a1 1 0 0 1 1 1v15H6a1 1 0 0 1-1-1V4Z" /><path d="M5 17a1 1 0 0 1 1-1h13" /><path d="M9 8h6" /></>),
  receipt: (<><path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3Z" /><path d="M9 8h6M9 12h6" /></>),
  target: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" /></>),
  chart: (<><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" transform="scale(0.92) translate(1 0)" /></>),
  spark: (<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></>),
  chevronRight: (<><path d="m9 5 7 7-7 7" /></>),
  back: (<><path d="M19 12H5M11 6l-6 6 6 6" /></>),
  check: (<><path d="m4.5 12.5 5 5 10-11" /></>),
  x: (<><path d="M6 6l12 12M18 6 6 18" /></>),
  calendar: (<><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  tag: (<><path d="M3.5 12.5v-9h9L21 12l-8.5 8.5L3.5 12.5Z" /><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none" /></>),
  camera: (<><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" /></>),
  fingerprint: (<><path d="M12 11a3 3 0 0 1 3 3c0 2-.3 3.6-.8 5" /><path d="M9.2 13.2c.1 2.4-.2 4.5-.9 6.3" /><path d="M6.3 10.6A7 7 0 0 1 19 12c0 1.8-.1 3.4-.4 4.9" /><path d="M5 13.5c0 2.9-.4 5.2-1.2 7" /><path d="M12 7.5a5.5 5.5 0 0 1 5.5 5.5c0 2.6-.2 4.9-.7 6.8" /></>),
  lock: (<><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></>),
  settings: (<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>),
  trash: (<><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" /><path d="M10 11v5M14 11v5" /></>),
  edit: (<><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4L16.5 4.5Z" /></>),
  phone: (<><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>),
  copy: (<><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V6" /></>),
  bank: (<><path d="M3 9.5 12 4l9 5.5" /><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20.5h18" /></>),
  cash: (<><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><circle cx="12" cy="12" r="3" /><path d="M6 9.5h.01M18 14.5h.01" strokeWidth="2.6" /></>),
  mobile: (<><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>),
  card: (<><rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="M3 10h18" /></>),
  alert: (<><path d="M12 3.5 22 20H2L12 3.5Z" /><path d="M12 10v4.5M12 17.2h.01" strokeWidth="2.4" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.8h.01" strokeWidth="2.4" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  shield: (<><path d="M12 3l7 2.5V11c0 4.8-3 8.2-7 10-4-1.8-7-5.2-7-10V5.5L12 3Z" /><path d="m9 11.5 2.2 2.2L15.5 9.5" /></>),
  food: (<><path d="M7 3v7M4.5 3v4a2.5 2.5 0 0 0 5 0V3M7 12.5V21M17 3c-1.8 1.2-2.5 3.4-2.5 6 0 2 1 3 2.5 3v9" /></>),
  cart: (<><path d="M3 4h2.5l2.2 11h10.6l2-8H7" /><circle cx="9.5" cy="20" r="1.3" fill="currentColor" stroke="none" /><circle cx="17" cy="20" r="1.3" fill="currentColor" stroke="none" /></>),
  car: (<><path d="M5 16 6.5 9.5A2 2 0 0 1 8.4 8h7.2a2 2 0 0 1 1.9 1.5L19 16" /><rect x="3.5" y="16" width="17" height="4" rx="1.5" /><circle cx="7.5" cy="18" r="0.8" fill="currentColor" stroke="none" /><circle cx="16.5" cy="18" r="0.8" fill="currentColor" stroke="none" /></>),
  fuel: (<><path d="M5 21V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15" /><path d="M3 21h14" /><path d="M15 9l3 3v6a2 2 0 0 0 4 0V9.5L19 6" /><rect x="7.5" y="7" width="5" height="4" rx="1" /></>),
  bolt: (<><path d="M13 2.5 4.5 13.5H11L9.5 21.5 19 10h-6.5L13 2.5Z" /></>),
  house: (<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>),
  wifi: (<><path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.8a10.5 10.5 0 0 1 13 0M8.6 16.4a6 6 0 0 1 6.8 0" /><circle cx="12" cy="19.5" r="1.1" fill="currentColor" stroke="none" /></>),
  heart: (<><path d="M12 20.5S3.5 15 3.5 9.3A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.5 2.6c0 5.7-8.5 11.2-8.5 11.2Z" /></>),
  bookOpen: (<><path d="M12 6c-1.8-1.4-4-2-8-2v14c4 0 6.2.6 8 2 1.8-1.4 4-2 8-2V4c-4 0-6.2.6-8 2Zm0 0v14" /></>),
  bag: (<><path d="M5 8h14l-1.2 12a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z" /><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" /></>),
  users: (<><circle cx="9" cy="8.5" r="3.5" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.4A6 6 0 0 1 21 20" /></>),
  dots: (<><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></>),
  filter: (<><path d="M4 5h16l-6.2 7.2V19l-3.6-2v-4.8L4 5Z" /></>),
  download: (<><path d="M12 4v11M7 11l5 5 5-5" /><path d="M4 20h16" /></>),
  upload: (<><path d="M12 15V4M7 8l5-5 5 5" /><path d="M4 20h16" /></>),
  key: (<><circle cx="8" cy="15" r="4.5" /><path d="m11.2 11.8 8.3-8.3M16 7l3 3M13.5 9.5l2 2" /></>),
  trend: (<><path d="M3 17.5 8.5 12l3.5 3L20 7" /><path d="M14.5 7H20v5.5" /></>),
  mic: (<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></>),
  chat: (<><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5Z" /><path d="M8.5 10.5h7M8.5 13.5h4" /></>),
  flame: (<><path d="M12 3c.8 2.8-.6 4.4-1.9 6C8.9 10.5 8 11.8 8 13.6A4 4 0 0 0 16 13.6c0-1-.4-1.9-1-2.7-.2 1-.8 1.8-1.7 2.3.3-3.4-.2-6.6-1.3-9.2Z" /><path d="M12 21a7 7 0 0 1-7-7c0-2.2 1-4 2.2-5.6" /><path d="M19 14a7 7 0 0 1-2 4.9" /></>),
  scan: (<><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" /><path d="M4 12h16" /></>),
  share: (<><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="5.5" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4" /></>),
  image: (<><rect x="3.5" y="5" width="17" height="14" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m5 17 5-4.5 3.5 3L17 12l2.5 2.5" /></>),
  trophy: (<><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 5H5a3 3 0 0 0 3.2 4M16 5h3a3 3 0 0 1-3.2 4" /><path d="M12 13v3M8.5 20h7M10 16h4l.6 4H9.4L10 16Z" /></>),
  play: (<><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l6-3.5-6-3.5Z" /></>),
  megaphone: (<><path d="M4 10.5v3a1 1 0 0 0 1 1h2l9 4.5v-14L7 9.5H5a1 1 0 0 0-1 1Z" /><path d="M7 14.5v4a1.5 1.5 0 0 0 3 0v-3M19 9a4.5 4.5 0 0 1 0 6" /></>),
  store: (<><path d="M4 10v10h16V10" /><path d="M3 6.5 5 3.5h14L21 6.5a2.6 2.6 0 0 1-5 1 2.6 2.6 0 0 1-4 0 2.6 2.6 0 0 1-4 0 2.6 2.6 0 0 1-5-1Z" /><path d="M9.5 20v-5h5v5" /></>),
  handshake: (<><path d="m8.5 12.5 2 2a1.6 1.6 0 0 0 2.2 0l1.8-1.8" /><path d="M12 8 8.8 5.2A1.8 1.8 0 0 0 6.5 5L3 8.5l4.5 4.5a1.8 1.8 0 0 0 2.5 0l.5-.5" /><path d="m12 8 3.2-2.8A1.8 1.8 0 0 1 17.5 5L21 8.5l-4.5 4.5a1.8 1.8 0 0 1-2.5 0" /><path d="m8 16.5 1.2 1.2a1.6 1.6 0 0 0 2.3 0l.5-.5" /></>),
  globe: (<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.4 2.6 3.6 5.6 3.6 9S14.4 18.4 12 21c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z" /></>),
  checkDouble: (<><path d="m3 13 4 4L15 9" /><path d="m11 17 1 1 8-9" /></>),
  moon: (<><path d="M20 13.5A8.5 8.5 0 1 1 10.5 4 6.8 6.8 0 0 0 20 13.5Z" /></>),
  ball: (<><circle cx="12" cy="12" r="9" /><path d="M5.5 5.5c2.5 2 2.5 11 0 13M18.5 5.5c-2.5 2-2.5 11 0 13" /></>),
  send: (<><path d="M21 3 10 14" /><path d="M21 3 14 21l-4-7-7-4 18-7Z" /></>),
}

export function Icon({ name, size = 22, strokeWidth = 1.9, className = '' }: { name: IconName; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}

/** Map a category (by id/name) to a glyph. Falls back to a tag. */
export function categoryIcon(categoryId?: string, categoryName?: string): IconName {
  const key = `${categoryId ?? ''} ${categoryName ?? ''}`.toLowerCase()
  if (key.includes('food')) return 'food'
  if (key.includes('grocer')) return 'cart'
  if (key.includes('transport')) return 'car'
  if (key.includes('fuel')) return 'fuel'
  if (key.includes('utilit') || key.includes('electric')) return 'bolt'
  if (key.includes('rent') || key.includes('house') || key.includes('home')) return 'house'
  if (key.includes('mobile') || key.includes('internet') || key.includes('phone')) return 'wifi'
  if (key.includes('health') || key.includes('medical')) return 'heart'
  if (key.includes('educat') || key.includes('school') || key.includes('book')) return 'bookOpen'
  if (key.includes('shop')) return 'bag'
  if (key.includes('family')) return 'users'
  if (key.includes('committee') || key.includes('bc')) return 'users'
  if (key.includes('zakat') || key.includes('sadqa') || key.includes('charity')) return 'heart'
  if (key.includes('salary') || key.includes('income')) return 'cash'
  return 'tag'
}

/** Map a wallet kind to a glyph. */
export function walletIcon(kind?: string): IconName {
  switch (kind) {
    case 'cash': return 'cash'
    case 'bank': return 'bank'
    case 'easypaisa':
    case 'jazzcash': return 'mobile'
    default: return 'wallet'
  }
}
