// Makes the production build run on Chromium 96, the WebView2 runtime the
// Windows installer ships. The CSS Tailwind 4 writes needs Chromium 111, so
// every stylesheet is rewritten after the build into what 96 understands, and
// the build fails if anything it cannot render is left. The JavaScript gets
// its missing APIs from @vitejs/plugin-legacy (see vite.config.ts).
import postcss, { type Declaration, type Plugin as PostcssPlugin, type Root } from 'postcss'
import cascadeLayers from '@csstools/postcss-cascade-layers'
import type { Plugin } from 'vite'

// sRGB channels 0-255 and alpha 0-1 of an `oklch()` literal (CSS Color 4,
// out-of-gamut values clipped).
function oklchToRgb(args: string): number[] {
  const [lch, alpha = '1'] = args.split('/').map((part) => part.trim())
  const [l, c, h] = lch.split(/\s+/).map((v, i) => (v === 'none' ? 0 : parseFloat(v) / (v.endsWith('%') ? (i === 0 ? 100 : 250) : 1)))
  const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
  const [lc, mc, sc] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3)
  const linear = [4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc, -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc, -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc]
  const gamma = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))
  return [...linear.map(gamma), parseFloat(alpha) / (alpha.endsWith('%') ? 100 : 1)]
}

const hex = ([r, g, b, a]: number[]) => `#${[r, g, b, ...(a < 1 ? [Math.round(a * 255)] : [])].map((v) => v.toString(16).padStart(2, '0')).join('')}`

// The channels of a hex colour, the only form colours take once oklch() is gone.
function hexToRgb(value: string): number[] | undefined {
  const digits = /^#([0-9a-f]{3,8})$/i.exec(value.trim())?.[1]
  if (!digits || ![3, 6, 8].includes(digits.length)) return undefined
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits
  const [r, g, b, a = 255] = full.match(/../g)!.map((pair) => parseInt(pair, 16))
  return [r, g, b, Math.round((a / 255) * 1000) / 1000]
}

const CHANNELS = ['r', 'g', 'b', 'a']
const channel = (name: string, c: string) => `var(${name}-${c})`

// color-mix() of a colour variable. Chromium 96 has no color-mix(), so the
// variable also gets its channels as `--name-r`, `-g`, `-b` and `-a`, and the
// mix is computed from those in sRGB.
const MIX_TRANSPARENT = /color-mix\(in [a-z]+,\s*var\((--[\w-]+)\)\s*([^,]+?),\s*transparent\)/g
const MIX_TWO = /color-mix\(in [a-z]+,\s*var\((--[\w-]+)\)\s*([\d.]+)%,\s*var\((--[\w-]+)\)\)/g

// Rules Tailwind guards with this condition keep a fallback in front of them.
const COLOR_MIX_SUPPORT = /^\(color:\s*color-mix\(in lab,\s*red,\s*red\)\)$/

// One transform for the translate, rotate and scale properties (Chromium
// 104), in the order they apply. The variables do not inherit, like
// Tailwind's own.
const TRANSFORM = 'translate(var(--tw-translate-x),var(--tw-translate-y)) rotate(var(--tw-rotate)) scale(var(--tw-scale-x),var(--tw-scale-y))'

// Selectors Chromium 96 does not parse. One of them in a selector list drops
// the whole rule, so they are taken out of their lists.
const UNSUPPORTED_SELECTOR = /:has\(/

const downlevel: PostcssPlugin = {
  postcssPlugin: 'chromium96',
  Once(root: Root) {
    const mixed = new Set<string>()
    root.walkDecls((decl) => {
      decl.value = decl.value.replace(/oklch\(([^()]*)\)/g, (_, args: string) => hex(oklchToRgb(args)))
      decl.value = decl.value
        .replace(MIX_TRANSPARENT, (_, name: string, amount: string) => (mixed.add(name), `rgb(${channel(name, 'r')} ${channel(name, 'g')} ${channel(name, 'b')}/calc(${amount} * ${channel(name, 'a')}))`))
        .replace(MIX_TWO, (_, first: string, amount: string, second: string) => {
          mixed.add(first).add(second)
          const [p, q] = [Number(amount) / 100, (100 - Number(amount)) / 100]
          const [r, g, b, a] = CHANNELS.map((c) => `calc(${channel(first, c)} * ${p} + ${channel(second, c)} * ${q})`)
          return `rgb(${r} ${g} ${b}/${a})`
        })
      if (['translate', 'scale', 'rotate'].includes(decl.prop)) {
        if (decl.prop === 'rotate') decl.cloneBefore({ prop: '--tw-rotate', value: decl.value === 'none' ? '0deg' : decl.value })
        decl.assign({ prop: 'transform', value: TRANSFORM })
      }
      if (/\d(svh|dvh)\b/.test(decl.value)) decl.cloneBefore({ value: decl.value.replace(/(\d)(svh|dvh)\b/g, '$1vh') })
    })
    root.walkDecls(/^--/, (decl: Declaration) => {
      const rgb = mixed.has(decl.prop) && hexToRgb(decl.value)
      if (rgb) decl.after(CHANNELS.map((c, i) => decl.clone({ prop: `${decl.prop}-${c}`, value: String(rgb[i]) })))
    })
    root.walkAtRules('supports', (rule) => {
      if (COLOR_MIX_SUPPORT.test(rule.params) && !rule.nodes?.some((node) => node.toString().includes('color-mix('))) rule.replaceWith(rule.nodes ?? [])
    })
    root.walkRules((rule) => {
      if (!UNSUPPORTED_SELECTOR.test(rule.selector)) return
      const kept = rule.selectors.filter((selector) => !UNSUPPORTED_SELECTOR.test(selector))
      if (kept.length) rule.selectors = kept
      else rule.remove()
    })
    root.prepend(postcss.atRule({ name: 'property', params: '--tw-rotate', nodes: [postcss.decl({ prop: 'syntax', value: '"<angle>"' }), postcss.decl({ prop: 'inherits', value: 'false' }), postcss.decl({ prop: 'initial-value', value: '0deg' })] }))
  },
}

// What Chromium 96 cannot render. Rules inside @supports are left out: they
// apply only where the condition holds, after a fallback.
const LEFTOVERS: [string, RegExp][] = [
  ['@layer', /^@layer\b/],
  ['oklch()', /oklch\(/],
  ['color-mix()', /color-mix\(/],
  ['translate, scale or rotate', /^(translate|scale|rotate):/],
  [':has()', /:has\(/],
]

function leftovers(root: Root): string[] {
  const found: string[] = []
  root.walk((node) => {
    for (let at: typeof node | undefined = node; at; at = at.parent as typeof node | undefined) if (at.type === 'atrule' && at.name === 'supports') return
    const text = node.type === 'decl' ? `${node.prop}:${node.value}` : node.type === 'rule' ? node.selector : node.type === 'atrule' ? `@${node.name} ${node.params}` : ''
    for (const [what, pattern] of LEFTOVERS) if (pattern.test(text)) found.push(`${what}: ${text.slice(0, 120)}`)
    // An svh or dvh length needs the vh declaration in front of it.
    if (node.type === 'decl' && /\d(svh|dvh)\b/.test(node.value) && (node.prev() as Declaration | undefined)?.prop !== node.prop) found.push(`svh or dvh without a vh fallback: ${text.slice(0, 120)}`)
  })
  return found
}

export async function downlevelCss(css: string, from: string): Promise<string> {
  const result = await postcss([cascadeLayers(), downlevel]).process(css, { from })
  const left = leftovers(result.root)
  if (left.length) throw new Error(`${from} still has CSS Chromium 96 cannot render:\n${left.join('\n')}`)
  return result.css
}

export default function chromium96(): Plugin {
  return {
    name: 'chromium96',
    apply: 'build',
    async generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) file.source = await downlevelCss(String(file.source), file.fileName)
      }
    },
  }
}
