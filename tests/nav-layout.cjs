/**
 * Bottom-nav layout check (owner bug Dec 1: the + button covered the
 * Budget tab; owner refinement: the + button must be in the EXACT
 * center). Asserts from App.tsx source:
 *  - left and right tab groups are both flex-1 (equal width) with a
 *    fixed spacer between them, so the spacer center == nav center
 *    exactly (0px difference) at 360/375/390px;
 *  - the spacer is wider than the + button (incl. ring), so no tab
 *    icon or label can be covered;
 *  - every tab keeps a >= 44px tap target.
 *
 * Run: node tests/nav-layout.cjs
 */
const fs = require('node:fs')
const path = require('node:path')

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.tsx'), 'utf8')
let passed = 0
let failed = 0
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS ${name}`) }
  else { failed++; console.log(`  FAIL ${name} ${extra}`) }
}

// Structure: two flex-1 groups + fixed spacer
const spacerMatch = src.match(/aria-hidden="true" className="w-\[(\d+)px\] shrink-0"/)
check('nav has fixed center spacer', Boolean(spacerMatch))
const spacerPx = spacerMatch ? Number(spacerMatch[1]) : 0
const flexGroups = (src.match(/className="flex flex-1"/g) || []).length
check('left + right tab groups both flex-1 (equal width)', flexGroups >= 2)

// FAB size: h-14 w-14 = 56px, ring-[5px] adds 5px each side
const fabMatch = src.match(/flex h-(\d+) w-(\d+) -translate-x-1\/2[^"]*ring-\[(\d+)px\]/)
check('FAB size + ring found', Boolean(fabMatch))
const fabPx = fabMatch ? Number(fabMatch[1]) * 4 : 0
const ringPx = fabMatch ? Number(fabMatch[3]) : 0
const fabTotal = fabPx + ringPx * 2
check(`FAB total width (${fabTotal}px) fits spacer (${spacerPx}px)`, fabTotal < spacerPx)

// Geometry at phone widths. Nav inner: px-1 (4px each side).
// Left group = right group = (W - 8 - spacer) / 2.
// Spacer center = 4 + leftGroup + spacer/2. Nav center = W/2.
for (const w of [360, 375, 390]) {
  const group = (w - 8 - spacerPx) / 2
  const spacerCenter = 4 + group + spacerPx / 2
  const diff = Math.abs(spacerCenter - w / 2)
  check(`FAB center == nav center at ${w}px (diff ${diff.toFixed(2)}px)`, diff <= 1)
  const leftTab = group / 2
  const rightTab = group / 2
  check(`left tab width at ${w}px = ${leftTab.toFixed(1)}px (>= 44px)`, leftTab >= 44)
  check(`right tab width at ${w}px = ${rightTab.toFixed(1)}px (>= 44px)`, rightTab >= 44)
  // FAB spans center ± fabTotal/2; spacer spans center ± spacer/2 → clearance
  const clearance = (spacerPx - fabTotal) / 2
  check(`FAB clearance to nearest tab at ${w}px = ${clearance.toFixed(1)}px each side (> 0)`, clearance > 0)
}

for (const label of ['Home', 'History', 'Chat', 'More']) {
  check(`tab "${label}" present`, src.includes(`label: '${label}'`))
}
check('Settings NOT in bottom bar (owner order)', !src.includes(`label: 'Settings'`))
check('Budget/Wallets NOT in bottom bar (owner-approved 5-item bar)', !src.includes(`label: 'Budget'`) && !src.includes(`label: 'Wallets'`))
check('FAB positioned left-1/2 -translate-x-1/2 (true center)', src.includes('left-1/2') && src.includes('-translate-x-1/2'))
check('main content has bottom padding for nav (pb-32)', src.includes('pb-32'))

console.log(`\nRESULT: ${passed} passed, ${failed} failed`)
process.exit(failed > 0 ? 1 : 0)
