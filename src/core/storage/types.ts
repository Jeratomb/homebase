export interface FileStorage {
  put(householdId: string, data: ArrayBuffer, contentType: "image/jpeg" | "image/png" | "image/webp"): Promise<{ fileId: string }>;
  get(householdId: string, fileId: string): Promise<{ data: ArrayBuffer; contentType: string } | null>;
  remove(householdId: string, fileId: string): Promise<boolean>;
}
