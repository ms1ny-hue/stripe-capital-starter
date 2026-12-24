// What your platform remembers. In memory here. In production use your database, with a unique key on each id.
export function createStore() {
  const seen = new Set(), offers = new Map(), notices = new Map(), transactions = new Map(); // a Map keeps the order of arrival
  return {
    hasSeen: async id => seen.has(id),
    markSeen: async id => { seen.add(id); },
    saveOffer: async offer => { offers.set(offer.id, offer); },
    offersFor: async account => [...offers.values()].filter(o => o.account === account),
    // One notice per offer. sentAt: the email went out. deliveredAt: Stripe was told.
    notice: async offerId => notices.get(offerId) ?? {},
    saveNotice: async (offerId, patch) => { notices.set(offerId, {...notices.get(offerId), ...patch}); },
    saveTransaction: async t => { transactions.set(t.id, t); },
    transactionsFor: async account => [...transactions.values()].reverse().filter(t => t.account === account).sort((a, b) => b.created_at - a.created_at),
  };
}
