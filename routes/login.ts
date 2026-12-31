import express from "express"
import bcrypt from "bcrypt"
import { isValidUsername, normalize } from "../lib/credentials"
import { clearLoginAttempts, countLoginAttempt } from "../lib/login-limit"
import { prisma } from "../lib/prisma"
import { signToken } from "../lib/token"
import { isNonEmptyString } from "../lib/validate"
import { auth } from "../middlewares/auth"

export const router = express.Router()

const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10)

router.get("/verify", auth, async (req, res) => {
    const id = res.locals.user.id
    const user = await prisma.user.findUnique({
        where: { id },
        omit: { password: true },
    })

    // A valid token can outlive its user, e.g. after the account is deleted.
    if (!user) {
        return res.status(401).json({ msg: "user not found" })
    }

    res.json(user)
})

router.post("/login", async (req, res) => {
    const rawUsername = req.body?.username
    const password = req.body?.password

    if (!isNonEmptyString(rawUsername) || !isNonEmptyString(password)) {
        return res.status(400).json({ msg: "username and password required" })
    }

    const username = normalize(rawUsername)

    // No account can have such a name, so there's nothing to look up or limit.
    if (!isValidUsername(username)) {
        return res.status(401).json({ msg: "invalid username or password" })
    }

    const waitSeconds = countLoginAttempt(username)

    if (waitSeconds > 0) {
        const minutes = Math.ceil(waitSeconds / 60)
        return res
            .status(429)
            .set("Retry-After", String(waitSeconds))
            .json({
                msg: `too many attempts, try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
            })
    }

    const user = await prisma.user.findUnique({
        where: { username },
    })

    // Always run bcrypt, so an unknown username takes as long as a wrong password.
    const valid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH)

    if (!user || !valid) {
        return res.status(401).json({ msg: "invalid username or password" })
    }

    clearLoginAttempts(username)

    const { password: _password, ...safeUser } = user
    return res.json({ safeUser, token: signToken(user.id) })
})
