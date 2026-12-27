import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

function footer(page) {
  const html = readFileSync(`dist/${page}.html`, 'utf8')
  const matches = html.match(/<footer class="site-foot">[\s\S]*?<\/footer>/g)
  assert.equal(matches?.length, 1, page)
  return matches[0].replace(/ aria-current="page"/g, '').replace(/>\s+</g, '><')
}

test('The shared footer keeps the same links, labels and order across pages', () => {
  const home = footer('index')
  assert.match(home, /href="certificates\.html"/)
  assert.equal(home.match(/href="https:\/\/wa\.me\//g)?.length, 1)
  for (const page of ['certificates', 'portfolio', 'resume', 'projects', 'case-study-sdhd', 'contact', 'privacy']) {
    assert.equal(footer(page), home, page)
  }
})
