/**
 * The sample format to fetch, as smplr picks it: the first of `formats` the browser can play,
 * except ogg on Safari (it claims it, then decodes it badly).
 */
export function sampleFormat(formats: readonly string[]): string {
  const ua = navigator.userAgent
  const safari = ua.includes('Safari') && !ua.includes('Chrome') && !ua.includes('Chromium')
  const audio = document.createElement('audio')
  const plays = (type: string) => audio.canPlayType(type) !== ''
  for (const format of formats) {
    if (safari && format === 'ogg') continue
    if (plays(`audio/${format}`) || (format === 'm4a' && plays('audio/aac'))) return format
  }
  return formats[0] ?? 'ogg'
}
