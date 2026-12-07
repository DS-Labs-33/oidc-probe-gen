import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateDiscountAmount,
  calculateStorewideUnitPrice,
} from '../modules/coupons/coupon-pricing';
import {
  allocateShiprocketLineDiscounts,
  calculateShiprocketNetSubtotal,
} from '../modules/shipping/shiprocket-pricing';
import { ProductRepository } from '../modules/products/products.repository';

test('storewide percentage is applied to the current selling price after the MRP markdown', () => {
  const mrp = 2_000;
  const currentSellingPrice = 1_000;

  const finalPrice = calculateStorewideUnitPrice(currentSellingPrice, 20);
  assert.equal(finalPrice, 800);
  assert.equal(finalPrice, mrp * (1 - 50 / 100) * (1 - 20 / 100));
});

test('storewide unit prices round to paise', () => {
  assert.equal(calculateStorewideUnitPrice(999.99, 15), 849.99);
});

test('percentage discounts round aggregate totals to paise and respect coupon caps', () => {
  assert.equal(calculateDiscountAmount({ type: 'PERCENTAGE', value: 15 }, 999.99), 150);
  assert.equal(calculateDiscountAmount({ type: 'PERCENTAGE', value: 15 }, 100.04), 15.01);
  assert.equal(calculateDiscountAmount({ type: 'PERCENTAGE', value: 15, maxDiscountAmount: 100 }, 999.99), 100);
});

test('manual fixed discounts cannot exceed the product subtotal', () => {
  assert.equal(calculateDiscountAmount({ type: 'FIXED_AMOUNT', value: 500 }, 199.99), 199.99);
});

test('free shipping does not create a merchandise discount', () => {
  assert.equal(calculateDiscountAmount({ type: 'FREE_SHIPPING', value: 99 }, 500), 0);
});

test('a 100 percent storewide offer cannot produce a negative product price', () => {
  assert.equal(calculateStorewideUnitPrice(250, 100), 0);
});

test('Shiprocket subtotal is merchandise value after discount, without shipping', () => {
  assert.equal(calculateShiprocketNetSubtotal(1_000, 150), 850);
  assert.equal(calculateShiprocketNetSubtotal(1_000, 1_500), 0);
});

test('Shiprocket line discounts allocate all discount paise without exceeding line totals', () => {
  const discounts = allocateShiprocketLineDiscounts([
    { sellingPrice: 150, units: 2 },
    { sellingPrice: 250, units: 2 },
  ], 120);

  assert.deepEqual(discounts, [45, 75]);
  assert.equal(discounts.reduce((sum, amount) => sum + amount, 0), 120);
  assert.deepEqual(allocateShiprocketLineDiscounts([
    { sellingPrice: 0.01, units: 1 },
    { sellingPrice: 0.01, units: 1 },
    { sellingPrice: 0.01, units: 1 },
  ], 0.02), [0.01, 0.01, 0]);
});

function assertContiguousParameters(sql: string, values: unknown[]) {
  const matches = Array.from(sql.matchAll(/\$(\d+)/g), m => parseInt(m[1], 10));
  const uniqueIndices = Array.from(new Set(matches)).sort((a, b) => a - b);

  assert.equal(
    values.length,
    uniqueIndices.length,
    `Query parameters count mismatch: SQL has ${uniqueIndices.length} placeholders but values array has ${values.length}`
  );

  for (let i = 1; i <= values.length; i++) {
    assert.ok(
      uniqueIndices.includes(i),
      `SQL query is missing parameter $${i}! Placeholders in query: [${uniqueIndices.join(', ')}]`
    );
  }
}

test('storewide offer does not introduce unused parameter or parameter gap on default storefront product query', () => {
  const repo = new ProductRepository();
  const { sql, values } = repo.buildProductsQuery({
    priceMultiplier: 0.8,
    isAdmin: false,
    limit: 20,
    page: 1,
  });

  // Default query should have limit and offset as $1 and $2
  assertContiguousParameters(sql, values);
  assert.equal(values.length, 2);
  assert.equal(values[0], 20); // limit
  assert.equal(values[1], 0);  // offset
  assert.ok(!sql.includes('$3'), 'SQL should not have phantom parameter $3');
  assert.ok(sql.includes('$1') && sql.includes('$2'), 'SQL should contain $1 and $2');
});

test('storewide offer binds priceMultiplier contiguously when filtering by minPrice and maxPrice', () => {
  const repo = new ProductRepository();
  const { sql, values } = repo.buildProductsQuery({
    priceMultiplier: 0.8,
    isAdmin: false,
    minPrice: 500,
    maxPrice: 1500,
    limit: 20,
    page: 1,
  });

  assertContiguousParameters(sql, values);
  assert.equal(values.length, 5);
  // priceMultiplier, minPrice, maxPrice, limit, offset
  assert.equal(values[0], 0.8);
  assert.equal(values[1], 500);
  assert.equal(values[2], 1500);
  assert.equal(values[3], 20);
  assert.equal(values[4], 0);
  assert.ok(sql.includes('ROUND(p.selling_price * $1::numeric, 2) >= $2'));
  assert.ok(sql.includes('ROUND(p.selling_price * $1::numeric, 2) <= $3'));
});

test('storewide offer binds priceMultiplier contiguously when sorting by price', () => {
  const repo = new ProductRepository();
  const { sql, values } = repo.buildProductsQuery({
    priceMultiplier: 0.75,
    isAdmin: false,
    sort: 'price_asc',
    limit: 12,
    page: 2,
  });

  assertContiguousParameters(sql, values);
  assert.equal(values.length, 3);
  assert.equal(values[0], 0.75);
  assert.equal(values[1], 12);
  assert.equal(values[2], 12);
  assert.ok(sql.includes('ORDER BY ROUND(p.selling_price * $1::numeric, 2) ASC'));
});

test('storewide offer reuses priceMultiplier across filter and sort without duplicates', () => {
  const repo = new ProductRepository();
  const { sql, values } = repo.buildProductsQuery({
    categorySlugs: ['maternity-bra'],
    priceMultiplier: 0.85,
    isAdmin: false,
    minPrice: 300,
    sort: 'price_desc',
    limit: 10,
    page: 1,
  });

  assertContiguousParameters(sql, values);
  assert.equal(values.length, 5);
  // categorySlugs, priceMultiplier, minPrice, limit, offset
  assert.deepEqual(values[0], ['maternity-bra']);
  assert.equal(values[1], 0.85);
  assert.equal(values[2], 300);
  assert.equal(values[3], 10);
  assert.equal(values[4], 0);
  assert.ok(sql.includes('ORDER BY ROUND(p.selling_price * $2::numeric, 2) DESC'));
});

test('admin queries ignore priceMultiplier and generate contiguous parameters', () => {
  const repo = new ProductRepository();
  const { sql, values } = repo.buildProductsQuery({
    priceMultiplier: 0.5,
    isAdmin: true,
    minPrice: 500,
    sort: 'price_asc',
    limit: 20,
    page: 1,
  });

  assertContiguousParameters(sql, values);
  assert.ok(!values.includes(0.5), 'Admin query must not include storewide price multiplier');
  assert.ok(sql.includes('p.selling_price >= $1'));
  assert.ok(sql.includes('ORDER BY p.selling_price ASC'));
});
