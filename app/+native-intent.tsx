import { ShareIntent } from '@/lib/native-optional'

// Shared links arrive as a deep link on some platforms; send them to the root, where the share
// handler in _layout.tsx reads the shared text and opens the scan.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (ShareIntent && path.includes(`dataUrl=${ShareIntent.getShareExtensionKey()}`)) return '/'
    return path
  } catch {
    return '/'
  }
}
