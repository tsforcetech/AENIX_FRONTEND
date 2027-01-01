import { describe, expect, it } from 'vitest';
import { serverHasPreview } from './preview-support';

describe('billing preview support', () => {
  it('blocks the deployed pre-preview server and unknown answers', () => {
    expect(serverHasPreview('3b7524c04d37399e6bdb06f7f9833d0afdea21a8')).toBe(false);
    expect(serverHasPreview(undefined)).toBe(false);
    expect(serverHasPreview('')).toBe(false);
    expect(serverHasPreview('3b7524c')).toBe(false);
  });
  it('allows the preview release and later commits', () => {
    expect(serverHasPreview('38d52f336afb936d04990dddaace968de00f8b06')).toBe(true);
    expect(serverHasPreview('38D52F336AFB936D04990DDDAACE968DE00F8B06')).toBe(true);
    // DEC30-CHK: the live Development server (consolidated handoff 2026-12-30).
    expect(serverHasPreview('1121f58fbf3db465f51359a52feec5e9180507bf')).toBe(true);
  });
});
