jest.mock('expo-file-system', () => {
  class MockFile {
    name: string;
    delete = jest.fn();
    constructor(name: string) {
      this.name = name;
    }
  }
  class MockDirectory {
    list() {
      return mockListEntries;
    }
  }
  let mockListEntries: MockFile[] = [];
  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { cache: 'mock-cache-dir' },
    __setMockEntries: (entries: MockFile[]) => {
      mockListEntries = entries;
    },
    __setMockListError: (error: Error | null) => {
      MockDirectory.prototype.list = error
        ? () => {
            throw error;
          }
        : () => mockListEntries;
    },
  };
});

import { File } from 'expo-file-system';
import { sweepStaleExportFiles } from '../exportFileCleanup';

const mockFileSystem = jest.requireMock('expo-file-system') as {
  __setMockEntries: (entries: InstanceType<typeof File>[]) => void;
  __setMockListError: (error: Error | null) => void;
};

describe('sweepStaleExportFiles', () => {
  beforeEach(() => {
    mockFileSystem.__setMockEntries([]);
    mockFileSystem.__setMockListError(null);
  });

  it('deletes leftover data-export and HSA/FSA letter files', () => {
    const dataExport = new File('diet-app-export-1700000000000.json');
    const letter = new File('hsa-fsa-letter-of-medical-necessity-1700000000000.txt');
    mockFileSystem.__setMockEntries([dataExport, letter]);

    sweepStaleExportFiles();

    expect(dataExport.delete).toHaveBeenCalledTimes(1);
    expect(letter.delete).toHaveBeenCalledTimes(1);
  });

  it('leaves unrelated cache files alone', () => {
    const unrelated = new File('some-other-cache-file.tmp');
    mockFileSystem.__setMockEntries([unrelated]);

    sweepStaleExportFiles();

    expect(unrelated.delete).not.toHaveBeenCalled();
  });

  it('does not throw if listing the cache directory fails', () => {
    mockFileSystem.__setMockListError(new Error('directory not found'));

    expect(() => sweepStaleExportFiles()).not.toThrow();
  });

  it('does not throw if an individual file fails to delete', () => {
    const stubborn = new File('diet-app-export-1700000000000.json');
    (stubborn.delete as jest.Mock).mockImplementation(() => {
      throw new Error('locked');
    });
    mockFileSystem.__setMockEntries([stubborn]);

    expect(() => sweepStaleExportFiles()).not.toThrow();
  });
});
