export function fillSelect(select, values) {
  [...new Set(values)].sort().forEach(v => select.add(new Option(v, v)));
}
export function applyFilters(results, state, status) {
  return results.filter(({ c }) => (!state || c.state === state) && (!status || c.status === status));
}
