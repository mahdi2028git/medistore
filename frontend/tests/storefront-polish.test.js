import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileStyle } from 'vue/compiler-sfc'

const source = readFileSync(new URL('../components/Storefront.vue', import.meta.url), 'utf8')
const { descriptor, errors } = parse(source)
const polish = descriptor.styles.at(-1)

test('storefront polish remains component-scoped with valid Vue CSS', () => {
  assert.deepEqual(errors, [])
  assert.equal(polish.scoped, true)
  assert.match(polish.content, /Storefront-only presentation refinement/)
  const compiled = compileStyle({ source: polish.content, filename: 'Storefront.vue', id: 'data-v-storefront-polish', scoped: true })
  assert.deepEqual(compiled.errors, [])
  assert.match(compiled.code, /\.storefront-home\[data-v-storefront-polish\]/)
  assert.doesNotMatch(polish.content, /:global\(|(?:^|})\s*(?:body|html|:root)\s*\{/)
})

test('homepage hierarchy stays separate and quick buying actions remain accessible', () => {
  const template = descriptor.template.content
  assert.match(template, /<main :class="\{'storefront-home':view==='home'\}">/)
  assert.match(template, /href="\/cart">سبد خرید/)
  assert.match(template, /href="\/production-order">ثبت سفارش تولید/)
  assert.match(template, /aria-label="جستجوی سراسری کالا"/)
  assert.match(template, /class="benefit-icon" aria-hidden="true"/)
  assert.equal((template.match(/class="benefit-icon" aria-hidden="true"/g) || []).length, 3)
  assert.match(polish.content, /header>nav>a\.cart-button\{display:inline-flex/)
  assert.match(polish.content, /#catalog \.goods-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(polish.content, /prefers-reduced-motion:reduce/)
})
