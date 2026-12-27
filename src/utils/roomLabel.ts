export function roomLabel(number: string | null | undefined, title: string) {
  const code = number?.trim().replace(/^(?:p\.\s*)+/i, '');
  return code ? 'P.' + code : title;
}
