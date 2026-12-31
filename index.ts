import express from "express"
import type { NextFunction, Request, Response } from "express"
import { router as exercisesRouter } from "./routes/exercises"
import { router as loginRouter } from "./routes/login"
import { router as sessionsRouter } from "./routes/sessions"
import { router as setsRouter } from "./routes/sets"
import { router as usersRouter } from "./routes/users"
import { router as workoutExercisesRouter } from "./routes/workoutExercises"

const app = express()

app.use(express.json())
app.use(express.urlencoded())

app.use(sessionsRouter)
app.use(exercisesRouter)
app.use(usersRouter)
app.use(loginRouter)
app.use(workoutExercisesRouter)
app.use(setsRouter)

app.get("/", (req, res) => {
    res.json({ status: "Fitness app API running..." })
})

app.use((req, res) => {
    res.status(404).json({ msg: "not found" })
})

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    console.error(err)

    if (err instanceof SyntaxError && "body" in err) {
        return res.status(400).json({ msg: "invalid JSON body" })
    }

    if (res.headersSent) {
        return next(err)
    }

    res.status(500).json({ msg: "something went wrong" })
})

const port = Number(process.env.PORT ?? 8800)
// Unset: every interface, as in development. On the server HOST=127.0.0.1,
// so only the web app on the same machine can reach the API.
const host = process.env.HOST

const onListen = () => console.log(`Fitness app API running at ${host ?? "*"}:${port}...`)

if (host) {
    app.listen(port, host, onListen)
} else {
    app.listen(port, onListen)
}
