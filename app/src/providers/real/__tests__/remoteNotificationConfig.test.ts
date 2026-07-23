jest.mock('../signedFetch', () => ({
  signedGet: jest.fn(),
}));

import { signedGet } from '../signedFetch';
import { DEFAULT_DRIP_SCHEDULE_DAYS, getDripScheduleDays } from '../remoteNotificationConfig';

const mockedSignedGet = signedGet as jest.Mock;

describe('getDripScheduleDays', () => {
  beforeEach(() => {
    mockedSignedGet.mockReset();
  });

  it('returns the real value from /config on success', async () => {
    mockedSignedGet.mockResolvedValue({ ok: true, json: async () => ({ dripScheduleDays: [3, 6, 10] }) });

    expect(await getDripScheduleDays()).toEqual([3, 6, 10]);
    expect(mockedSignedGet).toHaveBeenCalledWith('/config');
  });

  it('falls back to the bundled default on a non-OK response', async () => {
    mockedSignedGet.mockResolvedValue({ ok: false, status: 502 });

    expect(await getDripScheduleDays()).toEqual(DEFAULT_DRIP_SCHEDULE_DAYS);
  });

  it('falls back to the bundled default when the network request throws', async () => {
    mockedSignedGet.mockRejectedValue(new Error('network unreachable'));

    expect(await getDripScheduleDays()).toEqual(DEFAULT_DRIP_SCHEDULE_DAYS);
  });

  it('falls back to the bundled default on a malformed response body', async () => {
    mockedSignedGet.mockResolvedValue({ ok: true, json: async () => ({ dripScheduleDays: 'not-an-array' }) });

    expect(await getDripScheduleDays()).toEqual(DEFAULT_DRIP_SCHEDULE_DAYS);
  });
});
