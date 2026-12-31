const MAX_ATTEMPTS = 10
const WINDOW_MS = 15 * 60 * 1000
const MAX_TRACKED = 10_000

type Entry = { count: number; resetAt: number }

// In memory: one process serves the API, and a restart may forget attempts.
const attempts = new Map<string, Entry>()

// Counts the attempt and returns 0 if it may go ahead, or the seconds to
// wait. Call it before checking the password: counting only failures
// afterwards would let many guesses sent at once all through.
export function countLoginAttempt(username: string): number {
    const now = Date.now()
    const entry = attempts.get(username)

    if (!entry || entry.resetAt <= now) {
        attempts.delete(username)
        if (attempts.size >= MAX_TRACKED) {
            makeRoom(now)
        }
        attempts.set(username, { count: 1, resetAt: now + WINDOW_MS })
        return 0
    }

    if (entry.count >= MAX_ATTEMPTS) {
        return Math.ceil((entry.resetAt - now) / 1000)
    }

    entry.count++
    return 0
}

export function clearLoginAttempts(username: string) {
    attempts.delete(username)
}

function makeRoom(now: number) {
    for (const [username, entry] of attempts) {
        if (entry.resetAt <= now) {
            attempts.delete(username)
        }
    }

    // Still full: drop the oldest, which a Map lists first.
    const oldest = attempts.keys().next()
    if (attempts.size >= MAX_TRACKED && !oldest.done) {
        attempts.delete(oldest.value)
    }
}
