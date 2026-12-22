/** Three classic searches over the same board, so they can be compared square by square. */
export type Algo = 'astar' | 'bfs' | 'dfs'
export const GX = 9, GY = 7
const START = 0
const CELL = 48
const canvas = document.createElement('canvas')
canvas.width = GX * CELL
canvas.height = GY * CELL
const ctx = canvas.getContext('2d')!

const around = (c: number, walls: Set<number>) => {
  const x = c % GX, y = Math.floor(c / GX), out: number[] = []
  if (x + 1 < GX) out.push(c + 1)
  if (y + 1 < GY) out.push(c + GX)
  if (x > 0) out.push(c - 1)
  if (y > 0) out.push(c - GX)
  return out.filter((k) => !walls.has(k))
}

function search(algo: Algo, goal: number, walls: Set<number>) {
  const from = new Map<number, number>([[START, -1]])
  const cost = new Map<number, number>([[START, 0]])
  const guess = (c: number) =>
    Math.abs((c % GX) - (goal % GX)) + Math.abs(Math.floor(c / GX) - Math.floor(goal / GX))
  const open = [START]
  const done = new Set<number>()
  while (open.length) {
    if (algo === 'astar') open.sort((a, b) => cost.get(a)! + guess(a) - cost.get(b)! - guess(b) || guess(a) - guess(b))
    const c = algo === 'dfs' ? open.pop()! : open.shift()!
    if (done.has(c)) continue
    done.add(c)
    if (c === goal) {
      const path: number[] = []
      for (let p = c; p >= 0; p = from.get(p)!) path.push(p)
      return { path, searched: done }
    }
    for (const k of around(c, walls)) {
      if (done.has(k)) continue
      const g = cost.get(c)! + 1
      if (algo === 'dfs' || g < (cost.get(k) ?? 1e9)) {
        cost.set(k, g)
        from.set(k, c)
        open.push(k)
      }
    }
  }
  return { path: [] as number[], searched: done }
}

export const board = {
  canvas,
  algo: 'astar' as Algo,
  walls: new Set([2, 11, 20, 29, 23, 32, 41, 50, 59, 46, 47, 16, 7]),
  goal: 44,
  held: -1, // square under the pointer, if any
  path: new Set<number>(),
  searched: new Set<number>(),
  steps: 0,
  version: 0,

  solve() {
    const r = search(board.algo, board.goal, board.walls)
    board.path = new Set(r.path)
    board.searched = r.searched
    board.steps = Math.max(0, r.path.length - 1)
    board.version++
    for (let i = 0; i < GX * GY; i++) {
      ctx.fillStyle = board.walls.has(i) ? '#2b1b2e' : board.path.has(i) ? '#f2b705' : board.searched.has(i) ? '#d8cf9f' : '#f1f4ea'
      ctx.fillRect((i % GX) * CELL + 2, Math.floor(i / GX) * CELL + 2, CELL - 4, CELL - 4)
    }
  },
  aim(cell: number) {
    if (cell === board.goal || cell === START || board.walls.has(cell)) return
    board.goal = cell
    board.solve()
  },
  toggle(cell: number) {
    if (cell === START) return
    if (board.walls.has(cell)) board.walls.delete(cell)
    else {
      board.walls.add(cell)
      if (cell === board.goal) board.goal = around(cell, board.walls)[0] ?? START
    }
    board.solve()
  },
  setAlgo(a: Algo) { board.algo = a; board.solve() },
  shuffle() {
    for (;;) {
      const w = new Set<number>()
      while (w.size < 15) w.add(1 + Math.floor(Math.random() * (GX * GY - 1)))
      const reach = search('bfs', -1, w).searched.size
      if (reach === GX * GY - w.size) { board.walls = w; break }
    }
    if (board.walls.has(board.goal)) board.goal = around(board.goal, board.walls)[0] ?? START
    board.solve()
  },
}
board.solve()
