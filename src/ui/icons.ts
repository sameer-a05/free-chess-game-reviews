const paths = {
  edit: 'M15 5l4 4M4 20l4-1L20 7a2.83 2.83 0 0 0-4-4L4 15l-1 5Z',
  undo: 'M9 5l-5 5 5 5M4 10h10a5 5 0 0 1 0 10h-3',
  branch: 'M6 5v14m0-6h6a5 5 0 0 0 5-5V5m-3 3 3-3 3 3',
  play: 'M7 4l12 8-12 8Z',
  close: 'M6 6l12 12M6 18 18 6',
  zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
  first: 'M5 5v14M18 5l-7 7 7 7',
  previous: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  last: 'M19 5v14M6 5l7 7-7 7',
  flip: 'M4 9a8 8 0 0 1 14-3l2 3m0-6v6h-6M20 15a8 8 0 0 1-14 3l-2-3m0 6v-6h6',
  time: 'M12 3a9 9 0 1 1-.01 0M12 7v5l3 2',
  date: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M7 3v4M17 3v4',
  link: 'M13 5h6v6m0-6L9 15M9 5H5v14h14v-4',
  check: 'm5 12 4 4L19 6',
  graph: 'M3 3v18h18M7 14l4-5 4 3 6-8',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  stats: 'M5 19v-7m7 7V5m7 14V9',
  right: 'M4 12h16m-6-6 6 6-6 6',
  target: 'M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 9-9m-5 1v4h4',
}
export function icon(name: keyof typeof paths, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
