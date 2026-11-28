# SeatFlow — Testing Strategy

Real PostgreSQL is used for all concurrency and integration tests (never SQLite/mocked DB). The
test database is a separate schema/database provisioned from the dev cluster on port 5433.

## Test layout

- `backend/tests/unit/` — services, repositories, schema validation (fast, real DB).
- `backend/tests/integration/` — full API flows via HTTPX against a test FastAPI app + real DB.
- `backend/tests/concurrency/` — concurrency scenarios G1–G5 + additional cases (real DB).
- `backend/tests/security/` — authorization, password hashing, JWT, ownership checks.

## Concurrency scenarios (verified against PostgreSQL after each run)

**G1 — Capacity 1, 100 concurrent users, one seat each → exactly one hold succeeds.**
**G2 — A hold expires and its inventory becomes available without waiting for the sweeper.**
**G3 — 50 simultaneous confirmation retries, same idempotency key → exactly one booking exists.**
**G4 — User A cannot confirm or cancel User B's hold or booking.**
**G5 — Inventory reconciliation is exact (`active_holds + confirmed_bookings == capacity - available`).**

### Additional cases
- Capacity 10, 100 concurrent users.
- Multiple-seat holds.
- Negative and zero quantities → rejected.
- Quantity exceeding capacity → rejected.
- Cancellation vs. expiration (inventory released in both).
- Repeated cancellation → idempotent, no error on already-cancelled.
- Reused idempotency key with different payload → 409.
- Capacity reduction below allocated inventory → 409 on PATCH.
- Database transaction failure → rollback, no partial state.
- Client timeout after successful commit → retry returns original booking (idempotency).

## Invariant verification query (run directly in PostgreSQL after each scenario)

```sql
SELECT e.id, e.capacity,
       COALESCE(h.active_holds,0) AS active_holds,
       COALESCE(b.confirmed_bookings,0) AS confirmed_bookings,
       e.capacity - COALESCE(h.active_holds,0) - COALESCE(b.confirmed_bookings,0) AS available
FROM events e
LEFT JOIN (
  SELECT event_id, SUM(quantity) AS active_holds
  FROM holds WHERE status='ACTIVE' GROUP BY event_id
) h ON h.event_id = e.id
LEFT JOIN (
  SELECT event_id, SUM(quantity) AS confirmed_bookings
  FROM bookings WHERE status='CONFIRMED' GROUP BY event_id
) b ON b.event_id = e.id
WHERE e.id = :event_id;
```

Assert `available >= 0` and `active_holds + confirmed_bookings <= capacity`.

## How to run

```
# from backend/
export DATABASE_URL=postgresql+asyncpg://seatflow@127.0.0.1:5433/seatflow_test
alembic upgrade head
pytest
```

Concurrency tests launch many asyncio/threaded clients against the same event and assert the
invariant query result directly in PostgreSQL.
