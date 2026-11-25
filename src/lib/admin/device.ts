/** "Chrome na Windowsu" style description from a user agent, for sessions, the activity log and alerts. */
export function device(ua: string | null | undefined) {
  if (!ua) return "Nepoznat uređaj";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Preglednik";
  const os = /Android/.test(ua) ? "Androidu" : /iPhone|iPad/.test(ua) ? "iPhoneu" : /Windows/.test(ua) ? "Windowsu" : /Mac OS/.test(ua) ? "Macu" : /Linux/.test(ua) ? "Linuxu" : "uređaju";
  return `${browser} na ${os}`;
}
