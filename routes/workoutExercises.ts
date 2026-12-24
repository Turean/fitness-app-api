import express from "express"
import { prisma } from "../lib/prisma"
import { auth } from "../middlewares/auth"
import { SESSION_ENDED } from "../lib/session"
import { parseId } from "../lib/validate"

export const router = express.Router()

router.get(
    "/workoutExercises/:workoutExerciseId/previous",
    auth,
    async (req, res) => {
        const workoutExerciseId = parseId(req.params?.workoutExerciseId)
        const userId = res.locals.user.id

        if (workoutExerciseId === null) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const current = await prisma.workoutExercise.findFirst({
            where: { id: workoutExerciseId, session: { userId } },
            include: { session: true },
        })

        if (!current) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const previous = await prisma.workoutExercise.findFirst({
            where: {
                exerciseId: current.exerciseId,
                session: { userId, date: { lt: current.session.date } },
                sets: { some: {} },
            },
            orderBy: { session: { date: "desc" } },
            include: {
                session: {
                    select: { id: true, date: true, sessionType: true },
                },
                sets: { orderBy: { setNumber: "asc" } },
            },
        })

        res.json({ previous })
    },
)

router.post("/sessions/:sessionId/workoutExercises", auth, async (req, res) => {
    const sessionId = parseId(req.params?.sessionId)
    const userId = res.locals.user.id

    if (sessionId === null) {
        return res.status(404).json({ msg: "session not found" })
    }

    const session = await prisma.session.findFirst({
        where: { id: sessionId, userId },
    })
    if (session) {
        if (session.endedAt) {
            return res.status(409).json(SESSION_ENDED)
        }

        const exerciseId = parseId(req.body?.exerciseId)

        if (exerciseId === null) {
            return res.status(400).json({ msg: "valid exercise id required" })
        }

        const exercise = await prisma.exercise.findFirst({
            where: { id: exerciseId, userId },
        })

        if (!exercise) {
            return res.status(404).json({ msg: "exercise not found" })
        }

        const workoutExercise = await prisma.workoutExercise.create({
            data: {
                sessionId: session.id,
                exerciseId: exercise.id,
            },
        })
        return res.status(201).json(workoutExercise)
    }
    res.status(404).json({ msg: "session not found" })
})

router.patch(
    "/sessions/:sessionId/workoutExercises/:weId",
    auth,
    async (req, res) => {
        const sessionId = parseId(req.params?.sessionId)
        const weId = parseId(req.params?.weId)
        const userId = res.locals.user.id

        if (sessionId === null || weId === null) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const exerciseId = parseId(req.body?.exerciseId)

        if (exerciseId === null) {
            return res.status(400).json({ msg: "valid exercise id required" })
        }

        const session = await prisma.session.findFirst({
            where: { id: sessionId, userId },
        })

        if (!session) {
            return res.status(404).json({ msg: "session not found" })
        }

        if (session.endedAt) {
            return res.status(409).json(SESSION_ENDED)
        }

        const workoutExercise = await prisma.workoutExercise.findFirst({
            where: { id: weId, sessionId: session.id },
        })

        if (!workoutExercise) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const exercise = await prisma.exercise.findFirst({
            where: { id: exerciseId, userId },
        })

        if (!exercise) {
            return res.status(404).json({ msg: "exercise not found" })
        }

        const updated = await prisma.workoutExercise.update({
            where: { id: workoutExercise.id },
            data: { exerciseId: exercise.id },
        })
        return res.json(updated)
    },
)

router.delete(
    "/sessions/:sessionId/workoutExercises/:weId",
    auth,
    async (req, res) => {
        const sessionId = parseId(req.params?.sessionId)
        const weId = parseId(req.params?.weId)
        const userId = res.locals.user.id

        if (sessionId === null || weId === null) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const session = await prisma.session.findFirst({
            where: { id: sessionId, userId },
        })

        if (!session) {
            return res.status(404).json({ msg: "session not found" })
        }

        if (session.endedAt) {
            return res.status(409).json(SESSION_ENDED)
        }

        const workoutExercise = await prisma.workoutExercise.findFirst({
            where: { id: weId, sessionId: session.id },
        })

        if (!workoutExercise) {
            return res.status(404).json({ msg: "workout exercise not found" })
        }

        const deleteWorkoutExercise = await prisma.workoutExercise.delete({
            where: { id: workoutExercise.id },
        })
        return res.status(200).json(deleteWorkoutExercise)
    },
)
