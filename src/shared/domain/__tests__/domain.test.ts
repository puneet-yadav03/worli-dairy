/// <reference types="jest" />
import cutoffVectors from '../../../../test-vectors/cutoff.json';
import lockoutVectors from '../../../../test-vectors/lockout.json';
import moneyVectors from '../../../../test-vectors/money.json';
import offerVectors from '../../../../test-vectors/offers.json';
import { earliestEditableDateIst } from '../cutoff';
import { evaluateDeliveryTiming } from '../lockout';
import { computeIntroPriceDiscountPreview, computeRechargeBonusPreview } from '../offers';
import { formatPaise } from '@/shared/lib/money';

describe('shared domain test vectors', () => {
  test.each(cutoffVectors)('cutoff: $name', (vec) => {
    expect(earliestEditableDateIst(vec.nowUtc, vec.cutoffTime)).toBe(vec.expectedDate);
  });

  test('cutoff ignores process TZ env changes', () => {
    const prevTz = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      expect(earliestEditableDateIst('2026-12-07T14:29:59Z', '20:00')).toBe('2026-12-08');
      expect(earliestEditableDateIst('2026-12-07T14:30:00Z', '20:00')).toBe('2026-12-09');
    } finally {
      process.env.TZ = prevTz;
    }
  });

  test.each(lockoutVectors)('lockout: $name', (vec) => {
    const res = evaluateDeliveryTiming({
      deliveryDate: vec.deliveryDate,
      lockoutTime: vec.lockoutTime,
      receivedAtUtc: vec.receivedAtUtc,
      anchorServerTimeUtc: vec.anchorServerTimeUtc,
      elapsedMs: vec.elapsedMs,
      syncGraceMinutes: vec.syncGraceMinutes,
      anchorMaxAgeMinutes: vec.anchorMaxAgeMinutes
    });
    expect(res.allowed).toBe(vec.expectedAllowed);
    expect(res.verification).toBe(vec.expectedVerification);
    expect(res.code).toBe(vec.expectedCode);
  });

  test.each(moneyVectors)('money: $paise paise -> $expected', (vec) => {
    expect(formatPaise(vec.paise, vec.showDecimals)).toBe(vec.expected);
  });

  test('offers preview vectors', () => {
    for (const vec of offerVectors) {
      if (vec.kind === 'recharge_bonus') {
        expect(
          computeRechargeBonusPreview(
            vec.amountPaise!,
            vec.minRechargePaise!,
            vec.bonusPaise!
          )
        ).toBe(vec.expectedBonusPaise);
      } else if (vec.kind === 'intro_price') {
        expect(
          computeIntroPriceDiscountPreview(
            vec.unitPricePaise!,
            vec.quantity!,
            vec.introUnitPricePaise!,
            vec.maxUnitsPerDay!
          )
        ).toBe(vec.expectedDiscountPaise);
      }
    }
  });
});
