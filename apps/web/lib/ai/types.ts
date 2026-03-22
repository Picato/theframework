export interface EmbeddingProvider {
  embed(input: string | Buffer, type: "text" | "image" | "pdf"): Promise<number[]>;
  readonly dimensions: number;
  readonly provider: string;
}

export interface StorageProvider {
  upload(file: Buffer, path: string, contentType: string): Promise<string>;
  download(path: string): Promise<Buffer>;
  getSignedUrl(path: string, expiresIn: number): Promise<string>;
  delete(path: string): Promise<void>;
}
