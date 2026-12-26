export function safeReturnUrl(value: string | null): string | null {
  if (!value || !/^\/(?!\/)/.test(value) || /[\\\u0000-\u001f]/.test(value)) return null;
  const url = new URL(value, 'https://app.invalid');
  if (url.origin !== 'https://app.invalid' || url.pathname.startsWith('//') ||
      /^\/(dang-nhap|dang-ky|xac-thuc-otp)(\/|$)/i.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}
