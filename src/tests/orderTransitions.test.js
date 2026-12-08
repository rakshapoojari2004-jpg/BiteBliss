import { describe, expect, it } from 'vitest';
import { getAllowedNextStatuses } from '../utils/orderTransitions';

describe('getAllowedNextStatuses', () => {
  it('routes delivery orders from ready to out_for_delivery (not ready_for_pickup)', () => {
    const next = getAllowedNextStatuses('ready', 'delivery');
    expect(next).toContain('out_for_delivery');
    expect(next).not.toContain('ready_for_pickup');
  });

  it('routes pickup orders from ready to ready_for_pickup (not out_for_delivery)', () => {
    const next = getAllowedNextStatuses('ready', 'pickup');
    expect(next).toContain('ready_for_pickup');
    expect(next).not.toContain('out_for_delivery');
  });

  it('has no transitions out of refunded', () => {
    expect(getAllowedNextStatuses('refunded', 'delivery')).toEqual([]);
  });
});
