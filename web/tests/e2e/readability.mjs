// shortcut: flat backgrounds only; use an accessibility engine if image-backed text or gradients are added.
export function auditReadability() {
  const rgba = (value) => {
    const channels = value.match(/[\d.]+/g).map(Number)
    return [...channels.slice(0, 3), channels[3] ?? 1]
  }
  const blend = (foreground, background) => [0, 1, 2].map((i) => foreground[i] * foreground[3] + background[i] * (1 - foreground[3]))
  const luminance = (color) => color.slice(0, 3).map((channel) => {
    const value = channel / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  }).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0)
  const ratio = (foreground, background) => {
    const a = luminance(foreground), b = luminance(background)
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
  }
  const backgroundOf = (element) => {
    const ancestors = []
    for (let current = element; current; current = current.parentElement) ancestors.unshift(current)
    return ancestors.reduce((background, current) => blend(rgba(getComputedStyle(current).backgroundColor), background), [255, 255, 255])
  }
  const failures = [], clippedControls = []
  let checked = 0
  for (const element of document.querySelectorAll('body *')) {
    if (!element.getClientRects().length || element.closest(':disabled, [aria-disabled="true"]')) continue
    const style = getComputedStyle(element)
    if (style.visibility === 'hidden') continue
    const text = Array.from(element.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent.trim()).join(' ')
    const placeholder = element.matches('input, textarea') && !element.value && element.getAttribute('placeholder')
    const isField = element.matches('input, select, textarea')
    if (text || placeholder || isField) {
      const foregroundStyle = placeholder ? getComputedStyle(element, '::placeholder') : style
      const foreground = rgba(foregroundStyle.color)
      foreground[3] *= Number(foregroundStyle.opacity)
      if (foreground[3] > 0) {
        checked++
        const background = backgroundOf(element)
        const contrast = ratio(blend(foreground, background), background)
        const size = Number(foregroundStyle.fontSize.replace('px', ''))
        const required = size >= 24 || (size >= 18.66 && Number(foregroundStyle.fontWeight) >= 700) ? 3 : 4.5
        if (contrast < required) failures.push({ field: element.getAttribute('aria-label') || text.slice(0, 80) || placeholder || element.tagName, contrast: Number(contrast.toFixed(2)), required })
      }
    }
    if (element.matches('button, input, select, textarea, a[href]')) {
      const rect = element.getBoundingClientRect()
      if (rect.left < -1 || rect.right > innerWidth + 1) clippedControls.push(element.getAttribute('aria-label') || element.textContent.trim() || element.tagName)
    }
  }
  const focused = document.activeElement
  const focusStyle = getComputedStyle(focused)
  const focusBackground = backgroundOf(focused.parentElement ?? focused)
  return {
    checked, failures, clippedControls,
    overflow: document.documentElement.scrollWidth > innerWidth,
    focusContrast: ratio(rgba(focusStyle.outlineColor), focusBackground),
    focusWidth: Number(focusStyle.outlineWidth.replace('px', '')),
    focusStyle: focusStyle.outlineStyle,
  }
}
