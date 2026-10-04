import { ticketElevation } from './elevation';

describe('票根阴影', () => {
  it('浅色 elevation 1，深色 2', () => {
    expect(ticketElevation('light')).toBe(1);
    expect(ticketElevation('dark')).toBe(2);
  });
});
