import { useEffect } from 'react'

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export const isIPhone = () => /iPhone|iPod/.test(navigator.userAgent)

/**
 * iOS lays the keyboard over the page instead of shrinking it, which would hide the Check button.
 * This keeps --app-height at the part of the screen that is really visible.
 */
export function useVisibleHeight() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      document.documentElement.style.setProperty('--app-height', `${viewport.height}px`)
      window.scrollTo(0, 0)
    }
    update()
    viewport.addEventListener('resize', update)
    return () => {
      viewport.removeEventListener('resize', update)
      document.documentElement.style.removeProperty('--app-height')
    }
  }, [])
}

/** Share sheet on the phone (so it can go to Files or iCloud), plain download elsewhere. Resolves false if cancelled. */
export async function saveFile(name: string, content: string): Promise<boolean> {
  const file = new File([content], name, { type: 'application/json' })
  if (isIPhone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch {
      return false
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
