export type ParsedUA = {
  deviceType:
    | 'mobile'
    | 'tablet'
    | 'desktop'
    | 'smarttv'
    | 'console'
    | 'wearable'
    | 'embedded'
    | 'bot'
    | 'unknown'
  browser: string
  os: string
}

export function parseUserAgent(ua: string | null | undefined): ParsedUA {
  const u = (ua || '').toLowerCase()

  // ---------- BOT detection (เช็คก่อนสุด) ----------
  if (
    /bot|crawler|spider|crawling|facebookexternalhit|slackbot|bingpreview|googlebot|duckduckbot|baiduspider|yandexbot|semrush|ahrefs/.test(
      u
    )
  ) {
    return { deviceType: 'bot', browser: 'Bot', os: 'Unknown' }
  }

  // ---------- Device type ----------
  let deviceType: ParsedUA['deviceType'] = 'unknown'

  if (
    /smart-tv|smarttv|googletv|appletv|hbbtv|netcast|viera|roku|bravia|web0s|webos\.tv/.test(
      u
    )
  ) {
    deviceType = 'smarttv'
  } else if (/playstation|ps4|ps5|xbox|nintendo switch/.test(u)) {
    deviceType = 'console'
  } else if (/watch|wearable|smartwatch|galaxy watch|apple watch/.test(u)) {
    deviceType = 'wearable'
  } else if (/ipad|tablet|playbook|silk|android(?!.*mobile)/.test(u)) {
    // iPadOS 13+ อาจรายงานเป็น Macintosh → จะถูกจับเป็น desktop (ข้อจำกัด UA)
    // Android tablet: มี "Android" แต่ไม่มี "Mobile"
    deviceType = 'tablet'
  } else if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/.test(u)) {
    deviceType = 'mobile'
  } else if (/windows|macintosh|linux|x11|cros/.test(u)) {
    deviceType = 'desktop'
  } else if (/da|dune|webos|tizen|wii/.test(u)) {
    deviceType = 'embedded'
  }

  // ---------- OS ----------
  let os = 'Unknown'
  if (/iphone|ipad|ipod/.test(u)) os = 'iOS'
  else if (/android/.test(u)) os = 'Android'
  else if (/windows nt 10/.test(u)) os = 'Windows 10/11'
  else if (/windows nt/.test(u)) os = 'Windows'
  else if (/mac os x/.test(u)) os = 'macOS'
  else if (/cros/.test(u)) os = 'ChromeOS'
  else if (/linux/.test(u)) os = 'Linux'

  // ---------- Browser (ลำดับสำคัญ!) ----------
  let browser = 'Unknown'
  // 1. Edge (Chromium-based) — มี Chrome/ ใน UA
  if (/edg\//.test(u)) browser = 'Edge'
  // 2. Opera — มี Chrome/ ใน UA เช่นกัน
  else if (/opr\/|opera/.test(u)) browser = 'Opera'
  // 3. Samsung Internet — มี Chrome/ ใน UA
  else if (/samsungbrowser\//.test(u)) browser = 'Samsung Internet'
  // 4. Chrome บน iOS — UA มี CriOS/
  else if (/crios\//.test(u)) browser = 'Chrome (iOS)'
  // 5. Firefox บน iOS — UA มี FxiOS/
  else if (/fxios\//.test(u)) browser = 'Firefox (iOS)'
  // 6. Chrome ปกติ
  else if (/chrome\//.test(u) && !/chromium/.test(u)) browser = 'Chrome'
  // 7. Firefox
  else if (/firefox\//.test(u)) browser = 'Firefox'
  // 8. Safari (ต้องมี Safari/ และไม่มี Chrome/ หรือ Version/ อย่างน้อย)
  else if (/safari\//.test(u) && !/chrome/.test(u)) browser = 'Safari'

  return { deviceType, browser, os }
}