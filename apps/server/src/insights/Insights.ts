import {
  Award,
  type Category,
  type Currency,
  Dashboard,
  type ExpenseId,
  type GroupId,
  GroupRecap,
  GroupRef,
  NothingToRecap,
  Person,
  Spending,
  SpendingItem,
  type UserId,
} from "@settle/domain"
import { Array as Arr, Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Balances } from "../expenses/Balances.ts"
import { visibleTo } from "../expenses/expenseJson.ts"
import { Groups } from "../groups/Groups.ts"
import { History } from "../history/History.ts"

/** Below this, a recap or an award says nothing yet. */
const A_FEW = 3

const groupRef = (id: GroupId | null, name: string | null) =>
  id === null || name === null ? null : new GroupRef({ id, name })

/** Summaries for the home page. Amounts in different currencies are never added together. */
const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const balances = yield* Balances
  const groups = yield* Groups
  const history = yield* History

  const hasExpenses = (me: UserId) =>
    sql`SELECT 1 FROM expenses WHERE deleted_at IS NULL AND ${visibleTo(sql, me)} LIMIT 1`.pipe(
      Effect.orDie,
      Effect.map((rows) => rows.length > 0),
    )

  /**
   * Your own shares, whoever paid. Groups you have left still count, because it
   * was your money. Nothing about those expenses can change any more.
   */
  const myShares = (me: UserId) => sql`
    FROM expense_shares
    JOIN expenses ON expenses.id = expense_shares.expense_id
    LEFT JOIN groups ON groups.id = expenses.group_id
    WHERE expense_shares.user_id = ${me}
      AND expense_shares.amount > 0
      AND expenses.deleted_at IS NULL`

  const spending = Effect.fnUntraced(function* (me: UserId, today: string) {
    const rows = yield* Effect.orDie(sql<{
      month: string
      currency: Currency
      category: Category
      groupId: GroupId | null
      groupName: string | null
      amount: bigint
      expenses: number
    }>`
      SELECT to_char(expenses.spent_on, 'YYYY-MM') AS month, expenses.currency, expenses.category,
             groups.id AS group_id, groups.name AS group_name,
             sum(expense_shares.amount)::bigint AS amount, count(*)::int AS expenses
      ${myShares(me)}
        AND expenses.spent_on >= date_trunc('month', ${today}::date) - interval '6 months'
        AND expenses.spent_on < date_trunc('month', ${today}::date) + interval '1 month'
      GROUP BY 1, 2, 3, 4, 5
      ORDER BY 1, 2, 3, 5, 4`)
    return rows.map(
      ({ groupId, groupName, amount, ...row }) =>
        new Spending({ ...row, amount: Number(amount), group: groupRef(groupId, groupName) }),
    )
  })

  const itemsOf = Effect.fn("Insights.itemsOf")(function* (me: UserId, month: string) {
    const rows = yield* Effect.orDie(sql<{
      id: ExpenseId
      description: string
      category: Category
      groupId: GroupId | null
      groupName: string | null
      spentOn: string
      currency: Currency
      amount: bigint
      canOpen: boolean
    }>`
      SELECT expenses.id, expenses.description, expenses.category, expenses.currency,
             groups.id AS group_id, groups.name AS group_name,
             expenses.spent_on::text AS spent_on, expense_shares.amount,
             (${visibleTo(sql, me)}) IS TRUE AS can_open
      ${myShares(me)}
        AND to_char(expenses.spent_on, 'YYYY-MM') = ${month}
      ORDER BY expenses.spent_on DESC, expenses.created_at DESC, expenses.id DESC`)
    return rows.map(
      ({ groupId, groupName, amount, ...row }) =>
        new SpendingItem({ ...row, amount: Number(amount), group: groupRef(groupId, groupName) }),
    )
  })

  /** The caller checks that the user may see the group. */
  const recapOf = Effect.fnUntraced(function* (groupId: GroupId) {
    const totals = yield* Effect.orDie(sql<{
      currency: Currency
      amount: bigint
      times: number
      firstDay: string
      lastDay: string
    }>`
      SELECT currency, sum(amount)::bigint AS amount, count(*)::int AS times,
             (min(min(spent_on)) OVER ())::text AS first_day,
             (max(max(spent_on)) OVER ())::text AS last_day
      FROM expenses WHERE group_id = ${groupId} AND deleted_at IS NULL
      GROUP BY currency
      ORDER BY times DESC, currency`)
    if (!Arr.isReadonlyArrayNonEmpty(totals)) return yield* new NothingToRecap()

    const biggest = yield* Effect.orDie(sql<{
      id: ExpenseId
      description: string
      currency: Currency
      amount: bigint
      paidBy: UserId
    }>`
      SELECT DISTINCT ON (currency) id, description, currency, amount, paid_by
      FROM expenses WHERE group_id = ${groupId} AND deleted_at IS NULL
      ORDER BY currency, amount DESC, spent_on, id`)
    const payers = yield* Effect.orDie(sql<{ userId: UserId; times: number }>`
      SELECT paid_by AS user_id, count(*)::int AS times
      FROM expenses JOIN users ON users.id = paid_by
      WHERE group_id = ${groupId} AND deleted_at IS NULL
      GROUP BY paid_by, users.name
      ORDER BY times DESC, lower(users.name), paid_by`)
    const people = yield* Effect.orDie(sql<{ id: UserId; name: string }>`
      SELECT id, name FROM users
      WHERE id IN (
        SELECT user_id FROM group_members WHERE group_id = ${groupId} AND left_at IS NULL
        UNION
        SELECT paid_by FROM expenses WHERE group_id = ${groupId} AND deleted_at IS NULL
      )
      ORDER BY lower(name), id`)
    const [group] = yield* Effect.orDie(sql<{ id: GroupId; name: string }>`
      SELECT id, name FROM groups WHERE id = ${groupId}`)
    if (group === undefined) return yield* new NothingToRecap()

    return new GroupRecap({
      group: new GroupRef(group),
      people: people.map((person) => new Person(person)),
      expenses: totals.reduce((sum, { times }) => sum + times, 0),
      firstDay: totals[0].firstDay,
      lastDay: totals[0].lastDay,
      totals: totals.map(({ currency, amount }) => ({ currency, amount: Number(amount) })),
      biggest: totals.flatMap(({ currency }) =>
        biggest
          .filter((expense) => expense.currency === currency)
          .map((expense) => ({ ...expense, amount: Number(expense.amount) })),
      ),
      payers,
    })
  })

  const recap = Effect.fn("Insights.recap")(function* (me: UserId, groupId: GroupId) {
    yield* groups.requireMember(me, groupId)
    return yield* recapOf(groupId)
  })

  const latestRecap = Effect.fnUntraced(function* (me: UserId) {
    const [latest] = yield* Effect.orDie(sql<{ groupId: GroupId }>`
      SELECT expenses.group_id
      FROM expenses JOIN group_members ON group_members.group_id = expenses.group_id
      WHERE group_members.user_id = ${me} AND group_members.left_at IS NULL
        AND expenses.deleted_at IS NULL
      GROUP BY expenses.group_id
      HAVING count(*) >= ${A_FEW}
      ORDER BY max(expenses.created_at) DESC, expenses.group_id
      LIMIT 1`)
    if (latest === undefined) return null
    return yield* recapOf(latest.groupId).pipe(
      Effect.catchTag("NothingToRecap", () => Effect.succeed(null)),
    )
  })

  const biggestSpender = Effect.fnUntraced(function* (me: UserId, month: string) {
    const [winner] = yield* Effect.orDie(sql<{
      id: UserId
      name: string
      currency: Currency
      amount: bigint
    }>`
      WITH seen AS (
        SELECT * FROM expenses
        WHERE deleted_at IS NULL AND to_char(spent_on, 'YYYY-MM') = ${month}
          AND ${visibleTo(sql, me)}
      )
      SELECT users.id, users.name, seen.currency, sum(seen.amount)::bigint AS amount
      FROM seen JOIN users ON users.id = seen.paid_by
      WHERE (SELECT count(*) FROM seen) >= ${A_FEW}
        AND seen.currency = (
          SELECT currency FROM seen GROUP BY currency ORDER BY count(*) DESC, currency LIMIT 1
        )
      GROUP BY users.id, users.name, seen.currency
      ORDER BY sum(seen.amount) DESC, lower(users.name), users.id
      LIMIT 1`)
    if (winner === undefined) return []
    const { id, name, currency, amount } = winner
    return [
      Award.make({
        type: "biggestSpender",
        person: new Person({ id, name }),
        currency,
        amount: Number(amount),
      }),
    ]
  })

  /** Looks only at payments with you, since other people's debts are not yours to see. */
  const fastestToSettle = Effect.fnUntraced(function* (me: UserId, month: string) {
    const [winner] = yield* Effect.orDie(sql<{ id: UserId; name: string; days: number }>`
      WITH daily AS ${balances.daily(me)},
      payments AS (
        SELECT from_user, paid_on, currency,
               CASE WHEN from_user = ${me} THEN to_user ELSE from_user END AS person
        FROM settlements
        WHERE deleted_at IS NULL AND ${me} IN (from_user, to_user)
          AND to_char(paid_on, 'YYYY-MM') = ${month}
      ),
      waits AS (
        SELECT payments.from_user, payments.paid_on - (
          SELECT min(day) FROM daily
          WHERE daily.person = payments.person AND daily.currency = payments.currency
            AND day > coalesce((
              SELECT max(day) FROM daily
              WHERE daily.person = payments.person AND daily.currency = payments.currency
                AND day < payments.paid_on
                -- The payer did not owe anything yet.
                AND CASE WHEN payments.from_user = ${me} THEN balance >= 0 ELSE balance <= 0 END
            ), '-infinity')
        ) AS days
        FROM payments
        JOIN daily ON daily.person = payments.person AND daily.currency = payments.currency
          AND daily.day = payments.paid_on AND daily.balance = 0
      )
      SELECT users.id, users.name, round(avg(days))::int AS days
      FROM waits JOIN users ON users.id = waits.from_user
      GROUP BY users.id, users.name
      ORDER BY avg(days), count(*) DESC, lower(users.name), users.id
      LIMIT 1`)
    if (winner === undefined) return []
    const { id, name, days } = winner
    return [Award.make({ type: "fastestToSettle", person: new Person({ id, name }), days })]
  })

  const awards = Effect.fnUntraced(function* (me: UserId, today: string) {
    const [year = 0, month = 1] = today.split("-").map(Number)
    const lastMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7)
    for (const candidate of [today.slice(0, 7), lastMonth]) {
      const list = [
        ...(yield* biggestSpender(me, candidate)),
        ...(yield* fastestToSettle(me, candidate)),
      ]
      if (Arr.isReadonlyArrayNonEmpty(list)) return { month: candidate, list }
    }
    return null
  })

  const dashboard = Effect.fn("Insights.dashboard")(function* (me: UserId, today: string) {
    return new Dashboard({
      balances: yield* balances.open(me),
      hasExpenses: yield* hasExpenses(me),
      recent: yield* history.recent(me),
      spending: yield* spending(me, today),
      recap: yield* latestRecap(me),
      awards: yield* awards(me, today),
    })
  })

  return {
    dashboard,
    /** What you spent in one month, expense by expense. */
    itemsOf,
    recap,
  }
})

export class Insights extends Context.Service<Insights, Effect.Success<typeof make>>()(
  "@settle/server/Insights",
) {
  static readonly layer = Layer.effect(Insights, make)
}
