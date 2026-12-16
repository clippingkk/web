import { and, desc, eq, gt, isNull, lt, max, or, sql } from 'drizzle-orm'

import type {
  ChatMetadata,
  ChatUIMessage,
  Conversation,
  ConversationSummary,
} from '@/lib/ai/chat'

import { getDatabase } from '../../db'
import {
  aiConversations,
  aiMessages,
  type AiConversation,
} from '../../db/schema'
import { ApiError } from '../../errors'

/** Stored conversations: one reader's, newest first (docs/ai-chat.md). */

const db = () => getDatabase().db
const PAGE = 30

const notFound = () => new ApiError('Conversation not found', 404, 'NOT_FOUND')

const summary = (row: AiConversation): ConversationSummary => ({
  id: row.id,
  title: row.title,
  lastMessageAt: row.lastMessageAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
})

export async function ownConversation(userId: number, id: string) {
  const row = await db().query.aiConversations.findFirst({
    where: and(
      eq(aiConversations.id, id),
      eq(aiConversations.userId, userId),
      isNull(aiConversations.deletedAt)
    ),
  })
  if (!row) throw notFound()
  return row
}

/** The conversation, created on its first message. Another reader's id is a 404. */
export async function openConversation(
  userId: number,
  id: string,
  model: string
) {
  await db()
    .insert(aiConversations)
    .values({ id, userId, model })
    .onConflictDoNothing()
  return ownConversation(userId, id)
}

export async function loadMessages(
  conversationId: string
): Promise<ChatUIMessage[]> {
  const rows = await db()
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversationId))
    .orderBy(aiMessages.seq)
  return rows.map((row) => ({
    id: row.id,
    role: row.role as ChatUIMessage['role'],
    parts: row.parts as ChatUIMessage['parts'],
    ...(row.metadata ? { metadata: row.metadata as ChatMetadata } : {}),
  }))
}

/** Appends messages in order and moves the conversation to the top of the list. */
export async function appendMessages(
  userId: number,
  conversationId: string,
  messages: readonly ChatUIMessage[]
) {
  if (!messages.length) return
  await db().transaction(async (tx) => {
    const [conversation] = await tx
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.id, conversationId))
      .for('update')
    const [{ last }] = await tx
      .select({ last: max(aiMessages.seq) })
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, conversationId))
    const now = new Date()
    await tx
      .insert(aiMessages)
      .values(
        messages.map((message, index) => ({
          conversationId,
          id: message.id,
          userId,
          seq: (last ?? 0) + index + 1,
          role: message.role,
          parts: message.parts,
          metadata: message.metadata ?? null,
          createdAt: now,
        }))
      )
      .onConflictDoNothing()
    await tx
      .update(aiConversations)
      .set({
        messageCount: conversation.messageCount + messages.length,
        lastMessageAt: now,
        updatedAt: now,
      })
      .where(eq(aiConversations.id, conversationId))
  })
}

/** Drops every message after the last one the reader wrote, for a regenerate. */
export async function dropAfterLastUserMessage(
  conversationId: string,
  messages: readonly ChatUIMessage[]
) {
  const lastUser = messages.findLastIndex((message) => message.role === 'user')
  if (lastUser < 0) throw new ApiError('Nothing to answer again', 400)
  const dropped = messages.slice(lastUser + 1)
  if (dropped.length) {
    const [{ seq }] = await db()
      .select({ seq: aiMessages.seq })
      .from(aiMessages)
      .where(
        and(
          eq(aiMessages.conversationId, conversationId),
          eq(aiMessages.id, messages[lastUser].id)
        )
      )
    await db()
      .delete(aiMessages)
      .where(
        and(
          eq(aiMessages.conversationId, conversationId),
          gt(aiMessages.seq, seq)
        )
      )
    await db()
      .update(aiConversations)
      .set({
        messageCount: sql`greatest(${aiConversations.messageCount} - ${dropped.length}, 0)`,
      })
      .where(eq(aiConversations.id, conversationId))
  }
  return messages.slice(0, lastUser + 1)
}

export async function setTitle(conversationId: string, title: string) {
  await db()
    .update(aiConversations)
    .set({ title, updatedAt: new Date() })
    .where(
      and(eq(aiConversations.id, conversationId), isNull(aiConversations.title))
    )
}

function encodeCursor(row: AiConversation) {
  return Buffer.from(`${row.lastMessageAt.toISOString()}|${row.id}`).toString(
    'base64url'
  )
}

function decodeCursor(value: string) {
  const [at, id] = Buffer.from(value, 'base64url').toString().split('|')
  const date = new Date(at)
  if (Number.isNaN(date.getTime()) || !id) throw new ApiError('Invalid cursor')
  return { at: date, id }
}

export async function listConversations(userId: number, cursor?: string) {
  const after = cursor ? decodeCursor(cursor) : null
  const rows = await db()
    .select()
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.userId, userId),
        isNull(aiConversations.deletedAt),
        sql`${aiConversations.messageCount} > 0`,
        after
          ? or(
              lt(aiConversations.lastMessageAt, after.at),
              and(
                eq(aiConversations.lastMessageAt, after.at),
                lt(aiConversations.id, after.id)
              )
            )
          : undefined
      )
    )
    .orderBy(desc(aiConversations.lastMessageAt), desc(aiConversations.id))
    .limit(PAGE + 1)
  const items = rows.slice(0, PAGE)
  return {
    items: items.map(summary),
    nextCursor:
      rows.length > PAGE && items.length ? encodeCursor(items.at(-1)!) : null,
  }
}

export async function getConversation(
  userId: number,
  id: string
): Promise<Conversation> {
  const row = await ownConversation(userId, id)
  return { ...summary(row), messages: await loadMessages(id) }
}

export async function renameConversation(
  userId: number,
  id: string,
  title: string
) {
  await ownConversation(userId, id)
  await db()
    .update(aiConversations)
    .set({ title, updatedAt: new Date() })
    .where(eq(aiConversations.id, id))
  return { id, title }
}

/** Deletes the conversation and its messages. What it cost stays in the usage history. */
export async function deleteConversation(userId: number, id: string) {
  await ownConversation(userId, id)
  await db().delete(aiConversations).where(eq(aiConversations.id, id))
  return { id }
}
