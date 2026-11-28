export function extractCveIds(text = '') {
  return [...new Set((text.match(/\bCVE-\d{4}-\d{4,}\b/gi) || []).map(id => id.toUpperCase()))];
}
