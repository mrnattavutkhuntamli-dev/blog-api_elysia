import { describe, it, expect } from 'bun:test'
import { parseUserAgent } from './ua-parser'

describe('parseUserAgent', () => {
  it('detects Chrome on Windows desktop', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    expect(parseUserAgent(ua)).toEqual({
      deviceType: 'desktop',
      browser: 'Chrome',
      os: 'Windows 10/11',
    })
  })

  it('detects Safari on iPhone (mobile)', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    expect(parseUserAgent(ua)).toEqual({
      deviceType: 'mobile',
      browser: 'Safari',
      os: 'iOS',
    })
  })

  it('detects Chrome on Android mobile', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    expect(parseUserAgent(ua)).toEqual({
      deviceType: 'mobile',
      browser: 'Chrome',
      os: 'Android',
    })
  })

  it('detects Android tablet (no Mobile)', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    expect(parseUserAgent(ua).deviceType).toBe('tablet')
  })

  it('detects Googlebot as bot', () => {
    const ua =
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
    expect(parseUserAgent(ua).deviceType).toBe('bot')
  })

  it('detects Edge (Chromium)', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0'
    expect(parseUserAgent(ua).browser).toBe('Edge')
  })

  it('detects Opera (Chromium) — not Chrome', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/105.0.0.0'
    expect(parseUserAgent(ua).browser).toBe('Opera')
  })

  it('detects Chrome on iOS (CriOS)', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1'
    expect(parseUserAgent(ua).browser).toBe('Chrome (iOS)')
  })

  it('handles null/undefined/empty', () => {
    expect(parseUserAgent(null)).toEqual({
      deviceType: 'unknown',
      browser: 'Unknown',
      os: 'Unknown',
    })
    expect(parseUserAgent(undefined).deviceType).toBe('unknown')
    expect(parseUserAgent('').deviceType).toBe('unknown')
  })

  it('detects Smart TV', () => {
    const ua =
      'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 TV Safari/537.36'
    expect(parseUserAgent(ua).deviceType).toBe('smarttv')
  })

  it('detects PlayStation console', () => {
    const ua =
      'Mozilla/5.0 (PlayStation 5 3.00) AppleWebKit/605.1.15 (KHTML, like Gecko)'
    expect(parseUserAgent(ua).deviceType).toBe('console')
  })
})