// Test Suite for Exterior Estimator - Verify Removal of Rates from Package Selection Pages
import fs from 'fs';
import path from 'path';

console.log('========================================================================');
console.log('SYLEN DESIGNS - Package Selection Rate Removal & Results Verification');
console.log('========================================================================\n');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${testName} - ${details}`);
    failedTests++;
  }
}

// -----------------------------------------------------------------
// TEST 1: Inspect ExteriorPackageSelector.tsx for Construction Cost
// -----------------------------------------------------------------
console.log('Test 1: Construction Cost Package Selector (exterior-package-selector.tsx)');

const pkgSelectorSource = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/exterior-package-selector.tsx'), 'utf8');

const constrIndex = pkgSelectorSource.indexOf("serviceType === 'construction-cost' && (");
const designIndex = pkgSelectorSource.indexOf("serviceType === 'design-cost' && (");

const constrBlock = pkgSelectorSource.slice(constrIndex, designIndex);
const designBlock = pkgSelectorSource.slice(designIndex, pkgSelectorSource.indexOf('Selection Mark Footer'));

assert(!constrBlock.includes('Quotation Rate:'), 'Quotation Rate label is removed from Construction Cost package cards');
assert(!constrBlock.includes('minRate.toLocaleString'), 'minRate is removed from Construction Cost package cards');
assert(!constrBlock.includes('maxRate.toLocaleString'), 'maxRate is removed from Construction Cost package cards');
assert(!constrBlock.includes('/ sq.ft'), 'Rate per sq.ft (/ sq.ft) is removed from Construction Cost package cards');
assert(!constrBlock.includes('minQuotation'), 'minQuotation amount is removed from Construction Cost package cards');
assert(!constrBlock.includes('maxQuotation'), 'maxQuotation amount is removed from Construction Cost package cards');
assert(!constrBlock.includes('formatPriceINR'), 'formatPriceINR is removed from Construction Cost package cards');
assert(constrBlock.includes('Full Architectural Design Included'), 'Full Architectural Design Included note is preserved');
assert(constrBlock.includes('Package Scope & Features:'), 'Package Scope & Features section is present');

// -----------------------------------------------------------------
// TEST 2: Inspect ExteriorPackageSelector.tsx for Design Cost
// -----------------------------------------------------------------
console.log('\nTest 2: Design Cost Package Selector (exterior-package-selector.tsx)');

assert(!designBlock.includes('Design Rate:'), 'Design Rate label is removed from Design Cost package cards');
assert(!designBlock.includes('designPkg?.minRate'), 'minRate is removed from Design Cost package cards');
assert(!designBlock.includes('designPkg?.maxRate'), 'maxRate is removed from Design Cost package cards');
assert(!designBlock.includes('/ sq.ft'), 'Rate per sq.ft (/ sq.ft) is removed from Design Cost package cards');
assert(!designBlock.includes('designMinFee'), 'designMinFee amount is removed from Design Cost package cards');
assert(!designBlock.includes('designMaxFee'), 'designMaxFee amount is removed from Design Cost package cards');
assert(!designBlock.includes('assignedArea'), 'Assigned area benchmark is removed from Design Cost package cards');
assert(designBlock.includes('Included Deliverables:'), 'Deliverables list is preserved on Design Cost cards');

// Check package names for Design Cost
assert(pkgSelectorSource.includes("serviceType === 'design-cost' && designPkg?.packageName"),
  'Design Cost package titles use designPkg.packageName (Basic Design, Detailed Design, Premium Design)');

// -----------------------------------------------------------------
// TEST 3: Inspect construction-cost-view.tsx & design-cost-view.tsx
// -----------------------------------------------------------------
console.log('\nTest 3: Verify Single Views (construction-cost-view.tsx & design-cost-view.tsx)');

const constrViewSource = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/construction-cost-view.tsx'), 'utf8');
assert(!constrViewSource.includes('Quotation Rate Range'), 'Quotation Rate Range removed from construction-cost-view.tsx');
assert(!constrViewSource.includes('Indicative Quotation Preview'), 'Live preview quotation removed from construction-cost-view.tsx');

const designViewSource = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/design-cost-view.tsx'), 'utf8');
assert(!designViewSource.includes('Design Rate:'), 'Design Rate label removed from design-cost-view.tsx');
assert(!designViewSource.includes('Design Fee Quotation'), 'Live design fee quotation removed from design-cost-view.tsx');
assert(!designViewSource.includes('Assigned Area:'), 'Assigned Area removed from design-cost-view.tsx');

// -----------------------------------------------------------------
// TEST 4: Verify Final Results View Preserves All Rates & Amounts
// -----------------------------------------------------------------
console.log('\nTest 4: Verify Exterior Results View (exterior-results-view.tsx)');

const resultsSource = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/exterior-results-view.tsx'), 'utf8');

// Construction Cost Results assertions
assert(resultsSource.includes('isConstruction && constructionCalc'), 'Construction Cost results block exists');
assert(resultsSource.includes('constructionCalc.minRate.toLocaleString'), 'Construction minimum rate per sq.ft displayed on results page');
assert(resultsSource.includes('constructionCalc.maxRate.toLocaleString'), 'Construction maximum rate per sq.ft displayed on results page');
assert(resultsSource.includes('constructionCalc.minQuotation'), 'Minimum estimated quotation displayed on results page');
assert(resultsSource.includes('constructionCalc.maxQuotation'), 'Maximum estimated quotation displayed on results page');
assert(resultsSource.includes('constructionCalc.totalSquareFootage.toLocaleString'), 'Total residential square footage displayed on results page');
assert(resultsSource.includes('Full Design Included'), 'Full Design Included displayed on results page');

// Design Cost Results assertions
assert(resultsSource.includes('isDesign && designCalc'), 'Design Cost results block exists');
assert(resultsSource.includes('designCalc.minRate'), 'Design minimum rate displayed on results page');
assert(resultsSource.includes('designCalc.maxRate'), 'Design maximum rate displayed on results page');
assert(resultsSource.includes('designCalc.minDesignFee'), 'Minimum estimated design fee displayed on results page');
assert(resultsSource.includes('designCalc.maxDesignFee'), 'Maximum estimated design fee displayed on results page');
assert(resultsSource.includes('designCalc.totalSquareFootage'), 'Customer-entered project square footage displayed on results page');
assert(resultsSource.includes('designCalc.deliverables'), 'Package deliverables displayed on results page');

// -----------------------------------------------------------------
// TEST 5: Verify PDF Generation Still Contains Complete Pricing
// -----------------------------------------------------------------
console.log('\nTest 5: Verify PDF Engine Still Contains Complete Pricing Details');

const pdfEngineSource = fs.readFileSync(path.join(process.cwd(), 'lib/exterior/pdf-engine.ts'), 'utf8');
assert(pdfEngineSource.includes('APPLICABLE CONSTRUCTION RATE'), 'PDF contains Construction Rate breakdown');
assert(pdfEngineSource.includes('ESTIMATED TOTAL QUOTATION'), 'PDF contains Estimated Total Quotation');
assert(pdfEngineSource.includes('APPLICABLE DESIGN CONSULTANCY RATE'), 'PDF contains Design Rate breakdown');
assert(pdfEngineSource.includes('ESTIMATED DESIGN FEE'), 'PDF contains Estimated Design Fee');
assert(pdfEngineSource.includes('Full Architectural Design Included'), 'PDF contains Architectural Design Included badge');

console.log('\n========================================================================');
console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('========================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
