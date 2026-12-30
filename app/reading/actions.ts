"use server";

import { requireUser } from "@/lib/auth";
import { deleteBook, listBooks, saveBook } from "@/lib/reading";
import type { Book } from "@/lib/readingText";

/** 책 하나 저장. 바뀐 목록을 돌려준다 (안 되면 null) */
export async function saveReading(x: Record<string, unknown>): Promise<{ id: number; books: Book[] } | null> {
  const user = await requireUser("/reading");
  const id = saveBook(user.id, x);
  return id ? { id, books: listBooks(user.id) } : null;
}

export async function deleteReading(id: number): Promise<Book[] | null> {
  const user = await requireUser("/reading");
  return deleteBook(user.id, Number(id)) ? listBooks(user.id) : null;
}
