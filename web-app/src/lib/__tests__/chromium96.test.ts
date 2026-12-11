import { describe, expect, it } from 'vitest'
import { downlevelCss } from '../../../chromium96'

const run = (css: string) => downlevelCss(css, 'test.css')

describe('the CSS Chromium 96 is given', () => {
  it('keeps the order of the cascade layers without @layer', async () => {
    const out = await run('@layer base,utilities;@layer utilities{.p-1{padding:1px}}@layer base{a{padding:2px}}')
    expect(out).not.toContain('@layer')
    expect(out).toMatch(/\.p-1(:not\(#\\#\))+\{padding:1px\}/)
  })

  it('writes oklch() colours in hex', async () => {
    expect(await run(':root{--background:oklch(1 0 0);--border:oklch(1 0 0/10%);--red:oklch(63.7% .237 25.331)}')).toContain('--background:#ffffff;--border:#ffffff1a;--red:#fb2c36')
  })

  it('mixes a colour variable from its channels, which every definition of it gets', async () => {
    const out = await run(':root{--ring:#000}.dark{--ring:oklch(1 0 0/10%)}.a{outline-color:var(--ring)}@supports (color:color-mix(in lab,red,red)){.a{outline-color:color-mix(in oklab,var(--ring)50%,transparent)}}')
    expect(out).toContain(':root{--ring:#000;--ring-r:0;--ring-g:0;--ring-b:0;--ring-a:1}')
    expect(out).toContain('.dark{--ring:#ffffff1a;--ring-r:255;--ring-g:255;--ring-b:255;--ring-a:0.102}')
    expect(out).toContain('.a{outline-color:var(--ring)}.a{outline-color:rgb(var(--ring-r) var(--ring-g) var(--ring-b)/calc(50% * var(--ring-a)))}')
    expect(out).not.toContain('@supports')
  })

  it('mixes two colour variables channel by channel', async () => {
    const out = await run(':root{--popover:#ffffff;--primary:#000000}.t{--normal-bg:color-mix(in oklch,var(--popover)92%,var(--primary))}')
    expect(out).toContain('--normal-bg:rgb(calc(var(--popover-r) * 0.92 + var(--primary-r) * 0.08) calc(var(--popover-g) * 0.92 + var(--primary-g) * 0.08) calc(var(--popover-b) * 0.92 + var(--primary-b) * 0.08)/calc(var(--popover-a) * 0.92 + var(--primary-a) * 0.08))')
  })

  it('leaves a guarded mix it cannot compute where it is', async () => {
    const css = '@supports (color:color-mix(in lab,red,red)){.a{color:color-mix(in oklab,currentcolor 50%,transparent)}}'
    expect(await run(css)).toContain(css)
  })

  it('moves translate, rotate and scale into one transform', async () => {
    const out = await run('.x{--tw-translate-x:-50%;translate:var(--tw-translate-x)var(--tw-translate-y)}.r{rotate:90deg}.n{rotate:none}')
    const transform = 'transform:translate(var(--tw-translate-x),var(--tw-translate-y)) rotate(var(--tw-rotate)) scale(var(--tw-scale-x),var(--tw-scale-y))'
    expect(out).toContain(`.x{--tw-translate-x:-50%;${transform}}`)
    expect(out).toContain(`.r{--tw-rotate:90deg;${transform}}.n{--tw-rotate:0deg;${transform}}`)
    expect(out).toMatch(/^@property --tw-rotate\{syntax:"<angle>";inherits:false;initial-value:0deg\}/)
  })

  it('puts a vh length in front of an svh or dvh one', async () => {
    expect(await run('.h{height:calc(100dvh - 2rem)}')).toContain('.h{height:calc(100vh - 2rem);height:calc(100dvh - 2rem)}')
  })

  it('takes :has() out of a selector list, and drops a rule that is nothing else', async () => {
    expect(await run('.a,.b:has(>c){gap:1px}.d:has(e){gap:2px}')).toMatch(/^@property[^}]*\}\s*\.a\{gap:1px\}$/)
  })

  it('fails the build on what it cannot rewrite', async () => {
    await expect(run('.a{color:color-mix(in srgb,red 50%,blue)}')).rejects.toThrow('color-mix(): color:color-mix(in srgb,red 50%,blue)')
  })
})
