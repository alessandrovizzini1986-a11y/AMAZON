/** Compressione gzip nel browser (CompressionStream), per i file condivisi sul sito. */
export const comprimibile = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

async function passa(b: Uint8Array, s: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s)).arrayBuffer());
}
export const comprimi = (b: Uint8Array) => passa(b, new CompressionStream("gzip"));
export const decomprimi = (b: Uint8Array) => passa(b, new DecompressionStream("gzip"));
