# Bag & money (TARGET Decisions 11 and 19)

Per-campaign settings, stored flat on the campaign doc (Home > Campaign Settings > Bag & money). Missing fields read as
the defaults (`utils/bagMoney.ts bagSettingsOf`; firestore.rules uses the same defaults).

| Field | Values | Default |
|---|---|---|
| `bag_mode` | `open` / `shop` / `dm_only` | `open` |
| `shop_scope` | `campaign` / `location` | `campaign` |
| `sell_percent` | 0-100 | 50 (the games sell at half price) |
| `prize_money` | `formula` / `manual` | `formula` |
| `starting_money` | `campaign` / `per_trainer` | `campaign` |
| `starting_money_amount` | ₽ | 3000 (Bulbapedia "Pokémon Dollar" > Acquisition: ₽3,000 in Gens I-VI) |
| `open_oversight` | `log` / `undo` / `approval` | `undo` |
| `player_trading` | bool | true |

## Activity log

Every change to a trainer's money or bag goes through `firebase/bagLog.ts commitBagChange`: one Firestore transaction
writes the trainers' new `money` / `inventory`, `bag_log_id`, and an entry in `campaigns/{id}/bag_log`:
`trainer_ids`, `deltas` (per trainer: money and item quantity changes, with an item snapshot), `before` / `after`
(money and the touched items' quantities), `kind` (edit, use, buy, sell, trade, prize, undo), `summary`, `actor_uid`,
`actor_role`, `actor_name`, `status` (applied, pending, rejected, reverted), `at` (server time).

- Undo (DM, unless `open_oversight` is `log`) applies the opposite delta to the bag as it is now, stopping at 0, marks
  the entry `reverted` and logs an `undo` entry.
- Approval (`open_oversight: approval`, Open mode): a player's change is written as a `pending` entry only. The DM's
  Approve applies it to the current bag (refused if the money or items are gone); Reject marks it `rejected`.

## What firestore.rules enforce, and what they can't

Enforced (rules tests in `rules-tests/firestore.rules.test.mjs`):
- A player's write to their `money` or `inventory` must set `bag_log_id` to a new log entry written by them in the
  same transaction (`getAfter`). Nothing a player changes goes unlogged.
- Players create log entries only as themselves (`actor_uid`, `actor_role: 'player'`), with the server time, in their
  own campaign; they never edit or delete entries.
- `dm_only`: players can't write money, inventory or log entries.
- `approval` (Open mode): players can't write money or inventory; their log entries must be `pending`.
- Trading off: players can't write another trainer at all. Trading on: see the Trading section.

Not enforceable without a backend (the app enforces them; the log shows what happened):
- **Shop mode prices and items.** Rules can't look up a price, so a Shop-mode player's logged write to their own money
  and bag is allowed. The app only offers Buy and Sell in Shop mode, and each purchase or sale is a `buy` / `sell` log
  entry with the shop id, so a hand-made write stands out in the DM's log.
- That a log entry's numbers match the write it came with.
