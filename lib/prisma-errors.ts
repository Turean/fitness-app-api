import { Prisma } from "../generated/prisma/client"

export function isUniqueViolation(
    e: unknown,
): e is Prisma.PrismaClientKnownRequestError {
    return (
        e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
    )
}

export function uniqueFields(e: Prisma.PrismaClientKnownRequestError): string[] {
    const adapterError = e.meta?.driverAdapterError as
        | { cause?: { constraint?: { fields?: string[] } } }
        | undefined

    return adapterError?.cause?.constraint?.fields ?? []
}
