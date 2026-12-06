import { BURST_GAP_MS, cutCompleteGroups, groupBursts } from '@/lib/bursts'
import { at, makeAsset } from './helpers'

const ids = (groups: { id: string }[][]) => groups.map((group) => group.map((asset) => asset.id))

describe('groupBursts', () => {
  it('uses a 5 second gap', () => {
    expect(BURST_GAP_MS).toBe(5000)
  })

  it('joins consecutive photos taken less than 5 s apart, newest first', () => {
    const assets = [
      makeAsset('a', at(100)),
      makeAsset('b', at(98)),
      makeAsset('c', at(94)), // 4 s after b
      makeAsset('d', at(89)), // exactly 5 s: new card
      makeAsset('e', at(10)),
    ]
    expect(ids(groupBursts(assets, true))).toEqual([['a', 'b', 'c'], ['d'], ['e']])
  })

  it('works the same oldest first', () => {
    const assets = [makeAsset('a', at(0)), makeAsset('b', at(4.999)), makeAsset('c', at(20))]
    expect(ids(groupBursts(assets, true))).toEqual([['a', 'b'], ['c']])
  })

  it('chains a run longer than 5 s when every step is shorter', () => {
    const assets = [0, 3, 6, 9].map((s) => makeAsset(`p${s}`, at(s)))
    expect(ids(groupBursts(assets, true))).toEqual([['p0', 'p3', 'p6', 'p9']])
  })

  it('gives every photo its own card when grouping is off', () => {
    const assets = [makeAsset('a', at(0)), makeAsset('b', at(1))]
    expect(ids(groupBursts(assets, false))).toEqual([['a'], ['b']])
  })

  it('returns no cards for no photos', () => {
    expect(groupBursts([], true)).toEqual([])
  })
})

describe('cutCompleteGroups', () => {
  const page = [makeAsset('a', at(100)), makeAsset('b', at(50)), makeAsset('c', at(48))]

  it('holds back the last group while more pages follow, as it may continue on the next page', () => {
    const { groups, rest } = cutCompleteGroups(page, true, true)
    expect(ids(groups)).toEqual([['a']])
    expect(rest.map((asset) => asset.id)).toEqual(['b', 'c'])
  })

  it('a burst that spans the page boundary becomes one card once the next page arrives', () => {
    const first = cutCompleteGroups(page, true, true)
    const nextPage = [makeAsset('d', at(46)), makeAsset('e', at(10))]
    const second = cutCompleteGroups([...first.rest, ...nextPage], false, true)
    expect(ids(second.groups)).toEqual([['b', 'c', 'd'], ['e']])
    expect(second.rest).toEqual([])
  })

  it('releases everything on the last page', () => {
    const { groups, rest } = cutCompleteGroups(page, false, true)
    expect(ids(groups)).toEqual([['a'], ['b', 'c']])
    expect(rest).toEqual([])
  })

  it('holds back a page that is one single burst', () => {
    const burst = [makeAsset('a', at(3)), makeAsset('b', at(2)), makeAsset('c', at(1))]
    const { groups, rest } = cutCompleteGroups(burst, true, true)
    expect(groups).toEqual([])
    expect(rest).toHaveLength(3)
  })

  it('holds nothing back without grouping', () => {
    const { groups, rest } = cutCompleteGroups(page, true, false)
    expect(ids(groups)).toEqual([['a'], ['b'], ['c']])
    expect(rest).toEqual([])
  })
})
