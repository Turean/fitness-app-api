// Usernames and emails are stored and looked up in one form, so "Sam",
// "sam" and "sam " are the same account.
export function normalize(value: string) {
    return value.trim().toLowerCase()
}

export function isValidUsername(username: string) {
    return /^[a-z0-9._-]{3,30}$/.test(username)
}

// Only catches typos; whether the address exists takes a confirmation email.
export function isValidEmail(email: string) {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// Null when the password is fine. bcrypt ignores everything past 72 bytes.
export function passwordProblem(password: string): string | null {
    if (password.length < 8) {
        return "password must be at least 8 characters"
    }
    if (Buffer.byteLength(password) > 72) {
        return "password is too long"
    }
    return null
}
