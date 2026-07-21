const mockWrite = jest.fn();
const mockFileCtor = jest.fn().mockImplementation((_dir: unknown, name: string) => ({
  write: mockWrite,
  uri: `file:///mock-cache/${name}`,
}));
jest.mock('expo-file-system', () => ({
  File: function (dir: unknown, name: string) {
    return mockFileCtor(dir, name);
  },
  Paths: { cache: 'mock-cache-dir' },
}));

const mockIsAvailableAsync = jest.fn();
const mockShareAsync = jest.fn();
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailableAsync(),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

jest.mock('../exportData', () => ({
  buildLocalDataExport: jest.fn(),
}));

import { exportLocalDataToFile } from '../exportToFile';
import { buildLocalDataExport } from '../exportData';

const mockedBuildLocalDataExport = buildLocalDataExport as jest.Mock;

describe('exportLocalDataToFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedBuildLocalDataExport.mockResolvedValue({ contentVersion: 1, exportedAt: '2026-07-21T00:00:00.000Z', conditions: [] });
    mockIsAvailableAsync.mockResolvedValue(true);
    mockShareAsync.mockResolvedValue(undefined);
  });

  it('writes the export as JSON to a cache file and opens the share sheet', async () => {
    await exportLocalDataToFile({} as never);

    expect(mockWrite).toHaveBeenCalledWith(expect.stringContaining('"contentVersion": 1'));
    expect(mockShareAsync).toHaveBeenCalledWith(
      expect.stringContaining('file:///mock-cache/'),
      expect.objectContaining({ mimeType: 'application/json' }),
    );
  });

  it('throws rather than silently no-op-ing when sharing is unavailable on this device', async () => {
    mockIsAvailableAsync.mockResolvedValue(false);

    await expect(exportLocalDataToFile({} as never)).rejects.toThrow('Sharing is not available');
    expect(mockShareAsync).not.toHaveBeenCalled();
  });
});
