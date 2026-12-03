// Keep punctuation, units and whitespace verbatim so copying the whole note is lossless.
export function readingSegments(text) {
  if (typeof text !== "string" || text.length < (/\p{Script=Han}/u.test(text) ? 46 : 110)) return [text];
  const chunks = text.match(/[^。！？；;]+(?:[。！？；;]+\s*|$)|[。！？；;]+\s*/gu) || [text];
  if (chunks.length === 1 && /[.!?]\s+\p{Lu}/u.test(text) && typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("en",{granularity:"sentence"}).segment(text),part=>part.segment);
  }
  return chunks;
}
