export const CHIP_SET = [
  { name: 'White', value: 1, color: '#f8fafc', accent: '#cbd5f5' },
  { name: 'Red', value: 5, color: '#e11d48', accent: '#9f1239' },
  { name: 'Green', value: 25, color: '#22c55e', accent: '#15803d' },
  { name: 'Black', value: 100, color: '#0f172a', accent: '#1e293b' },
  { name: 'Purple', value: 500, color: '#9333ea', accent: '#6b21a8' },
  { name: 'Orange', value: 1000, color: '#fb923c', accent: '#c2410c' },
] as const

export type ChipDefinition = (typeof CHIP_SET)[number]

export const findChipByAmount = (amount: number) => {
  // choose nearest chip value that is <= amount
  let candidate: ChipDefinition = CHIP_SET[0]
  for (const chip of CHIP_SET) {
    if (chip.value <= amount) {
      candidate = chip
    }
  }
  return candidate
}
