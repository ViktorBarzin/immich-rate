import type { ImmichAsset } from '@/types/immich'

// Photos taken less than this far apart belong to one burst
export const BURST_GAP_MS = 5000

function takenAt(asset: ImmichAsset): number {
  return Date.parse(asset.fileCreatedAt)
}

// Splits the queue (in its own order, newest or oldest first) into cards: a run of consecutive
// photos each taken less than 5 s after its neighbour is one card. Without grouping every
// photo is a card of its own.
export function groupBursts(assets: ImmichAsset[], grouping: boolean): ImmichAsset[][] {
  const groups: ImmichAsset[][] = []
  for (const asset of assets) {
    const current = groups[groups.length - 1]
    const previous = current?.[current.length - 1]
    if (grouping && previous && Math.abs(takenAt(asset) - takenAt(previous)) < BURST_GAP_MS) {
      current.push(asset)
    } else {
      groups.push([asset])
    }
  }
  return groups
}

// Cards that are complete, plus the photos to keep until the next page arrives: while more
// pages follow, the last burst may continue on the next one.
export function cutCompleteGroups(
  buffer: ImmichAsset[],
  hasMore: boolean,
  grouping: boolean
): { groups: ImmichAsset[][]; rest: ImmichAsset[] } {
  const groups = groupBursts(buffer, grouping)
  if (!hasMore || !grouping || groups.length === 0) return { groups, rest: [] }
  const rest = groups.pop() ?? []
  return { groups, rest }
}
