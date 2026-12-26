import { runInNewContext } from 'node:vm';
import { PAGE_SCRIPT } from '../pageScript';

describe('browser TTS highlight', () => {
  it('restores the original background when playback pauses or stops', () => {
    const paragraph = {
      innerText: 'A spoken paragraph.',
      style: { backgroundColor: 'navy' },
      querySelector: () => null,
      scrollIntoView: jest.fn(),
    };
    const postMessage = jest.fn();
    const window = { ReactNativeWebView: { postMessage } };
    runInNewContext(PAGE_SCRIPT, {
      window,
      document: {
        querySelectorAll: () => [paragraph],
        addEventListener: jest.fn(),
        documentElement: { outerHTML: '<p>A spoken paragraph.</p>' },
        title: 'Example',
      },
      navigator: { userAgent: 'test' },
      location: { href: 'https://example.com/' },
    });
    const api = (
      window as unknown as {
        __lnl: {
          highlight(text: string, follow: boolean): void;
          clearHighlight(): void;
        };
      }
    ).__lnl;

    api.highlight(paragraph.innerText, true);
    expect(paragraph.style.backgroundColor).toBe('rgba(255, 196, 0, 0.28)');
    expect(paragraph.scrollIntoView).toHaveBeenCalledTimes(1);
    api.clearHighlight();
    expect(paragraph.style.backgroundColor).toBe('navy');
    api.clearHighlight();
    expect(paragraph.style.backgroundColor).toBe('navy');
  });
});
