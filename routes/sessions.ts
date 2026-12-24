import express from "express"
import { prisma } from "../lib/prisma"
import { auth } from "../middlewares/auth"
import { ANOTHER_ACTIVE } from "../lib/session"
import { isNonEmptyString, isPositiveInt, parseId } from "../lib/validate"

export const router = express.Router()

router.get("/sessions", auth, async (req, res) => {
    const userId = res.locals.user.id
    const limit =
        req.query.limit === undefined ? undefined : Number(req.query.limit)

    if (limit !== undefined && !isPositiveInt(limit)) {
        return res
            .status(400)
            .json({ msg: "limit must be a whole number of 1 or more" })
    }

    const sessions = await prisma.session.findMany({
        where: { userId },
        orderBy: { id: "desc" },
        take: limit,
        include: { _count: { select: { workoutExercises: true } } },
    })
    res.json(sessions)
})

router.get("/sessions/:id", auth, async (req, res) => {
    const id = parseId(req.params?.id)
    const userId = res.locals.user.id

    if (id === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const session = await prisma.session.findFirst({
        where: { id, userId },
        include: {
            workoutExercises: {
                orderBy: { id: "asc" },
                include: {
                    exercise: true,
                    sets: { orderBy: { setNumber: "asc" } },
                },
            },
        },
    })
    if (session) {
        return res.json(session)
    }

    res.status(404).json({ msg: "session not found" })
})

router.post("/sessions", auth, async (req, res) => {
    const sessionType = req.body?.sessionType
    const note = req.body?.note
    const userId = res.locals.user.id

    if (!isNonEmptyString(sessionType)) {
        return res.status(400).json({ msg: "Session type is required" })
    }

    if (note !== undefined && note !== null) {
        if (!isNonEmptyString(note)) {
            return res.status(400).json({ msg: "note must be text" })
        }
    }

    const active = await prisma.session.findFirst({
        where: { userId, endedAt: null },
    })

    if (active) {
        return res.status(409).json(ANOTHER_ACTIVE)
    }

    const session = await prisma.session.create({
        data: {
            sessionType: sessionType.toUpperCase(),
            note,
            userId,
        },
    })
    res.status(201).json(session)
})

router.patch("/sessions/:id", auth, async (req, res) => {
    const id = parseId(req.params?.id)
    const userId = res.locals.user.id

    if (id === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const sessionType = req.body?.sessionType
    const note = req.body?.note

    const data: { sessionType?: string; note?: string | null } = {}

    if (sessionType !== undefined) {
        if (!isNonEmptyString(sessionType)) {
            return res.status(400).json({ msg: "session type must be text" })
        }
        data.sessionType = sessionType.toUpperCase()
    }

    if (note !== undefined) {
        if (note !== null && !isNonEmptyString(note)) {
            return res.status(400).json({ msg: "note must be text or null" })
        }
        data.note = note
    }

    if (Object.keys(data).length === 0) {
        return res.status(400).json({ msg: "nothing to update" })
    }

    const session = await prisma.session.findFirst({ where: { id, userId } })

    if (!session) {
        return res.status(404).json({ msg: "session not found" })
    }

    const updated = await prisma.session.update({
        where: { id: session.id },
        data,
    })
    return res.json(updated)
})

router.post("/sessions/:id/end", auth, async (req, res) => {
    const id = parseId(req.params?.id)
    const userId = res.locals.user.id

    if (id === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const session = await prisma.session.findFirst({ where: { id, userId } })

    if (!session) {
        return res.status(404).json({ msg: "session not found" })
    }

    if (session.endedAt) {
        return res.json(session)
    }

    const setCount = await prisma.set.count({
        where: { workoutExercise: { sessionId: session.id } },
    })

    if (setCount === 0) {
        return res
            .status(409)
            .json({ msg: "a session with no sets can't be ended" })
    }

    const ended = await prisma.session.update({
        where: { id: session.id },
        data: { endedAt: new Date() },
    })
    return res.json(ended)
})

router.post("/sessions/:id/reopen", auth, async (req, res) => {
    const id = parseId(req.params?.id)
    const userId = res.locals.user.id

    if (id === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const session = await prisma.session.findFirst({ where: { id, userId } })

    if (!session) {
        return res.status(404).json({ msg: "session not found" })
    }

    if (session.endedAt === null) {
        return res.json(session)
    }

    const active = await prisma.session.findFirst({
        where: { userId, endedAt: null },
    })

    if (active) {
        return res.status(409).json(ANOTHER_ACTIVE)
    }

    const updated = await prisma.session.update({
        where: { id: session.id },
        data: { endedAt: null },
    })

    return res.json(updated)
})

router.delete("/sessions/:id", auth, async (req, res) => {
    const id = parseId(req.params?.id)
    const userId = res.locals.user.id

    if (id === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const session = await prisma.session.findFirst({
        where: { id, userId },
    })

    if (session) {
        const deleteSession = await prisma.session.delete({
            where: { id: session.id },
        })
        return res.status(200).json(deleteSession)
    }
    res.status(404).json({ msg: "session not found" })
})
