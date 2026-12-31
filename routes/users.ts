import express from "express"
import bcrypt from "bcrypt"
import { prisma } from "../lib/prisma"
import {
    isValidEmail,
    isValidUsername,
    normalize,
    passwordProblem,
} from "../lib/credentials"
import { isUniqueViolation, uniqueFields } from "../lib/prisma-errors"
import { isNonEmptyString } from "../lib/validate"
import { signToken } from "../lib/token"

export const router = express.Router()

router.post("/users", async (req, res) => {
    const name = req.body?.name
    const username = req.body?.username
    const email = req.body?.email
    const password = req.body?.password

    if (
        !isNonEmptyString(name) ||
        !isNonEmptyString(username) ||
        !isNonEmptyString(email) ||
        !isNonEmptyString(password)
    ) {
        return res.status(400).json({ msg: "All fields are required" })
    }

    const account = {
        name: name.trim(),
        username: normalize(username),
        email: normalize(email),
    }

    if (!isValidUsername(account.username)) {
        return res.status(400).json({
            msg: "username must be 3 to 30 letters, numbers, dots, dashes or underscores",
        })
    }

    if (!isValidEmail(account.email)) {
        return res.status(400).json({ msg: "enter a valid email address" })
    }

    const problem = passwordProblem(password)

    if (problem) {
        return res.status(400).json({ msg: problem })
    }

    try {
        const user = await prisma.user.create({
            data: {
                ...account,
                password: await bcrypt.hash(password, 10),
            },
        })

        const { password: _password, ...safeUser } = user
        return res.status(201).json({ safeUser, token: signToken(user.id) })
    } catch (e) {
        if (isUniqueViolation(e)) {
            const fields = uniqueFields(e)

            if (fields.includes("username")) {
                return res.status(400).json({ msg: "username already taken" })
            }
            if (fields.includes("email")) {
                return res.status(400).json({ msg: "email already in use" })
            }
            return res
                .status(400)
                .json({ msg: "username or email already taken" })
        }
        throw e
    }
})
