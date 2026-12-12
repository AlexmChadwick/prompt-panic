export const rule = (label, re) => ({ label, check: s => re.test(s) })
export const ban = (label, re) => ({ label, check: s => !re.test(s) })
export const words = n => ({
  label: 'Exactly ' + n + ' words',
  count: s => s.match(/\S+/gu)?.length ?? 0,
  check(s) { return this.count(s) === n },
  target: n
})

