import type { ReactNode } from 'react'

const icon = (path: ReactNode) =>
  function Icon({ size = 22 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {path}
      </svg>
    )
  }

export const Close = icon(<path d="M6 6l12 12M18 6L6 18" />)
export const Flag = icon(<path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6" />)
export const Speaker = icon(<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11" />)
export const Course = icon(<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />)
export const Words = icon(<path d="M5 4.5h11.5a2.5 2.5 0 012.5 2.5V19.5H7.5A2.5 2.5 0 015 17zM5 17a2.5 2.5 0 012.5-2.5H19M9 8.5h6" />)
export const Exam = icon(<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c1.5 1.4 3.4 2 5.5 2s4-.6 5.5-2v-4.5M21.5 9.5V15" />)
export const Settings = icon(<path d="M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5" />)
export const Chevron = icon(<path d="M9 6l6 6-6 6" />)
