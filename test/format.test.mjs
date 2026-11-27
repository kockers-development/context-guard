import assert from 'node:assert/strict';
import test from 'node:test';
import { fmtTokensRu, formatSteps, plural } from '../src/format.mjs';

test('fmtTokensRu formats Russian units without k', () => {
  assert.equal(fmtTokensRu(0), '0');
  assert.equal(fmtTokensRu(450), '450');
  assert.equal(fmtTokensRu(2300), '2,3\u00A0тыс.');
  assert.equal(fmtTokensRu(4000), '4\u00A0тыс.');
  assert.equal(fmtTokensRu(47120), '47\u00A0тыс.');
  assert.equal(fmtTokensRu(250000), '250\u00A0тыс.');
  assert.equal(fmtTokensRu(1000000), '1\u00A0млн');
  assert.equal(fmtTokensRu(38766803), '38,8\u00A0млн');
  assert.equal(fmtTokensRu(1250000000), '1,3\u00A0млрд');
});

test('plural and formatSteps handle Russian declensions', () => {
  assert.equal(plural(1, 'шаг', 'шага', 'шагов'), 'шаг');
  assert.equal(plural(2, 'шаг', 'шага', 'шагов'), 'шага');
  assert.equal(plural(5, 'шаг', 'шага', 'шагов'), 'шагов');
  assert.equal(plural(11, 'шаг', 'шага', 'шагов'), 'шагов');
  assert.equal(plural(21, 'шаг', 'шага', 'шагов'), 'шаг');
  assert.equal(formatSteps(175), '175 шагов');
});
