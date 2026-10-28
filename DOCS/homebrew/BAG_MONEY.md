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

Every change to a trainer's money or bag goes through `firebase/bagLog.ts commitBagChange` (pages: `hooks/useBagWriter`
`write`; battle Bag items via `useTurnExecution spendBagItems`, thrown balls via `utils/capture.ts throwBall`, a new
trainer's starting money as an `edit` entry). `db.ts updateTrainer` refuses `money`/`inventory`, and
`src/utils/__tests__/bagWriterGuard.test.ts` fails on any direct write. It is one Firestore transaction that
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

## Shops

`campaigns/{id}/shops/{shopId}`: `name`, `open`, `items.<itemId> = { price, item }` (an item snapshot, official or
homebrew), `stock.<itemId>` (missing = unlimited), `bag_log_id`. Campaign scope uses the one shop `main` (made on the
DM's first visit to Trainer Manager > Shops); location scope lets the DM make several named shops, and the player picks
among the open ones.

- Default price when the DM stocks an item: the campaign's item price (`campaign.itemEconomics[id].cost`, Compendium),
  then PokéAPI's price, else 0. The DM edits it per shop. PokéAPI dropped the flat `cost` field in 2026 for per-game
  `prices[].purchase_price`, and many items (Potion, Poké Ball) have no prices there yet, so expect 0 for most items
  until the DM types a price or sets one in the Compendium (`pokeApi/items.ts itemCostOf` reads either shape).
- Buy (`firebase/shops.ts buyFromShop`): money down, the item into the bag, stock down, one transaction with a `buy`
  log entry (refused if money or stock runs out, or the shop closed).
- Sell: `sell_percent` of the shop's price for that item (or the default price if the shop doesn't stock it), rounded
  down; the item leaves the bag; stock is unchanged (shops don't restock from sales, as in the games).
- Rules: only the DM writes a shop, except that in Shop mode a campaign player may change `stock` (and `bag_log_id`) on
  an open shop, pointing at their own `buy` entry for that shop in the same transaction. Rules can't check that the
  stock went down by exactly what was bought, or the price paid.

## Prize money

Bulbapedia "Prize money" > Game mechanics: **Payout = Level × Base**, where Base is the trainer class's base payout and
Level is the level of the **last** Pokémon in the trainer's party (not the highest: Gen II Red pays ₽7,700 for his
last Pokémon, a Lv 77 Blastoise, despite a Lv 81 Pikachu). Multi battles pay the sum of each trainer's payout.
TARGET Decision 19 said "highest level"; the build follows the games.

Trainer classes don't exist yet, so the DM enters each opponent's base payout. Default ₽100: the Gym Leader's base
payout in Generations II and III (Bulbapedia's base payout table).

When the DM ends a battle (DMBattlePage End battle) in which every opposing trainer Pokémon fainted, the prize dialog
opens (PrizeMoneyDialog): formula mode prefills base × last level per opponent, summed; the DM can edit the bases, the
levels, the total and each player's share (an even split in whole ₽ by default). Manual mode is just an amount and the
split. Paying is one `prize` log entry for all the players. Wild battles and losses pay nothing.

## Trading

With `player_trading` on, a player's Bag tab has "Give to a player" (TradePanel): money and/or one item to another
player's trainer in the campaign. Both trainers change in one transaction with one `trade` entry (listed on both
trainers' activity). In approval mode it is sent as a pending request; the DM's Approve applies both sides.

Rules: a campaign player may update another player's trainer (one with a `user_id`, not an NPC) only changing
`money` / `inventory` / `bag_log_id`, with money not going down, pointing at their own `trade` entry in the same
transaction; never with trading off, a DM-only bag or the approval queue. Rules can't check per item that quantities
only went up (no loops over a map); the app only adds, and the entry records the before/after.

## Checking the rules in a browser before they are deployed

The live Firebase project does not run the repo's firestore.rules until Kendon deploys them (players can't create
`bag_log` entries there yet, so player bag changes fail with "Missing or insufficient permissions"). To check the
real rules in the app: start the Firestore emulator (`npx -y firebase-tools@15 emulators:start --only firestore
--project pokemon-dnd-app`, Java 21 on PATH), then in a dev browser run
`localStorage.setItem('pda:firestore-emulator', '127.0.0.1:8080')` and reload. That browser reads and writes the
emulator (sign-in stays live; `src/firebase/config.ts`, dev builds only). Remove the key to go back to live data.

Checked this way on 2026-10-28 (screens in `DOCS/design/screens/rollout/bag-money/`): campaign settings, starting
money ₽3,000, Open-mode edits logged, DM undo, approval requests (a direct write refused by the rules) and their
approval, DM-only view (direct and logged writes refused), stocking and opening the shop, a purchase and a sale
(money, bag and stock), a direct trade, and a ₽1,400 prize (100 × Lv 14 Onix) split between two players.
