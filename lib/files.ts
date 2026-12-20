import "server-only";
import path from "node:path";
import { all, get, UPLOAD_DIR } from "./db";

export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20MB

export type FileRow = {
  id: number;
  team_id: number;
  uploader_id: number;
  uploader_name: string;
  name: string;
  mime: string;
  size: number;
  stored_name: string;
  created_at: string;
};

const SELECT = `SELECT f.*, u.name AS uploader_name FROM files f JOIN users u ON u.id = f.uploader_id`;

export function listFiles(teamId: number): FileRow[] {
  return all<FileRow>(`${SELECT} WHERE f.team_id = ? ORDER BY f.id DESC`, teamId);
}

export function getFile(id: number): FileRow | undefined {
  return get<FileRow>(`${SELECT} WHERE f.id = ?`, id);
}

export function storedPath(file: Pick<FileRow, "team_id" | "stored_name">): string {
  return path.join(UPLOAD_DIR, String(file.team_id), file.stored_name);
}
