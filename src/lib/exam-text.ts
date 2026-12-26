/** Rounded down, so that nothing looks reached before it is. */
export const percent = (share: number) => `${Math.floor(share * 100)} %`

export const MILESTONES: Record<string, string> = {
  round: 'Første runde',
  week: '7 dage i træk',
  'right-100': '100 rigtige svar',
  covered: 'Alle spørgsmål i en eksamen',
  month: '30 dage i træk',
  'right-500': '500 rigtige svar',
}
