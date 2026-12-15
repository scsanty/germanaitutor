import { describe, it, expect, vi } from 'vitest';
import { join } from 'node:path';
import { createDbClient } from '../db/client';
import { createProfileService } from './profileService';
import { createDeckService, DeckError } from './deckService';
import { testUser } from '@/test/users';

// Task 7: two users on one database. Anna's deck words, answers and starter import never reach Ben.
const FIXTURES = join('test', 'fixtures', 'wortlisten');
const normalize = vi.fn(async (word: string) => ({ ok: true as const, lemma: word, partOfSpeech: 'noun', plural: null, meaningEn: `${word} en`, meaningDe: 'y' }));

function twoUsers() {
  const db = createDbClient(':memory:');
  const deckOf = (userId: string) => {
    createProfileService(db, { userId }).updateProfile({ onboardingComplete: true, newWordsPerDay: 2 });
    return createDeckService(db, { userId, now: () => new Date(2026, 8, 29, 10), normalize, listDir: FIXTURES });
  };
  const anna = testUser(db, { id: 'anna' });
  const ben = testUser(db, { id: 'ben' });
  return { db, anna, ben, annaDeck: deckOf(anna), benDeck: deckOf(ben) };
}

const count = (db: ReturnType<typeof createDbClient>, sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

describe('deckService per user', () => {
  it("imports the starter lists for each user, even when another user already has them", () => {
    const { db, annaDeck, benDeck } = twoUsers();
    expect(annaDeck.getDeck().cards).toHaveLength(2);
    const annaItems = count(db, "SELECT COUNT(*) AS n FROM vocabulary_items WHERE user_id = 'anna'");
    expect(annaItems).toBeGreaterThan(0);
    expect(benDeck.getDeck().cards).toHaveLength(2);
    expect(count(db, "SELECT COUNT(*) AS n FROM vocabulary_items WHERE user_id = 'ben'")).toBe(annaItems);
    expect(count(db, "SELECT COUNT(*) AS n FROM vocabulary_srs_state WHERE user_id = 'ben'")).toBe(2);
  });

  it("introduces each user's own quota: Anna's introductions today don't use up Ben's", () => {
    const { db, annaDeck, benDeck } = twoUsers();
    annaDeck.getDeck();
    annaDeck.getDeck();
    benDeck.getDeck();
    expect(count(db, "SELECT COUNT(*) AS n FROM vocabulary_items WHERE user_id = 'ben' AND introduced_on IS NOT NULL")).toBe(2);
    expect(count(db, "SELECT COUNT(*) AS n FROM vocabulary_items WHERE user_id = 'anna' AND introduced_on IS NOT NULL")).toBe(2);
  });

  it("shows, lists and counts only the user's own cards and answers", async () => {
    const { annaDeck, benDeck } = twoUsers();
    await annaDeck.addWord('Zebra');
    const annaCards = annaDeck.getDeck().cards;
    expect(annaCards.map((c) => c.lemma)).toContain('Zebra');
    expect(benDeck.getDeck().cards.map((c) => c.lemma)).not.toContain('Zebra');
    expect(annaDeck.listWords('zebra')).toHaveLength(1);
    expect(benDeck.listWords('zebra')).toEqual([]);
    for (const card of annaCards) annaDeck.answer(card.itemId, 'knew');
    expect(annaDeck.getDeck().answeredToday).toBe(annaCards.length);
    expect(benDeck.getDeck().answeredToday).toBe(0);
    expect(benDeck.getDeck().dueCount).toBe(2);
  });

  it("refuses to answer another user's card, as if it did not exist, and leaves it untouched", async () => {
    const { db, annaDeck, benDeck } = twoUsers();
    const { itemId } = await annaDeck.addWord('Zebra');
    const before = db.prepare('SELECT * FROM vocabulary_srs_state WHERE item_id = ?').get(itemId);
    expect(() => benDeck.answer(itemId, 'knew')).toThrow(DeckError);
    expect(() => benDeck.answer(itemId, 'knew')).toThrow(/not found/);
    expect(db.prepare('SELECT * FROM vocabulary_srs_state WHERE item_id = ?').get(itemId)).toEqual(before);
    expect(count(db, 'SELECT COUNT(*) AS n FROM vocabulary_answers')).toBe(0);
  });

  it("adds a word Anna already has as a new item of Ben's", async () => {
    const { db, annaDeck, benDeck } = twoUsers();
    await annaDeck.addWord('Zebra');
    await expect(benDeck.addWord('Zebra')).resolves.toMatchObject({ status: 'added' });
    expect(count(db, "SELECT COUNT(*) AS n FROM vocabulary_items WHERE lemma = 'Zebra'")).toBe(2);
  });

  it('stamps answers with their user', async () => {
    const { db, annaDeck } = twoUsers();
    const card = annaDeck.getDeck().cards[0];
    annaDeck.answer(card.itemId, 'knew');
    expect(db.prepare('SELECT user_id FROM vocabulary_answers').all()).toEqual([{ user_id: 'anna' }]);
  });
});
