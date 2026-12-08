import { describe, expect, it } from 'vitest';
import { parseSseBuffer, safeJsonParse } from './aiClient';

describe('aiClient', () => {
  it('safeJsonParse strips markdown fences and falls back on invalid JSON', () => {
    expect(safeJsonParse('```json\n[{"a":1}]\n```', [])).toEqual([{ a: 1 }]);
    expect(safeJsonParse('not-json', { ok: false })).toEqual({ ok: false });
    expect(safeJsonParse([{ b: 2 }], [])).toEqual([{ b: 2 }]);
  });

  it('parseSseBuffer handles chunk, context, incomplete trailing line, and error events', () => {
    const chunks: string[] = [];
    const contexts: string[] = [];

    const leftover = parseSseBuffer(
      'event: context\ndata: {"context":"ctx"}\n\nevent: chunk\ndata: {"chunk":"hi "}\n\nevent: chunk\ndata: {"chunk":',
      {
        onChunk: (c) => chunks.push(c),
        onContext: (ctx) => contexts.push(ctx),
      }
    );

    expect(contexts).toEqual(['ctx']);
    expect(chunks).toEqual(['hi ']);
    expect(leftover).toBe('data: {"chunk":');

    expect(() =>
      parseSseBuffer('event: error\ndata: {"message":"Provider timeout"}\n', {
        onChunk: () => {},
      })
    ).toThrow('Provider timeout');
  });
});
